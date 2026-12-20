/** Helpers for the "engaged / wedding date" fields. */
import type { Student } from "../types/student";
import { fmtIsoDate, israelToday } from "./graduation";

const UNITS = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
const TENS = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
const HUNDREDS = ["", "ק", "ר", "ש", "ת"];

/** 11 → י״א, 15 → ט״ו, 787 → תשפ״ז, 5 → ה׳ */
export function gematria(n: number): string {
  let rest = Math.floor(n) % 1000;
  if (rest <= 0) return "";
  let out = "";
  while (rest >= 400) { out += "ת"; rest -= 400; }
  if (rest >= 100) { out += HUNDREDS[Math.floor(rest / 100)]; rest %= 100; }
  if (rest === 15) out += "טו";
  else if (rest === 16) out += "טז";
  else { out += TENS[Math.floor(rest / 10)] + UNITS[rest % 10]; }
  return out.length === 1 ? `${out}׳` : `${out.slice(0, -1)}״${out.slice(-1)}`;
}

/** YYYY-MM-DD → "י״א באדר א׳ תשפ״ז" (empty when not a valid date). */
export function hebrewDateLabel(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("he-u-ca-hebrew", {
      day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
    }).formatToParts(date);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    const month = parts.find((p) => p.type === "month")?.value ?? "";
    const year = Number(parts.find((p) => p.type === "year")?.value);
    if (!day || !month || !year) return "";
    return `${gematria(day)} ב${month.replace(/^ב/, "")} ${gematria(year)}`;
  } catch {
    return "";
  }
}

export type WeddingStatus = "none" | "noDate" | "upcoming" | "today" | "past";

/** Where the student stands: not engaged / engaged without a date / before / on / after the wedding. */
export function weddingStatus(
  s: Pick<Student, "isEngaged" | "weddingDate">,
  today: string = israelToday(),
): WeddingStatus {
  if (!s.isEngaged) return "none";
  const d = s.weddingDate || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "noDate";
  if (d === today) return "today";
  return d > today ? "upcoming" : "past";
}

/** Whole days from today to the wedding (negative after it). */
export function daysUntil(iso: string, today: string = israelToday()): number {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${iso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Engaged students: soonest wedding first, then without a date, then weddings that passed. */
export function sortByWedding<T extends Pick<Student, "isEngaged" | "weddingDate">>(
  list: T[],
  today: string = israelToday(),
): T[] {
  const rank = (s: T) => {
    const st = weddingStatus(s, today);
    return st === "today" || st === "upcoming" ? 0 : st === "noDate" ? 1 : st === "past" ? 2 : 3;
  };
  return [...list].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    const da = a.weddingDate || "", db = b.weddingDate || "";
    // upcoming: soonest first; past: most recent first
    return rank(a) === 2 ? db.localeCompare(da) : da.localeCompare(db);
  });
}

/** Short text for a list cell / chip: "חתונה 18.02.2027", "מאורס", "התחתן 01.12.2026". */
export function weddingShortLabel(s: Pick<Student, "isEngaged" | "weddingDate">, today: string = israelToday()): string {
  const st = weddingStatus(s, today);
  if (st === "none") return "";
  if (st === "noDate") return "מאורס";
  if (st === "past") return `התחתן ${fmtIsoDate(s.weddingDate)}`;
  if (st === "today") return "החתונה היום";
  return `חתונה ${fmtIsoDate(s.weddingDate)}`;
}


/** Engaged with a wedding date: the wedding date is his leaving date (set by the DB). */
export function leavesAtWedding(s: Pick<Student, "isEngaged" | "weddingDate">): boolean {
  return s.isEngaged === true && /^\d{4}-\d{2}-\d{2}$/.test(s.weddingDate || "");
}

/** YYYY-MM-DD → Hebrew month and year, e.g. "שבט תשפ״ז" (for grouping weddings by month). */
export function hebrewMonthLabel(iso: string | null | undefined): string {
  const full = hebrewDateLabel(iso);
  if (!full) return "";
  // "י״א באדר א׳ תשפ״ז" → "אדר א׳ תשפ״ז"
  return full.replace(/^\S+\s+ב/, "");
}
