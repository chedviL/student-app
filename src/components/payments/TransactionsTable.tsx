import type { TxWithPerson } from '../../api/transactionNames';
import { currencySymbol, fmtDate, signedMoney, txTypeLabel } from '../../utils/tuitionFormat';
import './Payments.css';

interface Props {
  transactions: TxWithPerson[];
  /** compact: inside an open month. sticky: a long list, the titles stay in place */
  variant?: 'compact' | 'sticky';
  showMonth?: boolean;
  showNote?: boolean;
  emptyText: string;
}

/** A list of transactions of students and alumni, used in three tabs of the payments page. */
export function TransactionsTable({ transactions, variant, showMonth = false, showNote = false, emptyText }: Props) {
  const columns = 5 + (showMonth ? 1 : 0) + (showNote ? 1 : 0);

  return (
    <table className={`pay-table${variant ? ` pay-table--${variant}` : ''}`}>
      <thead>
        <tr>
          <th>תאריך</th>
          {showMonth && <th>חודש חיוב</th>}
          <th>תלמיד</th>
          <th>סוג</th>
          <th className="pay-amount">סכום</th>
          <th>מקור</th>
          {showNote && <th>הערה</th>}
        </tr>
      </thead>
      <tbody>
        {transactions.length === 0 && (
          <tr><td className="pay-empty" colSpan={columns}>{emptyText}</td></tr>
        )}
        {transactions.map((tx) => (
          // a cancelled transaction is kept for history, but is not in any balance
          <tr key={tx.id} className={tx.cancelledAt ? 'pay-row--cancelled' : undefined}>
            <td className="pay-soft">{fmtDate(tx.transactionDate)}</td>
            {showMonth && <td className="pay-soft pay-ltr">{tx.billingMonth.slice(0, 7)}</td>}
            <td className="pay-name">
              {tx.isAlumni && <span className="alumni-badge">בוגר</span>}
              {tx.studentName ?? tx.studentId}
            </td>
            <td className="pay-main">
              {txTypeLabel(tx.transactionType)}
              {tx.cancelledAt && <span className="cancelled-tag" title={tx.cancellationReason ?? undefined}>בוטל</span>}
            </td>
            <td className={`pay-amount ${tx.amount < 0 ? 'amount-debt' : 'amount-credit'}`}>
              {signedMoney(tx.amount, currencySymbol(tx.currency))}
            </td>
            <td className="pay-soft pay-small">{tx.source === 'automatic' ? 'אוטומטי' : 'ידני'}</td>
            {showNote && <td className="pay-soft pay-small pay-note">{tx.note ?? ''}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
