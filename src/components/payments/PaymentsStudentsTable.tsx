import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useFadeOnChange } from '../../hooks/useFadeOnChange';
import { usePaymentsFilters, type PaymentsSort, type PaymentsStatus } from '../../hooks/usePaymentsFilters';
import { useTuitionRowEdit } from '../../hooks/useTuitionRowEdit';
import type { Student } from '../../types/student';
import type { TuitionBalance } from '../../types/tuition';
import ManualPaymentModal from './ManualPaymentModal';
import { PaymentsStudentRow, type BalancesState } from './PaymentsStudentRow';
import './Payments.css';

interface Props {
  students: Student[];
  balances: TuitionBalance[];
  balancesState?: BalancesState;
  onRefreshNeeded?: () => void;
}

/** The "students" tab: price, balance and state of every student. */
export default function PaymentsStudentsTable({ students, balances, balancesState = 'ready', onRefreshNeeded }: Props) {
  const balanceById = useMemo(() => new Map(balances.map((b) => [b.studentId, b])), [balances]);
  const filters = usePaymentsFilters(students, balanceById);
  const rowEdit = useTuitionRowEdit();
  const rowsRef = useFadeOnChange<HTMLTableSectionElement>(filters.viewKey);
  const [showModal, setShowModal] = useState(false);

  const sortArrow = (key: PaymentsSort) => (filters.sortKey !== key ? '' : filters.sortAsc ? '↑' : '↓');

  return (
    <div className="pay-tab-panel">
      {balancesState === 'error' && (
        <p className="pay-load-error" role="alert">
          היתרות לא נטענו. <button onClick={() => onRefreshNeeded?.()}>לנסות שוב</button>
        </p>
      )}

      <div className="pay-toolbar pay-toolbar--center">
        <input
          className="pay-input pay-search pay-search--wide"
          placeholder='חיפוש שם / ת"ז / שיעור / שם האב'
          value={filters.search}
          onChange={(e) => filters.setSearch(e.target.value)}
        />
        <select className="pay-input" value={filters.status} onChange={(e) => filters.setStatus(e.target.value as PaymentsStatus)}>
          <option value="all">כולם</option>
          <option value="debt">חייבים</option>
          <option value="ok">תקינים</option>
          <option value="attention">דורש טיפול</option>
        </select>
        <select className="pay-input" value={filters.currency} onChange={(e) => filters.setCurrency(e.target.value)}>
          <option value="">כל המטבעות</option>
          <option value="ILS">₪ שקל</option>
          <option value="USD">$ דולר</option>
        </select>
        {filters.methods.length > 0 && (
          <select className="pay-input" value={filters.method} onChange={(e) => filters.setMethod(e.target.value)}>
            <option value="">כל הדירוגים</option>
            {filters.methods.map((method) => <option key={method} value={method}>{method}</option>)}
          </select>
        )}
        <button className="pay-btn pay-btn--toolbar" onClick={() => setShowModal(true)}>
          <Plus size={14} />
          תשלום ידני
        </button>
      </div>

      <div className="pay-table-scroll pay-table-scroll--students">
        <table className="pay-table pay-table--sticky pay-table--students">
          <thead>
            <tr>
              <th className="pay-edit-cell"></th>
              <th className="pay-sortable" onClick={() => filters.toggleSort('name')}>שם {sortArrow('name')}</th>
              <th>ת"ז / דרכון</th>
              <th>שיעור</th>
              <th>שם האב</th>
              <th>שכ"ל חודשי</th>
              <th>מטבע</th>
              <th>אמצעי</th>
              <th className="pay-amount pay-sortable" onClick={() => filters.toggleSort('balance')}>יתרה {sortArrow('balance')}</th>
              <th className="pay-center">סטטוס</th>
            </tr>
          </thead>
          <tbody ref={rowsRef}>
            {filters.displayed.length === 0 && (
              <tr><td className="pay-empty" colSpan={10}>לא נמצאו תלמידים</td></tr>
            )}
            {filters.displayed.map((student) => (
              <PaymentsStudentRow
                key={student.id}
                student={student}
                balance={balanceById.get(student.id)}
                balancesState={balancesState}
                rowEdit={rowEdit}
              />
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <ManualPaymentModal students={students} onClose={() => setShowModal(false)} onSaved={() => onRefreshNeeded?.()} />
      )}
    </div>
  );
}
