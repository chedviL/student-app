import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import type { TuitionRowEdit } from '../../hooks/useTuitionRowEdit';
import type { Student } from '../../types/student';
import type { TuitionBalance } from '../../types/tuition';
import { signedMoney } from '../../utils/tuitionFormat';
import { isFreeOfCharge } from '../../utils/tuitionRules';
import { RankSelect } from '../tuition/RankSelect';

export type BalancesState = 'loading' | 'ready' | 'error';

interface Props {
  student: Student;
  balance: TuitionBalance | undefined;
  balancesState: BalancesState;
  rowEdit: TuitionRowEdit;
}

/** One student in the payments table. A click on the row opens the student's tuition page. */
export function PaymentsStudentRow({ student, balance, balancesState, rowEdit }: Props) {
  const navigate = useNavigate();
  const editing = rowEdit.editingId === student.id;
  const symbol = { ILS: '₪', USD: '$' }[student.tuitionCurrency ?? ''] ?? '';

  return (
    <tr
      className={`pay-student-row${editing ? ' pay-student-row--editing' : ''}`}
      onClick={() => !editing && navigate(`/student/${encodeURIComponent(student.passportOrId || student.id)}/tuition`)}
    >
      {/* a click on the buttons must not open the tuition page */}
      <td className="pay-edit-cell">
        {editing ? (
          <div className="pay-edit-actions">
            {rowEdit.saving ? (
              <Loader2 size={14} className="spin pay-edit-spinner" />
            ) : (
              <>
                <button className="pay-edit-save" title="שמור" onClick={(e) => { e.stopPropagation(); rowEdit.save(); }}>
                  <Check size={12} />
                </button>
                <button className="pay-edit-cancel" title="בטל" onClick={(e) => { e.stopPropagation(); rowEdit.cancel(); }}>
                  <X size={12} />
                </button>
              </>
            )}
          </div>
        ) : (
          <button className="pay-edit-btn" title="ערוך" onClick={(e) => { e.stopPropagation(); rowEdit.start(student); }}>
            <Pencil size={13} />
          </button>
        )}
      </td>

      <td className="pay-name">{student.lastName} {student.firstName}</td>
      <td className="pay-soft">{student.passportOrId || '—'}</td>
      <td className="pay-soft">{student.className || '—'}</td>
      <td className="pay-soft">{student.fatherName || '—'}</td>

      <td className="pay-main pay-editable">
        {editing ? (
          <input
            className="pay-cell-input pay-cell-input--price"
            value={rowEdit.draft.tuition}
            onChange={(e) => rowEdit.change({ tuition: e.target.value })}
            dir="ltr"
          />
        ) : (
          student.tuition ? `${student.tuition} ${symbol}` : '—'
        )}
      </td>
      <td className="pay-main">{student.tuitionCurrency || '—'}</td>
      <td className="pay-soft pay-editable">
        {editing ? (
          <RankSelect
            className="pay-cell-input pay-cell-input--method"
            value={rowEdit.draft.tuitionRank}
            onChange={(tuitionRank) => rowEdit.change({ tuitionRank })}
          />
        ) : (
          student.tuitionRank || '—'
        )}
      </td>

      {balance ? (
        <td className={`pay-amount ${balance.currentBalance < 0 ? 'amount-debt' : 'amount-credit'}`}>
          {signedMoney(balance.currentBalance, symbol)}
        </td>
      ) : (
        <td className="pay-amount pay-soft">—</td>
      )}
      <td className="pay-center">
        {editing && rowEdit.error ? (
          <span className="pay-edit-error">{rowEdit.error}</span>
        ) : (
          <StatusBadge student={student} balance={balance} balancesState={balancesState} />
        )}
      </td>
    </tr>
  );
}

function StatusBadge({ student, balance, balancesState }: Omit<Props, 'rowEdit'>) {
  // not loaded is not the same as a student that needs attention
  if (!balance && student.tuitionCurrency && balancesState !== 'ready') {
    return <span className="pay-status-unknown">{balancesState === 'loading' ? '...' : 'לא נטען'}</span>;
  }
  const currencyMissing = !balance || balance.status === 'no_currency' || !student.tuitionCurrency;
  if (currencyMissing && !isFreeOfCharge(student.tuition)) {
    return <span className="pay-status pay-status--attention">דורש טיפול</span>;
  }
  if (balance && balance.currentBalance < 0) return <span className="pay-status pay-status--debt">חייב</span>;
  return <span className="pay-status pay-status--ok">תקין</span>;
}
