import type { Prisma, Supplier as PrismaSupplier } from "@prisma/client";
import type {
  Employee,
  AuditLogSummary,
  Customer,
  CustomerPaymentSummary,
  CashDrawerMovementSummary,
  ExpenseSummary,
  ShiftSummary,
  Movement,
  OfflineSale,
  PaymentMethod,
  Product,
  PurchaseOrderSummary,
  ReportSummary,
  StockCountSummary,
  StoreSettings,
  Supplier,
  ExpiryAlert,
} from "./mart-data";

export const roleLabels = {
  OWNER: "Owner/Admin",
  MANAGER: "Manager",
  CASHIER: "Cashier",
  INVENTORY: "Inventory Staff",
} as const;

export const roleEnums = {
  "Owner/Admin": "OWNER",
  Manager: "MANAGER",
  Cashier: "CASHIER",
  "Inventory Staff": "INVENTORY",
} as const;

export const paymentEnums = {
  "Cash USD": "CASH_USD",
  "Cash KHR": "CASH_KHR",
  "Split Cash": "SPLIT_CASH",
  "QR Manual": "QR_MANUAL",
  "Customer Credit": "CUSTOMER_CREDIT",
  "Card/Other": "CARD_OTHER",
} as const;

export const paymentLabels = {
  CASH_USD: "Cash USD",
  CASH_KHR: "Cash KHR",
  SPLIT_CASH: "Split Cash",
  QR_MANUAL: "QR Manual",
  CUSTOMER_CREDIT: "Customer Credit",
  CARD_OTHER: "Card/Other",
} as const;

const drawerMovementLabels = {
  PAID_IN: "Paid In",
  PAID_OUT: "Paid Out",
  CASH_DROP: "Cash Drop",
} as const;

const movementLabels = {
  PURCHASE: "Purchase",
  SALE: "Sale",
  ADJUSTMENT: "Adjustment",
  DAMAGE: "Damage",
  RETURN: "Return",
} as const;

export type ProductWithRelations = Prisma.ProductGetPayload<{
  include: { category: true; supplier: true };
}>;

export type UserWithSales = Prisma.UserGetPayload<{
  include: { sales: { where: { status: "PAID" } } };
}>;

export type MovementWithProduct = Prisma.InventoryMovementGetPayload<{
  include: { product: true };
}>;

export type SaleWithItems = Prisma.SaleGetPayload<{
  include: { cashier: true; customer: true; items: { include: { product: true } }; payments: true };
}>;

export function serializeProduct(product: ProductWithRelations): Product {
  return {
    id: product.id,
    sku: product.sku,
    barcode: product.barcode,
    name: product.name,
    category: product.category.name,
    supplier: product.supplier?.name ?? "No supplier",
    costUsd: Number(product.costUsd),
    priceUsd: Number(product.priceUsd),
    stock: product.stockOnHand,
    lowStockAt: product.lowStockAt,
  };
}

export function serializeEmployee(user: UserWithSales): Employee {
  return {
    id: user.id,
    name: user.name,
    role: roleLabels[user.role as keyof typeof roleLabels],
    pin: user.pinCode ?? "",
    status: user.active ? "Active" : "Limited",
    shiftSales: user.sales.reduce((sum, sale) => sum + Number(sale.totalUsd), 0),
  };
}

export function serializeCustomer(customer: {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  points: number;
  creditLimitUsd: Prisma.Decimal | number;
  balanceUsd: Prisma.Decimal | number;
  active: boolean;
}): Customer {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email ?? "",
    points: customer.points,
    creditLimitUsd: Number(customer.creditLimitUsd),
    balanceUsd: Number(customer.balanceUsd),
    status: customer.active ? "Active" : "Limited",
  };
}

export function serializeSupplier(
  supplier: PrismaSupplier & { _count?: { products: number } },
): Supplier {
  return {
    id: supplier.id,
    name: supplier.name,
    phone: supplier.phone ?? "",
    email: supplier.email ?? "",
    address: supplier.address ?? "",
    products: supplier._count?.products ?? 0,
    status: "active" in supplier && supplier.active ? "Active" : "Limited",
  };
}

