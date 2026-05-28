import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { serializeExpense } from "@/lib/api-mappers";
import { prisma } from "@/lib/prisma";

type ExpensePayload = {
  category?: string;
  vendor?: string;
  amountUsd?: number;
  paymentType?: string;
  note?: string;
};

const allowedPaymentTypes = new Set([
  "CASH_USD",
  "CASH_KHR",
  "SPLIT_CASH",
  "QR_MANUAL",
  "CUSTOMER_CREDIT",
  "CARD_OTHER",
]);

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as ExpensePayload;
    const category = body.category?.trim();
    if (!category || !body.amountUsd || body.amountUsd <= 0) {
      return NextResponse.json(
        { ok: false, error: "Expense category and positive amount are required." },
        { status: 400 },
      );
    }

    const paymentType = allowedPaymentTypes.has(body.paymentType ?? "")
      ? body.paymentType
      : "CASH_USD";
    const expense = await prisma.expense.create({
      data: {
        category,
        vendor: body.vendor?.trim() || null,
        amountUsd: new Prisma.Decimal(body.amountUsd),
        paymentType,
        note: body.note?.trim() || null,
        createdBy: auth.employee?.id,
      },
      include: { creator: true },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "CREATE_EXPENSE",
      entity: "Expense",
      entityId: expense.id,
      details: `${expense.category} ${Number(expense.amountUsd).toFixed(2)}`,
    });

    return NextResponse.json({ ok: true, expense: serializeExpense(expense) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not save expense." }, { status: 500 });
  }
}
