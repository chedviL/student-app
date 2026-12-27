// Search and filter helpers for the tables of students and alumni

/** Digits only, with the international prefix 972 changed to 0 */
export function phoneDigits(value: string | null | undefined): string {
  const d = String(value ?? '').replace(/\D/g, '');
  return d.startsWith('972') ? '0' + d.slice(3) : d;
}

/** Does the typed text look like a phone number: digits, spaces, dashes, + and brackets, with at least 3 digits */
export function looksLikePhone(query: string): boolean {
  const q = query.trim();
  return /^[\d\s\-+().]+$/.test(q) && q.replace(/\D/g, '').length >= 3;
}

/** Does one of the phones contain the typed number (dashes, spaces and +972 make no difference) */
export function matchesPhone(query: string, phones: Array<string | null | undefined>): boolean {
  const q = phoneDigits(query);
  if (q.length < 3) return false;
  return phones.some((p) => {
    const d = phoneDigits(p);
    return d.length > 0 && (d.includes(q) || (q.startsWith('0') && d.includes(q.slice(1))));
  });
}

/** Does the email contain the typed text (upper and lower case are the same) */
export function matchesEmail(word: string, email: string | null | undefined): boolean {
  const w = word.trim().toLowerCase();
  return w.length > 0 && String(email ?? '').toLowerCase().includes(w);
}

/**
 * A date from the database or from Excel → YYYY-MM-DD.
 * Reads ISO (with or without a time), D.M.YYYY, D/M/YYYY (day first) and Excel's serial number.
 * Returns "" when there is no date or it cannot be read.
 */
export function toIsoDate(value: string | null | undefined): string {
  const v = String(value ?? '').trim();
  if (!v) return '';
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const n = Number(v);
  if (!isNaN(n) && n > 1000 && n < 100000) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
    return date.toISOString().slice(0, 10);
  }
  return '';
}

/** Is the date in the range, both ends included. An empty end = no limit. A missing date is outside any range. */
export function inDateRange(iso: string, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (!iso) return false;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

/** Text for comparing names: no case, no quote marks of any kind (באב"ד = באב״ד = באבד), single spaces. */
export function normalizeText(value: string | null | undefined): string {
  return String(value ?? '').toLowerCase().replace(/["'`׳״’‘”“]/g, '').replace(/\s+/g, ' ').trim();
}

/** Every typed word appears in one of the fields, in any order ("כהן יוסף" = "יוסף כהן"). */
export function matchesWords(query: string, fields: Array<string | null | undefined>): boolean {
  const hay = normalizeText(fields.map((f) => f ?? '').join(' '));
  return normalizeText(query).split(' ').every((w) => hay.includes(w));
}
