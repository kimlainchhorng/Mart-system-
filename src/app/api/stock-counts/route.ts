import { NextRequest, NextResponse } from "next/server";
import { serializeStockCount } from "@/lib/api-mappers";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type StockCountPayload = {
  productId: string;
  countedQty: number;
  note?: string;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["INVENTORY", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as StockCountPayload;
    const product = await prisma.product.findUniqueOrThrow({ where: { id: payload.productId } });
    const countedQty = Math.max(0, Math.trunc(payload.countedQty));
    const varianceQty = countedQty - product.stockOnHand;
    const countNo = `CNT-${Date.now().toString().slice(-6)}`;

    const count = await prisma.$transaction(async (tx) => {
      const saved = await tx.stockCount.create({
        data: {
          countNo,
          status: "POSTED",
          note: payload.note,
          createdBy: auth.employee?.id,
          items: {
            create: {
              productId: payload.productId,
              expectedQty: product.stockOnHand,
              countedQty,
              varianceQty,
            },
          },
        },
      });

      if (varianceQty !== 0) {
        await tx.product.update({
          where: { id: payload.productId },
          data: { stockOnHand: countedQty },
        });
        await tx.inventoryMovement.create({
          data: {
            productId: payload.productId,
            type: "ADJUSTMENT",
            quantity: varianceQty,
            unitCostUsd: product.costUsd,
            note: `Stock count ${countNo}: ${payload.note ?? "counted shelf stock"}`,
            reference: saved.id,
            createdBy: auth.employee?.id,
          },
        });
      }

      return tx.stockCount.findUniqueOrThrow({
        where: { id: saved.id },
        include: { items: true },
      });
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "POST_STOCK_COUNT",
      entity: "StockCount",
      entityId: count.id,
      details: `${count.countNo} variance ${varianceQty}`,
    });

    return NextResponse.json({ ok: true, stockCount: serializeStockCount(count) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not post stock count." }, { status: 500 });
  }
}
