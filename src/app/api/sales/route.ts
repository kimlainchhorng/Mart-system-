import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { paymentEnums, serializeSale } from "@/lib/api-mappers";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { OfflineSale, PaymentMethod } from "@/lib/mart-data";

type SalePayload = {
  sale: OfflineSale;
  customerId?: string;
};

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const search = request.nextUrl.searchParams.get("q")?.trim();
    const limit = Math.min(Number(request.nextUrl.searchParams.get("limit") ?? 20), 50);
    const sales = await prisma.sale.findMany({
      where: {
        status: "PAID",
        ...(search
          ? {
              OR: [
                { receiptNo: { contains: search } },
                { cashier: { name: { contains: search } } },
                { customer: { name: { contains: search } } },
                { customer: { phone: { contains: search } } },
              ],
            }
          : {}),
      },
      include: {
        cashier: true,
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ ok: true, sales: sales.map(serializeSale) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not load sales." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as SalePayload;
    const payload = body.sale;

    if (!payload?.items?.length) {
      return NextResponse.json({ ok: false, error: "Sale has no items." }, { status: 400 });
    }

    const existing = await prisma.sale.findUnique({
      where: { syncedFromPosId: payload.id },
      include: {
        cashier: true,
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
    });

    if (existing) {
      return NextResponse.json({ ok: true, sale: serializeSale(existing), duplicate: true });
    }

    const productIds = payload.items.map((item) => item.id);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, active: true },
    });
    const productsById = new Map(products.map((product) => [product.id, product]));

    const missing = productIds.find((id) => !productsById.has(id));
    if (missing) {
      return NextResponse.json(
        { ok: false, error: `Product is missing or inactive: ${missing}` },
        { status: 400 },
      );
    }

    for (const line of payload.items) {
      const product = productsById.get(line.id);
      if (!product || product.stockOnHand < line.quantity) {
        return NextResponse.json(
          { ok: false, error: `${product?.name ?? line.name} does not have enough stock.` },
          { status: 409 },
        );
      }
    }

    const cashier = auth.employee;
    const customerId =
      typeof body.customerId === "string" && body.customerId
        ? body.customerId
        : payload.customerId;

    if (!cashier) {
      return NextResponse.json(
        { ok: false, error: "Create or seed at least one cashier first." },
        { status: 400 },
      );
    }

    const exchangeRate =
      (await prisma.exchangeRate.findFirst({
        where: { active: true },
        orderBy: { createdAt: "desc" },
      }))?.usdToKhr ?? 4100;
    const settings = await prisma.storeSettings.findFirst({ orderBy: { createdAt: "asc" } });

    const lines = payload.items.map((line) => {
      const product = productsById.get(line.id);
      if (!product) throw new Error(`Missing product ${line.id}`);
      const quantity = new Prisma.Decimal(line.quantity);
      const totalUsd = product.priceUsd.mul(quantity);
      return { product, quantity: line.quantity, totalUsd };
    });

    const subtotalUsd = lines.reduce(
      (sum, line) => sum.add(line.totalUsd),
      new Prisma.Decimal(0),
    );
    const discountUsd = new Prisma.Decimal(payload.discountUsd || 0);
    const taxableUsd = Prisma.Decimal.max(subtotalUsd.sub(discountUsd), new Prisma.Decimal(0));
    const taxUsd = settings?.taxEnabled
      ? taxableUsd.mul(settings.taxRatePercent ?? 0).div(100)
      : new Prisma.Decimal(0);
    const totalUsd = taxableUsd.add(taxUsd);
    const totalKhr = Math.round(Number(totalUsd) * exchangeRate);
    const receiptNo = payload.receiptNo || `WM-${Date.now().toString().slice(-6)}`;
    const method = paymentEnums[payload.paymentMethod as PaymentMethod] ?? "CASH_USD";
    const customer = customerId
      ? await prisma.customer.findFirst({ where: { id: customerId, active: true } })
      : null;
    if (customerId && !customer) {
      return NextResponse.json(
        { ok: false, error: "Selected customer is missing or inactive." },
        { status: 400 },
      );
    }
    if (method === "CUSTOMER_CREDIT") {
      if (!customer) {
        return NextResponse.json(
          { ok: false, error: "Customer Credit requires a selected customer." },
          { status: 400 },
        );
      }
      const nextBalance = Number(customer.balanceUsd) + Number(totalUsd);
      if (nextBalance > Number(customer.creditLimitUsd)) {
        return NextResponse.json(
          { ok: false, error: "Customer credit limit would be exceeded." },
          { status: 409 },
        );
      }
    }

    const sale = await prisma.$transaction(async (tx) => {
      const saved = await tx.sale.create({
        data: {
          receiptNo,
          cashierId: cashier.id,
          customerId: customer?.id,
          status: "PAID",
          subtotalUsd,
          discountUsd,
          taxUsd,
          totalUsd,
          exchangeRate,
          totalKhr,
          syncedFromPosId: payload.id,
          items: {
            create: lines.map((line) => ({
              productId: line.product.id,
              quantity: line.quantity,
              priceUsd: line.product.priceUsd,
              costUsd: line.product.costUsd,
              totalUsd: line.totalUsd,
            })),
          },
          payments: {
            create: {
              method,
              status: "CONFIRMED",
              amountUsd: totalUsd,
              amountKhr: totalKhr,
              provider: method === "QR_MANUAL" ? "KHQR manual" : null,
              cashierNote:
                method === "QR_MANUAL"
                  ? "Cashier manually confirmed customer QR payment."
                  : method === "CUSTOMER_CREDIT"
                    ? `Charged to ${customer?.name} store account.`
                  : null,
              confirmedAt: new Date(),
            },
          },
        },
      });

      for (const line of lines) {
        await tx.product.update({
          where: { id: line.product.id },
          data: { stockOnHand: { decrement: line.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            productId: line.product.id,
            type: "SALE",
            quantity: -line.quantity,
            unitCostUsd: line.product.costUsd,
            note: `Receipt ${receiptNo}`,
            reference: saved.id,
            createdBy: cashier.id,
          },
        });
      }

      await tx.receipt.create({
        data: {
          saleId: saved.id,
          widthMm: 80,
          html: buildReceiptHtml(payload, receiptNo, taxUsd, totalUsd, totalKhr),
        },
      });

      if (customer) {
        await tx.customer.update({
          where: { id: customer.id },
          data: {
            points: { increment: Math.floor(Number(totalUsd)) },
            ...(method === "CUSTOMER_CREDIT"
              ? { balanceUsd: { increment: totalUsd } }
              : {}),
          },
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
      action: "CREATE_SALE",
      entity: "Sale",
      entityId: sale.id,
      details: `${sale.receiptNo} ${Number(sale.totalUsd).toFixed(2)}`,
    });

    return NextResponse.json({ ok: true, sale: serializeSale(sale) });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Could not save sale to database." },
      { status: 500 },
    );
  }
}

function buildReceiptHtml(
  sale: OfflineSale,
  receiptNo: string,
  taxUsd: Prisma.Decimal,
  totalUsd: Prisma.Decimal,
  totalKhr: number,
) {
  const rows = sale.items
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.name)} x${item.quantity}</td><td>$${(
          item.priceUsd * item.quantity
        ).toFixed(2)}</td></tr>`,
    )
    .join("");
  return `<h1>Wint Mart</h1><p>${receiptNo}</p><table>${rows}</table><p>Tax $${Number(
    taxUsd,
  ).toFixed(2)}</p><strong>$${Number(
    totalUsd,
  ).toFixed(2)} / ${totalKhr} KHR</strong>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return map[char] ?? char;
  });
}
