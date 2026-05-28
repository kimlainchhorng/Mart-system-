import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

type DamagePayload = {
  productId: string;
  quantity: number;
  reason: "DAMAGE" | "EXPIRED" | "LOST";
  note?: string;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["INVENTORY", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as DamagePayload;
    const quantity = Math.max(1, Math.trunc(payload.quantity));
    const product = await prisma.product.findUniqueOrThrow({ where: { id: payload.productId } });
    if (product.stockOnHand < quantity) {
      return NextResponse.json(
        { ok: false, error: "Damage quantity is higher than stock on hand." },
        { status: 409 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: payload.productId },
        data: { stockOnHand: { decrement: quantity } },
      });
      await tx.inventoryMovement.create({
        data: {
          productId: payload.productId,
          type: "DAMAGE",
          quantity: -quantity,
          unitCostUsd: product.costUsd,
          note: `${payload.reason}: ${payload.note ?? "stock removed"}`,
          createdBy: auth.employee?.id,
        },
      });
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "RECORD_DAMAGE",
      entity: "Product",
      entityId: product.id,
      details: `${payload.reason} ${quantity} x ${product.name}`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not record damaged goods." }, { status: 500 });
  }
}
