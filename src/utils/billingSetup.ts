import type { Student } from "../types/student";

export type BillingGap = "price" | "currency" | "startDate";

export const BILLING_GAP_LABEL: Record<BillingGap, string> = {
  price: "מחיר",
  currency: "מטבע",
  startDate: "תאריך תחילת גבייה",
};

/**
 * What is missing for a student to be charged monthly. Mirrors the conditions in
 * process_monthly_tuition(): without any one of them the job skips him silently.
 * A missing payment method is not a gap: he is charged, and payments are entered
 * by hand, exactly like cash.
 */
export function billingGaps(s: Student): BillingGap[] {
  const gaps: BillingGap[] = [];
  const price = String(s.tuition ?? "").trim();
  // same format the DB function tuition_amount() accepts
  const hasPrice = /^[0-9]+(\.[0-9]+)?$/.test(price) && Number(price) > 0;
  if (!hasPrice) gaps.push("price");
  else if (s.tuitionCurrency !== "ILS" && s.tuitionCurrency !== "USD") gaps.push("currency");
  if (!s.tuitionStartDate) gaps.push("startDate");
  return gaps;
}
