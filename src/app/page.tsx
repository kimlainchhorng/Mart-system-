"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeDollarSign,
  Barcode,
  Boxes,
  ClipboardList,
  History,
  LogOut,
  Minus,
  Pause,
  PackagePlus,
  Play,
  Plus,
  Printer,
  QrCode,
  RefreshCcw,
  Search,
  Settings,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  type CartLine,
  type Customer,
  type Employee,
  type AuditLogSummary,
  type Movement,
  type OfflineSale,
  type PaymentMethod,
  type Product,
  type PurchaseOrderSummary,
  type ReportSummary,
  type StoreSettings,
  type StockCountSummary,
  type ShiftSummary,
  type Supplier,
  type ExpiryAlert,
  currency,
  employees as fallbackEmployees,
  khr,
  modules,
  movements as fallbackMovements,
  products as fallbackProducts,
  storeSettings as fallbackSettings,
  suppliers as fallbackSuppliers,
} from "@/lib/mart-data";
import { clearOfflineSales, listOfflineSales, saveOfflineSale } from "@/lib/offline-sales";

type Tab = "pos" | "inventory" | "people" | "reports" | "settings";
type HeldCart = {
  id: string;
  label: string;
  items: CartLine[];
  discountUsd: number;
  createdAt: string;
};

const tabs: { id: Tab; label: string; icon: typeof BadgeDollarSign }[] = [
  { id: "pos", label: "POS", icon: BadgeDollarSign },
  { id: "inventory", label: "Inventory", icon: Boxes },
  { id: "people", label: "People", icon: Users },
  { id: "reports", label: "Reports", icon: ClipboardList },
  { id: "settings", label: "Settings", icon: Settings },
];

