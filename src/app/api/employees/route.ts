import { NextRequest, NextResponse } from "next/server";
import { publicEmployee } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

type EmployeePayload = {
  id?: string;
  name: string;
  email?: string;
  role: "OWNER" | "MANAGER" | "CASHIER" | "INVENTORY";
  pinCode: string;
  active?: boolean;
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as EmployeePayload;
    if (!payload.name || !payload.pinCode || !payload.role) {
      return NextResponse.json(
        { ok: false, error: "Name, role, and PIN are required." },
        { status: 400 },
      );
    }

    const employee = await prisma.user.create({
      data: {
        name: payload.name,
        email:
          payload.email ||
          `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}.${Date.now()}@wintmart.local`,
        passwordHash: "pin-login-only",
        role: payload.role,
        pinCode: payload.pinCode,
        active: payload.active ?? true,
      },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "CREATE_EMPLOYEE",
      entity: "User",
      entityId: employee.id,
      details: `${employee.name} created as ${employee.role}`,
    });

    return NextResponse.json({ ok: true, employee: publicEmployee(employee) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not create employee." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as Partial<EmployeePayload> & { id: string };
    const employee = await prisma.user.update({
      where: { id: payload.id },
      data: {
        name: payload.name,
        email: payload.email,
        role: payload.role,
        pinCode: payload.pinCode,
        active: payload.active,
      },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "UPDATE_EMPLOYEE",
      entity: "User",
      entityId: employee.id,
      details: `${employee.name} updated`,
    });

    return NextResponse.json({ ok: true, employee: publicEmployee(employee) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not update employee." }, { status: 500 });
  }
}
