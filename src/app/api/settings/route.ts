import { NextRequest, NextResponse } from "next/server";
import { serializeSettings } from "@/lib/api-mappers";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type SettingsPayload = {
  storeName: string;
  receiptFooter: string;
  khqrMerchant?: string;
  khqrBankName?: string;
  khqrAccountName?: string;
  receiptWidthMm: number;
  taxEnabled?: boolean;
  taxRatePercent?: number;
  exchangeRate: number;
};

export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["MANAGER", "OWNER"]);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as SettingsPayload;

    const settings = await prisma.storeSettings.upsert({
      where: { id: "wint-mart-settings" },
      update: {
        storeName: payload.storeName,
        receiptFooter: payload.receiptFooter,
        khqrMerchant: payload.khqrMerchant,
        khqrBankName: payload.khqrBankName,
        khqrAccountName: payload.khqrAccountName,
        receiptWidthMm: payload.receiptWidthMm,
        taxEnabled: payload.taxEnabled ?? false,
        taxRatePercent: payload.taxRatePercent ?? 0,
      },
      create: {
        id: "wint-mart-settings",
        storeName: payload.storeName,
        receiptFooter: payload.receiptFooter,
        khqrMerchant: payload.khqrMerchant,
        khqrBankName: payload.khqrBankName,
        khqrAccountName: payload.khqrAccountName,
        receiptWidthMm: payload.receiptWidthMm,
        taxEnabled: payload.taxEnabled ?? false,
        taxRatePercent: payload.taxRatePercent ?? 0,
      },
    });

    await prisma.exchangeRate.updateMany({
      where: { active: true },
      data: { active: false },
    });
    const rate = await prisma.exchangeRate.create({
      data: { usdToKhr: payload.exchangeRate, active: true },
    });

    await logAudit({
      actorId: auth.employee?.id,
      action: "UPDATE_SETTINGS",
      entity: "StoreSettings",
      entityId: settings.id,
      details: `${settings.storeName} settings updated`,
    });

    return NextResponse.json({
      ok: true,
      settings: serializeSettings(settings, rate.usdToKhr),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ ok: false, error: "Could not update settings." }, { status: 500 });
  }
}
