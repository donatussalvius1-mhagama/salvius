import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Smartphone, X, XCircle } from 'lucide-react';
import type { Language, MobileMoneyProvider } from '../types';
import { formatMoney } from '../utils/format';

interface PaymentRecordResponse {
  paymentId: string;
  provider: MobileMoneyProvider;
  phoneMasked: string;
  amount: number;
  currency: string;
  reference: string;
  status: 'pending' | 'awaiting_pin' | 'paid' | 'failed' | 'cancelled' | 'expired';
  mode: 'live' | 'sandbox';
  externalRef: string;
  message: string;
  expiresAt: number;
  error?: string;
}

interface MobileMoneyModalProps {
  open: boolean;
  amount: number;
  currency: string;
  reference: string;
  description: string;
  defaultProvider: MobileMoneyProvider;
  defaultPhone?: string;
  customerName?: string;
  lang: Language;
  onSuccess: (provider: MobileMoneyProvider, externalRef: string) => void;
  onClose: () => void;
}

const PROVIDERS: { id: MobileMoneyProvider; label: string; hint: string }[] = [
  { id: 'mpesa', label: 'M-Pesa', hint: '074 / 075 / 076' },
  { id: 'tigopesa', label: 'Mixx / Tigo Pesa', hint: '065 / 067 / 071' },
  { id: 'airtelmoney', label: 'Airtel Money', hint: '068 / 069 / 078' },
  { id: 'halopesa', label: 'HaloPesa', hint: '062' },
];