export function serializeExpense(
  expense: Prisma.ExpenseGetPayload<{ include: { creator: true } }>,
): ExpenseSummary {
  return {
    id: expense.id,
    category: expense.category,
    vendor: expense.vendor ?? "",
    amountUsd: Number(expense.amountUsd),
    paymentType: paymentLabels[expense.paymentType as keyof typeof paymentLabels] ?? expense.paymentType,
    note: expense.note ?? "",
    createdBy: expense.creator?.name ?? "System",
    createdAt: expense.createdAt.toISOString(),
  };
}

export function serializeCustomerPayment(
  payment: Prisma.CustomerPaymentGetPayload<{ include: { customer: true; receiver: true } }>,
): CustomerPaymentSummary {
  return {
    id: payment.id,
    customer: payment.customer.name,
    phone: payment.customer.phone,
    amountUsd: Number(payment.amountUsd),
    method: paymentLabels[payment.method as keyof typeof paymentLabels] ?? payment.method,
    note: payment.note ?? "",
    receivedBy: payment.receiver?.name ?? "System",
    createdAt: payment.createdAt.toISOString(),
  };
}

export function serializeDrawerMovement(
  movement: Prisma.CashDrawerMovementGetPayload<{ include: { creator: true } }>,
): CashDrawerMovementSummary {
  return {
    id: movement.id,
    type: drawerMovementLabels[movement.type as keyof typeof drawerMovementLabels],
    amountUsd: Number(movement.amountUsd),
    note: movement.note ?? "",
    createdBy: movement.creator?.name ?? "System",
    createdAt: movement.createdAt.toISOString(),
  };
}

export function serializeMovement(movement: MovementWithProduct): Movement {
  return {
    id: movement.id,
    product: movement.product.name,
    type: movementLabels[movement.type as keyof typeof movementLabels],
    quantity: movement.quantity,
    note: movement.note ?? movement.reference ?? "",
    time: movement.createdAt.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
  };
}

export function serializeSale(sale: SaleWithItems): OfflineSale {
  return {
    id: sale.syncedFromPosId ?? sale.id,
    receiptNo: sale.receiptNo,
    cashierId: sale.cashierId,
    cashier: sale.cashier.name,
    customerId: sale.customerId ?? undefined,
    customer: sale.customer?.name,
    items: sale.items.map((item) => ({
      id: item.product.id,
      sku: item.product.sku,
      barcode: item.product.barcode,
      name: item.product.name,
      category: "",
      supplier: "",
      costUsd: Number(item.costUsd),
      priceUsd: Number(item.priceUsd),
      stock: item.product.stockOnHand,
      lowStockAt: item.product.lowStockAt,
      quantity: item.quantity,
    })),
    subtotalUsd: Number(sale.subtotalUsd),
    discountUsd: Number(sale.discountUsd),
    taxUsd: Number(sale.taxUsd ?? 0),
    totalUsd: Number(sale.totalUsd),
    totalKhr: sale.totalKhr,
    paymentMethod: paymentLabels[(sale.payments[0]?.method ?? "CASH_USD") as keyof typeof paymentLabels] as PaymentMethod,
    createdAt: sale.createdAt.toISOString(),
  };
}

export function serializeSettings(
  settings: {
    id?: string;
    storeName: string;
    receiptFooter: string;
    khqrMerchant: string | null;
    khqrBankName: string | null;
    khqrAccountName: string | null;
    receiptWidthMm: number;
    taxEnabled?: boolean;
    taxRatePercent?: Prisma.Decimal | number;
  } | null,
  exchangeRate: number,
): StoreSettings {
  return {
    id: settings?.id,
    storeName: settings?.storeName ?? "Wint Mart",
    receiptFooter: settings?.receiptFooter ?? "Thank you for shopping at Wint Mart",
    khqrMerchant: settings?.khqrMerchant ?? "",
    khqrBankName: settings?.khqrBankName ?? "ABA / KHQR manual",
    khqrAccountName: settings?.khqrAccountName ?? "Wint Mart",
    receiptWidthMm: settings?.receiptWidthMm ?? 80,
    taxEnabled: settings?.taxEnabled ?? false,
    taxRatePercent: Number(settings?.taxRatePercent ?? 0),
    exchangeRate,
  };
}

