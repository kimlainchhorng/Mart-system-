import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { databaseSetupMessage, isDatabaseReady } from "@/lib/db-ready";
import {
  emptyReportSummary,
  serializeEmployee,
  serializeMovement,
  serializeProduct,
  serializePurchaseOrder,
  serializeSale,
  serializeSettings,
  serializeStockCount,
  serializeSupplier,
  serializeExpiryAlert,
  serializeAuditLog,
  serializeCustomer,
  serializeCustomerPayment,
  serializeDrawerMovement,
  serializeExpense,
  serializeShift,
} from "@/lib/api-mappers";

const paymentMethodNames: Record<string, string> = {
  CASH_USD: "Cash USD",
  CASH_KHR: "Cash KHR",
  SPLIT_CASH: "Split Cash",
  QR_MANUAL: "QR Manual",
  CUSTOMER_CREDIT: "Customer Credit",
  CARD_OTHER: "Card/Other",
};

export async function GET() {
  if (!(await isDatabaseReady())) {
    return NextResponse.json(
      {
        ok: false,
        error: databaseSetupMessage,
        reports: emptyReportSummary(),
      },
      { status: 503 },
    );
  }

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      products,
      employees,
      customers,
      suppliers,
      movements,
      settings,
      exchangeRate,
      todaySales,
      recentSales,
      todayDamageMovements,
      purchaseOrders,
      stockCounts,
      expiryAlerts,
      todayExpenses,
      recentExpenses,
      customerPayments,
      todayDrawerMovements,
      recentDrawerMovements,
      auditLogs,
      shifts,
    ] = await Promise.all([
      prisma.product.findMany({
        where: { active: true },
        include: { category: true, supplier: true },
        orderBy: { name: "asc" },
      }),
      prisma.user.findMany({
        where: { active: true },
        include: {
          sales: {
            where: { status: "PAID", createdAt: { gte: today } },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.customer.findMany({
        where: { active: true },
        orderBy: [{ points: "desc" }, { name: "asc" }],
      }),
      prisma.supplier.findMany({
        include: { _count: { select: { products: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.inventoryMovement.findMany({
        include: { product: true },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
      prisma.storeSettings.findFirst({ orderBy: { createdAt: "asc" } }),
      prisma.exchangeRate.findFirst({
        where: { active: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sale.findMany({
        where: { status: "PAID", createdAt: { gte: today } },
        include: {
          cashier: true,
          customer: true,
          items: { include: { product: true } },
          payments: true,
        },
      }),
      prisma.sale.findMany({
        where: { status: "PAID" },
        include: {
          cashier: true,
          customer: true,
          items: { include: { product: true } },
          payments: true,
        },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.inventoryMovement.findMany({
        where: { type: "DAMAGE", createdAt: { gte: today } },
        include: { product: true },
      }),
      prisma.purchaseOrder.findMany({
        include: { supplier: true, items: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.stockCount.findMany({
        include: { items: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.productBatch.findMany({
        where: {
          active: true,
          quantity: { gt: 0 },
          expiryDate: {
            lte: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
          },
        },
        include: { product: true },
        orderBy: { expiryDate: "asc" },
        take: 8,
      }),
      prisma.expense.findMany({
        where: { createdAt: { gte: today } },
        include: { creator: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.expense.findMany({
        include: { creator: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.customerPayment.findMany({
        include: { customer: true, receiver: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.cashDrawerMovement.findMany({
        where: { createdAt: { gte: today } },
        include: { creator: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.cashDrawerMovement.findMany({
        include: { creator: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.auditLog.findMany({
        include: { actor: true },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
      prisma.shift.findMany({
        include: { cashier: true },
        orderBy: { openedAt: "desc" },
        take: 12,
      }),
    ]);

    const totalSales = todaySales.reduce((sum, sale) => sum + Number(sale.totalUsd), 0);
    const paymentTotals = todaySales.reduce<
      Record<string, { amountUsd: number; transactions: number }>
    >((totals, sale) => {
      for (const payment of sale.payments) {
        const current = totals[payment.method] ?? { amountUsd: 0, transactions: 0 };
        current.amountUsd += Number(payment.amountUsd);
        current.transactions += 1;
        totals[payment.method] = current;
      }
      return totals;
    }, {});
    const topPayment = Object.entries(paymentTotals).sort(
      (a, b) => b[1].amountUsd - a[1].amountUsd,
    )[0];
    const paymentSplit = topPayment
      ? `${Math.round((topPayment[1].amountUsd / Math.max(totalSales, 1)) * 100)}% ${
          paymentMethodNames[topPayment[0]] ?? topPayment[0].replace(/_/g, " ")
        }`
      : "No sales";
    const productSalesMap = new Map<
      string,
      { product: string; quantity: number; revenueUsd: number; profitUsd: number }
    >();
    const productCategoryById = new Map(
      products.map((product) => [product.id, product.category?.name ?? "Uncategorized"]),
    );
    const categorySalesMap = new Map<
      string,
      { category: string; quantity: number; revenueUsd: number; profitUsd: number }
    >();
    const hourlySalesMap = new Map<
      number,
      { hour: string; receipts: number; salesUsd: number; averageReceiptUsd: number }
    >();
    const cashierMap = new Map<
      string,
      { cashier: string; salesUsd: number; refundsUsd: number; transactions: number; shiftVarianceUsd: number }
    >();

    for (const sale of todaySales) {
      const cashierName = sale.cashier.name;
      const cashier = cashierMap.get(cashierName) ?? {
        cashier: cashierName,
        salesUsd: 0,
        refundsUsd: 0,
        transactions: 0,
        shiftVarianceUsd: 0,
      };
      const saleTotal = Number(sale.totalUsd);
      const saleHour = sale.createdAt.getHours();
      const hour = hourlySalesMap.get(saleHour) ?? {
        hour: `${saleHour.toString().padStart(2, "0")}:00`,
        receipts: 0,
        salesUsd: 0,
        averageReceiptUsd: 0,
      };
      hour.receipts += 1;
      hour.salesUsd += saleTotal;
      hourlySalesMap.set(saleHour, hour);

      cashier.transactions += 1;
      if (saleTotal < 0) {
        cashier.refundsUsd += Math.abs(saleTotal);
      } else {
        cashier.salesUsd += saleTotal;
      }
      cashierMap.set(cashierName, cashier);

      for (const item of sale.items) {
        const name = item.product.name;
        const current = productSalesMap.get(name) ?? {
          product: name,
          quantity: 0,
          revenueUsd: 0,
          profitUsd: 0,
        };
        const quantity = item.quantity;
        current.quantity += quantity;
        current.revenueUsd += Number(item.totalUsd);
        current.profitUsd += (Number(item.priceUsd) - Number(item.costUsd)) * quantity;
        productSalesMap.set(name, current);

        const category = productCategoryById.get(item.productId) ?? "Uncategorized";
        const currentCategory = categorySalesMap.get(category) ?? {
          category,
          quantity: 0,
          revenueUsd: 0,
          profitUsd: 0,
        };
        currentCategory.quantity += quantity;
        currentCategory.revenueUsd += Number(item.totalUsd);
        currentCategory.profitUsd += (Number(item.priceUsd) - Number(item.costUsd)) * quantity;
        categorySalesMap.set(category, currentCategory);
      }
    }

    for (const shift of shifts) {
      const current = cashierMap.get(shift.cashier.name);
      if (current) {
        current.shiftVarianceUsd += Number(shift.varianceUsd ?? 0);
      }
    }

    const productSales = Array.from(productSalesMap.values())
      .filter((item) => item.quantity !== 0 || item.revenueUsd !== 0)
      .sort((a, b) => b.revenueUsd - a.revenueUsd);
    const categorySales = Array.from(categorySalesMap.values())
      .filter((item) => item.quantity !== 0 || item.revenueUsd !== 0)
      .sort((a, b) => b.revenueUsd - a.revenueUsd);
    const hourlySales = Array.from(hourlySalesMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, item]) => ({
        ...item,
        averageReceiptUsd: item.receipts ? item.salesUsd / item.receipts : 0,
      }));
    const cashierPerformance = Array.from(cashierMap.values()).sort(
      (a, b) => b.salesUsd - a.salesUsd,
    );
    const inventoryValue = products
      .map((product) => {
        const stock = product.stockOnHand;
        const costValueUsd = Number(product.costUsd) * stock;
        const retailValueUsd = Number(product.priceUsd) * stock;
        return {
          product: product.name,
          stock,
          costValueUsd,
          retailValueUsd,
          potentialProfitUsd: retailValueUsd - costValueUsd,
        };
      })
      .sort((a, b) => b.retailValueUsd - a.retailValueUsd);
    const productMargins = products
      .map((product) => {
        const priceUsd = Number(product.priceUsd);
        const costUsd = Number(product.costUsd);
        const marginUsd = priceUsd - costUsd;
        const marginPercent = priceUsd ? (marginUsd / priceUsd) * 100 : 0;
        return {
          product: product.name,
          category: product.category?.name ?? "Uncategorized",
          priceUsd,
          costUsd,
          marginUsd,
          marginPercent,
          stock: product.stockOnHand,
          status:
            marginPercent < 15
              ? "Review price"
              : marginPercent < 25
                ? "Watch margin"
                : "Healthy",
        };
      })
      .sort((a, b) => a.marginPercent - b.marginPercent);
    const todayProfit = productSales.reduce((sum, item) => sum + item.profitUsd, 0);
    const refundTotal = todaySales.reduce(
      (sum, sale) => sum + (Number(sale.totalUsd) < 0 ? Math.abs(Number(sale.totalUsd)) : 0),
      0,
    );
    const damagedCost = todayDamageMovements.reduce(
      (sum, movement) =>
        sum + Math.abs(movement.quantity) * Number(movement.unitCostUsd ?? movement.product.costUsd),
      0,
    );
    const expenseTotal = todayExpenses.reduce(
      (sum, expense) => sum + Number(expense.amountUsd),
      0,
    );
    const taxReport = todaySales
      .filter((sale) => Number(sale.taxUsd ?? 0) !== 0)
      .map((sale) => ({
        receiptNo: sale.receiptNo,
        cashier: sale.cashier.name,
        customer: sale.customer?.name ?? "",
        taxableUsd: Number(sale.subtotalUsd) - Number(sale.discountUsd),
        taxUsd: Number(sale.taxUsd ?? 0),
        totalUsd: Number(sale.totalUsd),
        createdAt: sale.createdAt.toISOString(),
      }))
      .sort((a, b) => Math.abs(b.taxUsd) - Math.abs(a.taxUsd));
    const taxCollected = taxReport.reduce(
      (sum, sale) => sum + (sale.taxUsd > 0 ? sale.taxUsd : 0),
      0,
    );
    const taxRefunded = taxReport.reduce(
      (sum, sale) => sum + (sale.taxUsd < 0 ? Math.abs(sale.taxUsd) : 0),
      0,
    );
    const drawerPaidIn = todayDrawerMovements
      .filter((movement) => movement.type === "PAID_IN")
      .reduce((sum, movement) => sum + Number(movement.amountUsd), 0);
    const drawerPaidOut = todayDrawerMovements
      .filter((movement) => movement.type === "PAID_OUT")
      .reduce((sum, movement) => sum + Number(movement.amountUsd), 0);
    const drawerCashDrop = todayDrawerMovements
      .filter((movement) => movement.type === "CASH_DROP")
      .reduce((sum, movement) => sum + Number(movement.amountUsd), 0);
    const creditReport = customers
      .filter((customer) => Number(customer.balanceUsd) > 0 || Number(customer.creditLimitUsd) > 0)
      .map((customer) => {
        const balanceUsd = Number(customer.balanceUsd);
        const creditLimitUsd = Number(customer.creditLimitUsd);
        return {
          customer: customer.name,
          phone: customer.phone,
          balanceUsd,
          creditLimitUsd,
          availableUsd: creditLimitUsd - balanceUsd,
          status: balanceUsd > creditLimitUsd ? "Over limit" : customer.active ? "Active" : "Limited",
        };
      })
      .sort((a, b) => b.balanceUsd - a.balanceUsd);

    return NextResponse.json({
      ok: true,
      products: products.map(serializeProduct),
      employees: employees.map(serializeEmployee),
      customers: customers.map(serializeCustomer),
      suppliers: suppliers.map(serializeSupplier),
      movements: movements.map(serializeMovement),
      settings: serializeSettings(settings, exchangeRate?.usdToKhr ?? 4100),
      reports: {
        dailySales: totalSales,
        paymentSplit,
        recentSales: recentSales.map(serializeSale),
        ownerDashboard: {
          todaySales: totalSales,
          todayProfit,
          refundTotal,
          damagedCost,
          lowStockCount: products.filter((product) => product.stockOnHand <= product.lowStockAt).length,
          expiringSoonCount: expiryAlerts.length,
          openShiftCount: shifts.filter((shift) => shift.status === "OPEN").length,
          stockCostValue: inventoryValue.reduce((sum, item) => sum + item.costValueUsd, 0),
          stockRetailValue: inventoryValue.reduce((sum, item) => sum + item.retailValueUsd, 0),
          potentialProfit: inventoryValue.reduce((sum, item) => sum + item.potentialProfitUsd, 0),
          todayExpenses: expenseTotal,
          netProfit: todayProfit - expenseTotal,
          taxableSales: taxReport.reduce((sum, sale) => sum + sale.taxableUsd, 0),
          taxCollected,
          taxRefunded,
          drawerPaidIn,
          drawerPaidOut,
          drawerCashDrop,
          customerBalanceTotal: creditReport.reduce((sum, customer) => sum + customer.balanceUsd, 0),
          customerAvailableCredit: creditReport.reduce(
            (sum, customer) => sum + Math.max(customer.availableUsd, 0),
            0,
          ),
          customerOverLimitCount: creditReport.filter((customer) => customer.availableUsd < 0).length,
        },
        creditReport,
        taxReport,
        expenses: recentExpenses.map(serializeExpense),
        customerPayments: customerPayments.map(serializeCustomerPayment),
        drawerMovements: recentDrawerMovements.map(serializeDrawerMovement),
        paymentTotals: Object.entries(paymentTotals)
          .map(([method, payment]) => ({
            method: paymentMethodNames[method] ?? method.replace(/_/g, " "),
            amountUsd: payment.amountUsd,
            transactions: payment.transactions,
            sharePercent: totalSales ? (payment.amountUsd / totalSales) * 100 : 0,
          }))
          .sort((a, b) => b.amountUsd - a.amountUsd),
        productSales,
        categorySales,
        hourlySales,
        productMargins,
        cashierPerformance,
        inventoryValue,
      },
      inventoryPro: {
        purchaseOrders: purchaseOrders.map(serializePurchaseOrder),
        stockCounts: stockCounts.map(serializeStockCount),
        expiryAlerts: expiryAlerts.map(serializeExpiryAlert),
      },
      security: {
        auditLogs: auditLogs.map(serializeAuditLog),
        shifts: shifts.map(serializeShift),
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      {
        ok: false,
        error:
          "Database is not ready. Configure DATABASE_URL, run prisma:migrate, then prisma:seed.",
        reports: emptyReportSummary(),
      },
      { status: 503 },
    );
  }
}
