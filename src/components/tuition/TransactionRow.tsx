import { useState } from 'react';
import { Ban, Check, Loader2, Pencil } from 'lucide-react';
import type { TxWithAuditNames } from '../../api/transactionNames';
import type { ManualTransactionEdit, TransactionType, TuitionCurrency } from '../../types/tuition';
import { firstOfMonth, fmtAmount, fmtDate, txTypeLabel } from '../../utils/tuitionFormat';
import { signedAmount } from '../../utils/tuitionRules';
import CancelTransactionModal from './CancelTransactionModal';
import './Tuition.css';

type EditHandler = (id: string, fields: ManualTransactionEdit) => Promise<void>;

/** One transaction: cancelled (crossed out), being edited, or regular with its action buttons. */
export function TransactionRow({ tx, currency, studentName, onEdit, onCancel }: {
  tx: TxWithAuditNames;
  currency: TuitionCurrency;
  studentName?: string;
  onEdit?: EditHandler;
  onCancel?: (id: string, reason: string) => Promise<void>;
}) {
  const edit = useTransactionEdit(tx, onEdit);
  const [showCancelModal, setShowCancelModal] = useState(false);
  // automatic transactions can be cancelled but not edited
  const canEdit = !!onEdit && tx.source === 'manual';

  if (tx.cancelledAt) return <CancelledTransaction tx={tx} cancelledAt={tx.cancelledAt} currency={currency} />;
  if (edit.editing && canEdit) return <EditTransaction edit={edit} />;

  return (
    <>
      <div className="tx-row">
        <div className="tx-main">
          <div className="tx-title">
            <span className="tx-type">{txTypeLabel(tx.transactionType)}</span>
            {tx.source === 'automatic' && <span className="tx-auto-tag">אוטומטי</span>}
          </div>
          <div className="tx-date">{fmtDate(tx.transactionDate)}</div>
          <CreatedBy tx={tx} />
          {tx.note && <div className="tx-note">{tx.note}</div>}
        </div>
        <span className={`tx-amount ${tx.amount < 0 ? 'amount-debt' : 'amount-credit'}`}>{fmtAmount(tx.amount, currency)}</span>
        <div className="tx-actions">
          {canEdit && (
            <button className="tx-icon-btn" onClick={edit.start} title="ערוך"><Pencil size={14} /></button>
          )}
          {onCancel && (
            <button className="tx-icon-btn tx-icon-btn--cancel" onClick={() => setShowCancelModal(true)} title="ביטול פעולה">
              <Ban size={14} />
            </button>
          )}
        </div>
      </div>

      {showCancelModal && onCancel && (
        <CancelTransactionModal
          transaction={tx}
          studentName={studentName ?? ''}
          onConfirm={(reason) => onCancel(tx.id, reason)}
          onClose={() => setShowCancelModal(false)}
        />
      )}
    </>
  );
}

function CreatedBy({ tx }: { tx: TxWithAuditNames }) {
  const name = tx.createdByName || (tx.source === 'automatic' ? 'מערכת אוטומטית' : '—');
  return <div className="tx-audit">הוכנס ע״י: <strong>{name}</strong></div>;
}

function CancelledTransaction({ tx, cancelledAt, currency }: { tx: TxWithAuditNames; cancelledAt: string; currency: TuitionCurrency }) {
  return (
    <div className="tx-cancelled">
      <div className="tx-cancelled-content">
        <div className="tx-main">
          <div className="tx-title tx-title--wrap">
            <span className="tx-type tx-crossed">{txTypeLabel(tx.transactionType)}</span>
            <span className="tx-cancelled-tag">בוטל</span>
          </div>
          <div className="tx-date">{fmtDate(tx.transactionDate)}</div>
          <CreatedBy tx={tx} />
          {tx.cancelledByName && <div className="tx-audit">בוטל ע״י: <strong>{tx.cancelledByName}</strong></div>}
          {tx.cancellationReason && <div className="tx-cancel-reason">סיבה: {tx.cancellationReason}</div>}
          <div className="tx-cancel-date">בוטל: {fmtDate(cancelledAt.slice(0, 10))}</div>
        </div>
        <span className={`tx-amount tx-amount--cancelled tx-crossed ${tx.amount < 0 ? 'amount-debt' : 'amount-credit'}`}>
          {fmtAmount(tx.amount, currency)}
        </span>
      </div>
    </div>
  );
}

/** State of the edit form. Kept in the row, so closing the form does not lose what was typed. */
function useTransactionEdit(tx: TxWithAuditNames, onEdit?: EditHandler) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(tx.amount));
  const [date, setDate] = useState(tx.transactionDate);
  const [type, setType] = useState<TransactionType>(tx.transactionType);
  const [note, setNote] = useState(tx.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    const typedAmount = parseFloat(amount);
    if (isNaN(typedAmount) || typedAmount === 0) { setError('סכום לא תקין'); return; }
    if (!date) { setError('יש לבחור תאריך'); return; }
    if (!onEdit) return;
    setSaving(true);
    setError('');
    try {
      await onEdit(tx.id, {
        amount: signedAmount(type, typedAmount),
        transactionDate: date,
        billingMonth: firstOfMonth(date),
        transactionType: type,
        note: note.trim(), // empty clears the note
      });
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה');
    } finally {
      setSaving(false);
    }
  }

  return {
    editing, start: () => setEditing(true), close: () => setEditing(false),
    amount, setAmount, date, setDate, type, setType, note, setNote, saving, error, save,
  };
}

function EditTransaction({ edit }: { edit: ReturnType<typeof useTransactionEdit> }) {
  const { amount, setAmount, date, setDate, type, setType, note, setNote, saving, error, save, close } = edit;

  return (
    <div className="tx-edit">
      <div className="tx-edit-grid">
        <div>
          <label className="tx-edit-label">סכום</label>
          <input className="tx-edit-input" type="number" step="0.01" value={amount}
            onChange={(e) => setAmount(e.target.value)} dir="ltr" />
        </div>
        <div>
          <label className="tx-edit-label">תאריך</label>
          <input className="tx-edit-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} dir="ltr" />
        </div>
        <div>
          <label className="tx-edit-label">סוג</label>
          <select className="tx-edit-input" value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
            <option value="manual_payment">תשלום ידני</option>
            <option value="manual_charge">חיוב ידני</option>
            <option value="adjustment">התאמה</option>
          </select>
        </div>
      </div>
      <div className="tx-edit-note">
        <label className="tx-edit-label">הערה</label>
        <input className="tx-edit-input" type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="הערה..." />
      </div>
      {error && <p className="tx-edit-error">{error}</p>}
      <div className="tx-edit-actions">
        <button className="tx-edit-cancel" onClick={close}>בטל</button>
        <button className="tx-edit-save" onClick={save} disabled={saving}>
          {saving ? <Loader2 size={12} className="spin" /> : <Check size={12} />}
          שמור
        </button>
      </div>
    </div>
  );
}
