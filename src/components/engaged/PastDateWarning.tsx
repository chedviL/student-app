/** The wedding date is also the leaving date, so a date that has passed moves the student tonight. */
export function PastDateWarning({ date, today }: { date: string; today: string }) {
  if (!date || date > today) return null;
  return <span className="eng-warn">התאריך היום או שכבר עבר: התלמיד יעבור לבוגרים הלילה</span>;
}
