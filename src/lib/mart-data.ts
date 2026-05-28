import type { LucideIcon } from "lucide-react";
import {
  BadgeDollarSign,
  Boxes,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  PackageSearch,
  QrCode,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

export type Role = "Owner/Admin" | "Manager" | "Cashier" | "Inventory Staff";

export type Product = {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  supplier: string;
  costUsd: number;
  priceUsd: number;
  stock: number;
  lowStockAt: number;
};

export type CartLine = Product & {
  quantity: number;
};

export type PaymentMethod =
  | "Cash USD"
  | "Cash KHR"
  | "Split Cash"
  | "QR Manual"
  | "Customer Credit"
  | "Card/Other";

export type OfflineSale = {
  id: string;
  receiptNo: string;
  cashierId?: string;
  cashier: string;
  customerId?: string;
  customer?: string;
  items: CartLine[];
  subtotalUsd: number;
  discountUsd: number;
  taxUsd: number;
  totalUsd: number;
  totalKhr: number;
  paymentMethod: PaymentMethod;
  createdAt: string;
};

export type Employee = {
  id?: string;
  name: string;
  role: Role;
  pin: string;
  status: "Active" | "Limited";
  shiftSales: number;
};

export type Customer = {
  id?: string;
  name: string;
  phone: string;
  email?: string;
  points: number;
  creditLimitUsd: number;
  balanceUsd: number;
  status: "Active" | "Limited";
};

export type Supplier = {
  id?: string;
  name: string;
  phone: string;
  email?: string;
  address: string;
  products: number;
  status: "Active" | "Limited";
};

export type ExpenseSummary = {
  id: string;
  category: string;
  vendor: string;
  amountUsd: number;
  paymentType: string;
  note: string;
  createdBy: string;
  createdAt: string;
};

export type CustomerPaymentSummary = {
  id: string;
  customer: string;
  phone: string;
  amountUsd: number;
  method: string;
  note: string;
  receivedBy: string;
  createdAt: string;
};

export type CashDrawerMovementSummary = {
  id: string;
  type: "Paid In" | "Paid Out" | "Cash Drop";
  amountUsd: number;
  note: string;
  createdBy: string;
  createdAt: string;
};

export type Movement = {
  id?: string;
  product: string;
  type: "Purchase" | "Sale" | "Adjustment" | "Damage" | "Return";
  quantity: number;
  note: string;
  time: string;
};

export type StoreSettings = {
  id?: string;
  storeName: string;
  receiptFooter: string;
  khqrMerchant?: string | null;
  khqrBankName?: string | null;
  khqrAccountName?: string | null;
  receiptWidthMm: number;
  taxEnabled: boolean;
  taxRatePercent: number;
  exchangeRate: number;
};

export type ReportSummary = {
  dailySales: number;
  paymentSplit: string;
  recentSales: OfflineSale[];
  ownerDashboard: {
    todaySales: number;
    todayProfit: number;
    refundTotal: number;
    damagedCost: number;
    lowStockCount: number;
    expiringSoonCount: number;
    openShiftCount: number;
    stockCostValue: number;
    stockRetailValue: number;
    potentialProfit: number;
    todayExpenses: number;
    netProfit: number;
    taxableSales: number;
    taxCollected: number;
    taxRefunded: number;
    drawerPaidIn: number;
    drawerPaidOut: number;
    drawerCashDrop: number;
    customerBalanceTotal: number;
    customerAvailableCredit: number;
    customerOverLimitCount: number;
  };
  creditReport: {
    customer: string;
    phone: string;
    balanceUsd: number;
    creditLimitUsd: number;
    availableUsd: number;
    status: string;
  }[];
  taxReport: {
    receiptNo: string;
    cashier: string;
    customer: string;
    taxableUsd: number;
    taxUsd: number;
    totalUsd: number;
    createdAt: string;
  }[];
  expenses: ExpenseSummary[];
  customerPayments: CustomerPaymentSummary[];
  drawerMovements: CashDrawerMovementSummary[];
  paymentTotals: {
    method: string;
    amountUsd: number;
    transactions: number;
    sharePercent: number;
  }[];
  productSales: {
    product: string;
    quantity: number;
    revenueUsd: number;
    profitUsd: number;
  }[];
  categorySales: {
    category: string;
    quantity: number;
    revenueUsd: number;
    profitUsd: number;
  }[];
  hourlySales: {
    hour: string;
    receipts: number;
    salesUsd: number;
    averageReceiptUsd: number;
  }[];
  productMargins: {
    product: string;
    category: string;
    priceUsd: number;
    costUsd: number;
    marginUsd: number;
    marginPercent: number;
    stock: number;
    status: string;
  }[];
  cashierPerformance: {
    cashier: string;
    salesUsd: number;
    refundsUsd: number;
    transactions: number;
    shiftVarianceUsd: number;
  }[];
  inventoryValue: {
    product: string;
    stock: number;
    costValueUsd: number;
    retailValueUsd: number;
    potentialProfitUsd: number;
  }[];
};

export type PurchaseOrderSummary = {
  id: string;
  poNumber: string;
  supplier: string;
  status: string;
  itemCount: number;
  totalUsd: number;
  createdAt: string;
};

export type StockCountSummary = {
  id: string;
  countNo: string;
  status: string;
  varianceQty: number;
  itemCount: number;
  createdAt: string;
};

export type ExpiryAlert = {
  id: string;
  product: string;
  quantity: number;
  expiryDate: string;
};

export type AuditLogSummary = {
  id: string;
  actor: string;
  action: string;
  entity: string;
  details: string;
  createdAt: string;
};

export type ShiftSummary = {
  id: string;
  shiftNo: string;
  cashier: string;
  status: string;
  openingCashUsd: number;
  expectedCashUsd: number;
  actualCashUsd?: number | null;
  varianceUsd?: number | null;
  openedAt: string;
  closedAt?: string | null;
};

export type Module = {
  label: string;
  description: string;
  icon: LucideIcon;
};

export const exchangeRate = 4100;

export const storeSettings: StoreSettings = {
  storeName: "Wint Mart",
  receiptFooter: "Thank you for shopping at Wint Mart",
  khqrMerchant: "",
  khqrBankName: "ABA / KHQR manual",
  khqrAccountName: "Wint Mart",
  receiptWidthMm: 80,
  taxEnabled: false,
  taxRatePercent: 0,
  exchangeRate,
};

export const products: Product[] = [
  {
    id: "p-rice",
    sku: "WM-RICE-01",
    barcode: "8850001000012",
    name: "Jasmine Rice 5kg",
    category: "Grocery",
    supplier: "Phnom Penh Wholesale",
    costUsd: 5.2,
    priceUsd: 7.5,
    stock: 42,
    lowStockAt: 8,
  },
  {
    id: "p-water",
    sku: "WM-WATER-01",
    barcode: "8850001000029",
    name: "Mineral Water 1.5L",
    category: "Drinks",
    supplier: "Phnom Penh Wholesale",
    costUsd: 0.28,
    priceUsd: 0.5,
    stock: 180,
    lowStockAt: 24,
  },
  {
    id: "p-noodle",
    sku: "WM-NOODLE-01",
    barcode: "8850001000036",
    name: "Instant Noodles",
    category: "Grocery",
    supplier: "Kampong Speu Supply",
    costUsd: 0.18,
    priceUsd: 0.35,
    stock: 15,
    lowStockAt: 20,
  },
  {
    id: "p-coffee",
    sku: "WM-COFFEE-01",
    barcode: "8850001000043",
    name: "Iced Coffee Can",
    category: "Drinks",
    supplier: "Mekong Beverage",
    costUsd: 0.55,
    priceUsd: 0.9,
    stock: 64,
    lowStockAt: 12,
  },
  {
    id: "p-soap",
    sku: "WM-SOAP-01",
    barcode: "8850001000050",
    name: "Laundry Soap 900g",
    category: "Household",
    supplier: "Kampong Speu Supply",
    costUsd: 1.6,
    priceUsd: 2.4,
    stock: 23,
    lowStockAt: 10,
  },
];

export const employees: Employee[] = [
  { name: "Dara Owner", role: "Owner/Admin", pin: "9001", status: "Active", shiftSales: 0 },
  { name: "Sokha Cashier", role: "Cashier", pin: "1234", status: "Active", shiftSales: 186.75 },
  { name: "Malis Manager", role: "Manager", pin: "5678", status: "Active", shiftSales: 94.2 },
  { name: "Vicheka Stock", role: "Inventory Staff", pin: "2468", status: "Limited", shiftSales: 0 },
];

export const suppliers: Supplier[] = [
  { name: "Phnom Penh Wholesale", phone: "+855 12 345 678", email: "", address: "Phnom Penh", products: 2, status: "Active" },
  { name: "Kampong Speu Supply", phone: "+855 77 110 220", email: "", address: "Kampong Speu", products: 2, status: "Active" },
  { name: "Mekong Beverage", phone: "+855 96 333 4444", email: "", address: "Chroy Changvar", products: 1, status: "Active" },
];

export const movements: Movement[] = [
  { product: "Jasmine Rice 5kg", type: "Purchase", quantity: 24, note: "Supplier delivery", time: "08:10" },
  { product: "Instant Noodles", type: "Sale", quantity: -5, note: "Receipt WM-1042", time: "09:36" },
  { product: "Mineral Water 1.5L", type: "Sale", quantity: -12, note: "Receipt WM-1043", time: "10:12" },
  { product: "Laundry Soap 900g", type: "Adjustment", quantity: 2, note: "Stock count correction", time: "10:45" },
];

export const modules: Module[] = [
  { label: "POS Checkout", description: "Barcode cart, discounts, cash, QR, receipt print", icon: BadgeDollarSign },
  { label: "Products", description: "SKU, barcode, cost, price, category and supplier", icon: PackageSearch },
  { label: "Inventory", description: "Stock on hand, movements and low-stock alerts", icon: Boxes },
  { label: "Employees", description: "Roles, PINs, shift totals and permission boundaries", icon: Users },
  { label: "Payments", description: "Cash USD/KHR, QR manual and provider-ready adapters", icon: QrCode },
  { label: "Reports", description: "Daily sales, cashier totals and payment breakdowns", icon: ChartNoAxesCombined },
  { label: "Suppliers", description: "Vendor contacts and product sourcing", icon: ClipboardList },
  { label: "Security", description: "Owner, manager, cashier and inventory staff access", icon: ShieldCheck },
  { label: "Settings", description: "Exchange rate, KHQR merchant and receipt width", icon: Settings },
  { label: "Card Placeholder", description: "Reserved payment method for future terminals", icon: CreditCard },
];

export function currency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

export function khr(value: number) {
  return new Intl.NumberFormat("km-KH").format(Math.round(value));
}
