import type { Student } from '../../types/student';
import type { TableColumn } from '../../types/table';

/** The columns of the students table, in the order they appear on screen and in Excel. */
export const STUDENT_COLUMNS: TableColumn<Student>[] = [
  { key: 'lastName',      label: 'משפחה',       width: 110, editable: true },
  { key: 'firstName',     label: 'שם',           width: 90,  editable: true },
  { key: 'className',     label: 'שיעור',        width: 80,  editable: true },
  { key: 'passportOrId',  label: 'ת"ז',          width: 110, dir: 'ltr' },
  { key: 'age',           label: 'גיל',          width: 56,  editable: true },
  { key: 'community',     label: 'קהילה',        width: 100, editable: true },
  { key: 'fatherName',    label: 'שם האב',       width: 110, editable: true },
  { key: 'motherName',    label: 'שם האם',       width: 110, editable: true },
  { key: 'fatherPhone',   label: 'טל׳ אב',       width: 110, dir: 'ltr', editable: true },
  { key: 'motherPhone',   label: 'טל׳ אם',       width: 110, dir: 'ltr', editable: true },
  { key: 'homePhone',     label: 'טל׳ בית',      width: 110, dir: 'ltr', editable: true },
  { key: 'email',         label: 'מייל הורים',   width: 150, dir: 'ltr', editable: true },
  { key: 'city',          label: 'עיר',          width: 90,  editable: true },
  { key: 'street',        label: 'רחוב',         width: 120, editable: true },
  { key: 'tuition',       label: 'שכ"ל',         width: 80,  editable: true },
  { key: 'balance',       label: 'מצב שכ"ל',     width: 120 },
  { key: 'tuitionRank',   label: 'אמצעי',        width: 90,  editable: true },
  // read-only here on purpose: it decides from when a student is billed; changed in the edit page
  { key: 'tuitionStartDate', label: 'תחילת גבייה', width: 100, dir: 'ltr' },
  // the payment method has no column of its own, it is shown inside the note
  { key: 'paymentStatusNotes', label: 'הערה',    width: 160, editable: true },
  { key: 'boarding',      label: 'פנימייה',      width: 80,  editable: true },
  { key: 'hebrewDate',    label: 'תאריך עברי',   width: 110, editable: true },
  { key: 'gregorianDate', label: 'תאריך לועזי',  width: 110, editable: true },
];

/** Like in the student card, a 0 balance is shown as 0 also when no price is set yet. */
export const STUDENT_BALANCE_PRICE = '0';
