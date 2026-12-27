/**
 * עזרי חיפוש וסינון לטבלאות התלמידים והבוגרים.
 * - חיפוש לפי מייל וטלפון (עמוד מסד הנתונים).
 * - המרת תאריך עזיבה לפורמט אחיד לצורך סינון ומיון (עמוד הבוגרים).
 */

/** ספרות בלבד, עם המרת קידומת בינלאומית 972 ל-0 (‎+972-50-… ⇐ 050…). */
export function phoneDigits(value: string | null | undefined): string {
  const d = String(value ?? '').replace(/\D/g, '');
  return d.startsWith('972') ? '0' + d.slice(3) : d;
}

/** האם הטקסט שהוקלד נראה כמו מספר טלפון (ספרות, רווחים, מקפים, +, סוגריים) עם 3 ספרות לפחות. */
export function looksLikePhone(query: string): boolean {
  const q = query.trim();
  return /^[\d\s\-+().]+$/.test(q) && q.replace(/\D/g, '').length >= 3;
}

/** האם אחד מהטלפונים מכיל את המספר שהוקלד (בלי תלות במקפים, רווחים או ‎+972). */
export function matchesPhone(query: string, phones: Array<string | null | undefined>): boolean {
  const q = phoneDigits(query);
  if (q.length < 3) return false;
  return phones.some((p) => {
    const d = phoneDigits(p);
    return d.length > 0 && (d.includes(q) || (q.startsWith('0') && d.includes(q.slice(1))));
  });
}

/** האם המייל מכיל את הטקסט שהוקלד (בלי תלות באותיות גדולות/קטנות). */
export function matchesEmail(word: string, email: string | null | undefined): boolean {
  const w = word.trim().toLowerCase();
  return w.length > 0 && String(email ?? '').toLowerCase().includes(w);
}

/**
 * ממיר תאריך שמגיע ממסד הנתונים או מאקסל לפורמט YYYY-MM-DD.
 * תומך ב: ISO (עם או בלי שעה), D.M.YYYY, D/M/YYYY (היום קודם, כמו במסד), ומספר סידורי של אקסל.
 * מחזיר "" כשאין תאריך או שלא ניתן לפענח.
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

/** האם התאריך נמצא בטווח (כולל הקצוות). טווח ריק בצד מסוים = ללא הגבלה. תאריך חסר לא עובר כשיש טווח. */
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
