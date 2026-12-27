import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import type { TxWithPerson } from '../../api/transactionNames';
import { getAllBalances, getRecentTransactions, summariseBalances } from '../../api/tuitionApi';
import type { Student } from '../../types/student';
import type { TuitionBalance } from '../../types/tuition';
import { isFreeOfCharge } from '../../utils/tuitionRules';
import { SkeletonTable } from '../common/Skeleton';
import ManualPaymentModal from './ManualPaymentModal';
import { TransactionsTable } from './TransactionsTable';

interface Props {
  students: Student[];
  onRefreshNeeded?: () => void;
}

/** The "overview" tab: totals, students whose billing is not set up, and the last transactions. */
export default function PaymentsOverview({ students, onRefreshNeeded }: Props) {
  const [balances, setBalances] = useState<TuitionBalance[]>([]);
  const [recent, setRecent] = useState<TxWithPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [allBalances, transactions] = await Promise.all([getAllBalances(), getRecentTransactions(20)]);
      setBalances(allBalances);
      setRecent(transactions);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בטעינה');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  if (loading) return <SkeletonTable rows={8} cols={6} label="טוען נתוני תשלומים..." />;
  if (error) return <p className="pay-error pay-error--padded">{error}</p>;

  // the balances cover alumni too: count them apart, or every old alumnus is "a student in order"
  const studentIds = new Set(students.map((s) => s.id));
  const summary = summariseBalances(balances.filter((b) => studentIds.has(b.studentId)));
  const alumniSummary = summariseBalances(balances.filter((b) => !studentIds.has(b.studentId)));
  const alumniDebts = [
    alumniSummary.debtILS && money(alumniSummary.debtILS, '₪'),
    alumniSummary.debtUSD && money(alumniSummary.debtUSD, '$'),
  ].filter(Boolean).join(' + ');

  // from the students and not from the balances: a student without a currency has no balance at all
  const noCurrencyIds = new Set(balances.filter((b) => b.status === 'no_currency').map((b) => b.studentId));
  const attention = students.flatMap((student) => {
    const issue = billingIssue(student, noCurrencyIds.has(student.id));
    return issue ? [{ student, issue }] : [];
  });

  return (
    <div className="pay-tab-panel">
      <div className="pay-overview-actions">
        <button className="pay-btn" onClick={() => setShowModal(true)}>
          <Plus size={15} />
          הוספת תשלום ידני
        </button>
      </div>

      <div className="pay-summary">
        <SummaryCard label="תלמידים חייבים" value={String(summary.debtors)} kind="debt" />
        <SummaryCard label="תלמידים תקינים" value={String(summary.ok)} kind="ok" />
        <SummaryCard label="דורש טיפול" value={String(attention.length)} kind="attention" />
        <SummaryCard label="חובות תלמידים ₪" value={money(summary.debtILS, '₪')} kind="debt" />
        <SummaryCard label="חובות תלמידים $" value={money(summary.debtUSD, '$')} kind="debt" />
        {alumniSummary.debtors > 0 && (
          <SummaryCard label={`חובות בוגרים (${alumniSummary.debtors})`} value={alumniDebts} kind="debt" />
        )}
      </div>

      <div className="pay-card pay-auto-billing">
        <span>חיוב חודשי אוטומטי:</span>
        <span className="pay-auto-billing-state">מוגדר במערכת</span>
      </div>

      {attention.length > 0 && <AttentionList items={attention} />}

      <div className="pay-card pay-card--last">
        <div className="pay-card-title">תנועות אחרונות</div>
        {recent.length === 0 ? (
          <p className="pay-card-empty">אין תנועות</p>
        ) : (
          <div className="pay-table-scroll">
            <TransactionsTable transactions={recent} showNote emptyText="אין תנועות" />
          </div>
        )}
      </div>

      {showModal && (
        <ManualPaymentModal
          students={students}
          onClose={() => setShowModal(false)}
          onSaved={() => { load(); onRefreshNeeded?.(); }}
        />
      )}
    </div>
  );
}

function money(amount: number, symbol: string): string {
  return `${Math.abs(amount).toLocaleString('he-IL')} ${symbol}`;
}

/** What is missing for the monthly charge to work, or null when all is well. */
function billingIssue(student: Student, noCurrencyInBalance: boolean): string | null {
  if (isFreeOfCharge(student.tuition)) return null;
  if (!student.tuitionCurrency) return 'מטבע לא הוגדר';
  if (noCurrencyInBalance) return 'סטטוס no_currency';
  if (parseFloat(student.tuition) > 0 && !student.tuitionStartDate) return 'חסר תאריך תחילת גבייה';
  return null;
}

function SummaryCard({ label, value, kind }: { label: string; value: string; kind: 'debt' | 'ok' | 'attention' }) {
  return (
    <div className="pay-card">
      <div className="pay-summary-label">{label}</div>
      <div className={`pay-summary-value pay-summary-value--${kind}`}>{value}</div>
    </div>
  );
}

function AttentionList({ items }: { items: { student: Student; issue: string }[] }) {
  const navigate = useNavigate();
  return (
    <div className="pay-card">
      <div className="pay-card-title pay-card-title--attention">⚠️ דורש טיפול ({items.length})</div>
      <div className="pay-table-scroll">
        <table className="pay-table pay-table--attention">
          <thead>
            <tr>
              <th>שם</th>
              <th>ת"ז / דרכון</th>
              <th>בעיה</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ student, issue }) => (
              <tr key={student.id}>
                <td className="pay-name">{student.lastName} {student.firstName}</td>
                <td className="pay-soft">{student.passportOrId || '—'}</td>
                <td className="pay-issue">{issue}</td>
                <td className="pay-center">
                  <button
                    className="pay-row-link"
                    onClick={() => navigate(`/student/${encodeURIComponent(student.passportOrId || student.id)}/tuition`)}
                  >
                    כרטיס
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
