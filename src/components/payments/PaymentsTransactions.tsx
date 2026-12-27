import { useCallback, useEffect, useState } from 'react';
import type { TxWithPerson } from '../../api/transactionNames';
import { getAllTransactions } from '../../api/tuitionApi';
import type { Student } from '../../types/student';
import type { TransactionType } from '../../types/tuition';
import { matchesWords } from '../../utils/searchHelpers';
import { SkeletonTable } from '../common/Skeleton';
import { TransactionsTable } from './TransactionsTable';

const TX_TYPES: { value: TransactionType | ''; label: string }[] = [
  { value: '', label: 'כל הסוגים' },
  { value: 'monthly_charge', label: 'חיוב שכ"ל' },
  { value: 'automatic_payment', label: 'תשלום אוטומטי' },
  { value: 'manual_payment', label: 'תשלום ידני' },
  { value: 'manual_charge', label: 'חיוב ידני' },
  { value: 'adjustment', label: 'התאמה' },
];

const ROWS_PER_PAGE = 500;

/** The "transactions" tab: everything that was charged and paid, with filters. */
export default function PaymentsTransactions({ students }: { students: Student[] }) {
  const [transactions, setTransactions] = useState<TxWithPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [limit, setLimit] = useState(ROWS_PER_PAGE); // rows drawn at once; search and count cover everything
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');
  const [currency, setCurrency] = useState('');
  const [type, setType] = useState('');
  const [source, setSource] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setTransactions(await getAllTransactions({
        currency: currency || undefined,
        transactionType: (type as TransactionType) || undefined,
        source: source || undefined,
        billingMonth: month || undefined,
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בטעינה');
    } finally {
      setLoading(false);
    }
  }, [currency, type, source, month]);

  useEffect(() => { load(); }, [load]);

  const idNumbers = new Map(students.map((s) => [s.id, s.passportOrId]));
  const displayed = search
    ? transactions.filter((tx) => matchesWords(search, [tx.studentName, idNumbers.get(tx.studentId)]))
    : transactions;

  return (
    <div className="pay-tab-panel">
      <div className="pay-toolbar">
        <input className="pay-input pay-search" placeholder="חיפוש תלמיד / בוגר" value={search} onChange={(e) => setSearch(e.target.value)} />
        {/* the input works with "2026-12", the database with the first day of the month */}
        <input
          className="pay-input pay-month-input"
          type="month"
          value={month.slice(0, 7)}
          onChange={(e) => setMonth(e.target.value ? `${e.target.value}-01` : '')}
          dir="ltr"
        />
        <select className="pay-input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="">כל המטבעות</option>
          <option value="ILS">₪ שקל</option>
          <option value="USD">$ דולר</option>
        </select>
        <select className="pay-input" value={type} onChange={(e) => setType(e.target.value)}>
          {TX_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <select className="pay-input" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">כל המקורות</option>
          <option value="automatic">אוטומטי</option>
          <option value="manual">ידני</option>
        </select>
      </div>

      {loading && <SkeletonTable rows={8} cols={6} label="טוען תנועות..." />}
      {error && <p className="pay-error">{error}</p>}

      {!loading && !error && (
        <div className="pay-table-scroll pay-table-scroll--transactions">
          <div className="pay-count">{displayed.length} תנועות</div>
          <TransactionsTable
            transactions={displayed.slice(0, limit)}
            variant="sticky"
            showMonth
            showNote
            emptyText="לא נמצאו תנועות"
          />
          {displayed.length > limit && (
            <button className="pay-input pay-more-btn" onClick={() => setLimit((n) => n + ROWS_PER_PAGE)}>
              להציג עוד ({displayed.length - limit} נוספות)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
