import { NextRequest, NextResponse } from "next/server";
import type { User } from "@prisma/client";
import { databaseSetupMessage, isDatabaseReady } from "./db-ready";
import { prisma } from "./prisma";

export type Role = "OWNER" | "MANAGER" | "CASHIER" | "INVENTORY";

export const roleLabels: Record<Role, string> = {
  OWNER: "Owner/Admin",
  MANAGER: "Manager",
  CASHIER: "Cashier",
  INVENTORY: "Inventory Staff",
};

export async function getRequestEmployee(request: NextRequest) {
  const employeeId = request.headers.get("x-employee-id");
  if (!employeeId) return null;

  return prisma.user.findFirst({
    where: { id: employeeId, active: true },
  });
}

export async function requireRole(request: NextRequest, allowedRoles: Role[]) {
  if (!(await isDatabaseReady())) {
    return {
      employee: null,
      response: NextResponse.json(
        { ok: false, error: databaseSetupMessage },
        { status: 503 },
      ),
    };
  }

  const employee = await getRequestEmployee(request);
  if (!employee) {
    return {
      employee: null,
      response: NextResponse.json(
        { ok: false, error: "Employee login is required." },
        { status: 401 },
      ),
    };
  }

  if (!allowedRoles.includes(employee.role as Role)) {
    return {
      employee,
      response: NextResponse.json(
        {
          ok: false,
          error: `${roleLabels[employee.role as Role]} does not have permission for this action.`,
        },
        { status: 403 },
      ),
    };
  }

  return { employee, response: null };
}

export function publicEmployee(employee: User) {
  return {
    id: employee.id,
    name: employee.name,
    role: roleLabels[employee.role as Role],
    pin: "",
    status: employee.active ? "Active" : "Limited",
    shiftSales: 0,
  };
}
