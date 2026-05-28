import { NextRequest, NextResponse } from "next/server";
import { publicEmployee } from "@/lib/auth";
import { databaseSetupMessage, isDatabaseReady } from "@/lib/db-ready";
import { prisma } from "@/lib/prisma";

type PinLoginPayload = {
  employeeId?: string;
  pinCode: string;
};

export async function POST(request: NextRequest) {
  if (!(await isDatabaseReady())) {
    return NextResponse.json(
      { ok: false, error: databaseSetupMessage },
      { status: 503 },
    );
  }

  try {
    const payload = (await request.json()) as PinLoginPayload;

    if (!payload.pinCode) {
      return NextResponse.json({ ok: false, error: "PIN is required." }, { status: 400 });
    }

    const employee = await prisma.user.findFirst({
      where: {
        active: true,
        pinCode: payload.pinCode,
        ...(payload.employeeId ? { id: payload.employeeId } : {}),
      },
    });

    if (!employee) {
      return NextResponse.json({ ok: false, error: "Invalid employee PIN." }, { status: 401 });
    }

    return NextResponse.json({ ok: true, employee: publicEmployee(employee) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not verify employee PIN." }, { status: 500 });
  }
}
