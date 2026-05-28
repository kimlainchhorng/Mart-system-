import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { serializePurchaseOrder } from "@/lib/api-mappers";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type PurchaseOrderPayload = {
  supplierId: string;
  productId: string;
  quantity: number;
  unitCostUsd: number;
  expiryDate?: string;
  note?: string;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["INVENTORY", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as PurchaseOrderPayload;
    if (!payload.supplierId || !payload.productId || payload.quantity <= 0) {
      return NextResponse.json(
        { ok: false, error: "Supplier, product, and quantity are required." },
        { status: 400 },
      );
    }

    const unitCostUsd = new Prisma.Decimal(payload.unitCostUsd || 0);
    const expiryDate = payload.expiryDate ? new Date(payload.expiryDate) : null;
    const poNumber = `PO-${Date.now().toString().slice(-6)}`;

    const order = await prisma.$transaction(async (tx) => {
      const saved = await tx.purchaseOrder.create({
        data: {
          poNumber,
          supplierId: payload.supplierId,
          status: "RECEIVED",
          note: payload.note,
          createdBy: auth.employee?.id,
          receivedAt: new Date(),
          items: {
            create: {
              productId: payload.productId,
              quantity: payload.quantity,
              receivedQty: payload.quantity,
              unitCostUsd,
              expiryDate,
            },
          },
        },
      });

      await tx.product.update({
        where: { id: payload.productId },
        data: { stockOnHand: { increment: payload.quantity }, costUsd: unitCostUsd },
      });

      await tx.inventoryMovement.create({
        data: {
          productId: payload.productId,
          type: "PURCHASE",
          quantity: payload.quantity,
          unitCostUsd,
          note: `Received ${poNumber}`,
          reference: saved.id,
          createdBy: auth.employee?.id,
        },
      });

      if (expiryDate) {
        await tx.productBatch.create({
          data: {
            productId: payload.productId,
            quantity: payload.quantity,
            expiryDate,
            source: poNumber,
          },
        });
      }

      return tx.purchaseOrder.findUniqueOrThrow({
        where: { id: saved.id },
        include: { supplier: true, items: true },
      });
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "RECEIVE_STOCK",
      entity: "PurchaseOrder",
      entityId: order.id,
      details: `${order.poNumber} received`,
    });

    return NextResponse.json({ ok: true, purchaseOrder: serializePurchaseOrder(order) });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Could not receive purchase order." },
      { status: 500 },
    );
  }
}
