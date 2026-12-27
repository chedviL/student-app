import type { Student } from '../types/student';

/** Helpers for moving a student to alumni, now or on a future date. */

/** Today's date in Israel as YYYY-MM-DD (the daily job uses the Israel date too). */
export function israelToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** A leaving date after today is scheduled; today or earlier moves the student now. */
export function isFutureLeavingDate(date: string, today: string = israelToday()): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date > today;
}

/** YYYY-MM-DD → DD.MM.YYYY */
export function fmtIsoDate(date: string | null | undefined): string {
  const m = String(date ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : String(date ?? '');
}

/** What the user is told after a leaving date was set or cancelled. */
export function plannedLeavingMessage(student: Student): string {
  const name = `${student.lastName} ${student.firstName}`;
  if (!student.plannedGraduationDate) return `העזיבה המתוכננת של ${name} בוטלה`;
  return `נקבעה עזיבה ל-${fmtIsoDate(student.plannedGraduationDate)}. בתאריך הזה ${name} יעבור לבוגרים אוטומטית`;
}

/** Readable message for a failed move. */
export function graduateErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/duplicate|unique|כפילות/i.test(msg)) return 'בוגר עם ת״ז זו כבר קיים ברשימת הבוגרים';
  if (/graduate_student|function .* does not exist|Could not find the function/i.test(msg))
    return 'העדכון במסד הנתונים עוד לא הותקן. פנו למנהלת המערכת.';
  return msg || 'שגיאה בהעברה לבוגרים';
}
