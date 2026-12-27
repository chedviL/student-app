import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useCopy } from '../../hooks/useCopy';
import type { Alumni } from '../../types/student';
import { formatDate, formatDateOrEmpty } from '../../utils/dateHelpers';
import { cardItemVariants } from '../students/cardMotion';

interface CardField {
  key: keyof Alumni;
  label: string;
  type?: 'email' | 'tel' | 'date';
}

const CARD_FIELDS: CardField[] = [
  { key: 'alumniPhone',        label: 'טלפון אישי',  type: 'tel' },
  { key: 'fatherName',         label: 'שם האב' },
  { key: 'fatherPhone',        label: 'טלפון אב',    type: 'tel' },
  { key: 'homePhone',          label: 'טלפון בית',   type: 'tel' },
  { key: 'city',               label: 'עיר' },
  { key: 'street',             label: 'רחוב' },
  { key: 'email',              label: 'מייל',        type: 'email' },
  { key: 'community',          label: 'קהילה' },
  { key: 'paymentStatusNotes', label: 'הערה' },
  { key: 'tuitionStartDate',   label: 'תחילת גבייה', type: 'date' },
];

interface Props {
  alumnus: Alumni;
  editing: boolean;
  draft: Partial<Alumni>;
  onChange: (patch: Partial<Alumni>) => void;
}

/** All the details in the alumni card, for reading or for editing. */
export function AlumniCardFields({ alumnus, editing, draft, onChange }: Props) {
  const { copiedKey, copy } = useCopy();

  const input = (key: keyof Alumni, placeholder: string, type?: CardField['type']) => (
    <input
      className="al-card-input"
      type={type ?? 'text'}
      value={(draft[key] as string) ?? ''}
      placeholder={placeholder}
      dir={type === 'tel' || type === 'email' ? 'ltr' : undefined}
      onChange={(e) => onChange({ [key]: e.target.value })}
    />
  );

  return (
    <>
      {CARD_FIELDS.map(({ key, label, type }) => (
        <CardItem key={key} label={label}>
          {editing ? (
            input(key, label, type)
          ) : (
            <FieldValue
              type={type}
              value={(alumnus[key] as string | null | undefined) ?? ''}
              copied={copiedKey === key}
              onCopy={(value) => copy(value, key)}
            />
          )}
        </CardItem>
      ))}

      <CardItem label="תאריך לידה">
        {editing ? (
          <div className="al-card-stack al-card-stack--edit">
            {input('hebrewDate', 'עברי')}
            {input('gregorianDate', 'לועזי')}
          </div>
        ) : (
          <span className="al-card-stack">
            {alumnus.hebrewDate && <span className="al-card-value">{alumnus.hebrewDate}</span>}
            {alumnus.gregorianDate && (
              <span className="al-card-value al-card-value--ltr al-card-value--date">{formatDateOrEmpty(alumnus.gregorianDate)}</span>
            )}
            {!alumnus.hebrewDate && !alumnus.gregorianDate && <span className="al-card-empty">—</span>}
          </span>
        )}
      </CardItem>
    </>
  );
}

function CardItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <motion.div className="al-card-item" variants={cardItemVariants}>
      <span className="al-card-label">{label}</span>
      {children}
    </motion.div>
  );
}

function FieldValue({ type, value, copied, onCopy }: {
  type: CardField['type'];
  value: string;
  copied: boolean;
  onCopy: (value: string) => void;
}) {
  if (type === 'date') return <span className="al-card-value">{formatDate(value)}</span>;
  if (!value) return <span className="al-card-empty">—</span>;

  if (type === 'email') {
    return (
      <a
        className="al-card-value al-card-value--ltr"
        href={`https://mail.google.com/mail/?view=cm&to=${value}`}
        target="_blank"
        rel="noreferrer"
      >
        {value}
      </a>
    );
  }
  if (type === 'tel') {
    return (
      <span className="al-card-value al-card-value--ltr al-card-value--copy" onClick={() => onCopy(value)} title="לחץ להעתקה">
        {copied ? '✔ הועתק!' : value}
      </span>
    );
  }
  return <span className="al-card-value">{value}</span>;
}
