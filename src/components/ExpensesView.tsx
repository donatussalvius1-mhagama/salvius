import { useMemo, useState } from 'react';
import { Download, Plus, Trash2, X } from 'lucide-react';
import type { AppData, Expense, ExpenseCategory, PaymentMethod } from '../types';
import {
  EXPENSE_LABELS,
  PAYMENT_LABELS,
  exportToCsv,
  formatMoney,
  formatShortDate,
  generateId,
  isSameDay,
} from '../utils/format';

interface ExpensesViewProps {
  data: AppData;
  onAddExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => void;
}

export default function ExpensesView({
  data,
  onAddExpense,
  onDeleteExpense,
}: ExpensesViewProps) {
  const { expenses, staff, settings } = data;
  const lang = settings.language;

  const [catFilter, setCatFilter] = useState<'ALL' | ExpenseCategory>('ALL');
  const [showForm, setShowForm] = useState(false);

  const [category, setCategory] = useState<ExpenseCategory>('umeme');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'deni'>>('taslimu');
  const [dateInput, setDateInput] = useState(new Date().toISOString().slice(0, 10));

  const filtered = useMemo(() => {
    return expenses
      .filter((e) => catFilter === 'ALL' || e.category === catFilter)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, catFilter]);

  const totals = useMemo(() => {
    const today = new Date();
    const todaySum = expenses
      .filter((e) => isSameDay(e.date, today))
      .reduce((a, e) => a + e.amount, 0);
    const thisMonthSum = expenses
      .filter((e) => {
        const d = new Date(e.date);
        return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
      })
      .reduce((a, e) => a + e.amount, 0);
    const allSum = expenses.reduce((a, e) => a + e.amount, 0);
    return { todaySum, thisMonthSum, allSum };
  }, [expenses]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount);
    if (!description.trim() || Number.isNaN(amt) || amt <= 0) return;
    const activeCashier = staff.find((s) => s.id === settings.activeCashierId) || staff[0];
    const isoDate = new Date(`${dateInput}T10:00:00`).toISOString();

    onAddExpense({
      id: generateId('exp'),
      date: isoDate,
      category,
      description: description.trim(),
      amount: amt,
      method,
      recordedBy: activeCashier?.name || 'Admin',
    });
    setDescription('');
    setAmount('');
    setShowForm(false);
  };

  const handleExport = () => {
    exportToCsv(
      `matumizi_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tarehe', 'Aina', 'Maelezo', 'Kiasi', 'Njia', 'Aliyerekodi'],
      filtered.map((e) => [
        formatShortDate(e.date),
        EXPENSE_LABELS[e.category][lang],
        e.description,
        e.amount,
        PAYMENT_LABELS[e.method][lang],
        e.recordedBy,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Matumizi ya Leo' : "Today's Expenses"}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(totals.todaySum, settings.currency)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Mwezi Huu' : 'This Month'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(totals.thisMonthSum, settings.currency)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Jumla ya Matumizi Yote' : 'Total Recorded Expenses'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-rose-700 tabular-nums">
            {formatMoney(totals.allSum, settings.currency)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'ALL' | ExpenseCategory)}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
        >
          <option value="ALL">
            {lang === 'sw' ? 'Aina zote za matumizi' : 'All expense categories'}
          </option>
          {(Object.keys(EXPENSE_LABELS) as ExpenseCategory[]).map((c) => (
            <option key={c} value={c}>
              {EXPENSE_LABELS[c][lang]}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {lang === 'sw' ? 'Rekodi Matumizi' : 'Add Expense'}
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{lang === 'sw' ? 'Tarehe' : 'Date'}</th>
                <th className="px-4 py-3">{lang === 'sw' ? 'Aina na Maelezo' : 'Category & Description'}</th>
                <th className="px-4 py-3">{lang === 'sw' ? 'Njia' : 'Method'}</th>
                <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Kiasi' : 'Amount'}</th>
                <th className="px-5 py-3 text-right">{lang === 'sw' ? 'Futa' : 'Remove'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    {lang === 'sw' ? 'Hakuna matumizi yaliyorekodiwa.' : 'No expenses recorded.'}
                  </td>
                </tr>
              ) : (
                filtered.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDate(exp.date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{exp.description}</div>
                      <div className="text-xs text-slate-500">
                        {EXPENSE_LABELS[exp.category][lang]} · {exp.recordedBy}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {PAYMENT_LABELS[exp.method][lang]}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-rose-700 tabular-nums">
                      {formatMoney(exp.amount, settings.currency)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        aria-label={lang === 'sw' ? 'Futa' : 'Delete'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'sw' ? 'Rekodi Matumizi Mapya' : 'Record New Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Aina' : 'Category'}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    {(Object.keys(EXPENSE_LABELS) as ExpenseCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {EXPENSE_LABELS[c][lang]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Tarehe' : 'Date'}
                  </label>
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Maelezo' : 'Description'} *
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={lang === 'sw' ? 'mf. Malipo ya LUKU' : 'e.g. Electricity token'}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Kiasi' : 'Amount'} ({settings.currency}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Njia ya Malipo' : 'Payment Method'}
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as Exclude<PaymentMethod, 'deni'>)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    {(['taslimu', 'mpesa', 'tigopesa', 'airtelmoney', 'halopesa', 'benki'] as const).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_LABELS[m][lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {lang === 'sw' ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                {lang === 'sw' ? 'Hifadhi Matumizi' : 'Save Expense'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
