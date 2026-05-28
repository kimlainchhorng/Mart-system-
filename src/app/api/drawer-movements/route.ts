import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { serializeDrawerMovement } from "@/lib/api-mappers";
import { prisma } from "@/lib/prisma";

type DrawerMovementPayload = {
  type?: string;
  amountUsd?: number;
  note?: string;
};

const allowedTypes = new Set(["PAID_IN", "PAID_OUT", "CASH_DROP"]);

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as DrawerMovementPayload;
    if (!body.type || !allowedTypes.has(body.type) || !body.amountUsd || body.amountUsd <= 0) {
      return NextResponse.json(
        { ok: false, error: "Drawer movement type and positive amount are required." },
        { status: 400 },
      );
    }

    const movement = await prisma.cashDrawerMovement.create({
      data: {
        type: body.type,
        amountUsd: new Prisma.Decimal(body.amountUsd),
        note: body.note?.trim() || null,
        createdBy: auth.employee?.id,
      },
      include: { creator: true },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "DRAWER_MOVEMENT",
      entity: "CashDrawerMovement",
      entityId: movement.id,
      details: `${movement.type} ${Number(movement.amountUsd).toFixed(2)}`,
    });

    return NextResponse.json({ ok: true, movement: serializeDrawerMovement(movement) });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Could not save drawer movement." },
      { status: 500 },
    );
  }
}
