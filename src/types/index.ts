export type Language = 'sw' | 'en';

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'customers'
  | 'expenses'
  | 'reports'
  | 'settings';

export type UnitType = 'pcs' | 'kg' | 'lita' | 'mita' | 'boksi' | 'pakiti' | 'chupa' | 'mfuko';

export type PaymentMethod =
  | 'taslimu'
  | 'mpesa'
  | 'tigopesa'
  | 'airtelmoney'
  | 'halopesa'
  | 'benki'
  | 'deni';

export type MobileMoneyProvider = 'mpesa' | 'tigopesa' | 'airtelmoney' | 'halopesa';

export interface Product {
  id: string;
  name: string;
  category: string;
  sku: string;
  unit: UnitType;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  note?: string;
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  name: string;
  unit: UnitType;
  quantity: number;
  costPrice: number;
  sellPrice: number;
  lineDiscount: number;
  lineTotal: number;
  lineProfit: number;
}

export interface Sale {
  id: string;
  receiptNo: string;
  date: string; // ISO string
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  amountPaid: number;
  change: number;
  debtAmount: number;
  customerId?: string;
  customerName?: string;
  cashierId: string;
  cashierName: string;
  note?: string;
}

export interface DebtPayment {
  id: string;
  customerId: string;
  customerName: string;
  amount: number;
  method: Exclude<PaymentMethod, 'deni'>;
  paymentRef?: string;
  date: string;
  note?: string;
  receivedBy: string;
}

export type ExpenseCategory =
  | 'kodi'
  | 'umeme'
  | 'maji'
  | 'usafiri'
  | 'mshahara'
  | 'manunuzi'
  | 'mengineyo';

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  method: Exclude<PaymentMethod, 'deni'>;
  recordedBy: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: 'admin' | 'cashier';
  phone: string;
}

export interface StoreSettings {
  shopName: string;
  address: string;
  phone: string;
  tinNumber: string;
  receiptFooter: string;
  currency: string;
  language: Language;
  activeCashierId: string;
}

export interface StockLog {
  id: string;
  productId: string;
  productName: string;
  delta: number;
  reason: string;
  date: string;
}

export interface AppData {
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  debtPayments: DebtPayment[];
  expenses: Expense[];
  staff: StaffMember[];
  stockLogs: StockLog[];
  settings: StoreSettings;
  receiptSeq: number;
}