const paymentMethods: PaymentMethod[] = [
  "Cash USD",
  "Cash KHR",
  "Split Cash",
  "QR Manual",
  "Customer Credit",
  "Card/Other",
];
const sessionKey = "wint-mart-active-employee";

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("pos");
  const [products, setProducts] = useState<Product[]>(fallbackProducts);
  const [employees, setEmployees] = useState<Employee[]>(fallbackEmployees);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>(fallbackSuppliers);
  const [movements, setMovements] = useState<Movement[]>(fallbackMovements);
  const [settings, setSettings] = useState<StoreSettings>(fallbackSettings);
  const [reports, setReports] = useState<ReportSummary>({
    dailySales: 0,
    paymentSplit: "No database sales",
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
  });
  const [dbStatus, setDbStatus] = useState<"loading" | "connected" | "fallback">("loading");
  const [dbMessage, setDbMessage] = useState("Connecting to local PostgreSQL...");
  const [currentEmployee, setCurrentEmployee] = useState<Employee | null>(null);
  const [loginEmployeeId, setLoginEmployeeId] = useState(fallbackEmployees[1].id ?? fallbackEmployees[1].name);
  const [pinCode, setPinCode] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [barcode, setBarcode] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [discountUsd, setDiscountUsd] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("QR Manual");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [cashReceived, setCashReceived] = useState(10);
  const [cashKhrReceived, setCashKhrReceived] = useState(0);
  const [offlineSales, setOfflineSales] = useState<OfflineSale[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [forceOffline, setForceOffline] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<OfflineSale | null>(null);
  const [printMode, setPrintMode] = useState<"receipt" | "labels" | null>(null);
  const [labelProductId, setLabelProductId] = useState("");
  const [labelQuantity, setLabelQuantity] = useState(12);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [returnReceiptNo, setReturnReceiptNo] = useState("");
  const [returnMessage, setReturnMessage] = useState("");
  const [salesSearch, setSalesSearch] = useState("");
  const [salesHistory, setSalesHistory] = useState<OfflineSale[]>([]);
  const [salesHistoryMessage, setSalesHistoryMessage] = useState("");
  const [drawerActualUsd, setDrawerActualUsd] = useState(0);
  const [productForm, setProductForm] = useState({
    sku: "",
    barcode: "",
    name: "",
    category: "Grocery",
    supplier: "Phnom Penh Wholesale",
    costUsd: 0,
    priceUsd: 0,
    stock: 0,
    lowStockAt: 5,
  });
  const [editingProductId, setEditingProductId] = useState("");
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderSummary[]>([]);
  const [stockCounts, setStockCounts] = useState<StockCountSummary[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<ExpiryAlert[]>([]);
  const [purchaseForm, setPurchaseForm] = useState({
    supplierId: "",
    productId: "",
    quantity: 1,
    unitCostUsd: 0,
    expiryDate: "",
    note: "",
  });
  const [stockCountForm, setStockCountForm] = useState({
    productId: "",
    countedQty: 0,
    note: "",
  });
  const [damageForm, setDamageForm] = useState({
    productId: "",
    quantity: 1,
    reason: "DAMAGE",
    note: "",
  });
  const [inventoryMessage, setInventoryMessage] = useState("");
  const [auditLogs, setAuditLogs] = useState<AuditLogSummary[]>([]);
  const [shifts, setShifts] = useState<ShiftSummary[]>([]);
  const [staffForm, setStaffForm] = useState({
    name: "",
    email: "",
    role: "CASHIER",
    pinCode: "",
    active: true,
  });
  const [staffMessage, setStaffMessage] = useState("");
  const [customerForm, setCustomerForm] = useState({
    name: "",
    phone: "",
    email: "",
    points: 0,
    creditLimitUsd: 0,
  });
  const [editingCustomerId, setEditingCustomerId] = useState("");
  const [customerMessage, setCustomerMessage] = useState("");
  const [supplierForm, setSupplierForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
  });
  const [editingSupplierId, setEditingSupplierId] = useState("");
  const [supplierMessage, setSupplierMessage] = useState("");
  const [expenseForm, setExpenseForm] = useState({
    category: "Supplies",
    vendor: "",
    amountUsd: 0,
    paymentType: "CASH_USD",
    note: "",
  });
  const [expenseMessage, setExpenseMessage] = useState("");
  const [openingCashUsd, setOpeningCashUsd] = useState(0);
  const [actualCashUsd, setActualCashUsd] = useState(0);
  const [shiftMessage, setShiftMessage] = useState("");
  const [drawerMovementForm, setDrawerMovementForm] = useState({
    type: "PAID_OUT",
    amountUsd: 0,
    note: "",
  });
  const [drawerMovementMessage, setDrawerMovementMessage] = useState("");
  const [settingsForm, setSettingsForm] = useState(fallbackSettings);
  const searchRef = useRef<HTMLInputElement>(null);

  const cashierCanSeeCosts = hasAnyRole(currentEmployee, [
    "Owner/Admin",
    "Manager",
    "Inventory Staff",
  ]);
  const canCheckout = hasAnyRole(currentEmployee, ["Owner/Admin", "Manager", "Cashier"]);
  const canManageInventory = hasAnyRole(currentEmployee, [
    "Owner/Admin",
    "Manager",
    "Inventory Staff",
  ]);
  const canViewReports = hasAnyRole(currentEmployee, ["Owner/Admin", "Manager"]);
  const canEditSettings = hasAnyRole(currentEmployee, ["Owner/Admin", "Manager"]);
  const subtotalUsd = useMemo(
    () => cart.reduce((sum, line) => sum + line.priceUsd * line.quantity, 0),
    [cart],
  );
  const taxableUsd = Math.max(subtotalUsd - discountUsd, 0);
  const taxUsd = settings.taxEnabled ? taxableUsd * (settings.taxRatePercent / 100) : 0;
  const totalUsd = taxableUsd + taxUsd;
  const totalKhr = totalUsd * settings.exchangeRate;
  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId);
  const creditAvailableUsd = selectedCustomer
    ? Math.max(selectedCustomer.creditLimitUsd - selectedCustomer.balanceUsd, 0)
    : 0;
  const creditWillFit = Boolean(selectedCustomer && totalUsd <= creditAvailableUsd);
  const paidUsd =
    paymentMethod === "Cash KHR"
      ? cashKhrReceived / settings.exchangeRate
      : paymentMethod === "Split Cash"
        ? cashReceived + cashKhrReceived / settings.exchangeRate
        : paymentMethod === "QR Manual" ||
            paymentMethod === "Card/Other" ||
            paymentMethod === "Customer Credit"
          ? totalUsd
          : cashReceived;
  const changeUsd = Math.max(paidUsd - totalUsd, 0);
  const canConfirmPayment =
    Boolean(cart.length && canCheckout) &&
    (paymentMethod === "Customer Credit"
      ? creditWillFit
      : paymentMethod === "QR Manual" || paymentMethod === "Card/Other" || paidUsd >= totalUsd);
  const lowStockProducts = products.filter((product) => product.stock <= product.lowStockAt);
  const selectedLabelProduct =
    products.find((product) => product.id === labelProductId) ?? products[0] ?? null;
  const reorderPlan = lowStockProducts.map((product) => {
    const suggestedQty = Math.max(product.lowStockAt * 2 - product.stock, 1);
    return {
      product: product.name,
      sku: product.sku,
      supplier: product.supplier,
      stock: product.stock,
      lowStockAt: product.lowStockAt,
      suggestedQty,
      estimatedCostUsd: suggestedQty * product.costUsd,
    };
  });
  const displayedSales = salesHistory.length || salesSearch ? salesHistory : reports.recentSales;
  const dailySales = reports.dailySales + offlineSales.reduce((sum, sale) => sum + sale.totalUsd, 0);
  const grossMargin = cart.reduce(
    (sum, line) => sum + (line.priceUsd - line.costUsd) * line.quantity,
    0,
  );
  const expectedDrawerUsd = reports.recentSales
    .filter((sale) => ["Cash USD", "Cash KHR", "Split Cash"].includes(sale.paymentMethod))
    .reduce((sum, sale) => sum + sale.totalUsd, 0);
  const drawerNetMovementUsd =
    reports.ownerDashboard.drawerPaidIn -
    reports.ownerDashboard.drawerPaidOut -
    reports.ownerDashboard.drawerCashDrop;
  const drawerExpectedWithMovementsUsd = expectedDrawerUsd + drawerNetMovementUsd;
  const drawerVarianceUsd = drawerActualUsd - drawerExpectedWithMovementsUsd;

  useEffect(() => {
    const refresh = async () => {
      await Promise.all([loadDatabaseState(), refreshOfflineSales()]);
      const savedEmployee = window.localStorage.getItem(sessionKey);
      if (savedEmployee) {
        setCurrentEmployee(JSON.parse(savedEmployee) as Employee);
      }
    };
    refresh();
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.setTimeout(updateOnlineStatus, 0);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  const effectiveOnline = isOnline && !forceOffline;

  async function refreshOfflineSales() {
    setOfflineSales(await listOfflineSales());
  }

  async function loadDatabaseState() {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 1500);
    try {
      const response = await fetch("/api/bootstrap", {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "Database is not ready.");
      }
      setProducts(data.products);
      setEmployees(data.employees);
      setCustomers(data.customers ?? []);
      setSuppliers(data.suppliers);
      setMovements(data.movements);
      setSettings(data.settings);
      setSettingsForm(data.settings);
      setReports(data.reports);
      setSalesHistory(data.reports?.recentSales ?? []);
      setPurchaseOrders(data.inventoryPro?.purchaseOrders ?? []);
      setStockCounts(data.inventoryPro?.stockCounts ?? []);
      setExpiryAlerts(data.inventoryPro?.expiryAlerts ?? []);
      setAuditLogs(data.security?.auditLogs ?? []);
      setShifts(data.security?.shifts ?? []);
      const firstProductId = data.products[0]?.id ?? "";
      const firstSupplierId = data.suppliers[0]?.id ?? "";
      setPurchaseForm((form) => ({
        ...form,
        productId: form.productId || firstProductId,
        supplierId: form.supplierId || firstSupplierId,
        unitCostUsd: form.unitCostUsd || data.products[0]?.costUsd || 0,
      }));
      setStockCountForm((form) => ({
        ...form,
        productId: form.productId || firstProductId,
        countedQty: form.countedQty || data.products[0]?.stock || 0,
      }));
      setDamageForm((form) => ({ ...form, productId: form.productId || firstProductId }));
      setLabelProductId((value) => value || firstProductId);
      setLoginEmployeeId(data.employees.find((employee: Employee) => employee.role === "Cashier")?.id ?? data.employees[0]?.id ?? "");
      setDbStatus("connected");
      setDbMessage("Database connected. Products, sales, stock, customers, staff, and settings are live.");
    } catch (error) {
      setDbStatus("fallback");
      setDbMessage(
        error instanceof Error && error.name !== "AbortError"
          ? error.message
          : "PostgreSQL is not reachable. Demo PIN login is available, but real data is not saved.",
      );
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  function addProduct(product: Product) {
    setCart((current) => {
      const existing = current.find((line) => line.id === product.id);
      if (existing) {
        return current.map((line) =>
          line.id === product.id ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...current, { ...product, quantity: 1 }];
    });
  }

  function handleBarcodeSubmit() {
    const value = barcode.trim();
    if (!value) return;
    const product = products.find(
      (item) =>
        item.barcode === value ||
        item.sku.toLowerCase() === value.toLowerCase() ||
        item.name.toLowerCase().includes(value.toLowerCase()),
    );
    if (product) addProduct(product);
    setBarcode("");
    searchRef.current?.focus();
  }

  function updateQuantity(productId: string, change: number) {
    setCart((current) =>
      current
        .map((line) =>
          line.id === productId
            ? { ...line, quantity: Math.max(line.quantity + change, 0) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }

  async function completeSale() {
    if (!cart.length) return;
    if (!currentEmployee || !canCheckout) {
      setDbMessage("Employee login with POS permission is required before checkout.");
      return;
    }
    const receipt: OfflineSale = {
      id: crypto.randomUUID(),
      receiptNo: `WM-${Date.now().toString().slice(-6)}`,
      cashierId: currentEmployee.id,
      cashier: currentEmployee.name,
      customerId: selectedCustomer?.id,
      customer: selectedCustomer?.name,
      items: cart,
      subtotalUsd,
      discountUsd,
      taxUsd,
      totalUsd,
      totalKhr,
      paymentMethod,
      createdAt: new Date().toISOString(),
    };
    if (effectiveOnline && dbStatus === "connected") {
      const saved = await pushSaleToDatabase(receipt);
      if (saved) {
        setLastReceipt(saved);
        setCart([]);
        setDiscountUsd(0);
        setCashReceived(0);
        setCashKhrReceived(0);
        setSelectedCustomerId("");
        await loadDatabaseState();
        return;
      }
    }
    await queueSale(receipt);
  }

  async function syncOfflineSales() {
    if (!effectiveOnline || dbStatus !== "connected" || !currentEmployee || !canCheckout) return;
    const syncedIds: string[] = [];
    for (const sale of offlineSales) {
      const synced = await pushSaleToDatabase(sale);
      if (synced) syncedIds.push(sale.id);
    }
    if (syncedIds.length === offlineSales.length) {
      await clearOfflineSales();
      setOfflineSales([]);
      await loadDatabaseState();
    }
  }

  async function pushSaleToDatabase(sale: OfflineSale) {
    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-employee-id": currentEmployee?.id ?? "",
        },
        body: JSON.stringify({ sale, customerId: sale.customerId }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Sale sync failed.");
      return data.sale as OfflineSale;
    } catch (error) {
      setDbMessage(error instanceof Error ? error.message : "Sale sync failed.");
      return null;
    }
  }

  async function queueSale(receipt: OfflineSale) {
    await saveOfflineSale(receipt);
    await refreshOfflineSales();
    setLastReceipt(receipt);
    setCart([]);
    setDiscountUsd(0);
    setCashReceived(0);
    setCashKhrReceived(0);
    setSelectedCustomerId("");
  }

  function holdCurrentCart() {
    if (!cart.length) return;
    const nextCart: HeldCart = {
      id: crypto.randomUUID(),
      label: `Hold ${heldCarts.length + 1}`,
      items: cart,
      discountUsd,
      createdAt: new Date().toISOString(),
    };
    setHeldCarts((current) => [nextCart, ...current]);
    setCart([]);
    setDiscountUsd(0);
  }

  function restoreHeldCart(heldCart: HeldCart) {
    if (cart.length) holdCurrentCart();
    setCart(heldCart.items);
    setDiscountUsd(heldCart.discountUsd);
    setHeldCarts((current) => current.filter((item) => item.id !== heldCart.id));
  }

  async function processReturn() {
    await processReturnForReceipt(returnReceiptNo);
  }

  async function processReturnForReceipt(receiptNoValue: string) {
    if (!currentEmployee || !canCheckout || dbStatus !== "connected") {
      setReturnMessage("Login and database connection are required for returns.");
      return;
    }
    const receiptNo = receiptNoValue.trim();
    if (!receiptNo) {
      setReturnMessage("Enter the original receipt number.");
      return;
    }

    const response = await fetch("/api/returns", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({ receiptNo }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setReturnMessage(data.error ?? "Could not process return.");
      return;
    }
    setLastReceipt(data.sale);
    setReturnReceiptNo("");
    setReturnMessage(`Returned ${receiptNo} as ${data.sale.receiptNo}.`);
    await loadDatabaseState();
  }

  async function loadSalesHistory() {
    if (dbStatus !== "connected" || !currentEmployee || !canCheckout) return;
    const params = new URLSearchParams({
      limit: "24",
      ...(salesSearch.trim() ? { q: salesSearch.trim() } : {}),
    });
    const response = await fetch(`/api/sales?${params.toString()}`, {
      headers: { "x-employee-id": currentEmployee.id ?? "" },
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setSalesHistoryMessage(data.error ?? "Could not load sales history.");
      return;
    }
    setSalesHistory(data.sales ?? []);
    setSalesHistoryMessage(data.sales?.length ? `${data.sales.length} receipts found.` : "No receipts found.");
  }

  function previewReceipt(sale: OfflineSale) {
    setLastReceipt(sale);
    setSalesHistoryMessage(`${sale.receiptNo} ready for print preview.`);
  }

  function printReceipt(receipt?: OfflineSale) {
    if (receipt) setLastReceipt(receipt);
    if (!receipt && !lastReceipt) return;
    setPrintMode("receipt");
    window.setTimeout(() => window.print(), 50);
  }

  async function saveEmployee() {
    if (!currentEmployee || !hasAnyRole(currentEmployee, ["Owner/Admin"])) return;
    const response = await fetch("/api/employees", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(staffForm),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setStaffMessage(data.error ?? "Could not save employee.");
      return;
    }
    setStaffForm({ name: "", email: "", role: "CASHIER", pinCode: "", active: true });
    setStaffMessage(`${data.employee.name} created.`);
    await loadDatabaseState();
  }

  async function saveCustomer() {
    if (!currentEmployee || !customerForm.name || !customerForm.phone) return;
    if (editingCustomerId && !canViewReports) {
      setCustomerMessage("Customer edits require Manager or Owner/Admin.");
      return;
    }
    if (!editingCustomerId && !canCheckout) return;
    const response = await fetch("/api/customers", {
      method: editingCustomerId ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({
        id: editingCustomerId || undefined,
        ...customerForm,
        active: true,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setCustomerMessage(data.error ?? "Could not save customer.");
      return;
    }
    resetCustomerForm();
    setSelectedCustomerId(data.customer.id ?? "");
    setCustomerMessage(`${data.customer.name} saved and selected for POS.`);
    await loadDatabaseState();
  }

  async function updateCustomerStatus(customer: Customer, active: boolean) {
    if (!currentEmployee || !canViewReports || !customer.id) return;
    const response = await fetch("/api/customers", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        points: customer.points,
        creditLimitUsd: customer.creditLimitUsd,
        active,
      }),
    });
    const data = await response.json();
    setCustomerMessage(data.ok ? `${customer.name} updated.` : data.error ?? "Could not update customer.");
    await loadDatabaseState();
  }

  function startEditCustomer(customer: Customer) {
    setEditingCustomerId(customer.id ?? "");
    setCustomerForm({
      name: customer.name,
      phone: customer.phone,
      email: customer.email ?? "",
      points: customer.points,
      creditLimitUsd: customer.creditLimitUsd,
    });
  }

  function resetCustomerForm() {
    setEditingCustomerId("");
    setCustomerForm({ name: "", phone: "", email: "", points: 0, creditLimitUsd: 0 });
  }

  async function collectCustomerPayment(customer: Customer) {
    if (!currentEmployee || !canCheckout || !customer.id) return;
    const amountText = window.prompt(
      `Payment from ${customer.name}. Current balance ${currency(customer.balanceUsd)}`,
      customer.balanceUsd.toFixed(2),
    );
    if (!amountText) return;
    const amountUsd = Number(amountText);
    if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
      setCustomerMessage("Enter a valid positive payment amount.");
      return;
    }
    const response = await fetch("/api/customer-payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({ customerId: customer.id, amountUsd }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setCustomerMessage(data.error ?? "Could not record customer payment.");
      return;
    }
    setCustomerMessage(`${customer.name} payment recorded.`);
    await loadDatabaseState();
  }

  async function updateEmployee(employee: Employee, active: boolean) {
    if (!currentEmployee || !hasAnyRole(currentEmployee, ["Owner/Admin"]) || !employee.id) return;
    const roleMap: Record<Employee["role"], string> = {
      "Owner/Admin": "OWNER",
      Manager: "MANAGER",
      Cashier: "CASHIER",
      "Inventory Staff": "INVENTORY",
    };
    const response = await fetch("/api/employees", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({
        id: employee.id,
        name: employee.name,
        role: roleMap[employee.role],
        active,
      }),
    });
    const data = await response.json();
    setStaffMessage(data.ok ? `${employee.name} updated.` : data.error ?? "Could not update employee.");
    await loadDatabaseState();
  }

  async function saveSupplier() {
    if (!currentEmployee || !canManageInventory || !supplierForm.name) return;
    const response = await fetch("/api/suppliers", {
      method: editingSupplierId ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({
        id: editingSupplierId || undefined,
        ...supplierForm,
        active: true,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setSupplierMessage(data.error ?? "Could not save supplier.");
      return;
    }
    resetSupplierForm();
    setSupplierMessage(`${data.supplier.name} saved.`);
    await loadDatabaseState();
  }

  async function updateSupplierStatus(supplier: Supplier, active: boolean) {
    if (!currentEmployee || !canManageInventory || !supplier.id) return;
    const response = await fetch("/api/suppliers", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({
        id: supplier.id,
        name: supplier.name,
        phone: supplier.phone,
        email: supplier.email,
        address: supplier.address,
        active,
      }),
    });
    const data = await response.json();
    setSupplierMessage(data.ok ? `${supplier.name} updated.` : data.error ?? "Could not update supplier.");
    await loadDatabaseState();
  }

  function startEditSupplier(supplier: Supplier) {
    setEditingSupplierId(supplier.id ?? "");
    setSupplierForm({
      name: supplier.name,
      phone: supplier.phone,
      email: supplier.email ?? "",
      address: supplier.address,
    });
  }

  function resetSupplierForm() {
    setEditingSupplierId("");
    setSupplierForm({ name: "", phone: "", email: "", address: "" });
  }

  async function updateShift(action: "OPEN" | "CLOSE") {
    if (!currentEmployee || !canCheckout) return;
    const response = await fetch("/api/shifts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({
        action,
        openingCashUsd,
        actualCashUsd,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setShiftMessage(data.error ?? "Could not update shift.");
      return;
    }
    setShiftMessage(`${data.shift.shiftNo} ${data.shift.status.toLowerCase()}.`);
    await loadDatabaseState();
  }

  async function saveDrawerMovement() {
    if (!currentEmployee || !canCheckout || drawerMovementForm.amountUsd <= 0) return;
    const response = await fetch("/api/drawer-movements", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(drawerMovementForm),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setDrawerMovementMessage(data.error ?? "Could not save drawer movement.");
      return;
    }
    setDrawerMovementForm({ type: "PAID_OUT", amountUsd: 0, note: "" });
    setDrawerMovementMessage(`${data.movement.type} saved.`);
    await loadDatabaseState();
  }

  async function saveProduct() {
    if (
      !productForm.sku ||
      !productForm.barcode ||
      !productForm.name ||
      dbStatus !== "connected" ||
      !currentEmployee ||
      !canManageInventory
    ) {
      return;
    }
    const editingProduct = products.find((product) => product.id === editingProductId);
    const method = editingProduct ? "PATCH" : "POST";
    const payload = editingProduct
      ? {
          id: editingProduct.id,
          sku: productForm.sku,
          barcode: productForm.barcode,
          name: productForm.name,
          category: productForm.category,
          supplier: productForm.supplier,
          costUsd: productForm.costUsd,
          priceUsd: productForm.priceUsd,
          lowStockAt: productForm.lowStockAt,
          stockAdjustment: productForm.stock - editingProduct.stock,
        }
      : productForm;
    const response = await fetch("/api/products", {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(payload),
    });
    if (response.ok) {
      resetProductForm();
      setInventoryMessage(editingProduct ? "Product updated." : "Product saved.");
      await loadDatabaseState();
    }
  }

  function startEditProduct(product: Product) {
    setEditingProductId(product.id);
    setProductForm({
      sku: product.sku,
      barcode: product.barcode,
      name: product.name,
      category: product.category,
      supplier: product.supplier,
      costUsd: product.costUsd,
      priceUsd: product.priceUsd,
      stock: product.stock,
      lowStockAt: product.lowStockAt,
    });
  }

  function resetProductForm() {
    setEditingProductId("");
    setProductForm({
      sku: "",
      barcode: "",
      name: "",
      category: "Grocery",
      supplier: "Phnom Penh Wholesale",
      costUsd: 0,
      priceUsd: 0,
      stock: 0,
      lowStockAt: 5,
    });
  }

  async function adjustStock(product: Product, amount: number) {
    if (dbStatus !== "connected" || !currentEmployee || !canManageInventory) return;
    const response = await fetch("/api/products", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify({ id: product.id, stockAdjustment: amount }),
    });
    if (response.ok) await loadDatabaseState();
  }

  async function receivePurchaseOrder() {
    if (dbStatus !== "connected" || !currentEmployee || !canManageInventory) return;
    const response = await fetch("/api/purchase-orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(purchaseForm),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setInventoryMessage(data.error ?? "Could not receive stock.");
      return;
    }
    setInventoryMessage(`Received ${data.purchaseOrder.poNumber}. Stock increased.`);
    setPurchaseForm((form) => ({ ...form, quantity: 1, expiryDate: "", note: "" }));
    await loadDatabaseState();
  }

  function prepareReorder(product: Product) {
    const supplier = suppliers.find((item) => item.name === product.supplier) ?? suppliers[0];
    const suggestedQty = Math.max(product.lowStockAt * 2 - product.stock, 1);
    setPurchaseForm((form) => ({
      ...form,
      supplierId: supplier?.id ?? form.supplierId,
      productId: product.id,
      quantity: suggestedQty,
      unitCostUsd: product.costUsd,
      note: `Reorder from low-stock planner for ${product.name}`,
    }));
    setInventoryMessage(`${product.name} added to receive stock form.`);
  }

  function printBarcodeLabels() {
    if (!selectedLabelProduct) return;
    setPrintMode("labels");
    window.setTimeout(() => window.print(), 50);
  }

  async function postStockCount() {
    if (dbStatus !== "connected" || !currentEmployee || !canManageInventory) return;
    const response = await fetch("/api/stock-counts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(stockCountForm),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setInventoryMessage(data.error ?? "Could not post stock count.");
      return;
    }
    setInventoryMessage(`Posted ${data.stockCount.countNo}. Variance ${data.stockCount.varianceQty}.`);
    await loadDatabaseState();
  }

  async function recordDamage() {
    if (dbStatus !== "connected" || !currentEmployee || !canManageInventory) return;
    const response = await fetch("/api/damages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(damageForm),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setInventoryMessage(data.error ?? "Could not record damaged goods.");
      return;
    }
    setInventoryMessage("Damaged/expired goods recorded. Stock decreased.");
    setDamageForm((form) => ({ ...form, quantity: 1, note: "" }));
    await loadDatabaseState();
  }

  async function saveSettings() {
    if (dbStatus !== "connected" || !currentEmployee || !canEditSettings) return;
    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(settingsForm),
    });
    const data = await response.json();
    if (response.ok && data.ok) {
      setSettings(data.settings);
      setSettingsForm(data.settings);
    }
  }

  async function saveExpense() {
    if (dbStatus !== "connected" || !currentEmployee || !canViewReports) return;
    const response = await fetch("/api/expenses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-employee-id": currentEmployee.id ?? "",
      },
      body: JSON.stringify(expenseForm),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setExpenseMessage(data.error ?? "Could not save expense.");
      return;
    }
    setExpenseForm({
      category: "Supplies",
      vendor: "",
      amountUsd: 0,
      paymentType: "CASH_USD",
      note: "",
    });
    setExpenseMessage(`${data.expense.category} expense saved.`);
    await loadDatabaseState();
  }

  async function loginWithPin() {
    const selectedEmployee = employees.find(
      (employee) => (employee.id ?? employee.name) === loginEmployeeId,
    );
    if (!selectedEmployee || !pinCode) {
      setDbMessage("Choose an employee and enter a PIN.");
      return;
    }

    if (dbStatus === "connected") {
      const response = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: selectedEmployee.id, pinCode }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setDbMessage(data.error ?? "Invalid employee PIN.");
        return;
      }
      setCurrentEmployee(data.employee);
      window.localStorage.setItem(sessionKey, JSON.stringify(data.employee));
      setPinCode("");
      setDbMessage(`${data.employee.name} logged in as ${data.employee.role}.`);
      return;
    }

    if (selectedEmployee.pin === pinCode) {
      setCurrentEmployee(selectedEmployee);
      window.localStorage.setItem(sessionKey, JSON.stringify(selectedEmployee));
      setPinCode("");
      setDbMessage(`${selectedEmployee.name} logged in with demo PIN. Configure PostgreSQL for real saved data.`);
      return;
    }

    setDbMessage("Invalid employee PIN.");
  }

  function logout() {
    window.localStorage.removeItem(sessionKey);
    setCurrentEmployee(null);
    setDbMessage("Employee logged out. PIN login is required for protected actions.");
  }

  function tabAllowed(tab: Tab) {
    if (tab === "pos") return Boolean(currentEmployee);
    if (tab === "inventory" || tab === "people") return canManageInventory || hasAnyRole(currentEmployee, ["Owner/Admin", "Manager"]);
    if (tab === "reports") return canViewReports;
    if (tab === "settings") return canEditSettings;
    return false;
  }

  function goToQuickAction(tab: Tab, targetId?: string, focusSearch = false) {
    if (!tabAllowed(tab)) {
      setDbMessage("Login with the right employee role to use this shortcut.");
      return;
    }
    setActiveTab(tab);
    window.setTimeout(() => {
      if (focusSearch) {
        searchRef.current?.focus();
        return;
      }
      if (targetId) {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 80);
  }

  const filteredProducts = products.filter((product) => {
    const q = searchTerm.toLowerCase();
    return [product.name, product.barcode, product.sku, product.category].some((value) =>
      value.toLowerCase().includes(q),
    );
  });

  return (
    <main className="min-h-screen bg-[#f6f7f4] text-zinc-950">
      <section className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <p className="text-sm font-medium text-teal-700">One-store control system</p>
              <h1 className="mt-1 text-3xl font-semibold">Wint Mart</h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusPill online={effectiveOnline} />
              {currentEmployee ? (
                <div className="flex items-center gap-2 rounded border border-zinc-300 bg-white px-3 py-2 text-sm">
                  <div>
                    <p className="font-semibold">{currentEmployee.name}</p>
                    <p className="text-xs text-zinc-500">{currentEmployee.role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="inline-flex size-9 items-center justify-center rounded border border-zinc-300"
                    title="Logout"
                  >
                    <LogOut className="size-4" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded border border-zinc-300 bg-white p-2">
                  <select
                    value={loginEmployeeId}
                    onChange={(event) => setLoginEmployeeId(event.target.value)}
                    className="h-9 rounded border border-zinc-300 bg-white px-2 text-sm font-medium"
                  >
                    {employees.map((employee) => (
                      <option key={employee.id ?? employee.name} value={employee.id ?? employee.name}>
                        {employee.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={pinCode}
                    onChange={(event) => setPinCode(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") loginWithPin();
                    }}
                    placeholder="PIN"
                    type="password"
                    className="h-9 w-24 rounded border border-zinc-300 px-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={loginWithPin}
                    className="h-9 rounded bg-zinc-950 px-3 text-sm font-semibold text-white"
                  >
                    Login
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded border border-zinc-200 bg-white p-2 shadow-sm xl:flex-row xl:items-center xl:justify-between">
            <nav className="flex gap-2 overflow-x-auto">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={!tabAllowed(tab.id)}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex h-10 items-center gap-2 rounded border px-3 text-sm font-semibold transition ${
                      activeTab === tab.id
                        ? "border-zinc-950 bg-zinc-950 text-white"
                        : tabAllowed(tab.id)
                          ? "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                          : "cursor-not-allowed border-zinc-200 bg-zinc-100 text-zinc-400"
                    }`}
                  >
                    <Icon className="size-4" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 xl:min-w-[620px]">
              <QuickNavStat label="Today" value={currency(dailySales)} onClick={() => setActiveTab("reports")} />
              <QuickNavStat label="Products" value={`${products.length}`} onClick={() => setActiveTab("inventory")} />
              <QuickNavStat
                label="Low stock"
                value={`${lowStockProducts.length}`}
                tone={lowStockProducts.length ? "warning" : "normal"}
                onClick={() => setActiveTab("inventory")}
              />
              <QuickNavStat
                label="Queue"
                value={`${offlineSales.length}`}
                tone={offlineSales.length ? "warning" : "normal"}
                onClick={() => setActiveTab("settings")}
              />
              <QuickNavStat label="Staff" value={`${employees.length}`} onClick={() => setActiveTab("people")} />
            </div>
          </div>
          <div className="grid gap-2 rounded border border-zinc-200 bg-white p-2 shadow-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <QuickActionButton
              icon={BadgeDollarSign}
              label="New sale"
              onClick={() => goToQuickAction("pos", undefined, true)}
              disabled={!tabAllowed("pos")}
            />
            <QuickActionButton
              icon={PackagePlus}
              label="Receive stock"
              onClick={() => goToQuickAction("inventory", "receive-stock")}
              disabled={!canManageInventory}
            />
            <QuickActionButton
              icon={Boxes}
              label="Add product"
              onClick={() => goToQuickAction("inventory", "product-form")}
              disabled={!canManageInventory}
            />
            <QuickActionButton
              icon={BadgeDollarSign}
              label="Record expense"
              onClick={() => goToQuickAction("reports", "store-expenses")}
              disabled={!canViewReports}
            />
            <QuickActionButton
              icon={Users}
              label="Customer payment"
              onClick={() => goToQuickAction("reports", "customer-payments")}
              disabled={!canViewReports}
            />
            <QuickActionButton
              icon={History}
              label="Daily closing"
              onClick={() => goToQuickAction("reports", "daily-closing")}
              disabled={!canViewReports}
            />
          </div>
          <div
            className={`rounded border px-3 py-2 text-sm ${
              dbStatus === "connected"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : dbStatus === "loading"
                  ? "border-blue-200 bg-blue-50 text-blue-800"
                  : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            {dbMessage}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        {activeTab === "pos" && (
          <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
            <section className="space-y-5">
              {!currentEmployee && (
                <RestrictedNotice message="Employee PIN login is required before checkout." />
              )}
              <div className="grid gap-3 md:grid-cols-[1fr_0.7fr]">
                <label className="flex h-12 items-center gap-2 rounded border border-zinc-300 bg-white px-3">
                  <Barcode className="size-5 text-teal-700" />
                  <input
                    ref={searchRef}
                    value={barcode}
                    onChange={(event) => setBarcode(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") handleBarcodeSubmit();
                    }}
                    placeholder="Scan barcode or type SKU"
                    className="w-full bg-transparent text-base outline-none"
                  />
                </label>
                <label className="flex h-12 items-center gap-2 rounded border border-zinc-300 bg-white px-3">
                  <Search className="size-5 text-blue-700" />
                  <input
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Search products"
                    className="w-full bg-transparent text-base outline-none"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProduct(product)}
                    className="rounded border border-zinc-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-500 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{product.name}</p>
                        <p className="mt-1 text-xs text-zinc-500">{product.barcode}</p>
                      </div>
                      <span className="rounded bg-teal-50 px-2 py-1 text-sm font-semibold text-teal-700">
                        {currency(product.priceUsd)}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-sm">
                      <span className="text-zinc-600">{product.category}</span>
                      <span
                        className={
                          product.stock <= product.lowStockAt
                            ? "font-semibold text-rose-700"
                            : "text-zinc-600"
                        }
                      >
                        {product.stock} in stock
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <InfoPanel title="Shift">
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <NumberInput
                        label="Opening cash"
                        value={openingCashUsd}
                        onChange={setOpeningCashUsd}
                      />
                      <NumberInput
                        label="Actual close"
                        value={actualCashUsd}
                        onChange={setActualCashUsd}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateShift("OPEN")}
                        disabled={!canCheckout || dbStatus !== "connected"}
                        className="h-10 rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                      >
                        Open Shift
                      </button>
                      <button
                        type="button"
                        onClick={() => updateShift("CLOSE")}
                        disabled={!canCheckout || dbStatus !== "connected"}
                        className="h-10 rounded bg-zinc-950 font-semibold text-white disabled:bg-zinc-300"
                      >
                        Close Shift
                      </button>
                    </div>
                    {shiftMessage && <p className="text-sm text-zinc-600">{shiftMessage}</p>}
                  </div>
                </InfoPanel>

                <InfoPanel title="Cash Drawer">
                  <div className="space-y-3">
                    {drawerMovementMessage && (
                      <p className="text-sm font-medium text-zinc-600">{drawerMovementMessage}</p>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-sm">
                        <span className="font-medium text-zinc-600">Type</span>
                        <select
                          value={drawerMovementForm.type}
                          onChange={(event) =>
                            setDrawerMovementForm((form) => ({ ...form, type: event.target.value }))
                          }
                          className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                        >
                          <option value="PAID_IN">Paid In</option>
                          <option value="PAID_OUT">Paid Out</option>
                          <option value="CASH_DROP">Cash Drop</option>
                        </select>
                      </label>
                      <NumberInput
                        label="Amount USD"
                        value={drawerMovementForm.amountUsd}
                        onChange={(value) =>
                          setDrawerMovementForm((form) => ({ ...form, amountUsd: value }))
                        }
                      />
                    </div>
                    <SettingInput
                      label="Note"
                      value={drawerMovementForm.note}
                      onChange={(value) =>
                        setDrawerMovementForm((form) => ({ ...form, note: value }))
                      }
                    />
                    <button
                      type="button"
                      onClick={saveDrawerMovement}
                      disabled={!canCheckout || drawerMovementForm.amountUsd <= 0}
                      className="h-10 w-full rounded bg-zinc-950 font-semibold text-white disabled:bg-zinc-300"
                    >
                      Save Drawer Movement
                    </button>
                  </div>
                </InfoPanel>

                <InfoPanel title="Held Carts">
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={holdCurrentCart}
                      disabled={!cart.length}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded border border-zinc-300 font-semibold disabled:opacity-40"
                    >
                      <Pause className="size-4" />
                      Hold Current Cart
                    </button>
                    {heldCarts.length ? (
                      heldCarts.map((heldCart) => (
                        <div
                          key={heldCart.id}
                          className="flex items-center justify-between rounded border border-zinc-200 p-3 text-sm"
                        >
                          <div>
                            <p className="font-semibold">{heldCart.label}</p>
                            <p className="text-zinc-500">
                              {heldCart.items.length} items ·{" "}
                              {currency(
                                heldCart.items.reduce(
                                  (sum, item) => sum + item.priceUsd * item.quantity,
                                  0,
                                ) - heldCart.discountUsd,
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => restoreHeldCart(heldCart)}
                            className="inline-flex size-9 items-center justify-center rounded bg-teal-700 text-white"
                            title="Restore cart"
                          >
                            <Play className="size-4" />
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-zinc-500">No held carts.</p>
                    )}
                  </div>
                </InfoPanel>

                <InfoPanel title="Returns">
                  <div className="space-y-3">
                    <label className="text-sm">
                      <span className="font-medium text-zinc-600">Original receipt number</span>
                      <input
                        value={returnReceiptNo}
                        onChange={(event) => setReturnReceiptNo(event.target.value)}
                        placeholder="WM-123456"
                        className="mt-1 h-10 w-full rounded border border-zinc-300 px-3"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={processReturn}
                      disabled={!canCheckout || dbStatus !== "connected"}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded bg-zinc-950 font-semibold text-white disabled:bg-zinc-300"
                    >
                      <History className="size-4" />
                      Refund Full Receipt
                    </button>
                    {returnMessage && <p className="text-sm text-zinc-600">{returnMessage}</p>}
                  </div>
                </InfoPanel>
              </div>
            </section>

            <aside className="rounded border border-zinc-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-zinc-200 p-4">
                <div>
                  <h2 className="text-xl font-semibold">Checkout</h2>
                  <p className="text-sm text-zinc-500">
                    {currentEmployee?.role ?? "Login required"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="inline-flex size-10 items-center justify-center rounded border border-zinc-300 text-zinc-600 hover:bg-zinc-50"
                  title="Void cart"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>

              <div className="max-h-[360px] overflow-y-auto p-4">
                {cart.length === 0 ? (
                  <div className="flex min-h-40 flex-col items-center justify-center rounded border border-dashed border-zinc-300 text-center">
                    <Barcode className="size-8 text-zinc-400" />
                    <p className="mt-3 text-sm font-medium text-zinc-600">Scan to start sale</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cart.map((line) => (
                      <div key={line.id} className="rounded border border-zinc-200 p-3">
                        <div className="flex justify-between gap-3">
                          <div>
                            <p className="font-semibold">{line.name}</p>
                            <p className="text-xs text-zinc-500">{line.sku}</p>
                          </div>
                          <p className="font-semibold">{currency(line.priceUsd * line.quantity)}</p>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center rounded border border-zinc-300">
                            <button
                              type="button"
                              onClick={() => updateQuantity(line.id, -1)}
                              className="inline-flex size-9 items-center justify-center"
                              title="Decrease quantity"
                            >
                              <Minus className="size-4" />
                            </button>
                            <span className="w-10 text-center text-sm font-semibold">
                              {line.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(line.id, 1)}
                              className="inline-flex size-9 items-center justify-center"
                              title="Increase quantity"
                            >
                              <Plus className="size-4" />
                            </button>
                          </div>
                          <span className="text-sm text-zinc-500">
                            {currency(line.priceUsd)} each
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4 border-t border-zinc-200 p-4">
                <label className="text-sm">
                  <span className="font-medium text-zinc-600">Customer</span>
                  <select
                    value={selectedCustomerId}
                    onChange={(event) => setSelectedCustomerId(event.target.value)}
                    className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                  >
                    <option value="">Walk-in customer</option>
                    {customers.map((customer) => (
                      <option key={customer.id ?? customer.phone} value={customer.id}>
                        {customer.name} - {customer.points} pts
                      </option>
                    ))}
                  </select>
                  {selectedCustomer && (
                    <span className="mt-1 block text-xs text-zinc-500">
                      {selectedCustomer.phone} - {selectedCustomer.points} loyalty points
                    </span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Discount USD</span>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={discountUsd}
                      onChange={(event) => setDiscountUsd(Number(event.target.value))}
                      className="mt-1 h-10 w-full rounded border border-zinc-300 px-3"
                    />
                  </label>
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Cash USD</span>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={cashReceived}
                      onChange={(event) => setCashReceived(Number(event.target.value))}
                      className="mt-1 h-10 w-full rounded border border-zinc-300 px-3"
                    />
                  </label>
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Cash KHR</span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={cashKhrReceived}
                      onChange={(event) => setCashKhrReceived(Number(event.target.value))}
                      className="mt-1 h-10 w-full rounded border border-zinc-300 px-3"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {paymentMethods.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`h-10 rounded border text-sm font-semibold ${
                        paymentMethod === method
                          ? "border-blue-700 bg-blue-700 text-white"
                          : "border-zinc-300 bg-white text-zinc-700"
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>

                {paymentMethod === "QR Manual" && (
                  <div className="rounded border border-red-200 bg-red-50 p-4">
                    <div className="flex items-center gap-3">
                      <div className="grid size-24 place-items-center rounded bg-white">
                        <QrCode className="size-16 text-red-700" />
                      </div>
                      <div>
                        <p className="font-semibold text-red-900">Wint Mart KHQR</p>
                        <p className="text-sm text-red-800">
                          {settings.khqrBankName || "ABA / KHQR manual confirmation"}
                        </p>
                        <p className="mt-2 text-xl font-bold">{currency(totalUsd)}</p>
                        <p className="text-sm">{khr(totalKhr)} KHR</p>
                      </div>
                    </div>
                  </div>
                )}

                {paymentMethod === "Customer Credit" && (
                  <div
                    className={`rounded border p-4 text-sm ${
                      creditWillFit
                        ? "border-blue-200 bg-blue-50 text-blue-900"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    {selectedCustomer ? (
                      <div className="space-y-1">
                        <p className="font-semibold">{selectedCustomer.name} store account</p>
                        <MoneyRow label="Current balance" value={currency(selectedCustomer.balanceUsd)} />
                        <MoneyRow label="Credit available" value={currency(creditAvailableUsd)} />
                        <MoneyRow label="After sale" value={currency(selectedCustomer.balanceUsd + totalUsd)} />
                        {!creditWillFit && (
                          <p className="font-medium">This sale is over the customer credit limit.</p>
                        )}
                      </div>
                    ) : (
                      <p className="font-medium">Select a customer before using Customer Credit.</p>
                    )}
                  </div>
                )}

                <div className="space-y-2 rounded bg-zinc-50 p-3 text-sm">
                  <MoneyRow label="Subtotal" value={currency(subtotalUsd)} />
                  <MoneyRow label="Discount" value={`-${currency(discountUsd)}`} />
                  <MoneyRow
                    label={settings.taxEnabled ? `Tax ${settings.taxRatePercent}%` : "Tax"}
                    value={currency(taxUsd)}
                  />
                  <MoneyRow label="Paid equivalent" value={currency(paidUsd)} />
                  <MoneyRow label="Total KHR" value={`${khr(totalKhr)} KHR`} />
                  <MoneyRow label="Change" value={currency(changeUsd)} />
                  <div className="flex items-center justify-between border-t border-zinc-200 pt-2 text-lg font-bold">
                    <span>Total</span>
                    <span>{currency(totalUsd)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <button
                    type="button"
                    disabled={!canConfirmPayment}
                    onClick={completeSale}
                    className="h-12 rounded bg-teal-700 font-semibold text-white disabled:cursor-not-allowed disabled:bg-zinc-300"
                  >
                    Confirm Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => printReceipt()}
                    className="inline-flex size-12 items-center justify-center rounded border border-zinc-300"
                    title="Print receipt"
                  >
                    <Printer className="size-5" />
                  </button>
                </div>

                {lastReceipt && (
                  <ReceiptPreview receipt={lastReceipt} settings={settings} />
                )}
              </div>
            </aside>
          </div>
        )}

        {activeTab === "inventory" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            {!canManageInventory && (
              <div className="lg:col-span-2">
                <RestrictedNotice message="Inventory access requires Inventory Staff, Manager, or Owner/Admin login." />
              </div>
            )}
            <section className="rounded border border-zinc-200 bg-white">
              <div className="flex items-center justify-between border-b border-zinc-200 p-4">
                <h2 className="text-xl font-semibold">Products and Stock</h2>
                <button
                  type="button"
                  onClick={loadDatabaseState}
                  className="inline-flex h-10 items-center gap-2 rounded bg-zinc-950 px-3 text-sm font-semibold text-white"
                >
                  <PackagePlus className="size-4" />
                  Refresh
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-zinc-50 text-zinc-600">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Barcode</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3">Cost</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Stock</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr key={product.id} className="border-t border-zinc-100">
                        <td className="px-4 py-3">
                          <p className="font-semibold">{product.name}</p>
                          <p className="text-xs text-zinc-500">{product.category}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{product.barcode}</td>
                        <td className="px-4 py-3">{product.supplier}</td>
                        <td className="px-4 py-3">
                          {cashierCanSeeCosts ? currency(product.costUsd) : "Locked"}
                        </td>
                        <td className="px-4 py-3">{currency(product.priceUsd)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => adjustStock(product, -1)}
                              disabled={dbStatus !== "connected" || !canManageInventory}
                              className="inline-flex size-8 items-center justify-center rounded border border-zinc-300 disabled:opacity-40"
                              title="Decrease stock"
                            >
                              <Minus className="size-4" />
                            </button>
                            <span
                              className={`min-w-10 rounded px-2 py-1 text-center font-semibold ${
                                product.stock <= product.lowStockAt
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {product.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustStock(product, 1)}
                              disabled={dbStatus !== "connected" || !canManageInventory}
                              className="inline-flex size-8 items-center justify-center rounded border border-zinc-300 disabled:opacity-40"
                              title="Increase stock"
                            >
                              <Plus className="size-4" />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => startEditProduct(product)}
                            disabled={dbStatus !== "connected" || !canManageInventory}
                            className="h-9 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <aside className="space-y-5">
              {inventoryMessage && (
                <div className="rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                  {inventoryMessage}
                </div>
              )}
              <InfoPanel title="Reorder Planner">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Metric
                      title="Low stock"
                      value={`${reorderPlan.length}`}
                      note="Products at or below alert"
                    />
                    <Metric
                      title="Est. reorder"
                      value={currency(
                        reorderPlan.reduce((sum, item) => sum + item.estimatedCostUsd, 0),
                      )}
                      note="Suggested supplier cost"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadCsv("wint-mart-reorder-plan.csv", reorderPlan)}
                    disabled={!reorderPlan.length}
                    className="h-10 w-full rounded border border-zinc-300 text-sm font-semibold disabled:opacity-40"
                  >
                    Export Reorder CSV
                  </button>
                  {reorderPlan.length ? (
                    <div className="space-y-2">
                      {lowStockProducts.map((product) => {
                        const suggestedQty = Math.max(product.lowStockAt * 2 - product.stock, 1);
                        return (
                          <div key={product.id} className="rounded border border-zinc-200 p-3 text-sm">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold">{product.name}</p>
                                <p className="text-zinc-500">
                                  {product.supplier} - {product.stock} left
                                </p>
                              </div>
                              <span className="rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                                Order {suggestedQty}
                              </span>
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-3">
                              <span className="text-zinc-500">
                                Est. {currency(suggestedQty * product.costUsd)}
                              </span>
                              <button
                                type="button"
                                onClick={() => prepareReorder(product)}
                                disabled={!canManageInventory}
                                className="h-9 rounded bg-zinc-950 px-3 text-sm font-semibold text-white disabled:bg-zinc-300"
                              >
                                Prepare
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-500">No reorder needed right now.</p>
                  )}
                </div>
              </InfoPanel>
              <InfoPanel title="Barcode Labels">
                <div className="space-y-3">
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Product</span>
                    <select
                      value={selectedLabelProduct?.id ?? ""}
                      onChange={(event) => setLabelProductId(event.target.value)}
                      className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                    >
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <NumberInput
                    label="Labels"
                    value={labelQuantity}
                    onChange={(value) => setLabelQuantity(Math.max(Math.min(value, 80), 1))}
                  />
                  {selectedLabelProduct && (
                    <div className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="barcode-preview" />
                      <p className="mt-2 font-semibold">{selectedLabelProduct.name}</p>
                      <p className="text-zinc-500">{selectedLabelProduct.barcode}</p>
                      <p className="mt-1 font-semibold">{currency(selectedLabelProduct.priceUsd)}</p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={printBarcodeLabels}
                    disabled={!selectedLabelProduct}
                    className="h-10 w-full rounded bg-zinc-950 font-semibold text-white disabled:bg-zinc-300"
                  >
                    Print Labels
                  </button>
                </div>
              </InfoPanel>
              <InfoPanel id="receive-stock" title="Receive Supplier Stock">
                <div className="space-y-3">
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Supplier</span>
                    <select
                      value={purchaseForm.supplierId}
                      onChange={(event) =>
                        setPurchaseForm((form) => ({ ...form, supplierId: event.target.value }))
                      }
                      className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                    >
                      {suppliers.map((supplier) => (
                        <option key={supplier.id ?? supplier.name} value={supplier.id ?? ""}>
                          {supplier.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Product</span>
                    <select
                      value={purchaseForm.productId}
                      onChange={(event) => {
                        const selected = products.find((product) => product.id === event.target.value);
                        setPurchaseForm((form) => ({
                          ...form,
                          productId: event.target.value,
                          unitCostUsd: selected?.costUsd ?? form.unitCostUsd,
                        }));
                      }}
                      className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                    >
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <NumberInput
                      label="Quantity"
                      value={purchaseForm.quantity}
                      onChange={(value) =>
                        setPurchaseForm((form) => ({ ...form, quantity: value }))
                      }
                    />
                    <NumberInput
                      label="Unit Cost"
                      value={purchaseForm.unitCostUsd}
                      onChange={(value) =>
                        setPurchaseForm((form) => ({ ...form, unitCostUsd: value }))
                      }
                    />
                  </div>
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Expiry date</span>
                    <input
                      type="date"
                      value={purchaseForm.expiryDate}
                      onChange={(event) =>
                        setPurchaseForm((form) => ({ ...form, expiryDate: event.target.value }))
                      }
                      className="mt-1 h-10 w-full rounded border border-zinc-300 px-3"
                    />
                  </label>
                  <SettingInput
                    label="Note"
                    value={purchaseForm.note}
                    onChange={(value) => setPurchaseForm((form) => ({ ...form, note: value }))}
                  />
                  <button
                    type="button"
                    onClick={receivePurchaseOrder}
                    disabled={dbStatus !== "connected" || !canManageInventory}
                    className="h-10 w-full rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                  >
                    Receive Stock
                  </button>
                </div>
              </InfoPanel>

              <InfoPanel title="Stock Count">
                <div className="space-y-3">
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Product</span>
                    <select
                      value={stockCountForm.productId}
                      onChange={(event) => {
                        const selected = products.find((product) => product.id === event.target.value);
                        setStockCountForm((form) => ({
                          ...form,
                          productId: event.target.value,
                          countedQty: selected?.stock ?? form.countedQty,
                        }));
                      }}
                      className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                    >
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name} ({product.stock})
                        </option>
                      ))}
                    </select>
                  </label>
                  <NumberInput
                    label="Counted Quantity"
                    value={stockCountForm.countedQty}
                    onChange={(value) =>
                      setStockCountForm((form) => ({ ...form, countedQty: value }))
                    }
                  />
                  <SettingInput
                    label="Count note"
                    value={stockCountForm.note}
                    onChange={(value) =>
                      setStockCountForm((form) => ({ ...form, note: value }))
                    }
                  />
                  <button
                    type="button"
                    onClick={postStockCount}
                    disabled={dbStatus !== "connected" || !canManageInventory}
                    className="h-10 w-full rounded bg-zinc-950 font-semibold text-white disabled:bg-zinc-300"
                  >
                    Post Count
                  </button>
                </div>
              </InfoPanel>

              <InfoPanel title="Damaged / Expired Goods">
                <div className="space-y-3">
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Product</span>
                    <select
                      value={damageForm.productId}
                      onChange={(event) =>
                        setDamageForm((form) => ({ ...form, productId: event.target.value }))
                      }
                      className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                    >
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <NumberInput
                      label="Quantity"
                      value={damageForm.quantity}
                      onChange={(value) =>
                        setDamageForm((form) => ({ ...form, quantity: value }))
                      }
                    />
                    <label className="text-sm">
                      <span className="font-medium text-zinc-600">Reason</span>
                      <select
                        value={damageForm.reason}
                        onChange={(event) =>
                          setDamageForm((form) => ({ ...form, reason: event.target.value }))
                        }
                        className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                      >
                        <option value="DAMAGE">Damage</option>
                        <option value="EXPIRED">Expired</option>
                        <option value="LOST">Lost</option>
                      </select>
                    </label>
                  </div>
                  <SettingInput
                    label="Reason note"
                    value={damageForm.note}
                    onChange={(value) => setDamageForm((form) => ({ ...form, note: value }))}
                  />
                  <button
                    type="button"
                    onClick={recordDamage}
                    disabled={dbStatus !== "connected" || !canManageInventory}
                    className="h-10 w-full rounded bg-rose-700 font-semibold text-white disabled:bg-zinc-300"
                  >
                    Remove Stock
                  </button>
                </div>
              </InfoPanel>

              <InfoPanel id="product-form" title={editingProductId ? "Edit Product" : "Add Product"}>
                <div className="space-y-3">
                  {editingProductId && (
                    <div className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
                      Editing saved product. Stock changes here are recorded as adjustments.
                    </div>
                  )}
                  <SettingInput label="SKU" value={productForm.sku} onChange={(value) => setProductForm((form) => ({ ...form, sku: value }))} />
                  <SettingInput label="Barcode" value={productForm.barcode} onChange={(value) => setProductForm((form) => ({ ...form, barcode: value }))} />
                  <SettingInput label="Name" value={productForm.name} onChange={(value) => setProductForm((form) => ({ ...form, name: value }))} />
                  <div className="grid grid-cols-2 gap-3">
                    <SettingInput label="Category" value={productForm.category} onChange={(value) => setProductForm((form) => ({ ...form, category: value }))} />
                    <SettingInput label="Supplier" value={productForm.supplier} onChange={(value) => setProductForm((form) => ({ ...form, supplier: value }))} />
                    <NumberInput label="Cost" value={productForm.costUsd} onChange={(value) => setProductForm((form) => ({ ...form, costUsd: value }))} />
                    <NumberInput label="Price" value={productForm.priceUsd} onChange={(value) => setProductForm((form) => ({ ...form, priceUsd: value }))} />
                    <NumberInput label="Stock" value={productForm.stock} onChange={(value) => setProductForm((form) => ({ ...form, stock: value }))} />
                    <NumberInput label="Low Alert" value={productForm.lowStockAt} onChange={(value) => setProductForm((form) => ({ ...form, lowStockAt: value }))} />
                  </div>
                  <button
                    type="button"
                    onClick={saveProduct}
                    disabled={dbStatus !== "connected" || !canManageInventory}
                    className="h-10 w-full rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                  >
                    {editingProductId ? "Update Product" : "Save Product"}
                  </button>
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="h-10 w-full rounded border border-zinc-300 font-semibold"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </InfoPanel>
              <InfoPanel title="Low Stock">
                {lowStockProducts.map((product) => (
                  <div key={product.id} className="flex items-center justify-between py-2">
                    <span className="font-medium">{product.name}</span>
                    <span className="text-rose-700">{product.stock} left</span>
                  </div>
                ))}
              </InfoPanel>
              <InfoPanel title="Expiring Soon">
                {expiryAlerts.length ? (
                  expiryAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="flex items-center justify-between border-b border-zinc-100 py-2 text-sm last:border-0"
                    >
                      <span className="font-medium">{alert.product}</span>
                      <span className="text-amber-700">
                        {alert.quantity} · {new Date(alert.expiryDate).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-zinc-500">No batches expiring in 30 days.</p>
                )}
              </InfoPanel>
              <InfoPanel title="Recent Purchase Orders">
                {purchaseOrders.length ? (
                  purchaseOrders.map((order) => (
                    <div key={order.id} className="border-b border-zinc-100 py-2 text-sm last:border-0">
                      <div className="flex justify-between">
                        <span className="font-semibold">{order.poNumber}</span>
                        <span>{currency(order.totalUsd)}</span>
                      </div>
                      <p className="text-zinc-500">
                        {order.supplier} · {order.status} · {order.itemCount} item
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-zinc-500">No purchase orders yet.</p>
                )}
              </InfoPanel>
              <InfoPanel title="Recent Stock Counts">
                {stockCounts.length ? (
                  stockCounts.map((count) => (
                    <div key={count.id} className="border-b border-zinc-100 py-2 text-sm last:border-0">
                      <div className="flex justify-between">
                        <span className="font-semibold">{count.countNo}</span>
                        <span className={count.varianceQty === 0 ? "text-zinc-600" : "text-amber-700"}>
                          {count.varianceQty > 0 ? "+" : ""}
                          {count.varianceQty}
                        </span>
                      </div>
                      <p className="text-zinc-500">
                        {count.status} · {count.itemCount} item
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-zinc-500">No stock counts yet.</p>
                )}
              </InfoPanel>
              <InfoPanel title="Inventory Movements">
                {movements.map((movement) => (
                  <div key={`${movement.time}-${movement.product}`} className="border-b border-zinc-100 py-2 last:border-0">
                    <div className="flex justify-between">
                      <span className="font-medium">{movement.product}</span>
                      <span className={movement.quantity < 0 ? "text-rose-700" : "text-teal-700"}>
                        {movement.quantity > 0 ? "+" : ""}
                        {movement.quantity}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">{movement.type} · {movement.note}</p>
                  </div>
                ))}
              </InfoPanel>
            </aside>
          </div>
        )}

        {activeTab === "people" && (
          <div className="grid gap-5 lg:grid-cols-2">
            {!canManageInventory && (
              <div className="lg:col-span-2">
                <RestrictedNotice message="Employee and supplier screens require Inventory Staff, Manager, or Owner/Admin login." />
              </div>
            )}
            <InfoPanel title="Add Employee">
              <div className="space-y-3">
                {staffMessage && <p className="text-sm font-medium text-zinc-600">{staffMessage}</p>}
                <SettingInput
                  label="Name"
                  value={staffForm.name}
                  onChange={(value) => setStaffForm((form) => ({ ...form, name: value }))}
                />
                <SettingInput
                  label="Email"
                  value={staffForm.email}
                  onChange={(value) => setStaffForm((form) => ({ ...form, email: value }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">
                    <span className="font-medium text-zinc-600">Role</span>
                    <select
                      value={staffForm.role}
                      onChange={(event) =>
                        setStaffForm((form) => ({ ...form, role: event.target.value }))
                      }
                      className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                    >
                      <option value="CASHIER">Cashier</option>
                      <option value="INVENTORY">Inventory Staff</option>
                      <option value="MANAGER">Manager</option>
                      <option value="OWNER">Owner/Admin</option>
                    </select>
                  </label>
                  <SettingInput
                    label="PIN"
                    value={staffForm.pinCode}
                    onChange={(value) =>
                      setStaffForm((form) => ({ ...form, pinCode: value }))
                    }
                  />
                </div>
                <button
                  type="button"
                  onClick={saveEmployee}
                  disabled={!hasAnyRole(currentEmployee, ["Owner/Admin"])}
                  className="h-10 w-full rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                >
                  Save Employee
                </button>
              </div>
            </InfoPanel>
            <InfoPanel title="Employees and Roles">
              <div className="grid gap-3 sm:grid-cols-2">
                {employees.map((employee) => (
                  <div key={employee.name} className="rounded border border-zinc-200 p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold">{employee.name}</p>
                        <p className="text-sm text-zinc-500">{employee.role}</p>
                      </div>
                      <span className="rounded bg-zinc-100 px-2 py-1 text-xs font-semibold">
                        PIN {employee.pin}
                      </span>
                    </div>
                    <p className="mt-4 text-sm">Shift sales: {currency(employee.shiftSales)}</p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => updateEmployee(employee, false)}
                        disabled={!hasAnyRole(currentEmployee, ["Owner/Admin"])}
                        className="h-9 flex-1 rounded border border-zinc-300 text-sm font-semibold disabled:opacity-40"
                      >
                        Deactivate
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEmployee(employee, true)}
                        disabled={!hasAnyRole(currentEmployee, ["Owner/Admin"])}
                        className="h-9 flex-1 rounded bg-zinc-950 text-sm font-semibold text-white disabled:bg-zinc-300"
                      >
                        Activate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </InfoPanel>
            <InfoPanel title={editingCustomerId ? "Edit Customer" : "Add Customer"}>
              <div className="space-y-3">
                {customerMessage && (
                  <p className="text-sm font-medium text-zinc-600">{customerMessage}</p>
                )}
                <SettingInput
                  label="Customer name"
                  value={customerForm.name}
                  onChange={(value) => setCustomerForm((form) => ({ ...form, name: value }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <SettingInput
                    label="Phone"
                    value={customerForm.phone}
                    onChange={(value) => setCustomerForm((form) => ({ ...form, phone: value }))}
                  />
                  <SettingInput
                    label="Email"
                    value={customerForm.email}
                    onChange={(value) => setCustomerForm((form) => ({ ...form, email: value }))}
                  />
                </div>
                <NumberInput
                  label="Credit limit USD"
                  value={customerForm.creditLimitUsd}
                  onChange={(value) =>
                    setCustomerForm((form) => ({ ...form, creditLimitUsd: value }))
                  }
                />
                {editingCustomerId && (
                  <NumberInput
                    label="Loyalty points"
                    value={customerForm.points}
                    onChange={(value) =>
                      setCustomerForm((form) => ({ ...form, points: value }))
                    }
                  />
                )}
                <button
                  type="button"
                  onClick={saveCustomer}
                  disabled={editingCustomerId ? !canViewReports : !canCheckout}
                  className="h-10 w-full rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                >
                  {editingCustomerId ? "Update Customer" : "Save Customer"}
                </button>
                {editingCustomerId && (
                  <button
                    type="button"
                    onClick={resetCustomerForm}
                    className="h-10 w-full rounded border border-zinc-300 font-semibold"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </InfoPanel>
            <InfoPanel title="Customers and Loyalty">
              {customers.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {customers.map((customer) => (
                    <div key={customer.id ?? customer.phone} className="rounded border border-zinc-200 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{customer.name}</p>
                          <p className="text-sm text-zinc-500">{customer.phone}</p>
                          {customer.email && (
                            <p className="text-sm text-zinc-500">{customer.email}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="rounded bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800">
                            {customer.points} pts
                          </span>
                          <p className="mt-2 text-xs text-zinc-500">{customer.status}</p>
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <span>Credit {currency(customer.creditLimitUsd)}</span>
                        <span>Balance {currency(customer.balanceUsd)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => collectCustomerPayment(customer)}
                        disabled={!canCheckout || customer.balanceUsd <= 0}
                        className="mt-3 h-9 w-full rounded border border-zinc-300 text-sm font-semibold disabled:opacity-40"
                      >
                        Record Payment
                      </button>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => startEditCustomer(customer)}
                          disabled={!canViewReports}
                          className="h-9 rounded border border-zinc-300 text-sm font-semibold disabled:opacity-40"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCustomerStatus(customer, false)}
                          disabled={!canViewReports}
                          className="h-9 rounded border border-zinc-300 text-sm font-semibold disabled:opacity-40"
                        >
                          Limit
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCustomerStatus(customer, true)}
                          disabled={!canViewReports}
                          className="h-9 rounded bg-zinc-950 text-sm font-semibold text-white disabled:bg-zinc-300"
                        >
                          Active
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No customers saved yet.</p>
              )}
            </InfoPanel>
            <InfoPanel title="Customer Payment Ledger">
              {reports.customerPayments.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {reports.customerPayments.map((payment) => (
                    <div key={payment.id} className="rounded border border-zinc-200 p-4 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{payment.customer}</span>
                        <span className="font-semibold text-teal-700">
                          {currency(payment.amountUsd)}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {payment.method} - {payment.receivedBy}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {payment.phone} - {new Date(payment.createdAt).toLocaleString()}
                      </p>
                      {payment.note && <p className="mt-2">{payment.note}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No customer payments recorded yet.</p>
              )}
            </InfoPanel>
            <InfoPanel title={editingSupplierId ? "Edit Supplier" : "Add Supplier"}>
              <div className="space-y-3">
                {supplierMessage && (
                  <p className="text-sm font-medium text-zinc-600">{supplierMessage}</p>
                )}
                <SettingInput
                  label="Supplier name"
                  value={supplierForm.name}
                  onChange={(value) => setSupplierForm((form) => ({ ...form, name: value }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <SettingInput
                    label="Phone"
                    value={supplierForm.phone}
                    onChange={(value) => setSupplierForm((form) => ({ ...form, phone: value }))}
                  />
                  <SettingInput
                    label="Email"
                    value={supplierForm.email}
                    onChange={(value) => setSupplierForm((form) => ({ ...form, email: value }))}
                  />
                </div>
                <SettingInput
                  label="Address"
                  value={supplierForm.address}
                  onChange={(value) => setSupplierForm((form) => ({ ...form, address: value }))}
                />
                <button
                  type="button"
                  onClick={saveSupplier}
                  disabled={!canManageInventory}
                  className="h-10 w-full rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                >
                  {editingSupplierId ? "Update Supplier" : "Save Supplier"}
                </button>
                {editingSupplierId && (
                  <button
                    type="button"
                    onClick={resetSupplierForm}
                    className="h-10 w-full rounded border border-zinc-300 font-semibold"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </InfoPanel>
            <InfoPanel title="Suppliers">
              <div className="space-y-3">
                {suppliers.map((supplier) => (
                  <div key={supplier.name} className="rounded border border-zinc-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{supplier.name}</p>
                        <p className="text-sm text-zinc-500">{supplier.phone || "No phone"}</p>
                        {supplier.email && (
                          <p className="text-sm text-zinc-500">{supplier.email}</p>
                        )}
                      </div>
                      <span
                        className={`rounded px-2 py-1 text-xs font-semibold ${
                          supplier.status === "Active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {supplier.status}
                      </span>
                    </div>
                    <div className="mt-3 flex justify-between text-sm">
                      <span>{supplier.address}</span>
                      <span>{supplier.products} products</span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditSupplier(supplier)}
                        disabled={!canManageInventory}
                        className="h-9 rounded border border-zinc-300 text-sm font-semibold disabled:opacity-40"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSupplierStatus(supplier, false)}
                        disabled={!canManageInventory}
                        className="h-9 rounded border border-zinc-300 text-sm font-semibold disabled:opacity-40"
                      >
                        Limit
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSupplierStatus(supplier, true)}
                        disabled={!canManageInventory}
                        className="h-9 rounded bg-zinc-950 text-sm font-semibold text-white disabled:bg-zinc-300"
                      >
                        Active
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </InfoPanel>
          </div>
        )}

        {activeTab === "reports" && (
          <div className="space-y-5">
            {!canViewReports && (
              <RestrictedNotice message="Reports require Manager or Owner/Admin login." />
            )}
            <div className="sticky top-0 z-20 grid gap-3 rounded border border-zinc-200 bg-white/95 p-3 shadow-sm backdrop-blur sm:grid-cols-2 xl:grid-cols-4">
              <Metric
                title="Daily sales"
                value={currency(dailySales)}
                note="Includes queued POS sales"
                compact
              />
              <Metric
                title="Cashier total"
                value={currency(currentEmployee?.shiftSales ?? 0)}
                note={currentEmployee?.name ?? "No employee logged in"}
                compact
              />
              <Metric
                title="Payment split"
                value={reports.paymentSplit}
                note="Cash USD/KHR, QR, card placeholder"
                compact
              />
              <Metric
                title="Cart margin"
                value={currency(grossMargin)}
                note="Role-gated cost visibility"
                compact
              />
            </div>
            <InfoPanel title="Owner Dashboard">
              <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
                <Metric
                  title="Today profit"
                  value={currency(reports.ownerDashboard.todayProfit)}
                  note="Revenue minus item cost"
                  compact
                />
                <Metric
                  title="Expenses"
                  value={currency(reports.ownerDashboard.todayExpenses)}
                  note="Recorded operating costs"
                  compact
                />
                <Metric
                  title="Net profit"
                  value={currency(reports.ownerDashboard.netProfit)}
                  note="Profit after expenses"
                  compact
                />
                <Metric
                  title="Refunds"
                  value={currency(reports.ownerDashboard.refundTotal)}
                  note="Returned sale value today"
                  compact
                />
                <Metric
                  title="Tax collected"
                  value={currency(reports.ownerDashboard.taxCollected)}
                  note={`${currency(reports.ownerDashboard.taxRefunded)} refunded`}
                  compact
                />
                <Metric
                  title="Damaged cost"
                  value={currency(reports.ownerDashboard.damagedCost)}
                  note="Damaged/expired stock today"
                  compact
                />
                <Metric
                  title="Drawer movement"
                  value={currency(drawerNetMovementUsd)}
                  note={`${currency(reports.ownerDashboard.drawerCashDrop)} cash drops`}
                  compact
                />
                <Metric
                  title="Customer credit"
                  value={currency(reports.ownerDashboard.customerBalanceTotal)}
                  note={`${reports.ownerDashboard.customerOverLimitCount} over limit`}
                  compact
                />
                <Metric
                  title="Stock retail"
                  value={currency(reports.ownerDashboard.stockRetailValue)}
                  note={`${currency(reports.ownerDashboard.stockCostValue)} at cost`}
                  compact
                />
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded border border-zinc-200 p-3 text-sm">
                  <p className="font-semibold">Potential inventory profit</p>
                  <p className="mt-2 text-2xl font-semibold">
                    {currency(reports.ownerDashboard.potentialProfit)}
                  </p>
                </div>
                <div className="rounded border border-zinc-200 p-3 text-sm">
                  <p className="font-semibold">Open shifts</p>
                  <p className="mt-2 text-2xl font-semibold">
                    {reports.ownerDashboard.openShiftCount}
                  </p>
                </div>
                <div className="rounded border border-zinc-200 p-3 text-sm">
                  <p className="font-semibold">Stock and expiry alerts</p>
                  <p className="mt-2 text-2xl font-semibold">
                    {reports.ownerDashboard.lowStockCount + reports.ownerDashboard.expiringSoonCount}
                  </p>
                  <p className="text-zinc-500">
                    {reports.ownerDashboard.lowStockCount} low stock, {reports.ownerDashboard.expiringSoonCount} expiring
                  </p>
                </div>
                <div className="rounded border border-zinc-200 p-3 text-sm">
                  <p className="font-semibold">Payment totals</p>
                  <div className="mt-2 space-y-1">
                    {reports.paymentTotals.length ? (
                      reports.paymentTotals.map((payment) => (
                        <MoneyRow
                          key={payment.method}
                          label={payment.method}
                          value={currency(payment.amountUsd)}
                        />
                      ))
                    ) : (
                      <p className="text-zinc-500">No payments today.</p>
                    )}
                  </div>
                </div>
              </div>
            </InfoPanel>
            <InfoPanel id="store-expenses" title="Store Expenses">
              <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
                <div className="space-y-3">
                  {expenseMessage && (
                    <p className="text-sm font-medium text-zinc-600">{expenseMessage}</p>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-sm">
                      <span className="font-medium text-zinc-600">Category</span>
                      <select
                        value={expenseForm.category}
                        onChange={(event) =>
                          setExpenseForm((form) => ({ ...form, category: event.target.value }))
                        }
                        className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                      >
                        <option value="Supplies">Supplies</option>
                        <option value="Rent">Rent</option>
                        <option value="Utilities">Utilities</option>
                        <option value="Delivery">Delivery</option>
                        <option value="Repair">Repair</option>
                        <option value="Salary">Salary</option>
                        <option value="Other">Other</option>
                      </select>
                    </label>
                    <label className="text-sm">
                      <span className="font-medium text-zinc-600">Payment</span>
                      <select
                        value={expenseForm.paymentType}
                        onChange={(event) =>
                          setExpenseForm((form) => ({ ...form, paymentType: event.target.value }))
                        }
                        className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
                      >
                        <option value="CASH_USD">Cash USD</option>
                        <option value="CASH_KHR">Cash KHR</option>
                        <option value="QR_MANUAL">QR Manual</option>
                        <option value="CARD_OTHER">Card/Other</option>
                      </select>
                    </label>
                  </div>
                  <SettingInput
                    label="Vendor"
                    value={expenseForm.vendor}
                    onChange={(value) => setExpenseForm((form) => ({ ...form, vendor: value }))}
                  />
                  <NumberInput
                    label="Amount USD"
                    value={expenseForm.amountUsd}
                    onChange={(value) =>
                      setExpenseForm((form) => ({ ...form, amountUsd: value }))
                    }
                  />
                  <SettingInput
                    label="Note"
                    value={expenseForm.note}
                    onChange={(value) => setExpenseForm((form) => ({ ...form, note: value }))}
                  />
                  <button
                    type="button"
                    onClick={saveExpense}
                    disabled={dbStatus !== "connected" || !canViewReports}
                    className="h-10 w-full rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                  >
                    Save Expense
                  </button>
                </div>
                <div>
                  {reports.expenses.length ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      {reports.expenses.map((expense) => (
                        <div key={expense.id} className="rounded border border-zinc-200 p-3 text-sm">
                          <div className="flex justify-between gap-3">
                            <span className="font-semibold">{expense.category}</span>
                            <span className="font-semibold text-rose-700">
                              {currency(expense.amountUsd)}
                            </span>
                          </div>
                          <p className="mt-1 text-zinc-500">
                            {expense.vendor || "No vendor"} - {expense.paymentType}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">
                            {expense.createdBy} - {new Date(expense.createdAt).toLocaleString()}
                          </p>
                          {expense.note && <p className="mt-2">{expense.note}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-500">No expenses recorded yet.</p>
                  )}
                </div>
              </div>
            </InfoPanel>
            <InfoPanel title="Tax Collection Report">
              <div className="mb-4 grid gap-4 md:grid-cols-3">
                <Metric
                  title="Taxable sales"
                  value={currency(reports.ownerDashboard.taxableSales)}
                  note="Subtotal minus discounts"
                />
                <Metric
                  title="Tax collected"
                  value={currency(reports.ownerDashboard.taxCollected)}
                  note="Positive tax from sales"
                />
                <Metric
                  title="Tax refunded"
                  value={currency(reports.ownerDashboard.taxRefunded)}
                  note="Tax reversed by returns"
                />
              </div>
              {reports.taxReport.length ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {reports.taxReport.map((sale) => (
                    <div key={sale.receiptNo} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{sale.receiptNo}</span>
                        <span className={sale.taxUsd < 0 ? "text-rose-700" : "text-teal-700"}>
                          {currency(sale.taxUsd)}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {sale.cashier} {sale.customer ? `- ${sale.customer}` : ""}
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-zinc-500">
                        <span>Taxable {currency(sale.taxableUsd)}</span>
                        <span>Total {currency(sale.totalUsd)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No tax collected today.</p>
              )}
            </InfoPanel>
            <InfoPanel id="customer-payments" title="Customer Payments">
              {reports.customerPayments.length ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                  {reports.customerPayments.map((payment) => (
                    <div key={payment.id} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{payment.customer}</span>
                        <span className="font-semibold text-teal-700">
                          {currency(payment.amountUsd)}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {payment.method} - {payment.receivedBy}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {new Date(payment.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No customer payments recorded yet.</p>
              )}
            </InfoPanel>
            <InfoPanel title="Customer Credit Report">
              <div className="mb-4 grid gap-4 md:grid-cols-3">
                <Metric
                  title="Outstanding"
                  value={currency(reports.ownerDashboard.customerBalanceTotal)}
                  note="Customer balances due"
                />
                <Metric
                  title="Available credit"
                  value={currency(reports.ownerDashboard.customerAvailableCredit)}
                  note="Remaining approved credit"
                />
                <Metric
                  title="Over limit"
                  value={`${reports.ownerDashboard.customerOverLimitCount}`}
                  note="Needs manager review"
                />
              </div>
              {reports.creditReport.length ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {reports.creditReport.map((customer) => (
                    <div key={customer.phone} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{customer.customer}</span>
                        <span
                          className={
                            customer.availableUsd < 0 ? "text-rose-700" : "text-zinc-700"
                          }
                        >
                          {customer.status}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">{customer.phone}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <span>Balance {currency(customer.balanceUsd)}</span>
                        <span>Limit {currency(customer.creditLimitUsd)}</span>
                        <span>Available {currency(customer.availableUsd)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No customer credit balances yet.</p>
              )}
            </InfoPanel>
            <InfoPanel title="Data Export Center">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <ExportButton
                  label="Products"
                  count={products.length}
                  onClick={() => downloadCsv("wint-mart-products.csv", products)}
                />
                <ExportButton
                  label="Customers"
                  count={customers.length}
                  onClick={() => downloadCsv("wint-mart-customers.csv", customers)}
                />
                <ExportButton
                  label="Suppliers"
                  count={suppliers.length}
                  onClick={() => downloadCsv("wint-mart-suppliers.csv", suppliers)}
                />
                <ExportButton
                  label="Recent Sales"
                  count={displayedSales.length}
                  onClick={() => downloadCsv("wint-mart-sales.csv", flattenSales(displayedSales))}
                />
                <ExportButton
                  label="Expenses"
                  count={reports.expenses.length}
                  onClick={() => downloadCsv("wint-mart-expenses.csv", reports.expenses)}
                />
                <ExportButton
                  label="Customer Payments"
                  count={reports.customerPayments.length}
                  onClick={() =>
                    downloadCsv("wint-mart-customer-payments.csv", reports.customerPayments)
                  }
                />
                <ExportButton
                  label="Customer Credit"
                  count={reports.creditReport.length}
                  onClick={() => downloadCsv("wint-mart-customer-credit.csv", reports.creditReport)}
                />
                <ExportButton
                  label="Category Sales"
                  count={reports.categorySales.length}
                  onClick={() => downloadCsv("wint-mart-category-sales.csv", reports.categorySales)}
                />
                <ExportButton
                  label="Hourly Sales"
                  count={reports.hourlySales.length}
                  onClick={() => downloadCsv("wint-mart-hourly-sales.csv", reports.hourlySales)}
                />
                <ExportButton
                  label="Payment Breakdown"
                  count={reports.paymentTotals.length}
                  onClick={() => downloadCsv("wint-mart-payment-breakdown.csv", reports.paymentTotals)}
                />
                <ExportButton
                  label="Profit Margins"
                  count={reports.productMargins.length}
                  onClick={() => downloadCsv("wint-mart-profit-margins.csv", reports.productMargins)}
                />
                <ExportButton
                  label="Tax Report"
                  count={reports.taxReport.length}
                  onClick={() => downloadCsv("wint-mart-tax-report.csv", reports.taxReport)}
                />
                <ExportButton
                  label="Drawer Movements"
                  count={reports.drawerMovements.length}
                  onClick={() =>
                    downloadCsv("wint-mart-drawer-movements.csv", reports.drawerMovements)
                  }
                />
                <ExportButton
                  label="Stock Movements"
                  count={movements.length}
                  onClick={() => downloadCsv("wint-mart-stock-movements.csv", movements)}
                />
                <ExportButton
                  label="Reorder Plan"
                  count={reorderPlan.length}
                  onClick={() => downloadCsv("wint-mart-reorder-plan.csv", reorderPlan)}
                />
                <ExportButton
                  label="Audit Log"
                  count={auditLogs.length}
                  onClick={() => downloadCsv("wint-mart-audit-log.csv", auditLogs)}
                />
              </div>
            </InfoPanel>
            <InfoPanel title="Business Reports">
              <div className="mb-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadCsv("wint-mart-product-sales.csv", reports.productSales)}
                  disabled={!reports.productSales.length}
                  className="h-10 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                >
                  Export Product Sales
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv("wint-mart-cashier-performance.csv", reports.cashierPerformance)
                  }
                  disabled={!reports.cashierPerformance.length}
                  className="h-10 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                >
                  Export Cashiers
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("wint-mart-category-sales.csv", reports.categorySales)}
                  disabled={!reports.categorySales.length}
                  className="h-10 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                >
                  Export Categories
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("wint-mart-hourly-sales.csv", reports.hourlySales)}
                  disabled={!reports.hourlySales.length}
                  className="h-10 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                >
                  Export Hourly
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv("wint-mart-payment-breakdown.csv", reports.paymentTotals)
                  }
                  disabled={!reports.paymentTotals.length}
                  className="h-10 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                >
                  Export Payments
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("wint-mart-profit-margins.csv", reports.productMargins)}
                  disabled={!reports.productMargins.length}
                  className="h-10 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                >
                  Export Margins
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("wint-mart-inventory-value.csv", reports.inventoryValue)}
                  disabled={!reports.inventoryValue.length}
                  className="h-10 rounded border border-zinc-300 px-3 text-sm font-semibold disabled:opacity-40"
                >
                  Export Inventory
                </button>
              </div>
              <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-7">
                <ReportList
                  title="Top Products Today"
                  empty="No product sales today."
                  rows={reports.productSales.slice(0, 5).map((item) => ({
                    key: item.product,
                    label: item.product,
                    value: currency(item.revenueUsd),
                    note: `${item.quantity} sold, ${currency(item.profitUsd)} profit`,
                  }))}
                />
                <ReportList
                  title="Category Sales Today"
                  empty="No category sales today."
                  rows={reports.categorySales.map((item) => ({
                    key: item.category,
                    label: item.category,
                    value: currency(item.revenueUsd),
                    note: `${item.quantity} sold, ${currency(item.profitUsd)} profit`,
                  }))}
                />
                <ReportList
                  title="Sales By Hour"
                  empty="No hourly sales today."
                  rows={reports.hourlySales.map((item) => ({
                    key: item.hour,
                    label: item.hour,
                    value: currency(item.salesUsd),
                    note: `${item.receipts} receipts, ${currency(item.averageReceiptUsd)} average`,
                  }))}
                />
                <ReportList
                  title="Payment Breakdown"
                  empty="No payments today."
                  rows={reports.paymentTotals.map((payment) => ({
                    key: payment.method,
                    label: payment.method,
                    value: currency(payment.amountUsd),
                    note: `${payment.transactions} transactions, ${payment.sharePercent.toFixed(0)}% of sales`,
                  }))}
                />
                <ReportList
                  title="Profit Margin Watch"
                  empty="No margin data."
                  rows={reports.productMargins.slice(0, 5).map((item) => ({
                    key: item.product,
                    label: item.product,
                    value: `${item.marginPercent.toFixed(0)}%`,
                    note: `${currency(item.marginUsd)} margin, ${item.status}`,
                  }))}
                />
                <ReportList
                  title="Cashier Performance"
                  empty="No cashier activity today."
                  rows={reports.cashierPerformance.map((cashier) => ({
                    key: cashier.cashier,
                    label: cashier.cashier,
                    value: currency(cashier.salesUsd),
                    note: `${cashier.transactions} receipts, ${currency(cashier.refundsUsd)} refunds`,
                  }))}
                />
                <ReportList
                  title="Highest Inventory Value"
                  empty="No inventory value data."
                  rows={reports.inventoryValue.slice(0, 5).map((item) => ({
                    key: item.product,
                    label: item.product,
                    value: currency(item.retailValueUsd),
                    note: `${item.stock} in stock, ${currency(item.potentialProfitUsd)} potential profit`,
                  }))}
                />
              </div>
            </InfoPanel>
            <InfoPanel id="daily-closing" title="Daily Closing">
              <div className="grid gap-4 md:grid-cols-3">
                <Metric
                  title="Expected drawer"
                  value={currency(drawerExpectedWithMovementsUsd)}
                  note="Cash sales plus drawer movements"
                />
                <Metric
                  title="Drawer net"
                  value={currency(drawerNetMovementUsd)}
                  note={`${currency(reports.ownerDashboard.drawerPaidIn)} in, ${currency(reports.ownerDashboard.drawerPaidOut + reports.ownerDashboard.drawerCashDrop)} out`}
                />
                <label className="text-sm">
                  <span className="font-medium text-zinc-600">Actual cash counted</span>
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={drawerActualUsd}
                    onChange={(event) => setDrawerActualUsd(Number(event.target.value))}
                    className="mt-1 h-12 w-full rounded border border-zinc-300 bg-white px-3 text-lg font-semibold"
                  />
                </label>
                <Metric
                  title="Variance"
                  value={currency(drawerVarianceUsd)}
                  note={drawerVarianceUsd === 0 ? "Balanced" : "Check cash drawer"}
                />
              </div>
            </InfoPanel>
            <InfoPanel title="Drawer Movements">
              {reports.drawerMovements.length ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                  {reports.drawerMovements.map((movement) => (
                    <div key={movement.id} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{movement.type}</span>
                        <span>{currency(movement.amountUsd)}</span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {movement.createdBy} - {new Date(movement.createdAt).toLocaleString()}
                      </p>
                      {movement.note && <p className="mt-2">{movement.note}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No drawer movements recorded yet.</p>
              )}
            </InfoPanel>
            <InfoPanel title="Shift History">
              {shifts.length ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {shifts.map((shift) => (
                    <div key={shift.id} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{shift.shiftNo}</span>
                        <span
                          className={
                            shift.status === "OPEN" ? "text-teal-700" : "text-zinc-500"
                          }
                        >
                          {shift.status}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">{shift.cashier}</p>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                        <span>Expected {currency(shift.expectedCashUsd)}</span>
                        <span>Variance {currency(shift.varianceUsd ?? 0)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No shifts yet.</p>
              )}
            </InfoPanel>
            <InfoPanel title="Audit Log">
              {auditLogs.length ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {auditLogs.map((audit) => (
                    <div key={audit.id} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{audit.action}</span>
                        <span className="text-xs text-zinc-500">
                          {new Date(audit.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {audit.actor} · {audit.entity}
                      </p>
                      {audit.details && <p className="mt-2">{audit.details}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">No audit events yet.</p>
              )}
            </InfoPanel>
            <InfoPanel title="Sales History">
              <div className="mb-4 grid gap-3 md:grid-cols-[1fr_auto_auto]">
                <label className="text-sm">
                  <span className="font-medium text-zinc-600">Receipt, cashier, customer, or phone</span>
                  <input
                    value={salesSearch}
                    onChange={(event) => setSalesSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") loadSalesHistory();
                    }}
                    placeholder="WM-123456"
                    className="mt-1 h-10 w-full rounded border border-zinc-300 px-3"
                  />
                </label>
                <button
                  type="button"
                  onClick={loadSalesHistory}
                  disabled={dbStatus !== "connected" || !canCheckout}
                  className="self-end h-10 rounded bg-zinc-950 px-4 text-sm font-semibold text-white disabled:bg-zinc-300"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSalesSearch("");
                    setSalesHistory(reports.recentSales);
                    setSalesHistoryMessage("Showing recent receipts.");
                  }}
                  className="self-end h-10 rounded border border-zinc-300 px-4 text-sm font-semibold"
                >
                  Recent
                </button>
              </div>
              {salesHistoryMessage && (
                <p className="mb-3 text-sm font-medium text-zinc-600">{salesHistoryMessage}</p>
              )}
              {displayedSales.length ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {displayedSales.map((sale) => (
                    <div key={sale.id} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{sale.receiptNo}</span>
                        <span className={sale.totalUsd < 0 ? "text-rose-700" : ""}>
                          {currency(sale.totalUsd)}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {sale.paymentMethod} - {sale.cashier}
                      </p>
                      {sale.customer && <p className="text-zinc-500">Customer: {sale.customer}</p>}
                      <p className="mt-2 text-xs text-zinc-500">
                        {new Date(sale.createdAt).toLocaleString()} - {sale.items.length} item
                      </p>
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => previewReceipt(sale)}
                          className="h-9 rounded border border-zinc-300 text-sm font-semibold"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            printReceipt(sale);
                          }}
                          className="h-9 rounded border border-zinc-300 text-sm font-semibold"
                        >
                          Print
                        </button>
                        <button
                          type="button"
                          onClick={() => processReturnForReceipt(sale.receiptNo)}
                          disabled={sale.totalUsd < 0 || !canCheckout}
                          className="h-9 rounded bg-rose-700 text-sm font-semibold text-white disabled:bg-zinc-300"
                        >
                          Refund
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">
                  No receipts found. Complete a checkout or search another receipt.
                </p>
              )}
            </InfoPanel>
            <InfoPanel title="Recent Database Sales">
              {reports.recentSales.length ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                  {reports.recentSales.map((sale) => (
                    <div key={sale.id} className="rounded border border-zinc-200 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{sale.receiptNo}</span>
                        <span>{currency(sale.totalUsd)}</span>
                      </div>
                      <p className="mt-1 text-zinc-500">
                        {sale.paymentMethod} · {sale.cashier}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">
                  No database sales yet. Complete a checkout after PostgreSQL is connected.
                </p>
              )}
            </InfoPanel>
            <InfoPanel title="System Modules">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {modules.map((module) => {
                  const Icon = module.icon;
                  return (
                    <div key={module.label} className="rounded border border-zinc-200 p-4">
                      <Icon className="size-5 text-teal-700" />
                      <p className="mt-3 font-semibold">{module.label}</p>
                      <p className="mt-1 text-sm text-zinc-500">{module.description}</p>
                    </div>
                  );
                })}
              </div>
            </InfoPanel>
          </div>
        )}

        {activeTab === "settings" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            {!canEditSettings && (
              <div className="lg:col-span-2">
                <RestrictedNotice message="Settings require Manager or Owner/Admin login." />
              </div>
            )}
              <InfoPanel title="Store Settings">
              <div className="grid gap-4 sm:grid-cols-2">
                <SettingInput label="Store name" value={settingsForm.storeName} onChange={(value) => setSettingsForm((form) => ({ ...form, storeName: value }))} />
                <NumberInput label="USD to KHR" value={settingsForm.exchangeRate} onChange={(value) => setSettingsForm((form) => ({ ...form, exchangeRate: value }))} />
                <NumberInput label="Receipt width" value={settingsForm.receiptWidthMm} onChange={(value) => setSettingsForm((form) => ({ ...form, receiptWidthMm: value }))} />
                <NumberInput label="Tax rate %" value={settingsForm.taxRatePercent} onChange={(value) => setSettingsForm((form) => ({ ...form, taxRatePercent: value }))} />
                <label className="flex items-center gap-3 rounded border border-zinc-200 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={settingsForm.taxEnabled}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, taxEnabled: event.target.checked }))
                    }
                  />
                  <span className="font-medium text-zinc-600">Enable tax at checkout</span>
                </label>
                <SettingInput label="KHQR bank" value={settingsForm.khqrBankName ?? ""} onChange={(value) => setSettingsForm((form) => ({ ...form, khqrBankName: value }))} />
                <SettingInput label="KHQR account" value={settingsForm.khqrAccountName ?? ""} onChange={(value) => setSettingsForm((form) => ({ ...form, khqrAccountName: value }))} />
                <SettingInput label="Receipt footer" value={settingsForm.receiptFooter} onChange={(value) => setSettingsForm((form) => ({ ...form, receiptFooter: value }))} />
              </div>
              <button
                type="button"
                onClick={saveSettings}
                disabled={dbStatus !== "connected" || !canEditSettings}
                className="mt-4 h-10 rounded bg-teal-700 px-4 font-semibold text-white disabled:bg-zinc-300"
              >
                Save Settings
              </button>
            </InfoPanel>
            <InfoPanel title="Offline Queue">
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setForceOffline((value) => !value)}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded border border-zinc-300 font-semibold"
                >
                  {forceOffline ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
                  {forceOffline ? "Return online" : "Simulate offline"}
                </button>
                <button
                  type="button"
                  onClick={syncOfflineSales}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded bg-teal-700 font-semibold text-white disabled:bg-zinc-300"
                  disabled={
                    !offlineSales.length ||
                    !effectiveOnline ||
                    dbStatus !== "connected" ||
                    !canCheckout
                  }
                >
                  <RefreshCcw className="size-4" />
                  Sync queued sales
                </button>
                {offlineSales.map((sale) => (
                  <div key={sale.id} className="rounded border border-zinc-200 p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="font-semibold">{sale.receiptNo}</span>
                      <span>{currency(sale.totalUsd)}</span>
                    </div>
                    <p className="text-zinc-500">{sale.paymentMethod} · {sale.cashier}</p>
                  </div>
                ))}
              </div>
            </InfoPanel>
          </div>
        )}
      </section>

      <PrintableReceipt receipt={printMode === "receipt" ? lastReceipt : null} />
      <PrintableBarcodeLabels
        product={printMode === "labels" ? selectedLabelProduct : null}
        quantity={labelQuantity}
      />
    </main>
  );
}

function StatusPill({ online }: { online: boolean }) {
  return (
    <span
      className={`inline-flex h-10 items-center gap-2 rounded border px-3 text-sm font-semibold ${
        online
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700"
      }`}
    >
      {online ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
      {online ? "Online" : "Offline queue"}
    </span>
  );
}

function RestrictedNotice({ message }: { message: string }) {
  return (
    <div className="rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
      {message}
    </div>
  );
}

function MoneyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-zinc-600">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function InfoPanel({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28 rounded border border-zinc-200 bg-white shadow-sm">
      <div className="border-b border-zinc-200 p-4">
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Metric({
  title,
  value,
  note,
  compact = false,
}: {
  title: string;
  value: string;
  note: string;
  compact?: boolean;
}) {
  return (
    <div className={`rounded border border-zinc-200 bg-white shadow-sm ${compact ? "p-3" : "p-4"}`}>
      <p className="text-sm font-medium text-zinc-500">{title}</p>
      <p className={`${compact ? "mt-1 text-xl" : "mt-2 text-2xl"} font-semibold`}>{value}</p>
      <p className={`${compact ? "mt-1" : "mt-2"} text-sm text-zinc-500`}>{note}</p>
    </div>
  );
}

function QuickNavStat({
  label,
  value,
  tone = "normal",
  onClick,
}: {
  label: string;
  value: string;
  tone?: "normal" | "warning";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-10 items-center justify-between gap-3 rounded border px-3 text-left text-sm transition ${
        tone === "warning"
          ? "border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-300"
          : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 hover:bg-white"
      }`}
    >
      <span className="font-medium">{label}</span>
      <span className="font-semibold text-zinc-950">{value}</span>
    </button>
  );
}

function QuickActionButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: typeof BadgeDollarSign;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 items-center justify-center gap-2 rounded border border-zinc-200 bg-zinc-50 px-3 text-sm font-semibold text-zinc-700 transition hover:border-zinc-400 hover:bg-white disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-400"
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}

function ReportList({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: { key: string; label: string; value: string; note: string }[];
  empty: string;
}) {
  return (
    <div className="rounded border border-zinc-200 p-3">
      <p className="font-semibold">{title}</p>
      <div className="mt-3 space-y-3">
        {rows.length ? (
          rows.map((row) => (
            <div key={row.key} className="border-b border-zinc-100 pb-3 last:border-0 last:pb-0">
              <div className="flex justify-between gap-3 text-sm">
                <span className="font-medium">{row.label}</span>
                <span className="font-semibold">{row.value}</span>
              </div>
              <p className="mt-1 text-xs text-zinc-500">{row.note}</p>
            </div>
          ))
        ) : (
          <p className="text-sm text-zinc-500">{empty}</p>
        )}
      </div>
    </div>
  );
}

function ExportButton({
  label,
  count,
  onClick,
}: {
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!count}
      className="rounded border border-zinc-200 p-4 text-left text-sm shadow-sm disabled:opacity-40"
    >
      <span className="block font-semibold">{label}</span>
      <span className="mt-1 block text-zinc-500">{count} rows</span>
    </button>
  );
}

function SettingInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="text-sm">
      <span className="font-medium text-zinc-600">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
      />
    </label>
  );
}

function NumberInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="text-sm">
      <span className="font-medium text-zinc-600">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 h-10 w-full rounded border border-zinc-300 bg-white px-3"
      />
    </label>
  );
}

function hasAnyRole(employee: Employee | null, roles: Employee["role"][]) {
  return Boolean(employee && roles.includes(employee.role));
}

function downloadCsv<T extends object>(filename: string, rows: T[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0] as Record<string, unknown>);
  const escapeCell = (value: unknown) =>
    `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => {
      const record = row as Record<string, unknown>;
      return headers.map((header) => escapeCell(record[header])).join(",");
    }),
  ].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function flattenSales(sales: OfflineSale[]) {
  return sales.map((sale) => ({
    receiptNo: sale.receiptNo,
    cashier: sale.cashier,
    customer: sale.customer ?? "",
    paymentMethod: sale.paymentMethod,
    subtotalUsd: sale.subtotalUsd,
    discountUsd: sale.discountUsd,
    taxUsd: sale.taxUsd,
    totalUsd: sale.totalUsd,
    totalKhr: sale.totalKhr,
    itemCount: sale.items.length,
    createdAt: sale.createdAt,
  }));
}

function ReceiptPreview({
  receipt,
  settings,
}: {
  receipt: OfflineSale;
  settings: StoreSettings;
}) {
  return (
    <div className="rounded border border-zinc-200 bg-white p-4 text-sm">
      <div className="text-center">
        <p className="text-lg font-bold">{settings.storeName}</p>
        <p className="text-zinc-500">{receipt.receiptNo}</p>
      </div>
      <div className="mt-3 space-y-1 border-y border-dashed border-zinc-300 py-3">
        {receipt.items.map((item) => (
          <div key={`${receipt.id}-${item.id}`} className="flex justify-between gap-3">
            <span>
              {item.name} x{Math.abs(item.quantity)}
            </span>
            <span>{currency(item.priceUsd * item.quantity)}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-1">
        <MoneyRow label="Payment" value={receipt.paymentMethod} />
        <MoneyRow label="Cashier" value={receipt.cashier} />
        {receipt.customer && <MoneyRow label="Customer" value={receipt.customer} />}
        <MoneyRow label="Tax" value={currency(receipt.taxUsd)} />
        <MoneyRow label="USD total" value={currency(receipt.totalUsd)} />
        <MoneyRow label="KHR total" value={`${khr(receipt.totalKhr)} KHR`} />
      </div>
      <p className="mt-3 text-center text-xs text-zinc-500">{settings.receiptFooter}</p>
    </div>
  );
}

function PrintableReceipt({ receipt }: { receipt: OfflineSale | null }) {
  if (!receipt) return null;
  return (
    <section className="print-receipt">
      <h1>Wint Mart</h1>
      <p>{receipt.receiptNo}</p>
      <p>{new Date(receipt.createdAt).toLocaleString()}</p>
      <p>Cashier: {receipt.cashier}</p>
      {receipt.customer && <p>Customer: {receipt.customer}</p>}
      <hr />
      {receipt.items.map((item) => (
        <div key={item.id} className="receipt-line">
          <span>
            {item.name} x{item.quantity}
          </span>
          <span>{currency(item.priceUsd * item.quantity)}</span>
        </div>
      ))}
      <hr />
      <div className="receipt-line">
        <span>Tax</span>
        <span>{currency(receipt.taxUsd)}</span>
      </div>
      <div className="receipt-line">
        <strong>Total</strong>
        <strong>{currency(receipt.totalUsd)}</strong>
      </div>
      <div className="receipt-line">
        <span>KHR</span>
        <span>{khr(receipt.totalKhr)}</span>
      </div>
      <p>{receipt.paymentMethod}</p>
      <p>Thank you for shopping at Wint Mart</p>
    </section>
  );
}

function PrintableBarcodeLabels({
  product,
  quantity,
}: {
  product: Product | null;
  quantity: number;
}) {
  if (!product) return null;
  return (
    <section className="print-labels">
      {Array.from({ length: quantity }).map((_, index) => (
        <div key={`${product.id}-${index}`} className="barcode-label">
          <p className="label-name">{product.name}</p>
          <div className="barcode-bars" />
          <p className="label-code">{product.barcode}</p>
          <div className="label-meta">
            <span>{product.sku}</span>
            <strong>{currency(product.priceUsd)}</strong>
          </div>
        </div>
      ))}
    </section>
  );
}
