import { useMemo, useState } from 'react';
import {
  Banknote,
  Download,
  History,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppData,
  Customer,
  DebtPayment,
  MobileMoneyProvider,
  PaymentMethod,
} from '../types';
import {
  PAYMENT_LABELS,
  buildWhatsAppHref,
  exportToCsv,
  formatDateTime,
  formatMoney,
  generateId,
} from '../utils/format';
import MobileMoneyModal from './MobileMoneyModal';

interface CustomersViewProps {
  data: AppData;
  onSaveCustomer: (customer: Customer, isNew: boolean) => void;
  onDeleteCustomer: (customerId: string) => void;
  onRecordDebtPayment: (payment: DebtPayment) => void;
}

export default function CustomersView({
  data,
  onSaveCustomer,
  onDeleteCustomer,
  onRecordDebtPayment,
}: CustomersViewProps) {
  const { customers, sales, debtPayments, staff, settings } = data;
  const lang = settings.language;

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'debtors'>('all');

  const [showCustForm, setShowCustForm] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');

  const [payTarget, setPayTarget] = useState<{ customer: Customer; balance: number } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<Exclude<PaymentMethod, 'deni'>>('taslimu');
  const [payNote, setPayNote] = useState('');
  const [showMobileDebtPay, setShowMobileDebtPay] = useState(false);

  const isDebtMobileMethod =
    payMethod === 'mpesa' ||
    payMethod === 'tigopesa' ||
    payMethod === 'airtelmoney' ||
    payMethod === 'halopesa';

  const [historyTarget, setHistoryTarget] = useState<Customer | null>(null);

  const enrichedCustomers = useMemo(() => {
    return customers.map((c) => {
      const custSales = sales.filter((s) => s.customerId === c.id);
      const custPays = debtPayments.filter((p) => p.customerId === c.id);
      const totalBought = custSales.reduce((a, s) => a + s.total, 0);
      const totalDebtIssued = custSales.reduce((a, s) => a + s.debtAmount, 0);
      const totalDebtPaid = custPays.reduce((a, p) => a + p.amount, 0);
      const balance = Math.max(0, totalDebtIssued - totalDebtPaid);
      return {
        customer: c,
        salesCount: custSales.length,
        totalBought,
        totalDebtIssued,
        totalDebtPaid,
        balance,
      };
    });
  }, [customers, sales, debtPayments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedCustomers
      .filter((row) => {
        if (filterMode === 'debtors' && row.balance <= 0) return false;
        if (
          q &&
          !row.customer.name.toLowerCase().includes(q) &&
          !row.customer.phone.toLowerCase().includes(q) &&
          !row.customer.address.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.balance - a.balance);
  }, [enrichedCustomers, search, filterMode]);

  const totals = useMemo(() => {
    const totalOwed = enrichedCustomers.reduce((a, r) => a + r.balance, 0);
    const debtorCount = enrichedCustomers.filter((r) => r.balance > 0).length;
    const totalCollected = debtPayments.reduce((a, p) => a + p.amount, 0);
    return { totalOwed, debtorCount, totalCollected };
  }, [enrichedCustomers, debtPayments]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setAddress('');
    setNote('');
    setShowCustForm(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setAddress(c.address);
    setNote(c.note || '');
    setShowCustForm(true);
  };

  const handleSaveCust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSaveCustomer(
      {
        id: editing ? editing.id : generateId('cst'),
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        note: note.trim() || undefined,
        createdAt: editing ? editing.createdAt : new Date().toISOString(),
      },
      !editing
    );
    setShowCustForm(false);
  };

  const handleSubmitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const amount = parseFloat(payAmount);
    if (Number.isNaN(amount) || amount <= 0) return;
    const activeCashier = staff.find((s) => s.id === settings.activeCashierId) || staff[0];
    onRecordDebtPayment({
      id: generateId('pay'),
      customerId: payTarget.customer.id,
      customerName: payTarget.customer.name,
      amount: Math.min(amount, payTarget.balance),
      method: payMethod,
      date: new Date().toISOString(),
      note: payNote.trim() || undefined,
      receivedBy: activeCashier?.name || 'Admin',
    });
    setPayTarget(null);
  };

  const handleExportCsv = () => {
    exportToCsv(
      `madeni_wateja_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Jina', 'Simu', 'Eneo', 'Jumla Manunuzi', 'Jumla Madeni', 'Yaliyolipwa', 'Salio la Deni'],
      enrichedCustomers.map((r) => [
        r.customer.name,
        r.customer.phone,
        r.customer.address,
        r.totalBought,
        r.totalDebtIssued,
        r.totalDebtPaid,
        r.balance,
      ])
    );
  };

  const historyItems = useMemo(() => {
    if (!historyTarget) return [];
    const sItems = sales
      .filter((s) => s.customerId === historyTarget.id)
      .map((s) => ({
        id: s.id,
        date: s.date,
        type: 'sale' as const,
        label: `${lang === 'sw' ? 'Mauzo' : 'Sale'} · ${s.receiptNo}`,
        amount: s.total,
        sub:
          s.debtAmount > 0
            ? `${lang === 'sw' ? 'Deni' : 'Debt'}: ${formatMoney(s.debtAmount, settings.currency)}`
            : PAYMENT_LABELS[s.paymentMethod][lang],
      }));
    const pItems = debtPayments
      .filter((p) => p.customerId === historyTarget.id)
      .map((p) => ({
        id: p.id,
        date: p.date,
        type: 'payment' as const,
        label: lang === 'sw' ? 'Malipo ya Deni' : 'Debt Payment',
        amount: p.amount,
        sub: `${PAYMENT_LABELS[p.method][lang]}${p.note ? ` · ${p.note}` : ''}`,
      }));
    return [...sItems, ...pItems].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [historyTarget, sales, debtPayments, lang, settings.currency]);

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Jumla ya Madeni Yanayodaiwa' : 'Total Outstanding Debt'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-rose-700 tabular-nums">
            {formatMoney(totals.totalOwed, settings.currency)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Wateja Wenye Madeni' : 'Customers With Balance'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {totals.debtorCount} / {customers.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Madeni Yaliyokusanywa' : 'Total Debt Collected'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {formatMoney(totals.totalCollected, settings.currency)}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'sw' ? 'Tafuta mteja au simu...' : 'Search customer or phone...'}
              className="w-60 rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                filterMode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'sw' ? 'Wote' : 'All'} ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('debtors')}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                filterMode === 'debtors' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'sw' ? 'Wenye Deni' : 'With Debt'} ({totals.debtorCount})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {lang === 'sw' ? 'Ongeza Mteja' : 'Add Customer'}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{lang === 'sw' ? 'Mteja' : 'Customer'}</th>
                <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Manunuzi' : 'Purchases'}</th>
                <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Salio la Deni' : 'Debt Balance'}</th>
                <th className="px-5 py-3 text-right">{lang === 'sw' ? 'Hatua' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">
                    {lang === 'sw' ? 'Hakuna wateja waliopatikana.' : 'No customers found.'}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const reminderMsg =
                    lang === 'sw'
                      ? `Habari ${row.customer.name}, tunakukumbusha salio la deni lako katika ${settings.shopName} ni ${formatMoney(row.balance, settings.currency)}. Asante!`
                      : `Hello ${row.customer.name}, friendly reminder that your balance at ${settings.shopName} is ${formatMoney(row.balance, settings.currency)}. Thank you!`;

                  return (
                    <tr key={row.customer.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{row.customer.name}</div>
                        <div className="text-xs text-slate-500">
                          {row.customer.phone || (lang === 'sw' ? 'Hakuna simu' : 'No phone')}
                          {row.customer.address ? ` · ${row.customer.address}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {formatMoney(row.totalBought, settings.currency)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {row.salesCount} {lang === 'sw' ? 'miamala' : 'orders'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            row.balance > 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {row.balance > 0
                            ? formatMoney(row.balance, settings.currency)
                            : lang === 'sw'
                              ? 'Hana deni'
                              : 'Settled'}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {row.balance > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayTarget({ customer: row.customer, balance: row.balance });
                                  setPayAmount(String(row.balance));
                                  setPayMethod('taslimu');
                                  setPayNote('');
                                }}
                                className="inline-flex items-center gap-1 rounded bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                {lang === 'sw' ? 'Lipa Deni' : 'Pay Debt'}
                              </button>
                              <a
                                href={buildWhatsAppHref(row.customer.phone, reminderMsg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded border border-slate-200 p-1.5 text-emerald-700 hover:bg-emerald-50"
                                title={lang === 'sw' ? 'Kumbusha WhatsApp' : 'WhatsApp reminder'}
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setHistoryTarget(row.customer)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title={lang === 'sw' ? 'Historia' : 'History'}
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(row.customer)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title={lang === 'sw' ? 'Hariri' : 'Edit'}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomer(row.customer.id)}
                            className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            title={lang === 'sw' ? 'Futa' : 'Delete'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Customer Modal */}
      {showCustForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveCust}
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {editing
                  ? lang === 'sw'
                    ? 'Hariri Mteja'
                    : 'Edit Customer'
                  : lang === 'sw'
                    ? 'Ongeza Mteja Mpya'
                    : 'Add New Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCustForm(false)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Jina Kamili' : 'Full Name'} *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Namba ya Simu' : 'Phone Number'}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0754 000 000"
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Eneo / Anuani' : 'Address'}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Maelezo ya Ziada' : 'Notes'}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowCustForm(false)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {lang === 'sw' ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                {lang === 'sw' ? 'Hifadhi' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Debt Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmitPayment}
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'sw' ? 'Pokea Malipo ya Deni' : 'Receive Debt Payment'}
              </h2>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="rounded-md bg-slate-50 p-3 text-xs">
                <div className="font-semibold text-slate-900">{payTarget.customer.name}</div>
                <div className="mt-1 text-slate-600 tabular-nums">
                  {lang === 'sw' ? 'Salio la Deni' : 'Current Balance'}:{' '}
                  <strong className="font-mono text-rose-700">
                    {formatMoney(payTarget.balance, settings.currency)}
                  </strong>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Kiasi Kilicholipwa' : 'Amount Paid'} ({settings.currency}) *
                </label>
                <input
                  type="number"
                  min="1"
                  max={payTarget.balance}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Njia ya Malipo' : 'Payment Method'}
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as Exclude<PaymentMethod, 'deni'>)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {(['taslimu', 'mpesa', 'tigopesa', 'airtelmoney', 'halopesa', 'benki'] as const).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_LABELS[m][lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Maelezo (si lazima)' : 'Note (optional)'}
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
              {isDebtMobileMethod && (
                <button
                  type="button"
                  disabled={!payAmount || parseFloat(payAmount) < 100}
                  onClick={() => setShowMobileDebtPay(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-teal-700 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  {lang === 'sw' ? 'Lipa kwa Simu (Push)' : 'Send Push Prompt'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {lang === 'sw' ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                {lang === 'sw' ? 'Hifadhi Malipo' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {payTarget && (
        <MobileMoneyModal
          open={showMobileDebtPay}
          amount={Math.min(parseFloat(payAmount) || 0, payTarget.balance)}
          currency={settings.currency}
          reference={`DENI-${payTarget.customer.id.slice(-4).toUpperCase()}`}
          description={`Malipo ya deni - ${payTarget.customer.name}`}
          defaultProvider={
            isDebtMobileMethod ? (payMethod as MobileMoneyProvider) : 'mpesa'
          }
          defaultPhone={payTarget.customer.phone}
          customerName={payTarget.customer.name}
          lang={lang}
          onSuccess={(provider, externalRef) => {
            const amount = Math.min(parseFloat(payAmount) || 0, payTarget.balance);
            const activeCashier = staff.find((s) => s.id === settings.activeCashierId) || staff[0];
            onRecordDebtPayment({
              id: generateId('pay'),
              customerId: payTarget.customer.id,
              customerName: payTarget.customer.name,
              amount,
              method: provider,
              paymentRef: externalRef,
              date: new Date().toISOString(),
              note: payNote.trim() || `Kumbukumbu: ${externalRef}`,
              receivedBy: activeCashier?.name || 'Admin',
            });
            setShowMobileDebtPay(false);
            setPayTarget(null);
          }}
          onClose={() => setShowMobileDebtPay(false)}
        />
      )}

      {/* Customer History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'sw' ? 'Historia ya Mteja' : 'Customer History'} · {historyTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto px-5 py-2">
              {historyItems.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  {lang === 'sw' ? 'Hakuna miamala bado.' : 'No transactions yet.'}
                </div>
              ) : (
                historyItems.map((it) => (
                  <div key={it.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{it.label}</div>
                      <div className="text-xs text-slate-500">
                        {formatDateTime(it.date, lang)} · {it.sub}
                      </div>
                    </div>
                    <div
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        it.type === 'payment' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {it.type === 'payment' ? '+' : ''}
                      {formatMoney(it.amount, settings.currency)}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="flex justify-end border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="rounded-md border border-slate-200 px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {lang === 'sw' ? 'Funga' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
