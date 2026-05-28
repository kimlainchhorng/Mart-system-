import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const settings = await prisma.storeSettings.upsert({
    where: { id: "wint-mart-settings" },
    update: {},
    create: {
      id: "wint-mart-settings",
      storeName: "Wint Mart",
      khqrBankName: "ABA / KHQR",
      khqrAccountName: "Wint Mart",
      receiptFooter: "Thank you. Please come again.",
    },
  });

  await prisma.exchangeRate.updateMany({
    where: { active: true },
    data: { active: false },
  });
  await prisma.exchangeRate.create({ data: { usdToKhr: 4100, active: true } });

  const cashier = await prisma.user.upsert({
    where: { email: "cashier@wintmart.local" },
    update: {},
    create: {
      name: "Sokha Cashier",
      email: "cashier@wintmart.local",
      passwordHash: "replace-with-real-hash",
      role: "CASHIER",
      pinCode: "1234",
    },
  });

  await prisma.user.upsert({
    where: { email: "owner@wintmart.local" },
    update: {},
    create: {
      name: "Dara Owner",
      email: "owner@wintmart.local",
      passwordHash: "replace-with-real-hash",
      role: "OWNER",
      pinCode: "9001",
    },
  });

  await prisma.user.upsert({
    where: { email: "manager@wintmart.local" },
    update: {},
    create: {
      name: "Malis Manager",
      email: "manager@wintmart.local",
      passwordHash: "replace-with-real-hash",
      role: "MANAGER",
      pinCode: "5678",
    },
  });

  await prisma.user.upsert({
    where: { email: "stock@wintmart.local" },
    update: {},
    create: {
      name: "Vicheka Stock",
      email: "stock@wintmart.local",
      passwordHash: "replace-with-real-hash",
      role: "INVENTORY",
      pinCode: "2468",
    },
  });

  await prisma.customer.upsert({
    where: { phone: "+855 12 100 200" },
    update: {},
    create: {
      name: "Wint Mart Member",
      phone: "+855 12 100 200",
      email: "member@wintmart.local",
      points: 25,
      creditLimitUsd: "20.00",
    },
  });

  const grocery = await prisma.category.upsert({
    where: { name: "Grocery" },
    update: {},
    create: { name: "Grocery", color: "#0f766e" },
  });

  const drinks = await prisma.category.upsert({
    where: { name: "Drinks" },
    update: {},
    create: { name: "Drinks", color: "#2563eb" },
  });

  const household = await prisma.category.upsert({
    where: { name: "Household" },
    update: {},
    create: { name: "Household", color: "#7c3aed" },
  });

  const supplier = await prisma.supplier.upsert({
    where: { name: "Phnom Penh Wholesale" },
    update: {},
    create: {
      name: "Phnom Penh Wholesale",
      phone: "+855 12 345 678",
      address: "Phnom Penh, Cambodia",
    },
  });

  const kampongSpeu = await prisma.supplier.upsert({
    where: { name: "Kampong Speu Supply" },
    update: {},
    create: {
      name: "Kampong Speu Supply",
      phone: "+855 77 110 220",
      address: "Kampong Speu, Cambodia",
    },
  });

  const mekongBeverage = await prisma.supplier.upsert({
    where: { name: "Mekong Beverage" },
    update: {},
    create: {
      name: "Mekong Beverage",
      phone: "+855 96 333 4444",
      address: "Chroy Changvar, Cambodia",
    },
  });

  const seedProducts = [
    ["WM-RICE-01", "8850001000012", "Jasmine Rice 5kg", grocery.id, supplier.id, "5.20", "7.50", 42, 8],
    ["WM-WATER-01", "8850001000029", "Mineral Water 1.5L", drinks.id, supplier.id, "0.28", "0.50", 180, 24],
    ["WM-NOODLE-01", "8850001000036", "Instant Noodles", grocery.id, kampongSpeu.id, "0.18", "0.35", 15, 20],
    ["WM-COFFEE-01", "8850001000043", "Iced Coffee Can", drinks.id, mekongBeverage.id, "0.55", "0.90", 64, 12],
    ["WM-SOAP-01", "8850001000050", "Laundry Soap 900g", household.id, kampongSpeu.id, "1.60", "2.40", 23, 10],
  ];

  for (const product of seedProducts) {
    const [sku, barcode, name, categoryId, supplierId, costUsd, priceUsd, stockOnHand, lowStockAt] =
      product;
    const saved = await prisma.product.upsert({
      where: { sku },
      update: {},
      create: {
        sku,
        barcode,
        name,
        categoryId,
        supplierId,
        costUsd,
        priceUsd,
        stockOnHand,
        lowStockAt,
      },
    });

    await prisma.inventoryMovement.create({
      data: {
        productId: saved.id,
        type: "PURCHASE",
        quantity: stockOnHand,
        unitCostUsd: costUsd,
        note: `Opening stock for ${settings.storeName}`,
        createdBy: cashier.id,
      },
    });
  }
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
