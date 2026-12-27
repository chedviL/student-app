import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { useCopy } from '../../hooks/useCopy';
import type { Student } from '../../types/student';
import { formatDate, formatDateOrEmpty } from '../../utils/dateHelpers';
import { cardItemVariants } from './cardMotion';
import { EngagementEdit, EngagementView } from './Engagement';

interface CardField {
  key: keyof Student;
  label: string;
  type?: 'email' | 'tel' | 'date';
}

const CARD_FIELDS: CardField[] = [
  { key: 'fatherName',         label: 'שם האב' },
  { key: 'fatherPhone',        label: 'טלפון אב',  type: 'tel' },
  { key: 'homePhone',          label: 'טלפון בית', type: 'tel' },
  { key: 'city',               label: 'עיר' },
  { key: 'street',             label: 'רחוב' },
  { key: 'email',              label: 'מייל',      type: 'email' },
  { key: 'age',                label: 'גיל' },
  { key: 'community',          label: 'קהילה' },
  { key: 'paymentStatusNotes', label: 'הערה' },
  { key: 'tuitionStartDate',   label: 'תחילת גבייה', type: 'date' },
];

interface Props {
  student: Student;
  editing: boolean;
  draft: Partial<Student>;
  onChange: (patch: Partial<Student>) => void;
}

/** All the details in the student card, for reading or for editing. */
export function StudentCardFields({ student, editing, draft, onChange }: Props) {
  const { copiedKey, copy } = useCopy();

  const input = (key: keyof Student, placeholder: string, type?: CardField['type']) => (
    <input
      className="profile-edit-input"
      type={type ?? 'text'}
      value={(draft[key] as string) ?? ''}
      onChange={(e) => onChange({ [key]: e.target.value })}
      placeholder={placeholder}
      dir={type === 'tel' || type === 'email' ? 'ltr' : undefined}
    />
  );

  return (
    <>
      {CARD_FIELDS.map((field) => (
        <CardItem key={field.key} label={field.label}>
          {editing ? (
            input(field.key, field.label, field.type)
          ) : (
            <FieldValue
              field={field}
              value={student[field.key] as string | null | undefined}
              copied={copiedKey === field.key}
              onCopy={(value) => copy(value, field.key)}
            />
          )}
        </CardItem>
      ))}

      <CardItem label="תאריך לידה">
        {editing ? (
          <div className="profile-birth-edit">
            {input('hebrewDate', 'עברי')}
            {input('gregorianDate', 'לועזי')}
          </div>
        ) : (
          <span className="profile-value profile-value--stack">
            {student.hebrewDate && <span>{student.hebrewDate}</span>}
            {student.gregorianDate && <span className="profile-date">{formatDateOrEmpty(student.gregorianDate)}</span>}
            {!student.hebrewDate && !student.gregorianDate && '-'}
          </span>
        )}
      </CardItem>

      {/* undefined: the engagement fields are not installed in the database yet */}
      {student.isEngaged !== undefined && (
        <CardItem label="אירוסין">
          {editing ? <EngagementEdit draft={draft} onChange={onChange} /> : <EngagementView student={student} />}
        </CardItem>
      )}

      <CardItem label="מקורות תקציב">
        <span className="profile-value profile-budget">
          {editing ? input('education', 'חינוך') : <BudgetSource label="חינוך" active={!!student.education} />}
          {editing ? input('religion', 'דתות') : <BudgetSource label="דתות" active={!!student.religion} />}
        </span>
      </CardItem>
    </>
  );
}

function CardItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <motion.div className="profile-item" variants={cardItemVariants}>
      <span className="profile-label">{label}</span>
      {children}
    </motion.div>
  );
}

function FieldValue({ field, value, copied, onCopy }: {
  field: CardField;
  value: string | null | undefined;
  copied: boolean;
  onCopy: (value: string) => void;
}) {
  if (field.type === 'date') return <span className="profile-value">{formatDate(value)}</span>;
  if (!value) return <span className="profile-value">-</span>;

  if (field.type === 'email') {
    return (
      <a
        href={`https://mail.google.com/mail/?view=cm&to=${value}`}
        target="_blank"
        rel="noreferrer"
        className="profile-value profile-email"
      >
        {value}
      </a>
    );
  }
  if (field.type === 'tel') {
    return (
      <span className="profile-value phone-copy" onClick={() => onCopy(value)} title="לחץ להעתקה">
        {copied ? '✔ הועתק!' : value}
      </span>
    );
  }
  return <span className="profile-value">{value}</span>;
}

function BudgetSource({ label, active }: { label: string; active: boolean }) {
  const Icon = active ? Check : X;
  return (
    <span className={`budget-source${active ? ' budget-source--active' : ''}`}>
      <Icon size={13} strokeWidth={3} />
      <span>{label}</span>
    </span>
  );
}
