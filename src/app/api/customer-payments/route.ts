import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { serializeCustomer, serializeCustomerPayment } from "@/lib/api-mappers";
import { prisma } from "@/lib/prisma";

type CustomerPaymentPayload = {
  customerId?: string;
  amountUsd?: number;
  method?: string;
  note?: string;
};

const allowedMethods = new Set(["CASH_USD", "CASH_KHR", "QR_MANUAL", "CARD_OTHER"]);

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as CustomerPaymentPayload;
    if (!body.customerId || !body.amountUsd || body.amountUsd <= 0) {
      return NextResponse.json(
        { ok: false, error: "Customer and positive payment amount are required." },
        { status: 400 },
      );
    }

    const current = await prisma.customer.findUnique({ where: { id: body.customerId } });
    if (!current) {
      return NextResponse.json({ ok: false, error: "Customer was not found." }, { status: 404 });
    }

    const payment = new Prisma.Decimal(body.amountUsd);
    const nextBalance = Prisma.Decimal.max(new Prisma.Decimal(0), current.balanceUsd.sub(payment));
    const method = allowedMethods.has(body.method ?? "") ? body.method : "CASH_USD";
    const result = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.update({
        where: { id: current.id },
        data: { balanceUsd: nextBalance },
      });
      const ledger = await tx.customerPayment.create({
        data: {
          customerId: current.id,
          amountUsd: payment,
          method,
          note: body.note?.trim() || null,
          receivedBy: auth.employee?.id,
        },
        include: { customer: true, receiver: true },
      });
      return { customer, ledger };
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "CUSTOMER_PAYMENT",
      entity: "Customer",
      entityId: result.customer.id,
      details: `${result.customer.name} paid ${payment.toFixed(2)}. ${body.note ?? ""}`.trim(),
    });

    return NextResponse.json({
      ok: true,
      customer: serializeCustomer(result.customer),
      payment: serializeCustomerPayment(result.ledger),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Could not record customer payment." },
      { status: 500 },
    );
  }
}
