import { useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { addManualTransaction } from '../../api/tuitionApi';
import { useToast } from '../../context/ToastContext';
import { useDialog } from '../../hooks/useDialog';
import type { Student } from '../../types/student';
import type { TransactionType, TuitionCurrency } from '../../types/tuition';
import { israelToday } from '../../utils/graduation';
import { matchesWords } from '../../utils/searchHelpers';
import { currencySymbol, firstOfMonth } from '../../utils/tuitionFormat';
import { signedAmount } from '../../utils/tuitionRules';
import './Payments.css';

type ManualType = Extract<TransactionType, 'manual_payment' | 'manual_charge' | 'adjustment'>;

const TYPE_HINTS: Record<ManualType, string> = {
  manual_payment: 'הסכום יישמר כחיובי (זיכוי/תשלום)',
  manual_charge: 'הסכום יישמר כשלילי (חיוב)',
  adjustment: 'סכום רגיל מוסיף לזכות. סכום עם מינוס מוסיף חוב.',
};

interface Props {
  students: Student[];
  onClose: () => void;
  onSaved: () => void;
}

/** Adding a payment, a charge or a correction for one student. */
export default function ManualPaymentModal({ students, onClose, onSaved }: Props) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(israelToday);
  const [type, setType] = useState<ManualType>('manual_payment');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // while saving the window stays open, so a failure is not missed
  function closeUnlessSaving() {
    if (!saving) onClose();
  }
  const dialogRef = useDialog(closeUnlessSaving);

  const matching = useMemo(
    () => (search ? students.filter((s) => matchesWords(search, [s.lastName, s.firstName, s.passportOrId])) : students),
    [students, search],
  );
  const student = students.find((s) => s.id === studentId);
  const currency = student?.tuitionCurrency as TuitionCurrency | null | undefined;

  async function submit() {
    if (!studentId) return setError('יש לבחור תלמיד');
    if (!currency) return setError('לתלמיד זה אין מטבע מוגדר');
    const number = parseFloat(amount);
    if (isNaN(number) || number === 0) return setError('יש להזין סכום תקין');
    if (!date) return setError('יש לבחור תאריך');

    setSaving(true);
    setError('');
    try {
      await addManualTransaction({
        studentId,
        billingMonth: firstOfMonth(date),
        transactionDate: date,
        amount: signedAmount(type, number),
        currency,
        transactionType: type,
        note: note.trim() || undefined,
      });
      onSaved();
      toast.success('התשלום נשמר');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בשמירה');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dialog-backdrop pay-modal-backdrop" onClick={closeUnlessSaving}>
      <div className="dialog-card pay-modal" ref={dialogRef} aria-label="הוספת תשלום ידני" onClick={(e) => e.stopPropagation()}>
        <div className="pay-modal-header">
          <h2 className="pay-modal-title">הוספת תשלום ידני</h2>
          <button className="pay-modal-close" onClick={onClose} aria-label="סגירה"><X size={20} /></button>
        </div>

        <div className="pay-modal-field">
          <label className="pay-modal-label">בחירת תלמיד</label>
          <input className="pay-modal-input" placeholder='חיפוש שם / ת"ז...' value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="pay-modal-input pay-modal-students" size={5} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            <option value="">— בחר תלמיד —</option>
            {matching.map((s) => (
              <option key={s.id} value={s.id}>
                {s.lastName} {s.firstName}{s.tuitionCurrency ? ` (${s.tuitionCurrency})` : ' ⚠️'}
              </option>
            ))}
          </select>
          {student && (
            <div className="pay-modal-selected">
              נבחר: <strong>{student.lastName} {student.firstName}</strong>
              {currency ? ` · מטבע: ${currency}` : ' · ⚠️ אין מטבע'}
            </div>
          )}
        </div>

        <div className="pay-modal-pair">
          <div>
            <label className="pay-modal-label">סכום ({currencySymbol(currency)})</label>
            <input className="pay-modal-input" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" dir="ltr" />
          </div>
          <div>
            <label className="pay-modal-label">תאריך</label>
            <input className="pay-modal-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} dir="ltr" />
          </div>
        </div>

        <div className="pay-modal-field">
          <label className="pay-modal-label">סוג פעולה</label>
          <select className="pay-modal-input" value={type} onChange={(e) => setType(e.target.value as ManualType)}>
            <option value="manual_payment">תשלום / זיכוי (סכום חיובי)</option>
            <option value="manual_charge">חיוב ידני (סכום שלילי)</option>
            <option value="adjustment">התאמה</option>
          </select>
          <div className="pay-modal-hint">{TYPE_HINTS[type]}</div>
        </div>

        <div className="pay-modal-field pay-modal-field--last">
          <label className="pay-modal-label">הערה (אופציונלי)</label>
          <input className="pay-modal-input" type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="הערה..." />
        </div>

        {error && <p className="pay-modal-error">{error}</p>}

        <div className="pay-modal-actions">
          <button className="pay-modal-cancel" onClick={onClose}>בטל</button>
          <button className="pay-modal-save" onClick={submit} disabled={saving}>
            {saving && <Loader2 size={14} className="spin" />}
            {saving ? 'שומר...' : 'שמור'}
          </button>
        </div>
      </div>
    </div>
  );
}
