import type { TransactionType, TuitionCurrency } from '../types/tuition';

/** How amounts, dates and transaction types are written on the tuition screens. */

export const CURRENCY_LABEL: Record<TuitionCurrency, string> = {
  ILS: '₪ שקל',
  USD: '$ דולר',
};

export function currencySymbol(currency: string | null | undefined): string {
  return currency === 'USD' ? '$' : '₪';
}

/** Signed amount: "+500 ₪", "-1,200 $", "0 ₪" */
export function fmtAmount(amount: number, currency: TuitionCurrency): string {
  const symbol = currencySymbol(currency);
  if (amount === 0) return `0 ${symbol}`;
  const abs = Math.abs(amount).toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${amount < 0 ? '-' : '+'}${abs} ${symbol}`;
}

/** For the payments tables: always with a sign, also for zero ("+0 ₪") */
export function signedMoney(amount: number, symbol: string): string {
  return `${amount < 0 ? '-' : '+'}${Math.abs(amount).toLocaleString('he-IL')} ${symbol}`;
}

/** "דצמבר 2026" */
export function fmtMonthLabel(isoDate: string): string {
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
}

export function fmtDate(isoDate: string): string {
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('he-IL');
}

/** The billing month a date belongs to: YYYY-MM-01 */
export function firstOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  monthly_charge: 'חיוב שכ"ל חודשי',
  automatic_payment: 'תשלום אוטומטי',
  manual_payment: 'תשלום ידני',
  manual_charge: 'חיוב ידני',
  adjustment: 'התאמה',
};

export function txTypeLabel(type: TransactionType): string {
  return TRANSACTION_TYPE_LABEL[type];
}
