import type { ExpenseCategory, Language, PaymentMethod, Sale, UnitType } from '../types';

export function formatMoney(amount: number, currency = 'TZS'): string {
  const rounded = Math.round(amount || 0);
  return `${currency} ${rounded.toLocaleString('en-US')}`;
}

export function formatQty(qty: number): string {
  if (!Number.isFinite(qty)) return '0';
  const rounded = Math.round(qty * 1000) / 1000;
  return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function formatDateTime(iso: string, lang: Language = 'sw'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'sw' ? 'en-GB' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toInputDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isSameDay(iso: string, ref: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export const PAYMENT_LABELS: Record<PaymentMethod, { sw: string; en: string }> = {
  taslimu: { sw: 'Taslimu (Cash)', en: 'Cash' },
  mpesa: { sw: 'M-Pesa', en: 'M-Pesa' },
  tigopesa: { sw: 'Mixx / Tigo Pesa', en: 'Mixx / Tigo Pesa' },
  airtelmoney: { sw: 'Airtel Money', en: 'Airtel Money' },
  halopesa: { sw: 'HaloPesa', en: 'HaloPesa' },
  benki: { sw: 'Benki', en: 'Bank Transfer' },
  deni: { sw: 'Deni (Mkopo)', en: 'Credit (Debt)' },
};

export const EXPENSE_LABELS: Record<ExpenseCategory, { sw: string; en: string }> = {
  kodi: { sw: 'Kodi ya Pango', en: 'Rent' },
  umeme: { sw: 'Umeme', en: 'Electricity' },
  maji: { sw: 'Maji', en: 'Water' },
  usafiri: { sw: 'Usafiri', en: 'Transport' },
  mshahara: { sw: 'Mishahara', en: 'Salaries' },
  manunuzi: { sw: 'Manunuzi Madogo', en: 'Supplies' },
  mengineyo: { sw: 'Mengineyo', en: 'Other' },
};

export const UNIT_LABELS: Record<UnitType, string> = {
  pcs: 'pcs',
  kg: 'kg',
  lita: 'lita',
  mita: 'mita',
  boksi: 'boksi',
  pakiti: 'pakiti',
  chupa: 'chupa',
  mfuko: 'mfuko',
};

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildReceiptText(
  sale: Sale,
  shopName: string,
  phone: string,
  address: string,
  footer: string,
  currency: string,
  lang: Language
): string {
  const lines: string[] = [];
  lines.push(`*${shopName}*`);
  if (address) lines.push(address);
  if (phone) lines.push(`Simu: ${phone}`);
  lines.push('---------------------------');
  lines.push(`${lang === 'sw' ? 'Risiti' : 'Receipt'}: ${sale.receiptNo}`);
  lines.push(`${lang === 'sw' ? 'Tarehe' : 'Date'}: ${formatDateTime(sale.date, lang)}`);
  lines.push(`${lang === 'sw' ? 'Muuzaji' : 'Cashier'}: ${sale.cashierName}`);
  if (sale.customerName) {
    lines.push(`${lang === 'sw' ? 'Mteja' : 'Customer'}: ${sale.customerName}`);
  }
  lines.push('---------------------------');
  sale.items.forEach((it) => {
    lines.push(
      `${it.name}\n  ${formatQty(it.quantity)} ${it.unit} x ${Math.round(it.sellPrice).toLocaleString('en-US')} = ${formatMoney(it.lineTotal, currency)}`
    );
  });
  lines.push('---------------------------');
  lines.push(`${lang === 'sw' ? 'Jumla Ndogo' : 'Subtotal'}: ${formatMoney(sale.subtotal, currency)}`);
  if (sale.discount > 0) {
    lines.push(`${lang === 'sw' ? 'Punguzo' : 'Discount'}: -${formatMoney(sale.discount, currency)}`);
  }
  lines.push(`*${lang === 'sw' ? 'JUMLA' : 'TOTAL'}: ${formatMoney(sale.total, currency)}*`);
  lines.push(`${lang === 'sw' ? 'Malipo' : 'Method'}: ${PAYMENT_LABELS[sale.paymentMethod][lang]}`);
  if (sale.paymentRef) {
    lines.push(`${lang === 'sw' ? 'Kumbukumbu' : 'Ref'}: ${sale.paymentRef}`);
  }
  lines.push(`${lang === 'sw' ? 'Kilicholipwa' : 'Paid'}: ${formatMoney(sale.amountPaid, currency)}`);
  if (sale.change > 0) {
    lines.push(`${lang === 'sw' ? 'Chenji' : 'Change'}: ${formatMoney(sale.change, currency)}`);
  }
  if (sale.debtAmount > 0) {
    lines.push(`${lang === 'sw' ? 'Salio la Deni' : 'Balance Due'}: ${formatMoney(sale.debtAmount, currency)}`);
  }
  lines.push('---------------------------');
  if (footer) lines.push(footer);
  return lines.join('\n');
}

export function normalizeTzPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  if (digits.startsWith('255')) return digits;
  return digits;
}

export function buildWhatsAppHref(phone: string, text: string): string {
  const normalized = normalizeTzPhone(phone);
  const encoded = encodeURIComponent(text);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
