import { Check, Copy } from 'lucide-react';
import type { Student } from '../../types/student';
import type { TableColumn } from '../../types/table';
import { formatDateOrEmpty } from '../../utils/dateHelpers';
import { RankSelect } from '../tuition/RankSelect';

type FieldColumn = TableColumn<Student> & { key: keyof Student };

const EMPTY = <span className="db-cell-empty">—</span>;

/** One field of a student while the row is being edited. */
export function StudentCellInput({ col, value, onChange }: {
  col: FieldColumn;
  value: string;
  onChange: (value: string) => void;
}) {
  const className = 'db-cell-input db-cell-input-row';
  if (col.key === 'tuitionRank') return <RankSelect className={className} value={value} onChange={onChange} />;
  return <input className={className} value={value} dir={col.dir} onChange={(e) => onChange(e.target.value)} />;
}

/** One field of a student, for reading. */
export function StudentCell({ student, col, emailCopied, onCopyEmail }: {
  student: Student;
  col: FieldColumn;
  emailCopied: boolean;
  onCopyEmail: () => void;
}) {
  const value = String(student[col.key] ?? '');

  switch (col.key) {
    case 'email':
      return value ? <EmailValue email={value} copied={emailCopied} onCopy={onCopyEmail} /> : EMPTY;

    case 'paymentStatusNotes':
      if (!student.paymentMethod && !value) return EMPTY;
      return (
        <span className="db-note">
          {student.paymentMethod && <span className="db-note-method">{student.paymentMethod}</span>}
          {value && <span className="db-note-text">{value}</span>}
        </span>
      );

    case 'tuition':
      if (/^\d+(\.\d+)?$/.test(value.trim())) return <PriceValue price={value.trim()} currency={student.tuitionCurrency} />;
      break; // free text is shown as written

    case 'gregorianDate':
      return <span dir={col.dir}>{formatDateOrEmpty(value) || EMPTY}</span>;

    case 'tuitionStartDate':
      return <span dir={col.dir}>{formatDateOrEmpty(value) || '—'}</span>;
  }

  return <span dir={col.dir}>{value || (col.editable ? EMPTY : '—')}</span>;
}

function EmailValue({ email, copied, onCopy }: { email: string; copied: boolean; onCopy: () => void }) {
  return (
    <span className="db-cell-email-copy" onClick={onCopy} title="לחץ להעתקת המייל" dir="ltr">
      {copied ? (
        <span className="db-cell-copied"><Check size={11} /> הועתק</span>
      ) : (
        <><Copy size={11} className="db-cell-copy-icon" />{email}</>
      )}
    </span>
  );
}

/** The price with its currency. When the currency is missing none is guessed. */
function PriceValue({ price, currency }: { price: string; currency: Student['tuitionCurrency'] }) {
  const symbol = { ILS: '₪', USD: '$' }[currency ?? ''];
  return <span className="db-price">{price}{symbol ? ` ${symbol}` : ''}</span>;
}
