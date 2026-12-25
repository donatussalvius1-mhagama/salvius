import { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, PackagePlus, Search, Trash2, X } from 'lucide-react';
import type { AppData, Product, UnitType } from '../types';
import { UNIT_LABELS, exportToCsv, formatMoney, formatQty, generateId } from '../utils/format';

interface InventoryViewProps {
  data: AppData;
  initialRestockProductId?: string | null;
  onClearInitialRestock: () => void;
  onSaveProduct: (product: Product, isNew: boolean) => void;
  onDeleteProduct: (productId: string) => void;
  onRestockProduct: (productId: string, addQty: number, reason: string, newCost?: number) => void;
}

const DEFAULT_CATEGORIES = ['Vyakula', 'Vinywaji', 'Usafi', 'Vifaa', 'Dawa', 'Nyingine'];

export default function InventoryView({
  data,
  initialRestockProductId,
  onClearInitialRestock,
  onSaveProduct,
  onDeleteProduct,
  onRestockProduct,
}: InventoryViewProps) {
  const { products, settings } = data;
  const lang = settings.language;

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'out'>('all');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [formName, setFormName] = useState('');
  const [formCat, setFormCat] = useState('Vyakula');
  const [formSku, setFormSku] = useState('');
  const [formUnit, setFormUnit] = useState<UnitType>('pcs');
  const [formCost, setFormCost] = useState('');
  const [formSell, setFormSell] = useState('');
  const [formStock, setFormStock] = useState('');
  const [formMinStock, setFormMinStock] = useState('5');
  const [formError, setFormError] = useState('');

  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('');
  const [restockCost, setRestockCost] = useState('');
  const [restockReason, setRestockReason] = useState('');

  useEffect(() => {
    if (initialRestockProductId) {
      const target = products.find((p) => p.id === initialRestockProductId);
      if (target) {
        setRestockTarget(target);
        setRestockQty('');
        setRestockCost(String(target.costPrice));
        setRestockReason(lang === 'sw' ? 'Kuongeza mzigo stoo' : 'Stock replenishment');
      }
      onClearInitialRestock();
    }
  }, [initialRestockProductId, products, lang, onClearInitialRestock]);

  const categories = useMemo(() => {
    const s = new Set(products.map((p) => p.category));
    return ['ALL', ...Array.from(s)];
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (filterMode === 'low' && !(p.stock > 0 && p.stock <= p.minStock)) return false;
      if (filterMode === 'out' && p.stock > 0) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, search, filterMode, categoryFilter]);

  const summary = useMemo(() => {
    const totalCostVal = products.reduce((a, p) => a + p.stock * p.costPrice, 0);
    const totalSellVal = products.reduce((a, p) => a + p.stock * p.sellPrice, 0);
    const lowCount = products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;
    const outCount = products.filter((p) => p.stock <= 0).length;
    return { totalCostVal, totalSellVal, potentialProfit: totalSellVal - totalCostVal, lowCount, outCount };
  }, [products]);

  const openAdd = () => {
    setEditing(null);
    setFormName('');
    setFormCat('Vyakula');
    setFormSku(`SKU-${String(products.length + 1).padStart(3, '0')}`);
    setFormUnit('pcs');
    setFormCost('');
    setFormSell('');
    setFormStock('');
    setFormMinStock('5');
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setFormName(p.name);
    setFormCat(p.category);
    setFormSku(p.sku);
    setFormUnit(p.unit);
    setFormCost(String(p.costPrice));
    setFormSell(String(p.sellPrice));
    setFormStock(String(p.stock));
    setFormMinStock(String(p.minStock));
    setFormError('');
    setShowForm(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = parseFloat(formCost);
    const sell = parseFloat(formSell);
    const stock = parseFloat(formStock);
    const minStock = parseFloat(formMinStock) || 0;

    if (!formName.trim()) {
      setFormError(lang === 'sw' ? 'Weka jina la bidhaa.' : 'Product name is required.');
      return;
    }
    if (Number.isNaN(cost) || cost < 0 || Number.isNaN(sell) || sell <= 0) {
      setFormError(
        lang === 'sw' ? 'Weka bei sahihi ya kununua na kuuzia.' : 'Enter valid cost and selling prices.'
      );
      return;
    }
    if (Number.isNaN(stock) || stock < 0) {
      setFormError(lang === 'sw' ? 'Weka idadi sahihi ya stoo.' : 'Enter a valid stock quantity.');
      return;
    }

    const product: Product = {
      id: editing ? editing.id : generateId('prd'),
      name: formName.trim(),
      category: formCat.trim() || 'Nyingine',
      sku: formSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
      unit: formUnit,
      costPrice: cost,
      sellPrice: sell,
      stock: Math.round(stock * 1000) / 1000,
      minStock,
      updatedAt: new Date().toISOString(),
    };

    onSaveProduct(product, !editing);
    setShowForm(false);
  };

  const handleSubmitRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const qty = parseFloat(restockQty);
    if (Number.isNaN(qty) || qty <= 0) return;
    const costVal = parseFloat(restockCost);
    onRestockProduct(
      restockTarget.id,
      qty,
      restockReason.trim() || (lang === 'sw' ? 'Mzigo mpya' : 'Restock'),
      !Number.isNaN(costVal) && costVal >= 0 ? costVal : undefined
    );
    setRestockTarget(null);
  };

  const handleExportCsv = () => {
    exportToCsv(
      `stoo_${new Date().toISOString().slice(0, 10)}.csv`,
      ['SKU', 'Jina', 'Kategoria', 'Kipimo', 'Bei Kununua', 'Bei Kuuzia', 'Idadi Stoo', 'Thamani'],
      products.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.unit,
        p.costPrice,
        p.sellPrice,
        p.stock,
        Math.round(p.stock * p.costPrice),
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Mtaji Uliopo Stoo' : 'Stock Cost Value'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(summary.totalCostVal, settings.currency)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Thamani ya Mauzo' : 'Retail Stock Value'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(summary.totalSellVal, settings.currency)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Faida Inayotarajiwa' : 'Projected Profit'}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {formatMoney(summary.potentialProfit, settings.currency)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Hali ya Tahadhari' : 'Stock Alerts'}
          </div>
          <div className="mt-1.5 text-sm font-semibold text-slate-900 tabular-nums">
            <span className="text-amber-700">
              {summary.lowCount} {lang === 'sw' ? 'zinapungua' : 'low'}
            </span>{' '}
            ·{' '}
            <span className="text-rose-700">
              {summary.outCount} {lang === 'sw' ? 'zimeisha' : 'out'}
            </span>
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
              placeholder={lang === 'sw' ? 'Tafuta bidhaa au SKU...' : 'Search product or SKU...'}
              className="w-60 rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? (lang === 'sw' ? 'Kategoria zote' : 'All categories') : c}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                filterMode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'sw' ? 'Zote' : 'All'} ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('low')}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                filterMode === 'low' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'sw' ? 'Zinapungua' : 'Low'} ({summary.lowCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('out')}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                filterMode === 'out' ? 'bg-white text-rose-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              {lang === 'sw' ? 'Zimeisha' : 'Out'} ({summary.outCount})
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
            {lang === 'sw' ? 'Ongeza Bidhaa' : 'Add Product'}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{lang === 'sw' ? 'Bidhaa' : 'Product'}</th>
                <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Kununua' : 'Cost'}</th>
                <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Kuuzia' : 'Sell Price'}</th>
                <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Faida / Kipimo' : 'Unit Profit'}</th>
                <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Stoo' : 'Stock'}</th>
                <th className="px-4 py-3">{lang === 'sw' ? 'Hali' : 'Status'}</th>
                <th className="px-5 py-3 text-right">{lang === 'sw' ? 'Hatua' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    {lang === 'sw' ? 'Hakuna bidhaa zilizopatikana.' : 'No products found.'}
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const unitProfit = p.sellPrice - p.costPrice;
                  const statusLabel =
                    p.stock <= 0
                      ? lang === 'sw'
                        ? 'Imeisha'
                        : 'Out of Stock'
                      : p.stock <= p.minStock
                        ? lang === 'sw'
                          ? 'Inapungua'
                          : 'Low Stock'
                        : lang === 'sw'
                          ? 'Inatosha'
                          : 'In Stock';
                  const statusCls =
                    p.stock <= 0
                      ? 'text-rose-700'
                      : p.stock <= p.minStock
                        ? 'text-amber-700'
                        : 'text-emerald-700';

                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {p.category} · <span className="font-mono">{p.sku}</span> · {p.unit}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatMoney(p.costPrice, settings.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                        {formatMoney(p.sellPrice, settings.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {formatMoney(unitProfit, settings.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatQty(p.stock)} {p.unit}
                      </td>
                      <td className={`px-4 py-3 text-xs font-medium ${statusCls}`}>{statusLabel}</td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRestockTarget(p);
                              setRestockQty('');
                              setRestockCost(String(p.costPrice));
                              setRestockReason(lang === 'sw' ? 'Kuongeza mzigo stoo' : 'Restock');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-700 whitespace-nowrap shrink-0"
                            title={lang === 'sw' ? 'Ongeza Stoo' : 'Restock'}
                          >
                            <PackagePlus className="h-3.5 w-3.5" />
                            {lang === 'sw' ? 'Ongeza' : 'Restock'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={lang === 'sw' ? 'Hariri' : 'Edit'}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(p.id)}
                            className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            aria-label={lang === 'sw' ? 'Futa' : 'Delete'}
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

      {/* Add/Edit Product Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitForm}
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {editing
                  ? lang === 'sw'
                    ? 'Hariri Bidhaa'
                    : 'Edit Product'
                  : lang === 'sw'
                    ? 'Ongeza Bidhaa Mpya'
                    : 'Add New Product'}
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
              {formError && (
                <div className="rounded-md bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Jina la Bidhaa' : 'Product Name'} *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Kategoria' : 'Category'}
                  </label>
                  <input
                    list="category-options"
                    value={formCat}
                    onChange={(e) => setFormCat(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <datalist id="category-options">
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">SKU / Barcode</label>
                  <input
                    type="text"
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Kipimo' : 'Unit'}
                  </label>
                  <select
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value as UnitType)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    {(Object.keys(UNIT_LABELS) as UnitType[]).map((u) => (
                      <option key={u} value={u}>
                        {UNIT_LABELS[u]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Bei ya Kununua (Mtaji)' : 'Cost Price'} ({settings.currency}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formCost}
                    onChange={(e) => setFormCost(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Bei ya Kuuzia' : 'Selling Price'} ({settings.currency}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formSell}
                    onChange={(e) => setFormSell(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Idadi Stoo (desimali inakubalika)' : 'Current Stock'} *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {lang === 'sw' ? 'Kiwango cha Tahadhari' : 'Low Stock Alert Level'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formMinStock}
                    onChange={(e) => setFormMinStock(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                  />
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
                {lang === 'sw' ? 'Hifadhi Bidhaa' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Restock Modal */}
      {restockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitRestock}
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'sw' ? 'Ongeza Stoo' : 'Restock'} · {restockTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="text-xs text-slate-600 tabular-nums">
                {lang === 'sw' ? 'Stoo ya sasa' : 'Current stock'}:{' '}
                <strong className="font-mono text-slate-900">
                  {formatQty(restockTarget.stock)} {restockTarget.unit}
                </strong>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Idadi unayoongeza' : 'Quantity to add'} ({restockTarget.unit}) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Bei mpya ya kununua (si lazima)' : 'Updated cost price (optional)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={restockCost}
                  onChange={(e) => setRestockCost(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Maelezo' : 'Note'}
                </label>
                <input
                  type="text"
                  value={restockReason}
                  onChange={(e) => setRestockReason(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {lang === 'sw' ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                {lang === 'sw' ? 'Thibitisha' : 'Confirm Restock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
