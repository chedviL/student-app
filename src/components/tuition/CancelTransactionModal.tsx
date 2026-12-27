import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, Loader2 } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import type { TuitionTransaction } from '../../types/tuition';
import { fmtAmount, fmtDate, txTypeLabel } from '../../utils/tuitionFormat';
import './Tuition.css';

interface CancelTransactionModalProps {
  transaction: TuitionTransaction;
  studentName: string;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

/**
 * Confirms the cancellation of a transaction. A reason is required, because it is
 * kept in the history. The caller does the cancelling (onConfirm).
 */
export default function CancelTransactionModal({
  transaction,
  studentName,
  onConfirm,
  onClose,
}: CancelTransactionModalProps) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useDialog(() => { if (!saving) onClose(); });

  async function handleConfirm() {
    if (!reason.trim()) {
      setError('יש להזין סיבת ביטול');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בביטול הפעולה');
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        key="cancel-backdrop"
        className="cancel-tx-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        onClick={onClose}
      />

      <motion.div
        key="cancel-modal"
        className="cancel-tx"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.97 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onClick={onClose}
      >
        <div className="cancel-tx-card" ref={dialogRef} aria-label="ביטול תנועה" onClick={(e) => e.stopPropagation()}>
          <div className="cancel-tx-header">
            <div className="cancel-tx-title">
              <AlertTriangle size={20} />
              <span>ביטול פעולה</span>
            </div>
            <button className="cancel-tx-close" onClick={onClose}><X size={18} /></button>
          </div>

          <div className="cancel-tx-body">
            <div className="cancel-tx-details">
              <div className="cancel-tx-details-title">פרטי הפעולה שתבוטל:</div>
              <div className="cancel-tx-details-grid">
                <div><span>תלמיד: </span><strong>{studentName}</strong></div>
                <div><span>סוג: </span><strong>{txTypeLabel(transaction.transactionType)}</strong></div>
                <div><span>תאריך: </span><strong>{fmtDate(transaction.transactionDate)}</strong></div>
                <div>
                  <span>סכום: </span>
                  <strong className={`cancel-tx-amount ${transaction.amount < 0 ? 'amount-debt' : 'amount-credit'}`}>
                    {fmtAmount(transaction.amount, transaction.currency)}
                  </strong>
                </div>
              </div>
            </div>

            <p className="cancel-tx-warning">
              ⚠️ פעולה זו תשפיע על יתרת השכ"ל של התלמיד. הפעולה לא תימחק אלא תסומן כמבוטלת.
            </p>

            <div className="cancel-tx-reason">
              <label className="cancel-tx-label">סיבת הביטול <span className="amount-debt">*</span></label>
              <textarea
                className="cancel-tx-input"
                rows={3}
                placeholder="לדוגמה: לא היה כיסוי / פעולה הוזנה בטעות / תשלום בוטל..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                autoFocus
              />
              <div className="cancel-tx-hint">חובה — הסיבה תישמר לצרכי ביקורת</div>
            </div>

            {error && <p className="cancel-tx-error">{error}</p>}

            <div className="cancel-tx-actions">
              <button className="cancel-tx-back" onClick={onClose} disabled={saving}>חזרה</button>
              <button className="cancel-tx-confirm" onClick={handleConfirm} disabled={saving || !reason.trim()}>
                {saving && <Loader2 size={14} className="spin" />}
                {saving ? 'מבטל...' : 'אשר ביטול'}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
