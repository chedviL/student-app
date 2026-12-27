import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import type { TxWithPerson } from '../../api/transactionNames';
import { getAllTransactions, getMonthAggregates } from '../../api/tuitionApi';
import type { MonthAggregate } from '../../types/tuition';
import { fmtMonthLabel } from '../../utils/tuitionFormat';
import { TransactionsTable } from './TransactionsTable';

/** The "months" tab: the totals of every month. A click on a month shows its transactions. */
export default function PaymentsMonths() {
  const [months, setMonths] = useState<MonthAggregate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openMonth, setOpenMonth] = useState<string | null>(null);

  useEffect(() => {
    getMonthAggregates()
      .then(setMonths)
      .catch((e) => setError(e instanceof Error ? e.message : 'שגיאה'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="pay-months-message pay-months-message--loading">
        <Loader2 size={20} className="spin" />
        טוען חודשים...
      </div>
    );
  }
  if (error) return <p className="pay-error">{error}</p>;
  if (months.length === 0) return <p className="pay-months-message">אין נתוני חודשים</p>;

  return (
    <div className="pay-tab-panel">
      {months.map((month) => {
        const isOpen = openMonth === month.billingMonth;
        return (
          <div key={month.billingMonth} className="pay-month">
            <button className="pay-month-summary" onClick={() => setOpenMonth(isOpen ? null : month.billingMonth)}>
              <span className="pay-month-name">{fmtMonthLabel(month.billingMonth)}</span>
              <span>{month.countStudents} תלמידים</span>
              <span className="amount-debt">{total(month.chargesILS, '₪')}</span>
              <span className="amount-debt">{total(month.chargesUSD, '$')}</span>
              <span className="amount-credit">{total(month.creditsILS, '₪')}</span>
              <span className="amount-credit">{total(month.creditsUSD, '$')}</span>
              <span className="pay-month-count">אוטו׳: {month.countAutomatic}</span>
              <span className="pay-month-count">ידני: {month.countManual}</span>
              <span>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
            </button>
            {isOpen && <MonthDetails billingMonth={month.billingMonth} />}
          </div>
        );
      })}
    </div>
  );
}

function total(amount: number, symbol: string): string {
  return amount > 0 ? `${amount.toLocaleString('he-IL')} ${symbol}` : '—';
}

function MonthDetails({ billingMonth }: { billingMonth: string }) {
  const [transactions, setTransactions] = useState<TxWithPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getAllTransactions({ billingMonth })
      .then(setTransactions)
      .catch((e) => setError(e instanceof Error ? e.message : 'שגיאה'))
      .finally(() => setLoading(false));
  }, [billingMonth]);

  if (loading) return <div className="pay-month-loading"><Loader2 size={14} className="spin" />טוען...</div>;
  if (error) return <p className="pay-month-error">{error}</p>;

  return (
    <div className="pay-month-details">
      <TransactionsTable transactions={transactions} variant="compact" emptyText="אין תנועות" />
    </div>
  );
}
