import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { serializeCustomer } from "@/lib/api-mappers";
import { prisma } from "@/lib/prisma";

type CustomerPayload = {
  id?: string;
  name?: string;
  phone?: string;
  email?: string;
  points?: number;
  creditLimitUsd?: number;
  active?: boolean;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["CASHIER", "MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as CustomerPayload;
    const name = body.name?.trim();
    const phone = body.phone?.trim();
    if (!name || !phone) {
      return NextResponse.json(
        { ok: false, error: "Customer name and phone are required." },
        { status: 400 },
      );
    }

    const customer = await prisma.customer.upsert({
      where: { phone },
      update: {
        name,
        email: body.email?.trim() || null,
        active: body.active ?? true,
        creditLimitUsd: new Prisma.Decimal(body.creditLimitUsd ?? 0),
      },
      create: {
        name,
        phone,
        email: body.email?.trim() || null,
        active: body.active ?? true,
        points: body.points ?? 0,
        creditLimitUsd: new Prisma.Decimal(body.creditLimitUsd ?? 0),
      },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "SAVE_CUSTOMER",
      entity: "Customer",
      entityId: customer.id,
      details: `${customer.name} ${customer.phone}`,
    });

    return NextResponse.json({ ok: true, customer: serializeCustomer(customer) });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Could not save customer." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const body = (await request.json()) as CustomerPayload;
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "Customer id is required." }, { status: 400 });
    }

    const customer = await prisma.customer.update({
      where: { id: body.id },
      data: {
        name: body.name?.trim(),
        phone: body.phone?.trim(),
        email: body.email === undefined ? undefined : body.email.trim() || null,
        points: body.points,
        active: body.active,
        creditLimitUsd:
          body.creditLimitUsd === undefined
            ? undefined
            : new Prisma.Decimal(body.creditLimitUsd),
      },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "UPDATE_CUSTOMER",
      entity: "Customer",
      entityId: customer.id,
      details: `${customer.name} ${customer.active ? "active" : "limited"}`,
    });

    return NextResponse.json({ ok: true, customer: serializeCustomer(customer) });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Could not update customer." },
      { status: 500 },
    );
  }
}
