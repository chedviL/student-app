import type { Alumni } from '../../types/student';
import type { TableColumn } from '../../types/table';

/** The columns of the alumni table, in the order they appear on screen and in Excel. */
export const ALUMNI_COLUMNS: TableColumn<Alumni>[] = [
  { key: 'lastName',           label: 'משפחה',        width: 110, editable: true },
  { key: 'firstName',          label: 'שם',           width: 90,  editable: true },
  { key: 'passportOrId',       label: 'ת"ז',          width: 110, dir: 'ltr' },
  { key: 'age',                label: 'גיל',          width: 56,  editable: true },
  { key: 'community',          label: 'קהילה',        width: 100, editable: true },
  { key: 'fatherName',         label: 'שם האב',       width: 110, editable: true },
  { key: 'fatherPhone',        label: 'טל׳ אב',       width: 110, dir: 'ltr', editable: true },
  { key: 'motherPhone',        label: 'טל׳ אם',       width: 110, dir: 'ltr', editable: true },
  { key: 'alumniPhone',        label: 'טל׳ בוגר',     width: 110, dir: 'ltr', editable: true },
  { key: 'city',               label: 'עיר',          width: 90,  editable: true },
  { key: 'tuition',            label: 'שכ"ל',         width: 80,  editable: true },
  { key: 'tuitionRank',        label: 'אמצעי',        width: 90,  editable: true },
  { key: 'balance',            label: 'מצב שכ"ל',     width: 110 },
  { key: 'paymentStatusNotes', label: 'הערה',         width: 110, editable: true },
  { key: 'paymentMethod',      label: 'אמצעי תשלום',  width: 110, editable: true },
  { key: 'tuitionStartDate',   label: 'תחילת שכ״ל',   width: 110 },
  { key: 'graduatedAt',        label: 'תאריך יציאה',  width: 120 },
];
