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

// ── free text: "ט״ו בשבט", "טו שבט תשפז", "15 שבט", "י"א אדר א" ─────────────

const LETTER: Record<string, number> = {
  א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9,
  י: 10, כ: 20, ך: 20, ל: 30, מ: 40, ם: 40, נ: 50, ן: 50, ס: 60, ע: 70, פ: 80, ף: 80, צ: 90, ץ: 90,
  ק: 100, ר: 200, ש: 300, ת: 400,
};

/** "ט״ו" → 15, "תשפ״ז" → 787, "15" → 15; NaN when it is not a number. */
export function parseGematria(token: string): number {
  const t = token.replace(/["'״׳`]/g, "");
  if (/^\d+$/.test(t)) return Number(t);
  if (!t || [...t].some((c) => !(c in LETTER))) return NaN;
  return [...t].reduce((sum, c) => sum + LETTER[c], 0);
}

// spoken / written month names → key. "אדר" alone is resolved by the year.
const MONTH_WORDS: [RegExp, HebrewMonthKey | "Adar?"][] = [
  [/^ב?(?:מר)?חשו?ון$/, "Heshvan"],
  [/^ב?תשרי$/, "Tishri"], [/^ב?כסלי?ו$/, "Kislev"], [/^ב?טבת$/, "Tevet"], [/^ב?שבט$/, "Shevat"],
  [/^ב?ניסן$/, "Nisan"], [/^ב?איי?ר$/, "Iyar"], [/^ב?סיו?ון$/, "Sivan"], [/^ב?תמוז$/, "Tamuz"],
  [/^ב?(?:מנחם)?אב$/, "Av"], [/^ב?אלול$/, "Elul"], [/^ב?אדר$/, "Adar?"],
];

export type ParsedHebrew =
  | { ok: true; date: HebrewDate; iso: string }
  | { ok: false; reason: "empty" | "unknown" | "noMonth" | "noDay" | "badDay" | "whichAdar" | "past" };

/**
 * Reads a Hebrew date as people type it. Without a year, the next time that
 * date comes (from today). "אדר" in a leap year must say א׳ or ב׳.
 */
export function parseHebrewDateText(text: string, today: string): ParsedHebrew {
  const raw = text.trim().replace(/[,.\-–]/g, " ").replace(/\s+/g, " ");
  if (!raw) return { ok: false, reason: "empty" };
  // join "אדר א" / "אדר ראשון" / "אדר ב׳" / "מנחם אב" into one word
  const norm = raw
    .replace(/(ב?אדר)\s+(?:א["'׳]?|ראשון|1)(?=\s|$)/, "$1_I")
    .replace(/(ב?אדר)\s+(?:ב["'׳]?|שני|2)(?=\s|$)/, "$1_II")
    .replace(/מנחם\s+אב/, "מנחםאב");
  const tokens = norm.split(" ");
  let month: HebrewMonthKey | "Adar?" | null = null;
  const rest: string[] = [];
  for (const tok of tokens) {
    const clean = tok.replace(/["'״׳`]/g, "");
    if (/^ב?אדר_I$/.test(clean)) { month = "Adar I"; continue; }
    if (/^ב?אדר_II$/.test(clean)) { month = "Adar II"; continue; }
    const hit = MONTH_WORDS.find(([re]) => re.test(clean));
    if (hit && !month) { month = hit[1]; continue; }
    rest.push(tok);
  }
  if (!month) return { ok: false, reason: rest.length ? "noMonth" : "unknown" };

  let day: number | null = null, year: number | null = null;
  for (const tok of rest) {
    const clean = tok.replace(/^ה["'׳]?(?=ת)/, "").replace(/^ה(?=ת)/, ""); // ה׳תשפ״ז → תשפ״ז
    const n = parseGematria(clean);
    if (Number.isNaN(n)) return { ok: false, reason: "unknown" };
    if (n >= 1 && n <= 30 && day === null) day = n;
    else if (n >= 5000 && n < 6000) year = n;
    else if (n >= 400 && n < 1000) year = 5000 + n;
    else return { ok: false, reason: "unknown" };
  }
  if (day === null) return { ok: false, reason: "noDay" };

  const thisYear = isoToHebrew(today)?.year ?? 5787;
  const resolveAdar = (y: number): HebrewMonthKey | null => {
    if (month !== "Adar?") return month as HebrewMonthKey;
    return isHebrewLeapYear(y) ? null : "Adar";
  };
  const tryYear = (y: number) => {
    let m = resolveAdar(y);
    if (m === null) return { whichAdar: true as const };
    if ((m === "Adar I" || m === "Adar II") && !isHebrewLeapYear(y)) m = "Adar";
    const iso = hebrewToIso(y, m, day!);
    return iso ? { iso, m } : { bad: true as const };
  };

  if (year !== null) {
    const r = tryYear(year);
    if ("whichAdar" in r) return { ok: false, reason: "whichAdar" };
    if ("bad" in r) return { ok: false, reason: "badDay" };
    return { ok: true, date: { year, month: r.m, day }, iso: r.iso };
  }
  // no year: the next time this date comes
  for (const y of [thisYear, thisYear + 1, thisYear + 2]) {
    const r = tryYear(y);
    if ("whichAdar" in r) {
      // only ask when this leap year's Adar is still ahead
      const end = hebrewToIso(y, "Adar II", 29);
      if (end && end >= today) return { ok: false, reason: "whichAdar" };
      continue;
    }
    if ("bad" in r) { if (day === 30) continue; return { ok: false, reason: "badDay" }; }
    if (r.iso >= today) return { ok: true, date: { year: y, month: r.m, day }, iso: r.iso };
  }
  return { ok: false, reason: "badDay" };
}

/** "יום שלישי" for a YYYY-MM-DD date. */
export function weekdayLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  return new Intl.DateTimeFormat("he", { weekday: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
}

/** Saturday (Shabbat) for a YYYY-MM-DD date. */
export function isShabbat(iso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && new Date(`${iso}T12:00:00Z`).getUTCDay() === 6;
}
