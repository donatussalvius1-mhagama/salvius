import { useMemo, useState } from 'react';
import { ArrowRight, Plus, Receipt, TrendingUp, Users, Package } from 'lucide-react';
import type { AppData, NavTab, Sale } from '../types';
import {
  PAYMENT_LABELS,
  formatDateTime,
  formatMoney,
  formatQty,
  isSameDay,
} from '../utils/format';

interface DashboardViewProps {
  data: AppData;
  onNavigate: (tab: NavTab) => void;
  onOpenReceipt: (sale: Sale) => void;
  onQuickRestock: (productId: string) => void;
}

export default function DashboardView({
  data,
  onNavigate,
  onOpenReceipt,
  onQuickRestock,
}: DashboardViewProps) {
  const { products, sales, expenses, debtPayments, settings } = data;
  const lang = settings.language;
  const [chartPeriod, setChartPeriod] = useState<'day' | 'week' | 'month' | 'year'>('day');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const today = useMemo(() => new Date(), []);

  const periodStats = useMemo(() => {
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - 6);
    startOfWeek.setHours(0, 0, 0, 0);

    const calc = (filteredSales: Sale[], filteredExpenses: typeof expenses) => {
      const revenue = filteredSales.reduce((a, s) => a + s.total, 0);
      const grossProfit = filteredSales.reduce((a, s) => a + s.profit, 0);
      const expenseTotal = filteredExpenses.reduce((a, e) => a + e.amount, 0);
      return {
        revenue,
        grossProfit,
        expenseTotal,
        netProfit: grossProfit - expenseTotal,
        count: filteredSales.length,
      };
    };

    const daySales = sales.filter((s) => isSameDay(s.date, today));
    const dayExp = expenses.filter((e) => isSameDay(e.date, today));

    const weekSales = sales.filter((s) => new Date(s.date) >= startOfWeek);
    const weekExp = expenses.filter((e) => new Date(e.date) >= startOfWeek);

    const monthSales = sales.filter((s) => {
      const d = new Date(s.date);
      return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
    });
    const monthExp = expenses.filter((e) => {
      const d = new Date(e.date);
      return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
    });

    const yearSales = sales.filter((s) => new Date(s.date).getFullYear() === today.getFullYear());
    const yearExp = expenses.filter((e) => new Date(e.date).getFullYear() === today.getFullYear());

    return {
      day: calc(daySales, dayExp),
      week: calc(weekSales, weekExp),
      month: calc(monthSales, monthExp),
      year: calc(yearSales, yearExp),
    };
  }, [sales, expenses, today]);

  const metrics = useMemo(() => {
    const totalDebtIssued = sales.reduce((acc, s) => acc + s.debtAmount, 0);
    const totalDebtPaid = debtPayments.reduce((acc, p) => acc + p.amount, 0);
    const outstandingDebt = Math.max(0, totalDebtIssued - totalDebtPaid);

    const stockValue = products.reduce((acc, p) => acc + p.stock * p.costPrice, 0);

    return {
      outstandingDebt,
      stockValue,
    };
  }, [sales, debtPayments, products]);

  const series = useMemo(() => {
    const arr: { label: string; dateKey: string; sales: number; profit: number }[] = [];
    if (chartPeriod === 'day') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const daySales = sales.filter((s) => isSameDay(s.date, d));
        arr.push({
          label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
          dateKey: d.toISOString().slice(0, 10),
          sales: daySales.reduce((acc, s) => acc + s.total, 0),
          profit: daySales.reduce((acc, s) => acc + s.profit, 0),
        });
      }
    } else if (chartPeriod === 'week') {
      for (let w = 3; w >= 0; w--) {
        const end = new Date(today);
        end.setDate(today.getDate() - w * 7);
        end.setHours(23, 59, 59, 999);
        const start = new Date(end);
        start.setDate(end.getDate() - 6);
        start.setHours(0, 0, 0, 0);
        const wSales = sales.filter((s) => {
          const d = new Date(s.date);
          return d >= start && d <= end;
        });
        arr.push({
          label: w === 0 ? (lang === 'sw' ? 'Wiki Hii' : 'This Wk') : `${lang === 'sw' ? 'Wiki' : 'Wk'} -${w}`,
          dateKey: `w-${w}`,
          sales: wSales.reduce((acc, s) => acc + s.total, 0),
          profit: wSales.reduce((acc, s) => acc + s.profit, 0),
        });
      }
    } else if (chartPeriod === 'month') {
      const swMonths = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'];
      const enMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const year = today.getFullYear();
      for (let m = 0; m < 12; m++) {
        const mSales = sales.filter((s) => {
          const d = new Date(s.date);
          return d.getFullYear() === year && d.getMonth() === m;
        });
        arr.push({
          label: lang === 'sw' ? swMonths[m] : enMonths[m],
          dateKey: `${year}-${m}`,
          sales: mSales.reduce((acc, s) => acc + s.total, 0),
          profit: mSales.reduce((acc, s) => acc + s.profit, 0),
        });
      }
    } else {
      const currentYear = today.getFullYear();
      for (let y = currentYear - 2; y <= currentYear; y++) {
        const ySales = sales.filter((s) => new Date(s.date).getFullYear() === y);
        arr.push({
          label: String(y),
          dateKey: String(y),
          sales: ySales.reduce((acc, s) => acc + s.total, 0),
          profit: ySales.reduce((acc, s) => acc + s.profit, 0),
        });
      }
    }
    return arr;
  }, [sales, chartPeriod, today, lang]);

  const maxChartVal = useMemo(() => {
    const m = Math.max(...series.map((s) => s.sales), 10000);
    return m * 1.15;
  }, [series]);

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.stock <= p.minStock)
        .sort((a, b) => a.stock - b.stock)
        .slice(0, 6),
    [products]
  );

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; unit: string; qty: number; revenue: number }>();
    sales.forEach((s) => {
      s.items.forEach((it) => {
        const prev = map.get(it.productId) || {
          name: it.name,
          unit: it.unit,
          qty: 0,
          revenue: 0,
        };
        prev.qty += it.quantity;
        prev.revenue += it.lineTotal;
        map.set(it.productId, prev);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [sales]);

  const recentSales = useMemo(
    () => [...sales].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 6),
    [sales]
  );

  const hoveredPoint = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div className="space-y-6">
      {/* Sales Summary by Day / Week / Month / Year */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            {
              key: 'day' as const,
              title: lang === 'sw' ? 'Mauzo ya Siku (Leo)' : 'Daily Sales (Today)',
              stat: periodStats.day,
            },
            {
              key: 'week' as const,
              title: lang === 'sw' ? 'Mauzo ya Wiki (Siku 7)' : 'Weekly Sales (7 Days)',
              stat: periodStats.week,
            },
            {
              key: 'month' as const,
              title: lang === 'sw' ? 'Mauzo ya Mwezi' : 'Monthly Sales',
              stat: periodStats.month,
            },
            {
              key: 'year' as const,
              title: lang === 'sw' ? 'Mauzo ya Mwaka' : 'Yearly Sales',
              stat: periodStats.year,
            },
          ]
        ).map((card) => {
          const isSelected = chartPeriod === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setChartPeriod(card.key);
                setHoveredIdx(null);
              }}
              className={`rounded-lg border bg-white p-5 text-left transition-colors ${
                isSelected
                  ? 'border-teal-600 ring-1 ring-teal-600/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">{card.title}</div>
              <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatMoney(card.stat.revenue, settings.currency)}
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                <span className={card.stat.netProfit >= 0 ? 'font-medium text-emerald-700' : 'font-medium text-rose-700'}>
                  {lang === 'sw' ? 'Faida' : 'Net'}: {formatMoney(card.stat.netProfit, settings.currency)}
                </span>{' '}
                · {card.stat.count} {lang === 'sw' ? 'miamala' : 'sales'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Business Balance Strip + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 tabular-nums">
          <span>
            {lang === 'sw' ? 'Jumla ya Madeni' : 'Customer Debts'}:{' '}
            <strong className="font-mono font-semibold text-rose-700">
              {formatMoney(metrics.outstandingDebt, settings.currency)}
            </strong>{' '}
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="ml-1 inline-flex items-center gap-0.5 font-medium text-teal-700 hover:underline"
            >
              {lang === 'sw' ? 'Fuatilia' : 'View'}
              <ArrowRight className="h-3 w-3" />
            </button>
          </span>
          <span aria-hidden="true" className="hidden text-slate-300 sm:inline">
            |
          </span>
          <span>
            {lang === 'sw' ? 'Thamani ya Stoo' : 'Stock Value'}:{' '}
            <strong className="font-mono font-semibold text-slate-900">
              {formatMoney(metrics.stockValue, settings.currency)}
            </strong>{' '}
            · {products.length} {lang === 'sw' ? 'bidhaa' : 'items'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'sw' ? 'Mauzo Mapya' : 'New Sale'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Package className="h-3.5 w-3.5 text-slate-500" />
            {lang === 'sw' ? 'Stoo' : 'Stock'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('customers')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5 text-slate-500" />
            {lang === 'sw' ? 'Madeni' : 'Debts'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <TrendingUp className="h-3.5 w-3.5 text-slate-500" />
            {lang === 'sw' ? 'Ripoti' : 'Reports'}
          </button>
        </div>
      </div>

      {/* Main Chart + Low Stock */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'sw'
                  ? 'Mwenendo wa Mauzo na Faida'
                  : 'Sales & Profit Trend'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {hoveredPoint
                  ? `${hoveredPoint.label} — ${lang === 'sw' ? 'Mauzo' : 'Sales'}: ${formatMoney(hoveredPoint.sales, settings.currency)} · ${lang === 'sw' ? 'Faida' : 'Profit'}: ${formatMoney(hoveredPoint.profit, settings.currency)}`
                  : lang === 'sw'
                    ? 'Chagua Siku, Wiki, Mwezi au Mwaka kuona mchanganuo'
                    : 'Switch between Day, Week, Month, or Year to inspect performance'}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
              {(
                [
                  { id: 'day', sw: 'Siku', en: 'Day' },
                  { id: 'week', sw: 'Wiki', en: 'Week' },
                  { id: 'month', sw: 'Mwezi', en: 'Month' },
                  { id: 'year', sw: 'Mwaka', en: 'Year' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setChartPeriod(tab.id);
                    setHoveredIdx(null);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    chartPeriod === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'sw' ? tab.sw : tab.en}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-teal-700" />
              {lang === 'sw' ? 'Mauzo' : 'Sales'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              {lang === 'sw' ? 'Faida' : 'Profit'}
            </span>
          </div>

          <div className="mt-4 h-60 w-full">
            <svg viewBox="0 0 640 220" className="h-full w-full" preserveAspectRatio="none">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = 188 - t * 164;
                return (
                  <g key={t}>
                    <line x1="0" y1={y} x2="640" y2={y} stroke="#e2e8f0" strokeWidth="1" />
                  </g>
                );
              })}
              {series.map((pt, idx) => {
                const slotW = 640 / series.length;
                const center = idx * slotW + slotW / 2;
                const barW = Math.min(24, slotW * 0.34);
                const salesH = Math.max(pt.sales > 0 ? 3 : 0, (pt.sales / maxChartVal) * 164);
                const profitH = Math.max(pt.profit > 0 ? 3 : 0, (pt.profit / maxChartVal) * 164);
                const isHovered = hoveredIdx === idx;
                return (
                  <g
                    key={pt.dateKey}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={idx * slotW}
                      y={16}
                      width={slotW}
                      height={178}
                      fill={isHovered ? '#f1f5f9' : 'transparent'}
                    />
                    <rect
                      x={center - barW - 1.5}
                      y={188 - salesH}
                      width={barW}
                      height={salesH}
                      rx="2"
                      fill={isHovered ? '#0f766e' : '#0d9488'}
                    />
                    <rect
                      x={center + 1.5}
                      y={188 - profitH}
                      width={barW}
                      height={profitH}
                      rx="2"
                      fill={isHovered ? '#059669' : '#10b981'}
                    />
                    <text
                      x={center}
                      y={208}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Low Stock Alert List */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === 'sw' ? 'Bidhaa Zinazopungua' : 'Low Stock Alerts'}
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {lowStockProducts.length}
            </span>
          </div>
          {lowStockProducts.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              {lang === 'sw'
                ? 'Bidhaa zote zina idadi ya kutosha stoo.'
                : 'All products are adequately stocked.'}
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {lowStockProducts.map((p) => {
                const isOut = p.stock <= 0;
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        <span className={isOut ? 'font-medium text-rose-700' : 'font-medium text-amber-700'}>
                          {isOut
                            ? lang === 'sw'
                              ? 'Imeisha'
                              : 'Out'
                            : `${formatQty(p.stock)} ${p.unit}`}
                        </span>{' '}
                        · {lang === 'sw' ? 'Tahadhari' : 'Min'} {formatQty(p.minStock)} {p.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickRestock(p.id)}
                      className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-teal-600 hover:text-teal-700 whitespace-nowrap shrink-0"
                    >
                      {lang === 'sw' ? 'Ongeza' : 'Restock'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Sales + Top Selling Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === 'sw' ? 'Mauzo ya Hivi Karibuni' : 'Recent Sales'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
            >
              {lang === 'sw' ? 'Angalia yote' : 'View all'}
            </button>
          </div>
          {recentSales.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {lang === 'sw' ? 'Bado hakuna mauzo yaliyorekodiwa.' : 'No sales recorded yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="px-5 py-2.5">{lang === 'sw' ? 'Risiti' : 'Receipt'}</th>
                    <th className="px-4 py-2.5">{lang === 'sw' ? 'Mteja / Muuzaji' : 'Customer / Staff'}</th>
                    <th className="px-4 py-2.5">{lang === 'sw' ? 'Malipo' : 'Payment'}</th>
                    <th className="px-4 py-2.5 text-right">{lang === 'sw' ? 'Kiasi' : 'Amount'}</th>
                    <th className="px-5 py-2.5 text-right">{lang === 'sw' ? 'Hatua' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentSales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-5 py-2.5">
                        <div className="font-mono text-xs font-medium text-slate-900">{s.receiptNo}</div>
                        <div className="text-[11px] text-slate-500">{formatDateTime(s.date, lang)}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-sm text-slate-900">
                          {s.customerName || (lang === 'sw' ? 'Mteja wa Kawaida' : 'Walk-in')}
                        </div>
                        <div className="text-[11px] text-slate-500">{s.cashierName}</div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">
                        {PAYMENT_LABELS[s.paymentMethod][lang]}
                        {s.debtAmount > 0 && (
                          <div className="text-[11px] font-medium text-rose-700 tabular-nums">
                            {lang === 'sw' ? 'Deni' : 'Due'}: {formatMoney(s.debtAmount, settings.currency)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-sm font-medium text-slate-900 tabular-nums">
                        {formatMoney(s.total, settings.currency)}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(s)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {lang === 'sw' ? 'Risiti' : 'Receipt'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Bidhaa Zinazouzika Zaidi' : 'Top Selling Products'}
          </h2>
          {topProducts.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              {lang === 'sw' ? 'Takwimu zitaonekana baada ya mauzo.' : 'Data appears after sales.'}
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {topProducts.map((item, idx) => (
                <div key={item.name} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">
                      <span className="mr-1.5 font-mono text-xs text-slate-400">0{idx + 1}.</span>
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {formatQty(item.qty)} {item.unit} {lang === 'sw' ? 'zimeuzwa' : 'sold'}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-xs font-medium text-slate-900 tabular-nums">
                    {formatMoney(item.revenue, settings.currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
