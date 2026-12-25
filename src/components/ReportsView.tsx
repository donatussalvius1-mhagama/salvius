import { useMemo, useState } from 'react';
import { Download, Receipt, Trash2 } from 'lucide-react';
import type { AppData, PaymentMethod, Sale } from '../types';
import {
  PAYMENT_LABELS,
  exportToCsv,
  formatDateTime,
  formatMoney,
  formatQty,
  isSameDay,
} from '../utils/format';

type PeriodKey = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';

interface ReportsViewProps {
  data: AppData;
  onOpenReceipt: (sale: Sale) => void;
  onVoidSale: (saleId: string) => void;
}

export default function ReportsView({ data, onOpenReceipt, onVoidSale }: ReportsViewProps) {
  const { sales, expenses, debtPayments, settings } = data;
  const lang = settings.language;

  const [period, setPeriod] = useState<PeriodKey>('month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const inRange = (iso: string): boolean => {
    const d = new Date(iso);
    const now = new Date();
    if (period === 'all') return true;
    if (period === 'today') return isSameDay(iso, now);
    if (period === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return d >= start && d <= now;
    }
    if (period === 'month') {
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }
    if (period === 'year') {
      return d.getFullYear() === now.getFullYear();
    }
    if (period === 'custom') {
      if (fromDate) {
        const s = new Date(`${fromDate}T00:00:00`);
        if (d < s) return false;
      }
      if (toDate) {
        const e = new Date(`${toDate}T23:59:59`);
        if (d > e) return false;
      }
      return true;
    }
    return true;
  };

  const filteredSales = useMemo(
    () =>
      sales
        .filter((s) => inRange(s.date))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [sales, period, fromDate, toDate]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => inRange(e.date)),
    [expenses, period, fromDate, toDate]
  );

  const filteredDebtPayments = useMemo(
    () => debtPayments.filter((p) => inRange(p.date)),
    [debtPayments, period, fromDate, toDate]
  );

  const pnl = useMemo(() => {
    const revenue = filteredSales.reduce((a, s) => a + s.total, 0);
    const cogs = filteredSales.reduce((a, s) => a + s.totalCost, 0);
    const grossProfit = filteredSales.reduce((a, s) => a + s.profit, 0);
    const totalExpenses = filteredExpenses.reduce((a, e) => a + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;
    const creditIssued = filteredSales.reduce((a, s) => a + s.debtAmount, 0);
    const debtCollected = filteredDebtPayments.reduce((a, p) => a + p.amount, 0);
    return { revenue, cogs, grossProfit, totalExpenses, netProfit, creditIssued, debtCollected };
  }, [filteredSales, filteredExpenses, filteredDebtPayments]);

  const byMethod = useMemo(() => {
    const map = new Map<PaymentMethod, { count: number; total: number }>();
    filteredSales.forEach((s) => {
      const prev = map.get(s.paymentMethod) || { count: 0, total: 0 };
      prev.count += 1;
      prev.total += s.total;
      map.set(s.paymentMethod, prev);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [filteredSales]);

  const byCashier = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number; profit: number }>();
    filteredSales.forEach((s) => {
      const prev = map.get(s.cashierId) || { name: s.cashierName, count: 0, total: 0, profit: 0 };
      prev.count += 1;
      prev.total += s.total;
      prev.profit += s.profit;
      map.set(s.cashierId, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredSales]);

  const handleExportSales = () => {
    exportToCsv(
      `ripoti_mauzo_${period}_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Risiti', 'Tarehe', 'Mteja', 'Muuzaji', 'Malipo', 'Jumla', 'Gharama', 'Faida', 'Deni'],
      filteredSales.map((s) => [
        s.receiptNo,
        formatDateTime(s.date, lang),
        s.customerName || 'Kawaida',
        s.cashierName,
        PAYMENT_LABELS[s.paymentMethod][lang],
        s.total,
        s.totalCost,
        s.profit,
        s.debtAmount,
      ])
    );
  };

  const periods: { key: PeriodKey; sw: string; en: string }[] = [
    { key: 'today', sw: 'Leo', en: 'Today' },
    { key: 'week', sw: 'Wiki Hii', en: '7 Days' },
    { key: 'month', sw: 'Mwezi Huu', en: 'Month' },
    { key: 'year', sw: 'Mwaka Huu', en: 'Year' },
    { key: 'all', sw: 'Yote', en: 'All Time' },
    { key: 'custom', sw: 'Tarehe Maalum', en: 'Custom' },
  ];

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {periods.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                period === p.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lang === 'sw' ? p.sw : p.en}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleExportSales}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          {lang === 'sw' ? 'Pakua Ripoti (CSV)' : 'Export CSV'}
        </button>
      </div>

      {period === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-xs">
          <div className="flex items-center gap-2">
            <label className="font-medium text-slate-600">
              {lang === 'sw' ? 'Kuanzia' : 'From'}:
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="font-medium text-slate-600">{lang === 'sw' ? 'Hadi' : 'To'}:</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* P&L Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Jumla ya Mauzo' : 'Total Revenue'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(pnl.revenue, settings.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {filteredSales.length} {lang === 'sw' ? 'risiti' : 'receipts'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Faida Ghafi (kabla ya matumizi)' : 'Gross Profit'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-teal-700 tabular-nums">
            {formatMoney(pnl.grossProfit, settings.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {lang === 'sw' ? 'Mtaji' : 'COGS'}: {formatMoney(pnl.cogs, settings.currency)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Matumizi ya Biashara' : 'Operating Expenses'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-rose-700 tabular-nums">
            {formatMoney(pnl.totalExpenses, settings.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {filteredExpenses.length} {lang === 'sw' ? 'kumbukumbu' : 'entries'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Faida Halisi (Net Profit)' : 'Net Profit'}
          </div>
          <div
            className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
              pnl.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatMoney(pnl.netProfit, settings.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {lang === 'sw' ? 'Madeni mapya' : 'New credit'}:{' '}
            {formatMoney(pnl.creditIssued, settings.currency)}
          </div>
        </div>
      </div>

      {/* Breakdown tables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Mauzo kwa Njia ya Malipo' : 'Sales by Payment Method'}
          </h2>
          {byMethod.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {lang === 'sw' ? 'Hakuna data katika kipindi hiki.' : 'No data in this period.'}
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {byMethod.map(([method, info]) => {
                const pct = pnl.revenue > 0 ? Math.round((info.total / pnl.revenue) * 100) : 0;
                return (
                  <div key={method} className="py-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {PAYMENT_LABELS[method][lang]} ·{' '}
                        <span className="text-slate-500">{info.count}</span>
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(info.total, settings.currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-teal-700" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Utendaji wa Wauzaji (Cashier Reports)' : 'Staff Sales Performance'}
          </h2>
          {byCashier.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {lang === 'sw' ? 'Hakuna data katika kipindi hiki.' : 'No data in this period.'}
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {byCashier.map((c) => (
                <div key={c.name} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {c.count} {lang === 'sw' ? 'miamala' : 'sales'} ·{' '}
                      {lang === 'sw' ? 'Faida' : 'Profit'}:{' '}
                      {formatMoney(c.profit, settings.currency)}
                    </div>
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatMoney(c.total, settings.currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full Sales History */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Historia Kamili ya Mauzo' : 'Full Sales History'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-2.5">{lang === 'sw' ? 'Risiti / Tarehe' : 'Receipt / Date'}</th>
                <th className="px-4 py-2.5">{lang === 'sw' ? 'Bidhaa' : 'Items'}</th>
                <th className="px-4 py-2.5">{lang === 'sw' ? 'Mteja / Muuzaji' : 'Customer / Staff'}</th>
                <th className="px-4 py-2.5">{lang === 'sw' ? 'Malipo' : 'Method'}</th>
                <th className="px-4 py-2.5 text-right">{lang === 'sw' ? 'Jumla' : 'Total'}</th>
                <th className="px-4 py-2.5 text-right">{lang === 'sw' ? 'Faida' : 'Profit'}</th>
                <th className="px-5 py-2.5 text-right">{lang === 'sw' ? 'Hatua' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    {lang === 'sw'
                      ? 'Hakuna mauzo katika kipindi kilichochaguliwa.'
                      : 'No sales in the selected period.'}
                  </td>
                </tr>
              ) : (
                filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-5 py-2.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {s.receiptNo}
                      </div>
                      <div className="text-[11px] text-slate-500">{formatDateTime(s.date, lang)}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {s.items.map((it) => `${it.name} (${formatQty(it.quantity)} ${it.unit})`).join(', ')}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <div className="text-slate-900">
                        {s.customerName || (lang === 'sw' ? 'Kawaida' : 'Walk-in')}
                      </div>
                      <div className="text-[11px] text-slate-500">{s.cashierName}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap">
                      {PAYMENT_LABELS[s.paymentMethod][lang]}
                      {s.debtAmount > 0 && (
                        <div className="text-[11px] font-medium text-rose-700 tabular-nums">
                          {lang === 'sw' ? 'Deni' : 'Due'}: {formatMoney(s.debtAmount, settings.currency)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMoney(s.total, settings.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatMoney(s.profit, settings.currency)}
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(s)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-700 whitespace-nowrap shrink-0"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {lang === 'sw' ? 'Risiti' : 'Receipt'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onVoidSale(s.id)}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          title={
                            lang === 'sw'
                              ? 'Futa muamala na rudisha stoo'
                              : 'Void sale & restore stock'
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
