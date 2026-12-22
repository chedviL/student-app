/**
 * Formats a date string to DD.MM.YYYY.
 *
 * Dates typed in Israel are DAY first. The database stores birth dates as
 * DD/MM/YYYY (and the monthly age update reads them that way), so
 * "01/05/2010" is 1 May 2010, never 5 January.
 *
 * Handles: YYYY-MM-DD (with or without a time), D/M/YYYY, D.M.YYYY, D-M-YYYY,
 * and Excel serial numbers. Anything else is returned as typed.
 * Returns "לא הוגדר" for null/undefined/empty.
 */
export function formatDate(val: string | null | undefined): string {
  if (!val) return 'לא הוגדר';
  const v = String(val).trim();
  if (!v) return 'לא הוגדר';
  const pad = (s: string) => s.padStart(2, '0');

  const iso = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T ])/);
  if (iso) return `${pad(iso[3])}.${pad(iso[2])}.${iso[1]}`;

  // day first: D/M/YYYY, D.M.YYYY or D-M-YYYY
  const dmy = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) return `${pad(dmy[1])}.${pad(dmy[2])}.${dmy[3]}`;

  if (/^\d+$/.test(v)) {
    const n = Number(v);
    if (n > 1000 && n < 100000) {
      const d = new Date(new Date(1899, 11, 30).getTime() + n * 86400000);
      return `${pad(String(d.getDate()))}.${pad(String(d.getMonth() + 1))}.${d.getFullYear()}`;
    }
  }
  return v;
}

/**
 * Same as formatDate but returns empty string instead of "לא הוגדר" for missing values.
 * Useful for table cells where empty is preferred over text.
 */
export function formatDateOrEmpty(val: string | null | undefined): string {
  if (!val || !String(val).trim()) return '';
  return formatDate(val);
}
