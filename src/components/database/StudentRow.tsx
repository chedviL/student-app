import { Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Check, GraduationCap, Loader2, Pencil, X } from 'lucide-react';
import type { Balances } from '../../hooks/useBalances';
import type { StudentRowEdit } from '../../hooks/useStudentRowEdit';
import type { Student } from '../../types/student';
import { fmtIsoDate } from '../../utils/graduation';
import { EngagementChip } from '../students/Engagement';
import { BalanceBadge } from '../table/BalanceBadge';
import { StudentCell, StudentCellInput } from './StudentCell';
import { STUDENT_BALANCE_PRICE, STUDENT_COLUMNS } from './studentColumns';

interface Props {
  student: Student;
  index: number;
  balances: Balances;
  showWedding: boolean;
  rowEdit: StudentRowEdit;
  emailCopied: boolean;
  onCopyEmail: () => void;
  onGraduate: (student: Student) => void;
}

export function StudentRow({ student, index, balances, showWedding, rowEdit, emailCopied, onCopyEmail, onGraduate }: Props) {
  const navigate = useNavigate();
  const editing = rowEdit.editingId === student.id;

  return (
    <tr
      className={`db-row${editing ? ' db-row-editing' : ''}`}
      // the rows appear one after the other; from row 30 on, together
      style={{ animationDelay: `${Math.min(index, 30) * 25}ms` }}
    >
      <td className="db-td-num">{index + 1}</td>
      <td className="db-td-link">
        {editing ? (
          <SaveOrCancel rowEdit={rowEdit} />
        ) : (
          <button className="db-edit-row-btn" onClick={() => rowEdit.start(student)} title="ערוך שורה">
            <Pencil size={13} />
          </button>
        )}
      </td>
      <td className="db-td-link">
        <button
          className="db-card-btn"
          onClick={() => navigate(`/student/${encodeURIComponent(student.passportOrId || student.id)}`)}
          title="פתח כרטיס"
        >
          ←
        </button>
      </td>

      {STUDENT_COLUMNS.map(({ key, ...col }) => (
        <Fragment key={key}>
          <td className="db-td">
            {key === 'balance' ? (
              <BalanceBadge personId={student.id} balances={balances} price={STUDENT_BALANCE_PRICE} palette="db" />
            ) : editing && col.editable ? (
              <StudentCellInput
                col={{ key, ...col }}
                value={String(rowEdit.draft[key] ?? student[key] ?? '')}
                onChange={(value) => rowEdit.change(key, value)}
              />
            ) : (
              <StudentCell student={student} col={{ key, ...col }} emailCopied={emailCopied} onCopyEmail={onCopyEmail} />
            )}
          </td>
          {key === 'age' && showWedding && (
            <td className="db-td db-td-wedding"><EngagementChip student={student} /></td>
          )}
        </Fragment>
      ))}

      <td className="db-td-link"><GraduateButton student={student} onClick={() => onGraduate(student)} /></td>
    </tr>
  );
}

function SaveOrCancel({ rowEdit }: { rowEdit: StudentRowEdit }) {
  return (
    <div className="db-row-actions">
      {rowEdit.saving ? (
        <Loader2 size={14} className="spin" />
      ) : (
        <>
          <button className="db-cell-ok" onClick={rowEdit.save} title="שמור"><Check size={13} /></button>
          <button className="db-cell-cancel" onClick={rowEdit.cancel} title="בטל"><X size={13} /></button>
        </>
      )}
    </div>
  );
}

/** Moves the student to the alumni, or shows the date on which this is planned. */
function GraduateButton({ student, onClick }: { student: Student; onClick: () => void }) {
  if (!student.plannedGraduationDate) {
    return (
      <button className="db-graduate-btn" onClick={onClick} title="עזב — העבר לבוגרים">
        <GraduationCap size={14} />
      </button>
    );
  }
  const date = fmtIsoDate(student.plannedGraduationDate);
  return (
    <button className="grad-chip" onClick={onClick} title={`עזיבה מתוכננת ב-${date} — לחצו לשינוי או ביטול`}>
      <CalendarClock size={12} />
      עוזב {date}
    </button>
  );
}
