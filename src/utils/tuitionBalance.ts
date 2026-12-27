import type { TuitionBalance, TuitionCurrency } from '../types/tuition';
import { currencySymbol, fmtAmount } from './tuitionFormat';

export type BalanceKind = 'debt' | 'credit' | 'zero' | 'none' | 'empty';

export const BALANCE_KIND_LABEL: Record<BalanceKind, string> = {
  debt: 'חוב',
  credit: 'זיכוי',
  zero: 'מאופס',
  none: 'לא הוגדר',
  empty: 'אין נתונים',
};

/**
 * `price` is the person's tuition field. The balance view returns 0 for everyone,
 * including the old alumni who never had tuition in the system; a 0 without a
 * numeric price means "no data", not "paid up".
 */
export function balanceKind(b: TuitionBalance | undefined, price: string): BalanceKind {
  const hasPrice = /^[0-9]+(\.[0-9]+)?$/.test((price ?? '').trim());
  if (!hasPrice && !b?.currentBalance) return 'empty';
  if (!b || !b.currency || b.status === 'no_currency') return 'none';
  if (b.currentBalance < 0) return 'debt';
  return b.currentBalance > 0 ? 'credit' : 'zero';
}

/** "חוב 700 $" / "זיכוי 200 ₪" / "0 ₪" / "לא הוגדר" / "—" */
export function balanceText(b: TuitionBalance | undefined, price: string): string {
  const kind = balanceKind(b, price);
  if (kind === 'empty') return '—';
  if (!b || kind === 'none') return BALANCE_KIND_LABEL.none;
  const symbol = currencySymbol(b.currency);
  if (kind === 'zero') return `0 ${symbol}`;
  const amount = Math.abs(b.currentBalance).toLocaleString('he-IL', { maximumFractionDigits: 2 });
  return `${BALANCE_KIND_LABEL[kind]} ${amount} ${symbol}`;
}

export interface BalanceSummary {
  state: 'unset' | 'debt' | 'ok';
  /** The currency to work in. Null: it must be chosen before payments can be added. */
  currency: TuitionCurrency | null;
  /** "-700 $" / "+200 ₪" / "0 ₪" / "לא הוגדר" */
  label: string;
}

/** The balance as shown on one person's screens (card, tuition window, tuition page). */
export function summarizeBalance(balance: TuitionBalance | null): BalanceSummary {
  const currency = balance?.currency ?? null;
  if (!balance || !currency || balance.status === 'no_currency') return { state: 'unset', currency, label: 'לא הוגדר' };
  return { state: balance.currentBalance < 0 ? 'debt' : 'ok', currency, label: fmtAmount(balance.currentBalance, currency) };
}
