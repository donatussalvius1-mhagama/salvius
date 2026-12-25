import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Settings,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppData,
  Customer,
  DebtPayment,
  Expense,
  NavTab,
  Product,
  Sale,
  StaffMember,
  StoreSettings,
} from './types';
import { createSeedData } from './data/seed';
import { formatQty, generateId } from './utils/format';
import DashboardView from './components/DashboardView';
import PosView from './components/PosView';
import InventoryView from './components/InventoryView';
import CustomersView from './components/CustomersView';
import ExpensesView from './components/ExpensesView';
import ReportsView from './components/ReportsView';
import SettingsView from './components/SettingsView';
import ReceiptModal from './components/ReceiptModal';

const STORAGE_KEY = 'dukakit_pos_data_v1';

function loadInitialData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && Array.isArray(parsed.products) && parsed.settings) {
        if (parsed.settings.shopName === 'Duka la Amani') {
          parsed.settings.shopName = 'Duka la Salvius';
        }
        return parsed;
      }
    }
  } catch {
    // Fallback to seed data if storage is unavailable or corrupted
  }
  return createSeedData();
}

export default function App() {
  const [data, setData] = useState<AppData>(loadInitialData);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [restockProductId, setRestockProductId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const lang = data.settings.language;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data]);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const navItems: { id: NavTab; sw: string; en: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', sw: 'Dashibodi', en: 'Dashboard', icon: LayoutDashboard },
    { id: 'pos', sw: 'Mauzo (POS)', en: 'Point of Sale', icon: ShoppingCart },
    { id: 'inventory', sw: 'Stoo / Bidhaa', en: 'Inventory', icon: Package },
    { id: 'customers', sw: 'Wateja & Madeni', en: 'Customers & Debt', icon: Users },
    { id: 'expenses', sw: 'Matumizi', en: 'Expenses', icon: Wallet },
    { id: 'reports', sw: 'Ripoti & Risiti', en: 'Reports', icon: BarChart3 },
    { id: 'settings', sw: 'Mipangilio', en: 'Settings', icon: Settings },
  ];

  const activeNav = navItems.find((n) => n.id === activeTab) || navItems[0];
  const activeCashier =
    data.staff.find((s) => s.id === data.settings.activeCashierId) || data.staff[0];

  const lowStockCount = useMemo(
    () => data.products.filter((p) => p.stock <= p.minStock).length,
    [data.products]
  );

  // Handlers
  const handleCompleteSale = (sale: Sale) => {
    setData((prev) => {
      const updatedProducts = prev.products.map((p) => {
        const line = sale.items.find((it) => it.productId === p.id);
        if (!line) return p;
        return {
          ...p,
          stock: Math.max(0, Math.round((p.stock - line.quantity) * 1000) / 1000),
          updatedAt: sale.date,
        };
      });
      return {
        ...prev,
        products: updatedProducts,
        sales: [sale, ...prev.sales],
        receiptSeq: prev.receiptSeq + 1,
      };
    });
    setReceiptSale(sale);
    notify(
      lang === 'sw'
        ? `Mauzo ${sale.receiptNo} yamekamilika.`
        : `Sale ${sale.receiptNo} completed.`
    );
  };

  const handleVoidSale = (saleId: string) => {
    const target = data.sales.find((s) => s.id === saleId);
    if (!target) return;
    setData((prev) => {
      const restoredProducts = prev.products.map((p) => {
        const line = target.items.find((it) => it.productId === p.id);
        if (!line) return p;
        return {
          ...p,
          stock: Math.round((p.stock + line.quantity) * 1000) / 1000,
          updatedAt: new Date().toISOString(),
        };
      });
      return {
        ...prev,
        products: restoredProducts,
        sales: prev.sales.filter((s) => s.id !== saleId),
      };
    });
    notify(
      lang === 'sw'
        ? `Muamala ${target.receiptNo} umefutwa na stoo imerudishwa.`
        : `Sale ${target.receiptNo} voided and stock restored.`
    );
  };

  const handleSaveProduct = (product: Product, isNew: boolean) => {
    setData((prev) => ({
      ...prev,
      products: isNew
        ? [product, ...prev.products]
        : prev.products.map((p) => (p.id === product.id ? product : p)),
    }));
    notify(
      isNew
        ? lang === 'sw'
          ? `Bidhaa "${product.name}" imeongezwa.`
          : `Added "${product.name}".`
        : lang === 'sw'
          ? `Bidhaa "${product.name}" imesasishwa.`
          : `Updated "${product.name}".`
    );
  };

  const handleDeleteProduct = (productId: string) => {
    setData((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
    notify(lang === 'sw' ? 'Bidhaa imeondolewa.' : 'Product deleted.');
  };

  const handleRestockProduct = (
    productId: string,
    addQty: number,
    reason: string,
    newCost?: number
  ) => {
    const product = data.products.find((p) => p.id === productId);
    if (!product) return;
    setData((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId
          ? {
              ...p,
              stock: Math.round((p.stock + addQty) * 1000) / 1000,
              costPrice: newCost !== undefined ? newCost : p.costPrice,
              updatedAt: new Date().toISOString(),
            }
          : p
      ),
      stockLogs: [
        {
          id: generateId('log'),
          productId,
          productName: product.name,
          delta: addQty,
          reason,
          date: new Date().toISOString(),
        },
        ...prev.stockLogs,
      ],
    }));
    notify(
      lang === 'sw'
        ? `Stoo ya ${product.name} imeongezwa (+${formatQty(addQty)} ${product.unit}).`
        : `Restocked ${product.name} (+${formatQty(addQty)} ${product.unit}).`
    );
  };

  const handleSaveCustomer = (customer: Customer, isNew: boolean) => {
    setData((prev) => ({
      ...prev,
      customers: isNew
        ? [customer, ...prev.customers]
        : prev.customers.map((c) => (c.id === customer.id ? customer : c)),
    }));
    notify(
      isNew
        ? lang === 'sw'
          ? `Mteja "${customer.name}" ameongezwa.`
          : `Customer "${customer.name}" added.`
        : lang === 'sw'
          ? `Taarifa za "${customer.name}" zimesasishwa.`
          : `Updated "${customer.name}".`
    );
  };

  const handleDeleteCustomer = (customerId: string) => {
    setData((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== customerId),
    }));
    notify(lang === 'sw' ? 'Mteja ameondolewa.' : 'Customer removed.');
  };

  const handleRecordDebtPayment = (payment: DebtPayment) => {
    setData((prev) => ({
      ...prev,
      debtPayments: [payment, ...prev.debtPayments],
    }));
    notify(
      lang === 'sw'
        ? `Malipo ya deni ya ${payment.customerName} yamerekodiwa.`
        : `Payment recorded for ${payment.customerName}.`
    );
  };

  const handleAddExpense = (expense: Expense) => {
    setData((prev) => ({
      ...prev,
      expenses: [expense, ...prev.expenses],
    }));
    notify(lang === 'sw' ? 'Matumizi yamehifadhiwa.' : 'Expense saved.');
  };

  const handleDeleteExpense = (expenseId: string) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
    notify(lang === 'sw' ? 'Matumizi yamefutwa.' : 'Expense deleted.');
  };

  const handleUpdateSettings = (settings: StoreSettings) => {
    setData((prev) => ({ ...prev, settings }));
  };

  const handleAddStaff = (member: StaffMember) => {
    setData((prev) => ({ ...prev, staff: [...prev.staff, member] }));
    notify(
      lang === 'sw'
        ? `Muuzaji "${member.name}" ameongezwa.`
        : `Staff "${member.name}" added.`
    );
  };

  const handleDeleteStaff = (staffId: string) => {
    setData((prev) => {
      const nextStaff = prev.staff.filter((s) => s.id !== staffId);
      const nextCashierId =
        prev.settings.activeCashierId === staffId
          ? nextStaff[0]?.id || ''
          : prev.settings.activeCashierId;
      return {
        ...prev,
        staff: nextStaff,
        settings: { ...prev.settings, activeCashierId: nextCashierId },
      };
    });
  };

  const handleResetDemo = () => {
    const fresh = createSeedData();
    setData(fresh);
    notify(lang === 'sw' ? 'Data za mfano zimerejeshwa.' : 'Demo data restored.');
  };

  const handleClearAll = () => {
    setData((prev) => ({
      ...prev,
      products: [],
      customers: [],
      sales: [],
      debtPayments: [],
      expenses: [],
      stockLogs: [],
      receiptSeq: 1001,
    }));
    notify(lang === 'sw' ? 'Data zote zimefutwa.' : 'All records cleared.');
  };

  const receiptCustomerPhone = receiptSale?.customerId
    ? data.customers.find((c) => c.id === receiptSale.customerId)?.phone
    : undefined;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <button
          type="button"
          onClick={() => {
            setActiveTab('dashboard');
            setMobileMenuOpen(false);
          }}
          className="truncate text-left text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          {data.settings.shopName}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {lang === 'sw' ? item.sw : item.en}
              </span>
              {item.id === 'inventory' && lowStockCount > 0 && (
                <span className="font-mono text-[11px] opacity-80 tabular-nums">
                  {lowStockCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 px-5 py-4 text-xs">
        <div className="truncate font-medium text-white">{data.settings.shopName}</div>
        <div className="mt-0.5 truncate text-slate-400">
          {activeCashier?.name || 'Admin'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-base font-semibold text-slate-900">
              {lang === 'sw' ? activeNav.sw : activeNav.en}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden text-xs text-slate-500 sm:inline whitespace-nowrap shrink-0">
              {activeCashier?.name}
            </span>
            {activeTab !== 'pos' && (
              <button
                type="button"
                onClick={() => setActiveTab('pos')}
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                {lang === 'sw' ? 'Mauzo Mapya' : 'New Sale'}
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              data={data}
              onNavigate={setActiveTab}
              onOpenReceipt={setReceiptSale}
              onQuickRestock={(pid) => {
                setRestockProductId(pid);
                setActiveTab('inventory');
              }}
            />
          )}
          {activeTab === 'pos' && (
            <PosView
              data={data}
              onCompleteSale={handleCompleteSale}
              onQuickAddCustomer={(c) => handleSaveCustomer(c, true)}
              onNotify={notify}
            />
          )}
          {activeTab === 'inventory' && (
            <InventoryView
              data={data}
              initialRestockProductId={restockProductId}
              onClearInitialRestock={() => setRestockProductId(null)}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onRestockProduct={handleRestockProduct}
            />
          )}
          {activeTab === 'customers' && (
            <CustomersView
              data={data}
              onSaveCustomer={handleSaveCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onRecordDebtPayment={handleRecordDebtPayment}
            />
          )}
          {activeTab === 'expenses' && (
            <ExpensesView
              data={data}
              onAddExpense={handleAddExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )}
          {activeTab === 'reports' && (
            <ReportsView
              data={data}
              onOpenReceipt={setReceiptSale}
              onVoidSale={handleVoidSale}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView
              data={data}
              onUpdateSettings={handleUpdateSettings}
              onAddStaff={handleAddStaff}
              onDeleteStaff={handleDeleteStaff}
              onImportData={setData}
              onResetDemo={handleResetDemo}
              onClearAll={handleClearAll}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {receiptSale && (
        <ReceiptModal
          sale={receiptSale}
          settings={data.settings}
          customerPhone={receiptCustomerPhone}
          onClose={() => setReceiptSale(null)}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
