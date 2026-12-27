import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { NewManualTransaction, TransactionType, TuitionCurrency } from '../../types/tuition';
import { israelToday } from '../../utils/graduation';
import { currencySymbol, firstOfMonth } from '../../utils/tuitionFormat';
import { signedAmount } from '../../utils/tuitionRules';
import './Tuition.css';

/** Adds a manual payment, charge or adjustment for one student. */
export function AddPaymentForm({ studentId, currency, onAdd, onClose }: {
  studentId: string;
  currency: TuitionCurrency;
  onAdd: (tx: NewManualTransaction) => Promise<void>;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(israelToday());
  const [type, setType] = useState<TransactionType>('manual_payment');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    const typedAmount = parseFloat(amount);
    if (isNaN(typedAmount) || typedAmount === 0) { setError('יש להזין סכום תקין'); return; }
    if (!date) { setError('יש לבחור תאריך'); return; }
    setSaving(true);
    setError('');
    try {
      await onAdd({
        studentId,
        billingMonth: firstOfMonth(date),
        transactionDate: date,
        amount: signedAmount(type, typedAmount),
        currency,
        transactionType: type,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בשמירה');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="payment-form">
      <div className="payment-form-grid">
        <div>
          <label className="payment-form-label">סכום ({currencySymbol(currency)})</label>
          <input className="payment-form-input" type="number" step="0.01" value={amount}
            onChange={(e) => setAmount(e.target.value)} placeholder="0" dir="ltr" />
        </div>
        <div>
          <label className="payment-form-label">תאריך</label>
          <input className="payment-form-input" type="date" value={date}
            onChange={(e) => setDate(e.target.value)} dir="ltr" />
        </div>
        <div>
          <label className="payment-form-label">סוג</label>
          <select className="payment-form-input" value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
            <option value="manual_payment">תשלום ידני (זיכוי)</option>
            <option value="manual_charge">חיוב ידני</option>
            <option value="adjustment">התאמה</option>
          </select>
        </div>
        <div>
          <label className="payment-form-label">הערה (אופציונלי)</label>
          <input className="payment-form-input" type="text" value={note}
            onChange={(e) => setNote(e.target.value)} placeholder="הערה..." />
        </div>
      </div>
      {error && <p className="payment-form-error">{error}</p>}
      <div className="payment-form-actions">
        <button className="payment-form-cancel" onClick={onClose}>בטל</button>
        <button className="payment-form-save" onClick={submit} disabled={saving}>
          {saving && <Loader2 size={14} className="spin" />}
          {saving ? 'שומר...' : 'שמור'}
        </button>
      </div>
    </div>
  );
}
