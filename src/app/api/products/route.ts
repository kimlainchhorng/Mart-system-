import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { serializeProduct } from "@/lib/api-mappers";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type ProductPayload = {
  id?: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  supplier?: string;
  costUsd: number;
  priceUsd: number;
  stock: number;
  lowStockAt: number;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["INVENTORY", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as ProductPayload;
    const product = await prisma.product.create({
      data: {
        sku: payload.sku,
        barcode: payload.barcode,
        name: payload.name,
        costUsd: new Prisma.Decimal(payload.costUsd),
        priceUsd: new Prisma.Decimal(payload.priceUsd),
        stockOnHand: payload.stock,
        lowStockAt: payload.lowStockAt,
        category: {
          connectOrCreate: {
            where: { name: payload.category },
            create: { name: payload.category },
          },
        },
        supplier: payload.supplier
          ? {
              connectOrCreate: {
                where: { name: payload.supplier },
                create: { name: payload.supplier },
              },
            }
          : undefined,
      },
      include: { category: true, supplier: true },
    });

    if (payload.stock) {
      await prisma.inventoryMovement.create({
        data: {
          productId: product.id,
          type: "PURCHASE",
          quantity: payload.stock,
          unitCostUsd: product.costUsd,
          note: "Opening stock",
        },
      });
    }

    await logAudit({
      actorId: auth.employee?.id,
      action: "CREATE_PRODUCT",
      entity: "Product",
      entityId: product.id,
      details: `${product.name} created`,
    });

    return NextResponse.json({ ok: true, product: serializeProduct(product) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not create product." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["INVENTORY", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as Partial<ProductPayload> & {
      id: string;
      stockAdjustment?: number;
    };

    const current = await prisma.product.findUniqueOrThrow({ where: { id: payload.id } });
    const nextStock =
      payload.stockAdjustment === undefined
        ? payload.stock ?? current.stockOnHand
        : current.stockOnHand + payload.stockAdjustment;

    const product = await prisma.product.update({
      where: { id: payload.id },
      data: {
        sku: payload.sku,
        barcode: payload.barcode,
        name: payload.name,
        costUsd: payload.costUsd === undefined ? undefined : new Prisma.Decimal(payload.costUsd),
        priceUsd:
          payload.priceUsd === undefined ? undefined : new Prisma.Decimal(payload.priceUsd),
        stockOnHand: nextStock,
        lowStockAt: payload.lowStockAt,
        category: payload.category
          ? {
              connectOrCreate: {
                where: { name: payload.category },
                create: { name: payload.category },
              },
            }
          : undefined,
        supplier: payload.supplier
          ? {
              connectOrCreate: {
                where: { name: payload.supplier },
                create: { name: payload.supplier },
              },
            }
          : undefined,
      },
      include: { category: true, supplier: true },
    });

    if (payload.stockAdjustment) {
      await prisma.inventoryMovement.create({
        data: {
          productId: product.id,
          type: "ADJUSTMENT",
          quantity: payload.stockAdjustment,
          unitCostUsd: product.costUsd,
          note: "Manual stock adjustment",
          createdBy: auth.employee?.id,
        },
      });
    }

    const changes = [
      payload.name && payload.name !== current.name ? `name ${current.name} -> ${payload.name}` : "",
      payload.priceUsd !== undefined && !new Prisma.Decimal(payload.priceUsd).equals(current.priceUsd)
        ? `price ${current.priceUsd.toString()} -> ${payload.priceUsd}`
        : "",
      payload.costUsd !== undefined && !new Prisma.Decimal(payload.costUsd).equals(current.costUsd)
        ? `cost ${current.costUsd.toString()} -> ${payload.costUsd}`
        : "",
      nextStock !== current.stockOnHand ? `stock ${current.stockOnHand} -> ${nextStock}` : "",
    ].filter(Boolean);

    await logAudit({
      actorId: auth.employee?.id,
      action: payload.stockAdjustment ? "ADJUST_STOCK" : "UPDATE_PRODUCT",
      entity: "Product",
      entityId: product.id,
      details: changes.length ? `${product.name}: ${changes.join(", ")}` : `${product.name} updated`,
    });

    return NextResponse.json({ ok: true, product: serializeProduct(product) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not update product." }, { status: 500 });
  }
}
