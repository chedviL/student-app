/**
 * Hebrew <-> Gregorian dates, built on the browser's own Hebrew calendar (Intl).
 * Used to let the office type a wedding date the way they hear it (Hebrew)
 * while the database keeps the Gregorian date.
 */
import { gematria } from "./engagement";

export type HebrewMonthKey =
  | "Tishri" | "Heshvan" | "Kislev" | "Tevet" | "Shevat"
  | "Adar I" | "Adar II" | "Adar"
  | "Nisan" | "Iyar" | "Sivan" | "Tamuz" | "Av" | "Elul";

export const HEBREW_MONTH_LABEL: Record<HebrewMonthKey, string> = {
  Tishri: "תשרי", Heshvan: "חשון", Kislev: "כסלו", Tevet: "טבת", Shevat: "שבט",
  "Adar I": "אדר א׳", "Adar II": "אדר ב׳", Adar: "אדר",
  Nisan: "ניסן", Iyar: "אייר", Sivan: "סיון", Tamuz: "תמוז", Av: "אב", Elul: "אלול",
};

export type HebrewDate = { year: number; month: HebrewMonthKey; day: number };

/** Leap year: has Adar I and Adar II. */
export function isHebrewLeapYear(year: number): boolean {
  return ((7 * year + 1) % 19) < 7;
}

/** Months of a Hebrew year in calendar order (Tishri first). */
export function hebrewMonths(year: number): HebrewMonthKey[] {
  const adar: HebrewMonthKey[] = isHebrewLeapYear(year) ? ["Adar I", "Adar II"] : ["Adar"];
  return ["Tishri", "Heshvan", "Kislev", "Tevet", "Shevat", ...adar, "Nisan", "Iyar", "Sivan", "Tamuz", "Av", "Elul"];
}

const fmt = (() => {
  try {
    return new Intl.DateTimeFormat("en-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return null;
  }
})();

const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);

/** YYYY-MM-DD → Hebrew date parts, or null. */
export function isoToHebrew(iso: string | null | undefined): HebrewDate | null {
  if (!fmt || !iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const t = Date.parse(`${iso}T12:00:00Z`);
  if (Number.isNaN(t)) return null;
  const parts = fmt.formatToParts(new Date(t));
  const day = Number(parts.find((p) => p.type === "day")?.value);
  const month = parts.find((p) => p.type === "month")?.value as HebrewMonthKey | undefined;
  const year = Number(parts.find((p) => p.type === "year")?.value);
  if (!day || !year || !month || !(month in HEBREW_MONTH_LABEL)) return null;
  return { year, month, day };
}

// every day of a Hebrew year: "month|day" → YYYY-MM-DD (built once per year)
const yearCache = new Map<number, Map<string, string>>();
function yearMap(year: number): Map<string, string> {
  const hit = yearCache.get(year);
  if (hit) return hit;
  const map = new Map<string, string>();
  if (fmt) {
    // a Hebrew year starts in the Gregorian autumn of (year - 3761)
    const g = year - 3761;
    for (let t = Date.UTC(g, 7, 15, 12); t <= Date.UTC(g + 1, 9, 20, 12); t += 86_400_000) {
      const h = isoToHebrew(isoOf(t));
      if (h && h.year === year) map.set(`${h.month}|${h.day}`, isoOf(t));
    }
  }
  yearCache.set(year, map);
  return map;
}

/** Hebrew date → YYYY-MM-DD, or "" when that day does not exist (e.g. 30 Tevet). */
export function hebrewToIso(year: number, month: HebrewMonthKey, day: number): string {
  return yearMap(year).get(`${month}|${day}`) ?? "";
}

/** Number of days in that Hebrew month (29 or 30). */
export function hebrewMonthDays(year: number, month: HebrewMonthKey): number {
  return hebrewToIso(year, month, 30) ? 30 : 29;
}

/** "תשפ״ז" for 5787. */
export function hebrewYearLabel(year: number): string {
  return gematria(year);
}

/** "ט״ו" for 15. */
export function hebrewDayLabel(day: number): string {
  return gematria(day);
}
