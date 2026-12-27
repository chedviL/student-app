import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { AddPaymentForm } from '../components/tuition/AddPaymentForm';
import { MonthHeader, MonthRow } from '../components/tuition/MonthHistory';
import { AddPaymentButton, BalancePill, TuitionLoading } from '../components/tuition/TuitionParts';
import { useStudents } from '../context/StudentsContext';
import { useToast } from '../context/ToastContext';
import { useGoBack } from '../hooks/useGoBack';
import { useStudentTuition } from '../hooks/useStudentTuition';
import type { NewManualTransaction } from '../types/tuition';
import { summarizeBalance } from '../utils/tuitionBalance';
import '../components/tuition/Tuition.css';

/** Balance and history of one student, opened from the payments page. */
export default function TuitionPage() {
  const { studentId } = useParams();
  const goBack = useGoBack('/payments');
  const { students, loading: studentsLoading, error: studentsError } = useStudents();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);

  // the address holds the ID number, or the internal id when there is none
  const student = students.find((s) => !!studentId && (s.passportOrId === studentId || s.id === studentId)) ?? null;
  const { balance, history, loading, error, addTransaction } = useStudentTuition(student?.id ?? '');
  const { state, currency, label } = summarizeBalance(balance);

  async function handleAdd(tx: NewManualTransaction) {
    await addTransaction(tx);
    setShowForm(false);
    toast.success('התנועה נוספה');
  }

  if (!student && !studentsLoading) {
    return (
      <div className="search-page with-navbar">
        <div className="search-shell">
          <p className="search-state">{studentsError || 'התלמיד לא נמצא. ייתכן שעבר לבוגרים.'}</p>
          <button className="back-button" onClick={goBack}>חזרה</button>
        </div>
      </div>
    );
  }

  return (
    <motion.div className="search-page with-navbar tuition-page" initial={false} animate={{ opacity: 1 }}>
      <div className="search-shell tuition-page-shell">
        <button className="tuition-page-back" onClick={goBack}>
          <ArrowRight size={16} />
          חזרה לכרטיס התלמיד
        </button>

        <div className="tuition-page-card tuition-page-card--balance">
          {loading ? (
            <TuitionLoading />
          ) : error ? (
            <p className="tuition-error">{error}</p>
          ) : (
            <div className="balance-row">
              <div>
                <div className="tuition-page-name">{student ? `${student.lastName} ${student.firstName}` : '—'}</div>
                <div className={`balance-amount balance-amount--${state}`}>{label}</div>
                <div className="balance-details">
                  {state !== 'unset' && <BalancePill state={state} />}
                  {currency && <span className="tuition-page-currency">{currency === 'ILS' ? 'שקל ₪' : 'דולר $'}</span>}
                  {state === 'unset' && <span className="tuition-page-no-currency">⚠️ מטבע לא הוגדר</span>}
                </div>
              </div>
              {state !== 'unset' && <AddPaymentButton onClick={() => setShowForm((v) => !v)} />}
            </div>
          )}

          {showForm && currency && student && (
            <AddPaymentForm studentId={student.id} currency={currency} onAdd={handleAdd} onClose={() => setShowForm(false)} />
          )}
        </div>

        {!loading && !error && (
          <div className="tuition-page-card">
            <div className="tuition-page-history-title">היסטוריית שכ"ל</div>
            {history.length === 0 ? (
              <p className="tuition-page-no-history">אין היסטוריית שכ"ל</p>
            ) : (
              <>
                <MonthHeader />
                {history.map((month) => <MonthRow key={month.billingMonth} {...month} />)}
              </>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
