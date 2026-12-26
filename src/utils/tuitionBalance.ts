import type { TuitionBalance } from "../types/tuition";

export type BalanceKind = "debt" | "credit" | "zero" | "none";

export const BALANCE_KIND_LABEL: Record<BalanceKind, string> = {
  debt: "חוב",
  credit: "זיכוי",
  zero: "מאופס",
  none: "לא הוגדר",
};

export function balanceKind(b: TuitionBalance | undefined): BalanceKind {
  if (!b || !b.currency || b.status === "no_currency") return "none";
  if (b.currentBalance < 0) return "debt";
  return b.currentBalance > 0 ? "credit" : "zero";
}

/** "חוב 700 $" / "זיכוי 200 ₪" / "0 ₪" / "לא הוגדר" */
export function balanceText(b: TuitionBalance | undefined): string {
  const kind = balanceKind(b);
  if (!b || kind === "none") return BALANCE_KIND_LABEL.none;
  const sym = b.currency === "USD" ? "$" : "₪";
  if (kind === "zero") return `0 ${sym}`;
  const amount = Math.abs(b.currentBalance).toLocaleString("he-IL", { maximumFractionDigits: 2 });
  return `${BALANCE_KIND_LABEL[kind]} ${amount} ${sym}`;
}
