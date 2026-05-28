import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { serializeShift } from "@/lib/api-mappers";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type ShiftPayload = {
  action: "OPEN" | "CLOSE";
  openingCashUsd?: number;
  actualCashUsd?: number;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as ShiftPayload;
    const cashier = auth.employee;
    if (!cashier) {
      return NextResponse.json({ ok: false, error: "Employee login is required." }, { status: 401 });
    }

    if (payload.action === "OPEN") {
      const existing = await prisma.shift.findFirst({
        where: { cashierId: cashier.id, status: "OPEN" },
        include: { cashier: true },
      });
      if (existing) {
        return NextResponse.json({ ok: true, shift: serializeShift(existing), duplicate: true });
      }

      const shift = await prisma.shift.create({
        data: {
          shiftNo: `SH-${Date.now().toString().slice(-6)}`,
          cashierId: cashier.id,
          status: "OPEN",
          openingCashUsd: new Prisma.Decimal(payload.openingCashUsd ?? 0),
        },
        include: { cashier: true },
      });
      await logAudit({
        actorId: cashier.id,
        action: "OPEN_SHIFT",
        entity: "Shift",
        entityId: shift.id,
        details: shift.shiftNo,
      });
      return NextResponse.json({ ok: true, shift: serializeShift(shift) });
    }

    const openShift = await prisma.shift.findFirst({
      where: { cashierId: cashier.id, status: "OPEN" },
      include: { cashier: true },
      orderBy: { openedAt: "desc" },
    });
    if (!openShift) {
      return NextResponse.json({ ok: false, error: "No open shift found." }, { status: 404 });
    }

    const sales = await prisma.sale.findMany({
      where: {
        cashierId: cashier.id,
        status: "PAID",
        createdAt: { gte: openShift.openedAt },
        payments: { some: { method: { in: ["CASH_USD", "CASH_KHR", "SPLIT_CASH"] } } },
      },
    });
    const cashSalesUsd = sales.reduce((sum, sale) => sum + Number(sale.totalUsd), 0);
    const drawerMovements = await prisma.cashDrawerMovement.findMany({
      where: {
        createdBy: cashier.id,
        createdAt: { gte: openShift.openedAt },
      },
    });
    const drawerNetUsd = drawerMovements.reduce((sum, movement) => {
      const amount = Number(movement.amountUsd);
      if (movement.type === "PAID_IN") return sum + amount;
      if (movement.type === "PAID_OUT" || movement.type === "CASH_DROP") return sum - amount;
      return sum;
    }, 0);
    const expectedCashUsd = Number(openShift.openingCashUsd) + cashSalesUsd + drawerNetUsd;
    const actualCashUsd = payload.actualCashUsd ?? expectedCashUsd;
    const varianceUsd = actualCashUsd - expectedCashUsd;

    const shift = await prisma.shift.update({
      where: { id: openShift.id },
      data: {
        status: "CLOSED",
        expectedCashUsd: new Prisma.Decimal(expectedCashUsd),
        actualCashUsd: new Prisma.Decimal(actualCashUsd),
        varianceUsd: new Prisma.Decimal(varianceUsd),
        closedAt: new Date(),
      },
      include: { cashier: true },
    });

    await logAudit({
      actorId: cashier.id,
      action: "CLOSE_SHIFT",
      entity: "Shift",
      entityId: shift.id,
      details: `${shift.shiftNo} variance ${varianceUsd.toFixed(2)}`,
    });

    return NextResponse.json({ ok: true, shift: serializeShift(shift) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not update shift." }, { status: 500 });
  }
}
