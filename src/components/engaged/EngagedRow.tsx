import { useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, Loader2, Pencil, X } from 'lucide-react';
import type { EngagedEdit } from '../../hooks/useEngagedEdit';
import type { Student } from '../../types/student';
import { whenLabel } from '../../utils/engagedList';
import { daysUntil, hebrewDateLabel } from '../../utils/engagement';
import { fmtIsoDate } from '../../utils/graduation';
import { HebrewDateInput } from '../students/HebrewDateInput';
import { PastDateWarning } from './PastDateWarning';

interface Props {
  student: Student;
  number: number;
  today: string;
  edit: EngagedEdit;
}

/** One engaged student: the wedding date can be changed in place. */
export function EngagedRow({ student, number, today, edit }: Props) {
  const navigate = useNavigate();
  const { weddingDate } = student;
  const days = weddingDate ? daysUntil(weddingDate, today) : null;
  const soon = days !== null && days <= 7;
  const veryClose = days !== null && days <= 1;

  return (
    <tr className={`db-row eng-row${soon ? ' eng-row--soon' : ''}`}>
      <td className="db-td-num">{number}</td>
      <td className="db-td eng-name" data-label="משפחה">{student.lastName}</td>
      <td className="db-td eng-first" data-label="שם">{student.firstName}</td>
      <td className="db-td eng-class" data-label="שיעור">
        {student.className || '—'}
        {student.boarding && <span className="eng-board-inline">· פנימייה: {student.boarding}</span>}
      </td>
      <td className="db-td eng-boarding" data-label="פנימייה">{student.boarding || '—'}</td>
      <td className="db-td eng-date-cell" data-label="תאריך חתונה">
        <WeddingDateCell student={student} today={today} edit={edit} />
      </td>
      <td className={`db-td eng-heb${weddingDate ? '' : ' eng-heb--empty'}`} data-label="תאריך עברי">
        {weddingDate ? hebrewDateLabel(weddingDate) : '—'}
      </td>
      <td className="db-td eng-when-cell" data-label="מתי">
        {weddingDate ? (
          <span className={`eng-when${soon ? ' eng-when--soon' : ''}${veryClose ? ' eng-when--now' : ''}`}>
            {whenLabel(weddingDate, today)}
          </span>
        ) : (
          <span className="eng-when eng-when--none">אין תאריך</span>
        )}
      </td>
      <td className="db-td-link eng-actions">
        <button
          className="eng-card-btn"
          onClick={() => navigate(`/student/${encodeURIComponent(student.passportOrId || student.id)}`)}
          title="לכרטיס התלמיד"
        >
          כרטיס <ChevronLeft size={14} />
        </button>
        <RemoveEngagement student={student} edit={edit} />
      </td>
    </tr>
  );
}

function WeddingDateCell({ student, today, edit }: Omit<Props, 'number'>) {
  const busy = edit.busyId === student.id;

  if (edit.editId !== student.id) {
    return (
      <button className="eng-date-btn" onClick={() => edit.startDate(student)} title="שינוי תאריך החתונה">
        {student.weddingDate
          ? <b dir="ltr">{fmtIsoDate(student.weddingDate)}</b>
          : <span className="eng-missing">להוסיף תאריך</span>}
        <Pencil size={12} />
      </button>
    );
  }

  return (
    <>
      <span className="eng-inline-edit">
        <HebrewDateInput
          idPrefix={`wed-${student.id}`}
          gregorianClassName="eng-date-input"
          autoFocus
          value={edit.date || null}
          onChange={(iso) => edit.setDate(iso || '')}
          onKeyDown={(e) => {
            if (e.key === 'Enter') edit.saveDate(student);
            if (e.key === 'Escape') edit.cancelDate();
          }}
        />
        <button className="eng-icon-btn eng-icon-btn--ok" onClick={() => edit.saveDate(student)} disabled={busy} title="שמור">
          {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
        </button>
        <button className="eng-icon-btn" onClick={edit.cancelDate} disabled={busy} title="בטל"><X size={14} /></button>
      </span>
      <PastDateWarning date={edit.date} today={today} />
    </>
  );
}

function RemoveEngagement({ student, edit }: Pick<Props, 'student' | 'edit'>) {
  const busy = edit.busyId === student.id;

  if (edit.confirmRemoveId !== student.id) {
    return (
      <button className="eng-small-btn eng-remove-btn" onClick={() => edit.askRemove(student)} title="ביטול הסימון מאורס">
        ביטול סימון
      </button>
    );
  }

  return (
    <span className="eng-confirm">
      <span>לבטל את הסימון?</span>
      <button className="eng-small-btn eng-small-btn--danger" onClick={() => edit.remove(student)} disabled={busy}>
        {busy && <Loader2 size={13} className="spin" />} כן, לבטל
      </button>
      <button className="eng-small-btn" onClick={edit.cancelRemove} disabled={busy}>לא</button>
    </span>
  );
}
