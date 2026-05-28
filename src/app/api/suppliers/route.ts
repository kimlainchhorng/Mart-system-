import { NextRequest, NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { serializeSupplier } from "@/lib/api-mappers";
import { prisma } from "@/lib/prisma";

type SupplierPayload = {
  id?: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  active?: boolean;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["INVENTORY", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as SupplierPayload;
    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json({ ok: false, error: "Supplier name is required." }, { status: 400 });
    }

    const supplier = await prisma.supplier.upsert({
      where: { name },
      update: {
        phone: body.phone?.trim() || null,
        email: body.email?.trim() || null,
        address: body.address?.trim() || null,
        active: body.active ?? true,
      },
      create: {
        name,
        phone: body.phone?.trim() || null,
        email: body.email?.trim() || null,
        address: body.address?.trim() || null,
        active: body.active ?? true,
      },
      include: { _count: { select: { products: true } } },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "SAVE_SUPPLIER",
      entity: "Supplier",
      entityId: supplier.id,
      details: `${supplier.name} saved`,
    });

    return NextResponse.json({ ok: true, supplier: serializeSupplier(supplier) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not save supplier." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["INVENTORY", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as SupplierPayload;
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "Supplier id is required." }, { status: 400 });
    }

    const supplier = await prisma.supplier.update({
      where: { id: body.id },
      data: {
        name: body.name?.trim(),
        phone: body.phone?.trim() || null,
        email: body.email?.trim() || null,
        address: body.address?.trim() || null,
        active: body.active,
      },
      include: { _count: { select: { products: true } } },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "UPDATE_SUPPLIER",
      entity: "Supplier",
      entityId: supplier.id,
      details: `${supplier.name} ${supplier.active ? "active" : "limited"}`,
    });

    return NextResponse.json({ ok: true, supplier: serializeSupplier(supplier) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not update supplier." }, { status: 500 });
  }
}