export function serializePurchaseOrder(
  order: Prisma.PurchaseOrderGetPayload<{
    include: { supplier: true; items: true };
  }>,
): PurchaseOrderSummary {
  return {
    id: order.id,
    poNumber: order.poNumber,
    supplier: order.supplier.name,
    status: order.status,
    itemCount: order.items.length,
    totalUsd: order.items.reduce(
      (sum, item) => sum + Number(item.unitCostUsd) * item.quantity,
      0,
    ),
    createdAt: order.createdAt.toISOString(),
  };
}

export function serializeStockCount(
  count: Prisma.StockCountGetPayload<{ include: { items: true } }>,
): StockCountSummary {
  return {
    id: count.id,
    countNo: count.countNo,
    status: count.status,
    varianceQty: count.items.reduce((sum, item) => sum + item.varianceQty, 0),
    itemCount: count.items.length,
    createdAt: count.createdAt.toISOString(),
  };
}

export function serializeExpiryAlert(
  batch: Prisma.ProductBatchGetPayload<{ include: { product: true } }>,
): ExpiryAlert {
  return {
    id: batch.id,
    product: batch.product.name,
    quantity: batch.quantity,
    expiryDate: batch.expiryDate.toISOString(),
  };
}

export function serializeAuditLog(
  audit: Prisma.AuditLogGetPayload<{ include: { actor: true } }>,
): AuditLogSummary {
  return {
    id: audit.id,
    actor: audit.actor?.name ?? "System",
    action: audit.action,
    entity: audit.entity,
    details: audit.details ?? "",
    createdAt: audit.createdAt.toISOString(),
  };
}

export function serializeShift(
  shift: Prisma.ShiftGetPayload<{ include: { cashier: true } }>,
): ShiftSummary {
  return {
    id: shift.id,
    shiftNo: shift.shiftNo,
    cashier: shift.cashier.name,
    status: shift.status,
    openingCashUsd: Number(shift.openingCashUsd),
    expectedCashUsd: Number(shift.expectedCashUsd),
    actualCashUsd: shift.actualCashUsd === null ? null : Number(shift.actualCashUsd),
    varianceUsd: shift.varianceUsd === null ? null : Number(shift.varianceUsd),
    openedAt: shift.openedAt.toISOString(),
    closedAt: shift.closedAt?.toISOString() ?? null,
  };
}

export function emptyReportSummary(): ReportSummary {
  return {
    dailySales: 0,
    paymentSplit: "No sales",
    recentSales: [],
    ownerDashboard: {
      todaySales: 0,
      todayProfit: 0,
      refundTotal: 0,
      damagedCost: 0,
      lowStockCount: 0,
      expiringSoonCount: 0,
      openShiftCount: 0,
      stockCostValue: 0,
      stockRetailValue: 0,
      potentialProfit: 0,
      todayExpenses: 0,
      netProfit: 0,
      taxableSales: 0,
      taxCollected: 0,
      taxRefunded: 0,
      drawerPaidIn: 0,
      drawerPaidOut: 0,
      drawerCashDrop: 0,
      customerBalanceTotal: 0,
      customerAvailableCredit: 0,
      customerOverLimitCount: 0,
    },
    creditReport: [],
    taxReport: [],
    expenses: [],
    customerPayments: [],
    drawerMovements: [],
    paymentTotals: [],
    productSales: [],
    categorySales: [],
    hourlySales: [],
    productMargins: [],
    cashierPerformance: [],
    inventoryValue: [],
  };
}
