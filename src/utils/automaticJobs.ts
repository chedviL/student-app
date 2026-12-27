export type AutomaticJob = "billing" | "ages";
export interface MissedJob { job: AutomaticJob; month: string } // month: YYYY-MM-01

// the system's first charged month; nothing before it is expected
const FIRST_BILLING_MONTH = "2026-08-01";
const BILLING_MONTHS_BACK = 6;

const monthIso = (year: number, month: number) => new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);

/**
 * Months the monthly charge should already have covered, newest first. It runs on the
 * 21st at 02:00 UTC; one hour of slack. Older months stay in the list, because a missed
 * charge is still missing money after the next month was charged.
 */
export function expectedBillingMonths(now: Date): string[] {
  const due = now.getTime() >= Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 21, 3);
  const last = now.getUTCMonth() - (due ? 0 : 1);
  return Array.from({ length: BILLING_MONTHS_BACK }, (_, i) => monthIso(now.getUTCFullYear(), last - i))
    .filter((m) => m >= FIRST_BILLING_MONTH);
}

/**
 * The latest age update that should have run (the 1st at 00:00 UTC, one hour of slack).
 * Only the latest: each run works from the birth date, so it also repairs a missed month.
 */
export function expectedAgeMonth(now: Date): string {
  const due = now.getTime() >= Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 1);
  return monthIso(now.getUTCFullYear(), now.getUTCMonth() - (due ? 0 : 1));
}

export function missedJobText({ job, month }: MissedJob): string {
  const label = new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}T12:00:00Z`));
  return job === "billing" ? `החיוב החודשי של ${label} לא בוצע` : `עדכון הגילאים של ${label} לא בוצע`;
}
