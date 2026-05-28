import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { serializeSale } from "@/lib/api-mappers";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type ReturnPayload = {
  receiptNo: string;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as ReturnPayload;
    const receiptNo = payload.receiptNo?.trim();

    if (!receiptNo) {
      return NextResponse.json({ ok: false, error: "Receipt number is required." }, { status: 400 });
    }

    const original = await prisma.sale.findUnique({
      where: { receiptNo },
      include: {
        cashier: true,
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
    });

    if (!original || original.status !== "PAID") {
      return NextResponse.json(
        { ok: false, error: "Paid receipt was not found." },
        { status: 404 },
      );
    }

    const existingReturn = await prisma.sale.findFirst({
      where: { syncedFromPosId: `return:${original.id}` },
      include: {
        cashier: true,
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
    });

    if (existingReturn) {
      return NextResponse.json({
        ok: true,
        sale: serializeSale(existingReturn),
        duplicate: true,
      });
    }

    const cashier = auth.employee;
    if (!cashier) {
      return NextResponse.json({ ok: false, error: "Employee login is required." }, { status: 401 });
    }

    const returnReceiptNo = `RTN-${Date.now().toString().slice(-6)}`;
    const subtotalUsd = new Prisma.Decimal(original.subtotalUsd).negated();
    const discountUsd = new Prisma.Decimal(0);
    const taxUsd = new Prisma.Decimal(original.taxUsd ?? 0).negated();
    const totalUsd = new Prisma.Decimal(original.totalUsd).negated();
    const totalKhr = -Math.abs(original.totalKhr);

    const returnSale = await prisma.$transaction(async (tx) => {
      const saved = await tx.sale.create({
        data: {
          receiptNo: returnReceiptNo,
          cashierId: cashier.id,
          customerId: original.customerId,
          status: "PAID",
          subtotalUsd,
          discountUsd,
          taxUsd,
          totalUsd,
          exchangeRate: original.exchangeRate,
          totalKhr,
          syncedFromPosId: `return:${original.id}`,
          items: {
            create: original.items.map((item) => ({
              productId: item.productId,
              quantity: -item.quantity,
              priceUsd: item.priceUsd,
              costUsd: item.costUsd,
              totalUsd: new Prisma.Decimal(item.totalUsd).negated(),
            })),
          },
          payments: {
            create: {
              method: "CASH_USD",
              status: "REFUNDED",
              amountUsd: totalUsd,
              amountKhr: totalKhr,
              cashierNote: `Refund for ${original.receiptNo}`,
              confirmedAt: new Date(),
            },
          },
        },
      });

      for (const item of original.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stockOnHand: { increment: item.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            productId: item.productId,
            type: "RETURN",
            quantity: item.quantity,
            unitCostUsd: item.costUsd,
            note: `Return for ${original.receiptNo}`,
            reference: saved.id,
            createdBy: cashier.id,
          },
        });
      }

      await tx.receipt.create({
        data: {
          saleId: saved.id,
          widthMm: 80,
          html: `<h1>Wint Mart Return</h1><p>${returnReceiptNo}</p><p>Refund for ${original.receiptNo}</p>`,
        },
      });

      if (original.customerId) {
        await tx.customer.update({
          where: { id: original.customerId },
          data: { points: { decrement: Math.floor(Number(original.totalUsd)) } },
        });
      }

      return tx.sale.findUniqueOrThrow({
        where: { id: saved.id },
        include: {
          cashier: true,
          customer: true,
          items: { include: { product: true } },
          payments: true,
        },
      });
    });

    await logAudit({
      actorId: cashier.id,
      action: "PROCESS_REFUND",
      entity: "Sale",
      entityId: returnSale.id,
      details: `${returnSale.receiptNo} for ${original.receiptNo}`,
    });

    return NextResponse.json({ ok: true, sale: serializeSale(returnSale) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not process return." }, { status: 500 });
  }
}
