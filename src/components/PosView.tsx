import { useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag, Smartphone, Trash2, UserPlus } from 'lucide-react';
import type {
  AppData,
  Customer,
  MobileMoneyProvider,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
} from '../types';
import { PAYMENT_LABELS, formatMoney, formatQty, generateId } from '../utils/format';
import MobileMoneyModal from './MobileMoneyModal';

interface CartLine {
  product: Product;
  quantity: string; // string allows smooth decimal typing (e.g. "0.25", "1.5")
  lineDiscount: string;
}

interface PosViewProps {
  data: AppData;
  onCompleteSale: (sale: Sale) => void;
  onQuickAddCustomer: (customer: Customer) => void;
  onNotify: (msg: string) => void;
}

export default function PosView({
  data,
  onCompleteSale,
  onQuickAddCustomer,
  onNotify,
}: PosViewProps) {
  const { products, customers, staff, settings, receiptSeq } = data;
  const lang = settings.language;

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [globalDiscount, setGlobalDiscount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('taslimu');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [saleNote, setSaleNote] = useState('');
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [showMobilePay, setShowMobilePay] = useState(false);

  const isMobileMoneyMethod =
    paymentMethod === 'mpesa' ||
    paymentMethod === 'tigopesa' ||
    paymentMethod === 'airtelmoney' ||
    paymentMethod === 'halopesa';

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ['ALL', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = category === 'ALL' || p.category === category;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [products, search, category]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      onNotify(
        lang === 'sw'
          ? `${product.name} imeisha stoo.`
          : `${product.name} is out of stock.`
      );
      return;
    }
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        const nextQty = (parseFloat(existing.quantity) || 0) + 1;
        if (nextQty > product.stock) {
          onNotify(
            lang === 'sw'
              ? `Idadi inazidi stoo iliyopo (${formatQty(product.stock)} ${product.unit}).`
              : `Quantity exceeds stock (${formatQty(product.stock)} ${product.unit}).`
          );
          return prev;
        }
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: formatQty(nextQty) } : l
        );
      }
      const defaultQty = product.stock < 1 ? formatQty(product.stock) : '1';
      return [...prev, { product, quantity: defaultQty, lineDiscount: '' }];
    });
  };

  const updateLineQty = (productId: string, raw: string) => {
    if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
    setCart((prev) =>
      prev.map((l) => (l.product.id === productId ? { ...l, quantity: raw } : l))
    );
  };

  const stepLineQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const curr = parseFloat(l.quantity) || 0;
        const next = Math.max(0.25, Math.round((curr + delta) * 1000) / 1000);
        if (next > l.product.stock) {
          return { ...l, quantity: formatQty(l.product.stock) };
        }
        return { ...l, quantity: formatQty(next) };
      })
    );
  };

  const removeLine = (productId: string) => {
    setCart((prev) => prev.filter((l) => l.product.id !== productId));
  };

  const summary = useMemo(() => {
    let subtotal = 0;
    let totalCost = 0;
    cart.forEach((l) => {
      const qty = Math.max(0, parseFloat(l.quantity) || 0);
      const disc = Math.max(0, parseFloat(l.lineDiscount) || 0);
      subtotal += Math.max(0, qty * l.product.sellPrice - disc);
      totalCost += qty * l.product.costPrice;
    });
    const discount = Math.max(0, parseFloat(globalDiscount) || 0);
    const total = Math.max(0, subtotal - discount);
    const profit = total - totalCost;
    const paid =
      amountPaidInput === ''
        ? paymentMethod === 'deni'
          ? 0
          : total
        : Math.max(0, parseFloat(amountPaidInput) || 0);
    const change = paymentMethod === 'deni' ? Math.max(0, paid - total) : Math.max(0, paid - total);
    const debtAmount = paymentMethod === 'deni' ? Math.max(0, total - paid) : 0;

    return { subtotal, discount, total, totalCost, profit, paid, change, debtAmount };
  }, [cart, globalDiscount, amountPaidInput, paymentMethod]);

  const finalizeSale = (overrideMethod?: PaymentMethod, paymentRef?: string) => {
    if (cart.length === 0) {
      onNotify(lang === 'sw' ? 'Ongeza bidhaa kwenye kikapu kwanza.' : 'Add items to cart first.');
      return false;
    }

    const items: SaleItem[] = [];
    for (const l of cart) {
      const qty = parseFloat(l.quantity) || 0;
      if (qty <= 0) {
        onNotify(
          lang === 'sw'
            ? `Weka idadi sahihi kwa ${l.product.name}.`
            : `Enter a valid quantity for ${l.product.name}.`
        );
        return false;
      }
      if (qty > l.product.stock) {
        onNotify(
          lang === 'sw'
            ? `${l.product.name}: stoo ni ${formatQty(l.product.stock)} ${l.product.unit} tu.`
            : `${l.product.name}: only ${formatQty(l.product.stock)} ${l.product.unit} left.`
        );
        return false;
      }
      const disc = Math.max(0, parseFloat(l.lineDiscount) || 0);
      const lineTotal = Math.max(0, qty * l.product.sellPrice - disc);
      const lineCost = qty * l.product.costPrice;
      items.push({
        productId: l.product.id,
        name: l.product.name,
        unit: l.product.unit,
        quantity: qty,
        costPrice: l.product.costPrice,
        sellPrice: l.product.sellPrice,
        lineDiscount: disc,
        lineTotal,
        lineProfit: lineTotal - lineCost,
      });
    }

    const methodToUse = overrideMethod || paymentMethod;
    const paidAmount = paymentRef ? summary.total : summary.paid;
    const changeAmount = paymentRef ? 0 : summary.change;
    const debtAmt = paymentRef ? 0 : summary.debtAmount;

    if (methodToUse === 'deni' && !selectedCustomerId) {
      onNotify(
        lang === 'sw'
          ? 'Tafadhali chagua mteja kwa mauzo ya deni (mkopo).'
          : 'Please select a customer for credit sales.'
      );
      return false;
    }

    if (methodToUse !== 'deni' && paidAmount < summary.total) {
      onNotify(
        lang === 'sw'
          ? 'Kiasi kilicholipwa ni kidogo kuliko jumla. Chagua "Deni (Mkopo)" kama ni malipo ya nusu.'
          : 'Amount paid is less than total. Choose Credit if selling on partial payment.'
      );
      return false;
    }

    const activeCashier =
      staff.find((s) => s.id === settings.activeCashierId) || staff[0] || {
        id: 'stf_default',
        name: 'Admin',
      };
    const customer = customers.find((c) => c.id === selectedCustomerId);

    const sale: Sale = {
      id: generateId('sal'),
      receiptNo: `DK-${receiptSeq}`,
      date: new Date().toISOString(),
      items,
      subtotal: summary.subtotal,
      discount: summary.discount,
      total: summary.total,
      totalCost: summary.totalCost,
      profit: summary.profit,
      paymentMethod: methodToUse,
      paymentRef,
      amountPaid: paidAmount,
      change: changeAmount,
      debtAmount: debtAmt,
      customerId: customer?.id,
      customerName: customer?.name,
      cashierId: activeCashier.id,
      cashierName: activeCashier.name,
      note: saleNote.trim() || undefined,
    };

    onCompleteSale(sale);
    setCart([]);
    setGlobalDiscount('');
    setAmountPaidInput('');
    setSaleNote('');
    setSelectedCustomerId('');
    setPaymentMethod('taslimu');
    setMobileCartOpen(false);
    return true;
  };

  const handleCheckout = () => {
    finalizeSale();
  };

  const handleOpenMobilePay = () => {
    if (cart.length === 0) {
      onNotify(lang === 'sw' ? 'Ongeza bidhaa kwenye kikapu kwanza.' : 'Add items to cart first.');
      return;
    }
    if (summary.total < 100) {
      onNotify(
        lang === 'sw'
          ? 'Kiasi cha chini kwa malipo ya simu ni TZS 100.'
          : 'Minimum mobile money amount is TZS 100.'
      );
      return;
    }
    for (const l of cart) {
      const qty = parseFloat(l.quantity) || 0;
      if (qty <= 0 || qty > l.product.stock) {
        onNotify(
          lang === 'sw'
            ? `Angalia idadi ya ${l.product.name} (stoo: ${formatQty(l.product.stock)} ${l.product.unit}).`
            : `Check quantity for ${l.product.name} (stock: ${formatQty(l.product.stock)} ${l.product.unit}).`
        );
        return;
      }
    }
    setShowMobilePay(true);
  };

  const handleSaveQuickCustomer = () => {
    if (!newCustName.trim()) return;
    const cust: Customer = {
      id: generateId('cst'),
      name: newCustName.trim(),
      phone: newCustPhone.trim(),
      address: '',
      createdAt: new Date().toISOString(),
    };
    onQuickAddCustomer(cust);
    setSelectedCustomerId(cust.id);
    setNewCustName('');
    setNewCustPhone('');
    setShowQuickCustomer(false);
  };

  const cartPanel = (
    <div className="flex h-full flex-col rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-teal-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Kikapu cha Mauzo' : 'Current Sale'}
          </h2>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {cart.length} {lang === 'sw' ? 'aina' : 'items'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4 max-h-[340px] lg:max-h-[380px]">
        {cart.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            {lang === 'sw'
              ? 'Bonyeza bidhaa upande wa kushoto kuiongeza hapa.'
              : 'Click a product on the left to add it to the sale.'}
          </div>
        ) : (
          cart.map((line) => {
            const qty = parseFloat(line.quantity) || 0;
            const lineTotal = Math.max(0, qty * line.product.sellPrice - (parseFloat(line.lineDiscount) || 0));
            return (
              <div key={line.product.id} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">
                      {line.product.name}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatMoney(line.product.sellPrice, settings.currency)} / {line.product.unit} ·{' '}
                      {lang === 'sw' ? 'Stoo' : 'Stock'}: {formatQty(line.product.stock)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(line.product.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={lang === 'sw' ? 'Ondoa' : 'Remove'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepLineQty(line.product.id, -0.5)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={line.quantity}
                      onChange={(e) => updateLineQty(line.product.id, e.target.value)}
                      className="h-7 w-16 rounded border border-slate-200 bg-slate-50 px-1.5 text-center font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                      aria-label={`${line.product.name} quantity`}
                    />
                    <button
                      type="button"
                      onClick={() => stepLineQty(line.product.id, 0.5)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <span className="ml-1 text-[11px] text-slate-500">{line.product.unit}</span>
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatMoney(lineTotal, settings.currency)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Checkout controls */}
      <div className="space-y-3 border-t border-slate-200 bg-slate-50/70 p-4">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              {lang === 'sw' ? 'Punguzo' : 'Discount'} ({settings.currency})
            </label>
            <input
              type="number"
              min="0"
              value={globalDiscount}
              onChange={(e) => setGlobalDiscount(e.target.value)}
              placeholder="0"
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              {lang === 'sw' ? 'Njia ya Malipo' : 'Payment Method'}
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => {
                const next = e.target.value as PaymentMethod;
                setPaymentMethod(next);
                if (next === 'deni') setAmountPaidInput('0');
                else setAmountPaidInput('');
              }}
              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_LABELS[m][lang]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Customer selector */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-600">
              {lang === 'sw' ? 'Mteja' : 'Customer'}{' '}
              {paymentMethod === 'deni' && (
                <span className="text-rose-700">*</span>
              )}
            </label>
            <button
              type="button"
              onClick={() => setShowQuickCustomer((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
            >
              <UserPlus className="h-3 w-3" />
              {lang === 'sw' ? 'Mteja Mpya' : 'New Customer'}
            </button>
          </div>
          {showQuickCustomer ? (
            <div className="space-y-2 rounded-md border border-slate-200 bg-white p-2.5">
              <input
                type="text"
                placeholder={lang === 'sw' ? 'Jina la mteja' : 'Customer name'}
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                className="w-full rounded border border-slate-200 px-2 py-1 text-xs focus:border-teal-600 focus:outline-none"
              />
              <input
                type="text"
                placeholder={lang === 'sw' ? 'Namba ya simu' : 'Phone number'}
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                className="w-full rounded border border-slate-200 px-2 py-1 text-xs focus:border-teal-600 focus:outline-none"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowQuickCustomer(false)}
                  className="rounded px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                >
                  {lang === 'sw' ? 'Ghairi' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuickCustomer}
                  className="rounded bg-teal-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-800"
                >
                  {lang === 'sw' ? 'Hifadhi' : 'Save'}
                </button>
              </div>
            </div>
          ) : (
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="">
                {paymentMethod === 'deni'
                  ? lang === 'sw'
                    ? '-- Chagua mteja --'
                    : '-- Select customer --'
                  : lang === 'sw'
                    ? 'Mteja wa Kawaida (si lazima)'
                    : 'Walk-in Customer (optional)'}
              </option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600">
            {paymentMethod === 'deni'
              ? lang === 'sw'
                ? 'Kiasi Alicholipa Sasa'
                : 'Initial Payment Now'
              : lang === 'sw'
                ? 'Kiasi Alichotoa Mteja'
                : 'Amount Tendered'}
          </label>
          <input
            type="number"
            min="0"
            value={amountPaidInput}
            onChange={(e) => setAmountPaidInput(e.target.value)}
            placeholder={String(Math.round(paymentMethod === 'deni' ? 0 : summary.total))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="space-y-1 border-t border-slate-200 pt-2.5 text-xs tabular-nums">
          <div className="flex justify-between text-slate-600">
            <span>{lang === 'sw' ? 'Jumla Ndogo' : 'Subtotal'}</span>
            <span className="font-mono">{formatMoney(summary.subtotal, settings.currency)}</span>
          </div>
          {summary.discount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{lang === 'sw' ? 'Punguzo' : 'Discount'}</span>
              <span className="font-mono">−{formatMoney(summary.discount, settings.currency)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-slate-900">
            <span>{lang === 'sw' ? 'JUMLA' : 'TOTAL'}</span>
            <span className="font-mono">{formatMoney(summary.total, settings.currency)}</span>
          </div>
          {summary.change > 0 && (
            <div className="flex justify-between font-medium text-emerald-700">
              <span>{lang === 'sw' ? 'Chenji' : 'Change'}</span>
              <span className="font-mono">{formatMoney(summary.change, settings.currency)}</span>
            </div>
          )}
          {summary.debtAmount > 0 && (
            <div className="flex justify-between font-medium text-rose-700">
              <span>{lang === 'sw' ? 'Salio la Deni' : 'Debt Balance'}</span>
              <span className="font-mono">{formatMoney(summary.debtAmount, settings.currency)}</span>
            </div>
          )}
        </div>

        {isMobileMoneyMethod && (
          <button
            type="button"
            onClick={handleOpenMobilePay}
            disabled={cart.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-teal-700 bg-teal-50 py-2.5 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Smartphone className="h-4 w-4" />
            {lang === 'sw'
              ? `Tuma Ombi la ${PAYMENT_LABELS[paymentMethod][lang]} (Push)`
              : `Send ${PAYMENT_LABELS[paymentMethod][lang]} Prompt`}
          </button>
        )}

        <button
          type="button"
          onClick={handleCheckout}
          disabled={cart.length === 0}
          className="w-full rounded-md bg-teal-700 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {isMobileMoneyMethod
            ? lang === 'sw'
              ? 'Rekodi Malipo (Tayari Amelipa)'
              : 'Record as Already Paid'
            : lang === 'sw'
              ? 'Kamilisha Mauzo na Toa Risiti'
              : 'Complete Sale & Print Receipt'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Product Grid */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === 'sw'
                    ? 'Tafuta bidhaa kwa jina au SKU...'
                    : 'Search product by name or SKU...'
                }
                className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setMobileCartOpen((v) => !v)}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white lg:hidden whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              {lang === 'sw' ? 'Kikapu' : 'Cart'} ({cart.length}) ·{' '}
              {formatMoney(summary.total, settings.currency)}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {cat === 'ALL' ? (lang === 'sw' ? 'Zote' : 'All') : cat}
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            {lang === 'sw'
              ? 'Inasaidia vipimo vya desimali kama 0.25 kg, 0.5 lita, au 1.5 mita moja kwa moja kwenye kikapu.'
              : 'Supports decimal units such as 0.25 kg, 0.5 lita, or 1.5 mita right inside the cart.'}
          </p>

          {filteredProducts.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              {lang === 'sw' ? 'Hakuna bidhaa iliyopatikana.' : 'No matching products found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((p) => {
                const out = p.stock <= 0;
                const low = !out && p.stock <= p.minStock;
                const inCart = cart.find((c) => c.product.id === p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    disabled={out}
                    className={`flex flex-col justify-between rounded-lg border p-4 text-left transition-colors ${
                      out
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-70'
                        : inCart
                          ? 'border-teal-600 bg-teal-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          {p.category} · <span className="font-mono">{p.sku}</span>
                        </span>
                        {inCart && (
                          <span className="font-mono text-[11px] font-semibold text-teal-700 tabular-nums">
                            ×{inCart.quantity}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-sm font-semibold text-slate-900">{p.name}</div>
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div>
                        <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatMoney(p.sellPrice, settings.currency)}
                        </div>
                        <div className="text-[11px] text-slate-500">/ {p.unit}</div>
                      </div>
                      <div
                        className={`text-[11px] font-medium tabular-nums ${
                          out ? 'text-rose-700' : low ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {out
                          ? lang === 'sw'
                            ? 'Imeisha'
                            : 'Out'
                          : `${formatQty(p.stock)} ${p.unit}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Cart */}
        <div className="hidden lg:block lg:col-span-4">
          <div className="sticky top-20">{cartPanel}</div>
        </div>
      </div>

      {/* Mobile Cart Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-900/50 lg:hidden">
          <div className="max-h-[90vh] w-full overflow-y-auto rounded-t-xl bg-white p-3">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="rounded px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                {lang === 'sw' ? 'Funga' : 'Close'}
              </button>
            </div>
            {cartPanel}
          </div>
        </div>
      )}

      <MobileMoneyModal
        open={showMobilePay}
        amount={summary.total}
        currency={settings.currency}
        reference={`DK-${receiptSeq}`}
        description={`Mauzo (${cart.length} bidhaa)`}
        defaultProvider={
          isMobileMoneyMethod ? (paymentMethod as MobileMoneyProvider) : 'mpesa'
        }
        defaultPhone={
          customers.find((c) => c.id === selectedCustomerId)?.phone || ''
        }
        customerName={
          customers.find((c) => c.id === selectedCustomerId)?.name || ''
        }
        lang={lang}
        onSuccess={(provider, externalRef) => {
          setShowMobilePay(false);
          finalizeSale(provider, externalRef);
        }}
        onClose={() => setShowMobilePay(false)}
      />
    </div>
  );
}
