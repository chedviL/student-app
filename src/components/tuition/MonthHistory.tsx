import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMonthTransactions } from '../../hooks/useStudentTuition';
import type { ManualTransactionEdit, TuitionCurrency } from '../../types/tuition';
import { currencySymbol, fmtMonthLabel } from '../../utils/tuitionFormat';
import { TransactionRow } from './TransactionRow';
import './Tuition.css';

/** What can be done with a transaction. Left out on screens that only show the history. */
interface TransactionActions {
  studentName?: string;
  onEdit?: (id: string, fields: ManualTransactionEdit) => Promise<void>;
  onCancel?: (id: string, reason: string) => Promise<void>;
}

/** Column titles above a list of MonthRow. */
export function MonthHeader({ className = '' }: { className?: string }) {
  return (
    <div className={`month-header ${className}`}>
      <span className="month-name">חודש</span>
      <span>חיובים</span>
      <span>זיכויים</span>
      <span>סה"כ חודשי</span>
      <span className="month-header-balance">יתרה מצטברת</span>
    </div>
  );
}

/** One month in the tuition history. A click opens its transactions. */
export function MonthRow({ studentId, billingMonth, charges, credits, monthlyTotal, balanceAfterMonth, currency, ...actions }: {
  studentId: string;
  billingMonth: string;
  charges: number | null;
  credits: number | null;
  monthlyTotal: number;
  balanceAfterMonth: number;
  currency: TuitionCurrency;
} & TransactionActions) {
  const [open, setOpen] = useState(false);
  const symbol = currencySymbol(currency);
  const signClass = (amount: number) => (amount < 0 ? 'amount-debt' : 'amount-credit');

  return (
    <div className="month-row">
      <button className="month-row-summary" onClick={() => setOpen((o) => !o)}>
        <span className="month-name">{fmtMonthLabel(billingMonth)}</span>
        <span className="amount-debt">{charges !== null ? `${Math.abs(charges).toLocaleString('he-IL')} ${symbol}-` : '—'}</span>
        <span className="amount-credit">{credits !== null ? `${credits.toLocaleString('he-IL')} ${symbol}+` : '—'}</span>
        <span className={signClass(monthlyTotal)}>
          {monthlyTotal > 0 ? '+' : ''}{monthlyTotal.toLocaleString('he-IL')} {symbol}
        </span>
        <span className={`month-row-balance ${signClass(balanceAfterMonth)}`}>
          {balanceAfterMonth.toLocaleString('he-IL')} {symbol}
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>
      {open && <MonthTransactions studentId={studentId} billingMonth={billingMonth} currency={currency} {...actions} />}
    </div>
  );
}

function MonthTransactions({ studentId, billingMonth, currency, ...actions }: {
  studentId: string;
  billingMonth: string;
  currency: TuitionCurrency;
} & TransactionActions) {
  const { transactions, loading, error } = useMonthTransactions(studentId, billingMonth);

  return (
    <div className="month-row-details">
      {loading && <p className="month-row-note">טוען...</p>}
      {!loading && error && <p className="month-row-note month-row-note--error">{error}</p>}
      {!loading && !error && transactions.length === 0 && <p className="month-row-note">אין פעולות</p>}
      {!loading && transactions.map((tx) => (
        <TransactionRow key={tx.id} tx={tx} currency={currency} {...actions} />
      ))}
    </div>
  );
}
