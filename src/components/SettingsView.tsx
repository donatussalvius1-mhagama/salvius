import { useEffect, useRef, useState } from 'react';
import { Download, Plus, RotateCcw, Smartphone, Trash2, Upload } from 'lucide-react';
import type { AppData, StaffMember, StoreSettings } from '../types';
import { generateId } from '../utils/format';

interface SettingsViewProps {
  data: AppData;
  onUpdateSettings: (settings: StoreSettings) => void;
  onAddStaff: (member: StaffMember) => void;
  onDeleteStaff: (staffId: string) => void;
  onImportData: (imported: AppData) => void;
  onResetDemo: () => void;
  onClearAll: () => void;
  onNotify: (msg: string) => void;
}

export default function SettingsView({
  data,
  onUpdateSettings,
  onAddStaff,
  onDeleteStaff,
  onImportData,
  onResetDemo,
  onClearAll,
  onNotify,
}: SettingsViewProps) {
  const { settings, staff } = data;
  const lang = settings.language;

  const [shopName, setShopName] = useState(settings.shopName);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [tinNumber, setTinNumber] = useState(settings.tinNumber);
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [currency, setCurrency] = useState(settings.currency);

  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<'admin' | 'cashier'>('cashier');

  const [confirmClear, setConfirmClear] = useState(false);
  const [gwConfig, setGwConfig] = useState<{
    mode: 'live' | 'sandbox';
    environment: string;
    providerName: string;
    webhookConfigured: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) setGwConfig(cfg);
      })
      .catch(() => setGwConfig(null));
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...settings,
      shopName: shopName.trim() || 'Duka la Salvius',
      address: address.trim(),
      phone: phone.trim(),
      tinNumber: tinNumber.trim(),
      receiptFooter: receiptFooter.trim(),
      currency: currency.trim() || 'TZS',
    });
    onNotify(lang === 'sw' ? 'Taarifa za duka zimehifadhiwa.' : 'Shop settings saved.');
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim()) return;
    onAddStaff({
      id: generateId('stf'),
      name: staffName.trim(),
      phone: staffPhone.trim(),
      role: staffRole,
    });
    setStaffName('');
    setStaffPhone('');
  };

  const handleExportBackup = () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dukakit_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(lang === 'sw' ? 'Nakala ya akiba (backup) imepakuliwa.' : 'Backup downloaded.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppData;
        if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.sales) && parsed.settings) {
          onImportData(parsed);
          onNotify(lang === 'sw' ? 'Data imerejeshwa kikamilifu.' : 'Data restored successfully.');
        } else {
          onNotify(lang === 'sw' ? 'Faili la backup haliko sahihi.' : 'Invalid backup file.');
        }
      } catch {
        onNotify(lang === 'sw' ? 'Imeshindwa kusoma faili la JSON.' : 'Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Shop Profile */}
      <form onSubmit={handleSaveProfile} className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Taarifa za Duka na Risiti' : 'Shop Profile & Receipt Details'}
          </h2>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, language: 'sw' })}
              className={`rounded px-2 py-1 font-medium ${
                lang === 'sw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Kiswahili
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, language: 'en' })}
              className={`rounded px-2 py-1 font-medium ${
                lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {lang === 'sw' ? 'Jina la Duka' : 'Shop Name'}
          </label>
          <input
            type="text"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {lang === 'sw' ? 'Namba ya Simu' : 'Phone'}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              TIN / {lang === 'sw' ? 'Namba ya Biashara' : 'Business ID'}
            </label>
            <input
              type="text"
              value={tinNumber}
              onChange={(e) => setTinNumber(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {lang === 'sw' ? 'Anuani / Eneo' : 'Address'}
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
              {lang === 'sw' ? 'Sarafu' : 'Currency'}
            </label>
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {lang === 'sw' ? 'Ujumbe wa Mwisho wa Risiti' : 'Receipt Footer Message'}
          </label>
          <input
            type="text"
            value={receiptFooter}
            onChange={(e) => setReceiptFooter(e.target.value)}
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            {lang === 'sw' ? 'Hifadhi Mabadiliko' : 'Save Settings'}
          </button>
        </div>
      </form>

      <div className="space-y-6">
        {/* Staff / Cashiers */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Wauzaji / Wafanyakazi' : 'Staff & Cashiers'}
          </h2>
          <div className="divide-y divide-slate-100">
            {staff.map((m) => {
              const isActive = m.id === settings.activeCashierId;
              return (
                <div key={m.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{m.name}</div>
                    <div className="text-xs text-slate-500">
                      {m.role === 'admin'
                        ? lang === 'sw'
                          ? 'Msimamizi'
                          : 'Admin'
                        : lang === 'sw'
                          ? 'Muuzaji'
                          : 'Cashier'}
                      {m.phone ? ` · ${m.phone}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, activeCashierId: m.id })}
                      className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-teal-50 text-teal-800'
                          : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {isActive
                        ? lang === 'sw'
                          ? 'Anayetumika'
                          : 'Active'
                        : lang === 'sw'
                          ? 'Chagua'
                          : 'Switch'}
                    </button>
                    {staff.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteStaff(m.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        aria-label="Remove staff"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddStaff} className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3">
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder={lang === 'sw' ? 'Jina la muuzaji' : 'Staff name'}
              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
              required
            />
            <input
              type="text"
              value={staffPhone}
              onChange={(e) => setStaffPhone(e.target.value)}
              placeholder={lang === 'sw' ? 'Simu' : 'Phone'}
              className="rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs focus:border-teal-600 focus:outline-none"
            />
            <div className="flex gap-1.5">
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as 'admin' | 'cashier')}
                className="flex-1 rounded-md border border-slate-200 px-2 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
              >
                <option value="cashier">{lang === 'sw' ? 'Muuzaji' : 'Cashier'}</option>
                <option value="admin">{lang === 'sw' ? 'Msimamizi' : 'Admin'}</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                aria-label="Add staff"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>

        {/* Backup & Data */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Uhifadhi wa Data (Local Backup)' : 'Local Data Backup'}
          </h2>
          <p className="text-xs leading-relaxed text-slate-500">
            {lang === 'sw'
              ? 'Kumbukumbu zote zinahifadhiwa moja kwa moja kwenye kivinjari hiki (localStorage). Unaweza kupakua nakala ya akiba (JSON) wakati wowote.'
              : 'All records are saved locally in this browser. Download a JSON backup anytime to keep a safe copy or move devices.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {lang === 'sw' ? 'Pakua Backup (JSON)' : 'Download Backup'}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              {lang === 'sw' ? 'Rejesha Backup' : 'Restore Backup'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {lang === 'sw' ? 'Data za Mfano' : 'Load Demo Data'}
            </button>
          </div>
          <div className="border-t border-slate-100 pt-3">
            {confirmClear ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
                <span>
                  {lang === 'sw'
                    ? 'Una uhakika unataka kufuta mauzo, bidhaa na wateja wote?'
                    : 'Are you sure you want to clear all records?'}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded border border-rose-200 bg-white px-2.5 py-1 text-slate-700"
                  >
                    {lang === 'sw' ? 'Hapana' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                    className="rounded bg-rose-700 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
                  >
                    {lang === 'sw' ? 'Ndiyo, Futa' : 'Yes, Clear'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="text-xs font-medium text-rose-700 hover:underline"
              >
                {lang === 'sw'
                  ? 'Futa data zote na uanze upya'
                  : 'Clear all data and start blank'}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Money Gateway Status (read-only; secrets live on server only) */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Smartphone className="h-4 w-4 text-teal-700" />
              {lang === 'sw' ? 'Malipo ya Mtandaoni (Mobile Money)' : 'Mobile Money Gateway'}
            </h2>
            <span
              className={`text-xs font-medium ${
                gwConfig?.mode === 'live' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {gwConfig?.mode === 'live'
                ? lang === 'sw'
                  ? 'Live (Halisi)'
                  : 'Live'
                : lang === 'sw'
                  ? 'Sandbox (Majaribio)'
                  : 'Sandbox'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            {lang === 'sw'
              ? 'Mitandao inayokubalika: M-Pesa · Mixx / Tigo Pesa · Airtel Money · HaloPesa. Vifunguo vya API (AzamPay) vinahifadhiwa kwenye server pekee kwa usalama.'
              : 'Supported networks: M-Pesa · Mixx / Tigo Pesa · Airtel Money · HaloPesa. Gateway credentials (AzamPay) stay strictly on the server.'}
          </p>
          <div className="rounded-md bg-slate-50 px-3 py-2.5 text-[11px] text-slate-600 space-y-1">
            <div className="font-medium text-slate-800">
              {lang === 'sw'
                ? 'Ili kuwasha malipo halisi, weka hizi kwenye Settings → Secrets:'
                : 'To enable live payments, add these in Settings → Secrets:'}
            </div>
            <div className="font-mono text-slate-700">
              AZAMPAY_APP_NAME · AZAMPAY_CLIENT_ID · AZAMPAY_CLIENT_SECRET · AZAMPAY_ENV · PAYMENT_WEBHOOK_SECRET
            </div>
            <div className="text-slate-500">
              Webhook URL: <span className="font-mono">/api/payments/webhook</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
