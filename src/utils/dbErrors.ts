/** Readable Hebrew text for the database errors a user can actually meet. */
export function dbErrorMessage(error: { message: string; code?: string }): string {
  const msg = error.message ?? '';
  if (/passport_or_id/.test(msg) && (error.code === '23505' || /duplicate/i.test(msg)))
    return 'ת"ז / דרכון זה כבר קיים אצל אדם אחר ברשימה. השינוי לא נשמר.';
  if (error.code === 'PGRST116')
    return 'הרשומה לא נמצאה. ייתכן שהתלמיד כבר עבר לבוגרים. רעננו את הדף.';
  if (/failed to fetch|networkerror|load failed/i.test(msg))
    return 'אין חיבור לשרת. השינוי לא נשמר, נסו שוב.';
  return msg;
}
