/** Readable Hebrew text for the database errors a user can actually meet. */
export function dbErrorMessage(error: { message: string; code?: string }): string {
  const msg = error.message ?? '';
  if (/passport_or_id/.test(msg) && (error.code === '23505' || /duplicate/i.test(msg)))
    return 'ת"ז / דרכון זה כבר קיים אצל אדם אחר ברשימה. השינוי לא נשמר.';
  if (error.code === 'PGRST116')
    return 'הרשומה לא נמצאה. ייתכן שהתלמיד כבר עבר לבוגרים. רעננו את הדף.';
  if (/failed to fetch|networkerror|load failed/i.test(msg))
    return 'אין חיבור לשרת. השינוי לא נשמר, נסו שוב.';
  if (/jwt (is )?(expired|invalid)/i.test(msg) || error.code === 'PGRST301' || error.code === 'PGRST303')
    return 'החיבור למערכת פג. יש לרענן את הדף ולהיכנס מחדש.';
  return msg;
}

/** Text for a failed load (nothing was being saved). */
export function loadErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : '';
  if (!msg) return 'שגיאה בטעינת נתונים';
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'אין חיבור לשרת. בדקו את האינטרנט ורעננו את הדף.';
  return dbErrorMessage({ message: msg });
}

/** Text for a failed login or password change. */
export function authErrorMessage(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'אימייל או סיסמה שגויים';
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.';
  if (/rate limit|too many/i.test(msg)) return 'יותר מדי ניסיונות. המתינו כמה דקות ונסו שוב.';
  if (/not confirmed/i.test(msg)) return 'המייל של המשתמש עוד לא אושר.';
  if (/different from the old/i.test(msg)) return 'הסיסמה החדשה צריכה להיות שונה מהקודמת.';
  if (/at least|weak|should contain/i.test(msg)) return 'הסיסמה חלשה מדי. בחרו סיסמה ארוכה יותר.';
  return 'הפעולה נכשלה. נסו שוב.';
}
