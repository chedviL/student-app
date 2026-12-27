import { BookOpen, CreditCard, MapPin, Phone, StickyNote, User, type LucideIcon } from 'lucide-react';
import type { Student } from '../../types/student';

export interface EditField {
  key: keyof Student;
  label: string;
  type?: 'tel' | 'email' | 'date' | 'rank' | 'currency';
  /** In a group edit it can also be calculated: add, subtract, multiply */
  numeric?: boolean;
  /** Identifies one person: never offered for a whole group */
  singleOnly?: boolean;
}

export interface EditSection {
  id: 'personal' | 'contact' | 'class' | 'address' | 'payment' | 'notes';
  label: string;
  desc: string;
  icon: LucideIcon;
  iconClass: string;
  fields: EditField[];
}

/** The areas that can be edited, with the fields of each one. */
export const EDIT_SECTIONS: EditSection[] = [
  {
    id: 'personal',
    label: 'פרטים אישיים',
    desc: 'שם, גיל, תאריך לידה, ת"ז',
    icon: User,
    iconClass: 'icon-personal',
    fields: [
      { key: 'lastName',      label: 'שם משפחה' },
      { key: 'firstName',     label: 'שם פרטי', singleOnly: true },
      { key: 'age',           label: 'גיל', numeric: true },
      { key: 'hebrewDate',    label: 'תאריך עברי' },
      { key: 'gregorianDate', label: 'תאריך לועזי' },
      { key: 'passportOrId',  label: 'ת"ז / דרכון', singleOnly: true },
    ],
  },
  {
    id: 'contact',
    label: 'טלפונים',
    desc: 'טלפון בית, אב, אם, איש קשר',
    icon: Phone,
    iconClass: 'icon-contact',
    fields: [
      { key: 'homePhone',    label: 'טלפון בית', type: 'tel' },
      { key: 'fatherPhone',  label: 'טלפון אב',  type: 'tel' },
      { key: 'motherPhone',  label: 'טלפון אם',  type: 'tel' },
      { key: 'contactPhone', label: 'איש קשר',   type: 'tel' },
      { key: 'email',        label: 'מייל',      type: 'email' },
    ],
  },
  {
    id: 'class',
    label: 'שיעור וקהילה',
    desc: 'שיעור, קהילה, שם אב, שם אם',
    icon: BookOpen,
    iconClass: 'icon-class',
    fields: [
      { key: 'className',  label: 'שיעור' },
      { key: 'community',  label: 'קהילה' },
      { key: 'fatherName', label: 'שם האב' },
      { key: 'motherName', label: 'שם האם' },
      { key: 'fatherId',   label: 'ת"ז אב' },
    ],
  },
  {
    id: 'address',
    label: 'כתובת',
    desc: 'עיר, רחוב, כתובת איש קשר',
    icon: MapPin,
    iconClass: 'icon-address',
    fields: [
      { key: 'city',           label: 'עיר' },
      { key: 'street',         label: 'רחוב' },
      { key: 'contactAddress', label: 'כתובת איש קשר' },
    ],
  },
  {
    id: 'payment',
    label: 'שכר לימוד ותשלומים',
    desc: 'שכ"ל, מטבע, אמצעי, תחילת גבייה',
    icon: CreditCard,
    iconClass: 'icon-payment',
    fields: [
      { key: 'tuition',          label: 'שכר לימוד', numeric: true },
      { key: 'tuitionCurrency',  label: 'מטבע', type: 'currency' },
      { key: 'tuitionRank',      label: 'אמצעי', type: 'rank' },
      { key: 'tuitionStartDate', label: 'תאריך תחילת גבייה', type: 'date' },
      { key: 'paymentMethod',    label: 'אמצעי תשלום' },
      { key: 'dueDateNote',      label: 'הערת מועד' },
      { key: 'credit',           label: 'אשראי' },
      { key: 'bankTransfer',     label: 'העברה בנקאית' },
      { key: 'endOfYear',        label: 'סוף שנה' },
    ],
  },
  {
    id: 'notes',
    label: 'הערות',
    desc: 'הערות תשלום, פנימייה, חינוך',
    icon: StickyNote,
    iconClass: 'icon-notes',
    fields: [
      { key: 'paymentStatusNotes', label: 'הערות תשלום' },
      { key: 'boarding',           label: 'פנימייה' },
      { key: 'education',          label: 'חינוך' },
      { key: 'educationType',      label: 'סוג חינוך' },
    ],
  },
];
