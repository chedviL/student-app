import type { Student } from "../types/student";

export type BillingGap = "price" | "currency" | "method" | "startDate";

export const BILLING_GAP_LABEL: Record<BillingGap, string> = {
  price: "מחיר",
  currency: "מטבע",
  method: "אמצעי תשלום",
  startDate: "תאריך תחילת גבייה",
};

/**
 * What is missing for a student's monthly tuition to be recorded properly.
 * price / currency / startDate mirror the conditions in process_monthly_tuition():
 * without any one of them the monthly job skips the student silently.
 * Without a method he is charged, but no automatic payment is ever recorded.
 */
export function billingGaps(s: Student): BillingGap[] {
  const gaps: BillingGap[] = [];
  const price = String(s.tuition ?? "").trim();
  // same format the DB function tuition_amount() accepts
  const hasPrice = /^[0-9]+(\.[0-9]+)?$/.test(price) && Number(price) > 0;
  if (!hasPrice) gaps.push("price");
  else if (s.tuitionCurrency !== "ILS" && s.tuitionCurrency !== "USD") gaps.push("currency");
  const method = String(s.tuitionRank ?? "").trim();
  if (!method || method === "0") gaps.push("method");
  if (!s.tuitionStartDate) gaps.push("startDate");
  return gaps;
}

/** The monthly job will not charge this student at all. */
export function isSkippedByBilling(gaps: BillingGap[]): boolean {
  return gaps.some((g) => g !== "method");
}
