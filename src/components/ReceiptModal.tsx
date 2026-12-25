import { useState } from 'react';
import { Check, Copy, MessageCircle, Printer, X } from 'lucide-react';
import type { Sale, StoreSettings } from '../types';
import {
  PAYMENT_LABELS,
  buildReceiptText,
  buildWhatsAppHref,
  formatDateTime,
  formatMoney,
  formatQty,
} from '../utils/format';

interface ReceiptModalProps {
  sale: Sale;
  settings: StoreSettings;
  customerPhone?: string;
  onClose: () => void;
}

export default function ReceiptModal({
  sale,
  settings,
  customerPhone,
  onClose,
}: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const lang = settings.language;

  const receiptText = buildReceiptText(
    sale,
    settings.shopName,
    settings.phone,
    settings.address,
    settings.receiptFooter,
    settings.currency,
    lang
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = receiptText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const whatsappUrl = buildWhatsAppHref(customerPhone || '', receiptText);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'sw' ? 'Risiti ya Mauzo' : 'Sales Receipt'}
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            {lang === 'sw' ? 'Risiti ya Mauzo' : 'Sales Receipt'} ·{' '}
            <span className="font-mono text-slate-600">{sale.receiptNo}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label={lang === 'sw' ? 'Funga' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[68vh] overflow-y-auto bg-slate-50 p-5">
          <div
            id="printable-receipt"
            className="mx-auto max-w-[340px] rounded border border-dashed border-slate-300 bg-white p-5 font-mono text-xs text-slate-900"
          >
            <div className="text-center">
              <div className="font-sans text-base font-bold tracking-tight text-slate-900">
                {settings.shopName}
              </div>
              {settings.address && (
                <p className="mt-1 text-[11px] leading-snug text-slate-600">{settings.address}</p>
              )}
              <p className="mt-0.5 text-[11px] text-slate-600">
                {settings.phone && <span>Tel: {settings.phone}</span>}
                {settings.phone && settings.tinNumber && <span> · </span>}
                {settings.tinNumber && <span>TIN: {settings.tinNumber}</span>}
              </p>
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{lang === 'sw' ? 'Risiti Na.' : 'Receipt No.'}</span>
                <span className="font-semibold">{sale.receiptNo}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{lang === 'sw' ? 'Tarehe' : 'Date'}</span>
                <span>{formatDateTime(sale.date, lang)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{lang === 'sw' ? 'Muuzaji' : 'Cashier'}</span>
                <span>{sale.cashierName}</span>
              </div>
              {sale.customerName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{lang === 'sw' ? 'Mteja' : 'Customer'}</span>
                  <span className="text-right font-medium">{sale.customerName}</span>
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-semibold text-slate-700">
                <span>{lang === 'sw' ? 'Bidhaa' : 'Item'}</span>
                <span>{lang === 'sw' ? 'Kiasi' : 'Amount'}</span>
              </div>
              {sale.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-slate-900">{item.name}</span>
                    <span className="shrink-0 tabular-nums font-medium">
                      {Math.round(item.lineTotal).toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    {formatQty(item.quantity)} {item.unit} ×{' '}
                    {Math.round(item.sellPrice).toLocaleString('en-US')}
                    {item.lineDiscount > 0
                      ? ` (−${Math.round(item.lineDiscount).toLocaleString('en-US')})`
                      : ''}
                  </div>
                </div>
              ))}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">{lang === 'sw' ? 'Jumla Ndogo' : 'Subtotal'}</span>
                <span>{formatMoney(sale.subtotal, settings.currency)}</span>
              </div>
              {sale.discount > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'sw' ? 'Punguzo' : 'Discount'}</span>
                  <span>−{formatMoney(sale.discount, settings.currency)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-sm font-bold text-slate-900">
                <span>{lang === 'sw' ? 'JUMLA' : 'TOTAL'}</span>
                <span>{formatMoney(sale.total, settings.currency)}</span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">{lang === 'sw' ? 'Njia ya Malipo' : 'Payment'}</span>
                <span>{PAYMENT_LABELS[sale.paymentMethod][lang]}</span>
              </div>
              {sale.paymentRef && (
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'sw' ? 'Kumbukumbu' : 'Reference'}</span>
                  <span className="font-semibold">{sale.paymentRef}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">{lang === 'sw' ? 'Kilicholipwa' : 'Paid'}</span>
                <span>{formatMoney(sale.amountPaid, settings.currency)}</span>
              </div>
              {sale.change > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">{lang === 'sw' ? 'Chenji' : 'Change'}</span>
                  <span>{formatMoney(sale.change, settings.currency)}</span>
                </div>
              )}
              {sale.debtAmount > 0 && (
                <div className="flex justify-between font-semibold text-rose-700">
                  <span>{lang === 'sw' ? 'Salio la Deni' : 'Balance Due'}</span>
                  <span>{formatMoney(sale.debtAmount, settings.currency)}</span>
                </div>
              )}
            </div>

            {settings.receiptFooter && (
              <>
                <div className="my-3 border-t border-dashed border-slate-300" />
                <p className="text-center text-[11px] leading-relaxed text-slate-600">
                  {settings.receiptFooter}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied
              ? lang === 'sw'
                ? 'Imenakiliwa'
                : 'Copied'
              : lang === 'sw'
                ? 'Nakili'
                : 'Copy'}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            {lang === 'sw' ? 'Chapisha Risiti' : 'Print Receipt'}
          </button>
        </div>
      </div>
    </div>
  );
}
