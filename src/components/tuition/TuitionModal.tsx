import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { updateAlumnus } from '../../api/alumniApi';
import { updateStudent } from '../../api/studentsApi';
import { useAlumni } from '../../context/AlumniContext';
import { useStudents } from '../../context/StudentsContext';
import { useToast } from '../../context/ToastContext';
import { useDialog } from '../../hooks/useDialog';
import { usePriceEdit } from '../../hooks/usePriceEdit';
import { useStudentTuition } from '../../hooks/useStudentTuition';
import type { Alumni, Student } from '../../types/student';
import type { ManualTransactionEdit, NewManualTransaction, TuitionCurrency } from '../../types/tuition';
import { summarizeBalance } from '../../utils/tuitionBalance';
import { AddPaymentForm } from './AddPaymentForm';
import { CurrencyPicker } from './CurrencyPicker';
import { HistoryByYear } from './HistoryByYear';
import { PriceAndMethod } from './PriceAndMethod';
import { AddPaymentButton, BalancePill, TuitionLoading } from './TuitionParts';
import './Tuition.css';

interface TuitionModalProps {
  student: Student;
  /** the person is in the alumni table: price, method and currency are saved there */
  isAlumni?: boolean;
  onClose: () => void;
  onTransactionAdded?: () => void;
}

/** The tuition window of one student or alumnus: price, balance, payments and history. */
export function TuitionModal({ student, isAlumni = false, onClose, onTransactionAdded }: TuitionModalProps) {
  const { balance, history, loading, error, addTransaction, editTransaction, cancelTx, updateCurrency } = useStudentTuition(student.id, isAlumni);
  const { updateLocal } = useStudents();
  const { updateLocal: updateLocalAlumnus } = useAlumni();
  const toast = useToast();
  const dialogRef = useDialog(onClose);

  const [showForm, setShowForm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [expandedYears, setExpandedYears] = useState<Set<string>>(new Set());
  const [currencySaving, setCurrencySaving] = useState(false);
  const [currencyError, setCurrencyError] = useState('');

  const { state, currency, label } = summarizeBalance(balance);

  const priceEdit = usePriceEdit(student, async (changed) => {
    if (isAlumni) updateLocalAlumnus(await updateAlumnus(student.id, changed));
    else updateLocal(await updateStudent(student.id, changed));
    onTransactionAdded?.();
    toast.success('נתוני שכר הלימוד נשמרו');
  });

  function toggleYear(year: string) {
    setExpandedYears((prev) => {
      const next = new Set(prev);
      if (!next.delete(year)) next.add(year);
      return next;
    });
  }

  async function handleAdd(tx: NewManualTransaction) {
    await addTransaction(tx);
    setShowForm(false);
    onTransactionAdded?.();
    toast.success('התנועה נוספה');
  }

  async function handleChangeCurrency(newCurrency: TuitionCurrency) {
    setCurrencySaving(true);
    setCurrencyError('');
    try {
      await updateCurrency(newCurrency);
      // the lists, the edit page and the "missing details" alert read it from here
      if (isAlumni) updateLocalAlumnus({ ...(student as Alumni), tuitionCurrency: newCurrency });
      else updateLocal({ ...student, tuitionCurrency: newCurrency });
      onTransactionAdded?.();
      toast.success('המטבע עודכן');
    } catch (e) {
      setCurrencyError(e instanceof Error ? e.message : 'שגיאה בעדכון מטבע');
    } finally {
      setCurrencySaving(false);
    }
  }

  async function handleEdit(id: string, fields: ManualTransactionEdit) {
    await editTransaction(id, fields);
    onTransactionAdded?.();
    toast.success('התנועה עודכנה');
  }

  async function handleCancel(id: string, reason: string) {
    await cancelTx(id, reason);
    onTransactionAdded?.();
    toast.success('התנועה בוטלה');
  }

  return (
    <AnimatePresence>
      <motion.div
        key="backdrop"
        className="tuition-modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />

      {/* centers the card; a click outside the card closes the window */}
      <motion.div
        key="modal"
        className="tuition-modal"
        initial={{ opacity: 0, y: 40, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.97 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        onClick={onClose}
      >
        <div className="tuition-modal-card" ref={dialogRef} aria-label="שכר לימוד" onClick={(e) => e.stopPropagation()}>
          <div className="tuition-modal-header">
            <div>
              <div className="tuition-modal-subtitle">מצב שכ"ל</div>
              <div className="tuition-modal-name">{student.lastName} {student.firstName}</div>
            </div>
            <button className="tuition-modal-close" onClick={onClose}><X size={20} /></button>
          </div>

          <div className="tuition-modal-body">
            {loading ? (
              <TuitionLoading />
            ) : error ? (
              <p className="tuition-error">{error}</p>
            ) : (
              <>
                <PriceAndMethod student={student} edit={priceEdit} />

                <div className="balance-row">
                  <div>
                    <div className={`balance-amount balance-amount--${state}`}>{label}</div>
                    <div className="balance-details balance-details--wrap">
                      {state === 'unset'
                        ? <span className="balance-no-currency">⚠️ מטבע לא הוגדר —</span>
                        : <BalancePill state={state} />}
                      <CurrencyPicker currency={currency} saving={currencySaving} onChange={handleChangeCurrency} />
                      {currencyError && <span className="tuition-inline-error">{currencyError}</span>}
                    </div>
                  </div>
                  {state !== 'unset' && <AddPaymentButton onClick={() => setShowForm((v) => !v)} />}
                </div>

                {showForm && currency && (
                  <AddPaymentForm studentId={student.id} currency={currency} onAdd={handleAdd} onClose={() => setShowForm(false)} />
                )}

                <div className="tuition-divider" />

                <button className={`history-toggle${showHistory ? ' history-toggle--open' : ''}`} onClick={() => setShowHistory((v) => !v)}>
                  <span className="history-toggle-title">היסטוריית שכ"ל</span>
                  {showHistory ? <ChevronUp size={16} className="history-chevron" /> : <ChevronDown size={16} className="history-chevron" />}
                </button>
                {showHistory && (
                  <HistoryByYear
                    history={history}
                    studentName={`${student.lastName} ${student.firstName}`}
                    expandedYears={expandedYears}
                    onToggleYear={toggleYear}
                    onEdit={handleEdit}
                    onCancel={handleCancel}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