export default function MobileMoneyModal({
  open,
  amount,
  currency,
  reference,
  description,
  defaultProvider,
  defaultPhone = '',
  customerName = '',
  lang,
  onSuccess,
  onClose,
}: MobileMoneyModalProps) {
  const [provider, setProvider] = useState<MobileMoneyProvider>(defaultProvider);
  const [phone, setPhone] = useState(defaultPhone);
  const [gatewayMode, setGatewayMode] = useState<'live' | 'sandbox' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [record, setRecord] = useState<PaymentRecordResponse | null>(null);
  const [remainingSec, setRemainingSec] = useState(180);

  const pollTimerRef = useRef<number | null>(null);
  const successHandledRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setProvider(defaultProvider);
    setPhone(defaultPhone);
    setError('');
    setRecord(null);
    setSubmitting(false);
    successHandledRef.current = false;

    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg && (cfg.mode === 'live' || cfg.mode === 'sandbox')) {
          setGatewayMode(cfg.mode);
        } else {
          setGatewayMode('sandbox');
        }
      })
      .catch(() => setGatewayMode('sandbox'));
  }, [open, defaultProvider, defaultPhone]);

  // Countdown + Polling while awaiting customer PIN
  useEffect(() => {
    if (!record || (record.status !== 'pending' && record.status !== 'awaiting_pin')) {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }

    const tick = () => {
      const secs = Math.max(0, Math.floor((record.expiresAt - Date.now()) / 1000));
      setRemainingSec(secs);
    };
    tick();

    const timer = window.setInterval(tick, 1000);
    const poller = window.setInterval(async () => {
      try {
        const resp = await fetch(`/api/payments/${record.paymentId}/status`);
        if (!resp.ok) return;
        const updated = (await resp.json()) as PaymentRecordResponse;
        setRecord(updated);
      } catch {
        // Ignore transient network errors during polling
      }
    }, 2500);
    pollTimerRef.current = poller;

    return () => {
      window.clearInterval(timer);
      window.clearInterval(poller);
      pollTimerRef.current = null;
    };
  }, [record?.paymentId, record?.status, record?.expiresAt]);

  // Trigger completion callback once payment is confirmed
  useEffect(() => {
    if (record?.status === 'paid' && !successHandledRef.current) {
      successHandledRef.current = true;
      const t = window.setTimeout(() => {
        onSuccess(record.provider, record.externalRef);
      }, 900);
      return () => window.clearTimeout(t);
    }
  }, [record, onSuccess]);

  if (!open) return null;

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9) {
      setError(
        lang === 'sw'
          ? 'Weka namba sahihi ya simu ya Tanzania (mf. 0754 123 456).'
          : 'Enter a valid Tanzanian mobile number (e.g. 0754 123 456).'
      );
      return;
    }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          phone,
          amount: Math.round(amount),
          reference,
          description,
          customerName,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as PaymentRecordResponse;
      if (!resp.ok) {
        if (data && data.paymentId) {
          setRecord(data);
        } else {
          setError(
            data?.error ||
              (lang === 'sw'
                ? 'Imeshindwa kuanzisha malipo. Jaribu tena.'
                : 'Failed to initiate payment. Please try again.')
          );
        }
        return;
      }
      setRecord(data);
    } catch {
      setError(
        lang === 'sw'
          ? 'Hakuna mawasiliano na seva ya malipo. Hakikisha mtandao unapatikana.'
          : 'Unable to reach the payment server.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxAction = async (action: 'confirm' | 'fail' | 'cancel') => {
    if (!record) return;
    setSubmitting(true);
    try {
      const resp = await fetch(`/api/payments/${record.paymentId}/sandbox-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const updated = (await resp.json().catch(() => ({}))) as PaymentRecordResponse;
      if (resp.ok) {
        setRecord(updated);
      } else {
        setError(updated?.error || 'Action failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAndClose = async () => {
    if (record && (record.status === 'pending' || record.status === 'awaiting_pin')) {
      try {
        await fetch(`/api/payments/${record.paymentId}/cancel`, { method: 'POST' });
      } catch {
        // Ignore close errors
      }
    }
    onClose();
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'sw' ? 'Malipo ya Mtandaoni' : 'Mobile Money Checkout'}
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === 'sw' ? 'Malipo kwa Simu (Push USSD)' : 'Mobile Money Checkout'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCancelAndClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label={lang === 'sw' ? 'Funga' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Amount & Reference Summary */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs text-slate-500">
                {lang === 'sw' ? 'Kiasi cha Kulipa' : 'Amount Due'}
              </div>
              <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatMoney(amount, currency)}
              </div>
            </div>
            <div className="text-right text-xs text-slate-500">
              <div className="font-mono font-medium text-slate-700">{reference}</div>
              <div className="mt-0.5">
                {gatewayMode === 'live'
                  ? lang === 'sw'
                    ? 'Mfumo Halisi (Live)'
                    : 'Live Gateway'
                  : lang === 'sw'
                    ? 'Hali ya Majaribio (Sandbox)'
                    : 'Sandbox Test Mode'}
              </div>
            </div>
          </div>

          {!record && (
            <form onSubmit={handleInitiate} className="space-y-4">
              {gatewayMode === 'sandbox' && (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                  {lang === 'sw'
                    ? 'Hii ni hali ya majaribio (Sandbox). Ili kupokea malipo halisi ya M-Pesa, Mixx/Tigo Pesa, Airtel Money, na HaloPesa, weka API keys za AzamPay kwenye Secrets za server.'
                    : 'Running in Sandbox mode. Configure AzamPay credentials in server Secrets to send real USSD prompts.'}
                </p>
              )}

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Chagua Mtandao wa Malipo' : 'Select Mobile Network'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PROVIDERS.map((p) => {
                    const active = provider === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setProvider(p.id)}
                        className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-teal-700 bg-teal-50/70 text-teal-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <div className="text-xs font-semibold">{p.label}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">{p.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {lang === 'sw' ? 'Namba ya Simu ya Mteja' : 'Customer Phone Number'} *
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0754 123 456"
                  className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>

              {error && (
                <div className="rounded-md bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancelAndClose}
                  className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {lang === 'sw' ? 'Ghairi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:bg-slate-300"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {lang === 'sw' ? 'Tuma Ombi la Malipo' : 'Send Payment Prompt'}
                </button>
              </div>
            </form>
          )}

          {record && (record.status === 'pending' || record.status === 'awaiting_pin') && (
            <div className="space-y-4 py-2 text-center">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-teal-700" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {lang === 'sw' ? 'Inasubiri uthibitisho kwenye simu...' : 'Waiting for customer PIN...'}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{record.message}</p>
                <div className="mt-2 font-mono text-xs text-slate-500 tabular-nums">
                  {lang === 'sw' ? 'Kumbukumbu' : 'Ref'}: {record.externalRef} ·{' '}
                  {formatTimer(remainingSec)}
                </div>
              </div>

              {record.mode === 'sandbox' && (
                <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-left">
                  <div className="text-[11px] font-medium text-slate-600">
                    {lang === 'sw'
                      ? 'Jaribu jibu la mteja (Sandbox):'
                      : 'Simulate customer response (Sandbox):'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSandboxAction('confirm')}
                      className="rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {lang === 'sw' ? 'Thibitisha Malipo' : 'Approve Payment'}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSandboxAction('fail')}
                      className="rounded-md border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                    >
                      {lang === 'sw' ? 'Shindwa / Ghairi' : 'Simulate Failure'}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleCancelAndClose}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
              >
                {lang === 'sw' ? 'Ghairi ombi hili' : 'Cancel this request'}
              </button>
            </div>
          )}

          {record && record.status === 'paid' && (
            <div className="space-y-3 py-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {lang === 'sw' ? 'Malipo Yamethibitishwa' : 'Payment Confirmed'}
                </h3>
                <p className="mt-1 text-xs text-slate-600">{record.message}</p>
                <div className="mt-2 font-mono text-xs font-semibold text-emerald-700">
                  {record.externalRef}
                </div>
              </div>
            </div>
          )}

          {record &&
            (record.status === 'failed' ||
              record.status === 'cancelled' ||
              record.status === 'expired') && (
              <div className="space-y-4 py-3 text-center">
                <XCircle className="mx-auto h-9 w-9 text-rose-600" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {record.status === 'expired'
                      ? lang === 'sw'
                        ? 'Muda Umekwisha'
                        : 'Request Expired'
                      : lang === 'sw'
                        ? 'Malipo Hayakukamilika'
                        : 'Payment Not Completed'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">{record.message}</p>
                </div>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelAndClose}
                    className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {lang === 'sw' ? 'Funga' : 'Close'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecord(null)}
                    className="rounded-md bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    {lang === 'sw' ? 'Jaribu Tena' : 'Try Again'}
                  </button>
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
