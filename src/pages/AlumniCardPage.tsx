import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { Check, ChevronLeft, Loader2, Pencil, X } from 'lucide-react';
import { updateAlumnus } from '../api/alumniApi';
import { AlumniCardFields } from '../components/alumni/AlumniCardFields';
import { SkeletonProfile } from '../components/common/Skeleton';
import { cardItemVariants, cardVariants } from '../components/students/cardMotion';
import { TuitionModal } from '../components/tuition/TuitionModal';
import { useAlumni } from '../context/AlumniContext';
import { useToast } from '../context/ToastContext';
import { useGoBack } from '../hooks/useGoBack';
import { usePersonEdit } from '../hooks/usePersonEdit';
import { useStudentTuition } from '../hooks/useStudentTuition';
import type { Alumni } from '../types/student';
import { formatDate } from '../utils/dateHelpers';
import { findByIdOrPassport } from '../utils/studentHelpers';
import { summarizeBalance } from '../utils/tuitionBalance';
import './AlumniPage.css';
import './AlumniCardPage.css';

/** The card of one alumnus: details, editing and tuition state. */
export default function AlumniCardPage() {
  const { alumniId } = useParams();
  const goBack = useGoBack('/alumni');
  const toast = useToast();
  const { alumni, loading, error, updateLocal } = useAlumni();
  const [showTuition, setShowTuition] = useState(false);

  const alumnus = useMemo(() => findByIdOrPassport(alumni, alumniId), [alumni, alumniId]);
  const edit = usePersonEdit(alumnus, savePatch);
  const { editing, draft, saving } = edit;

  const { balance, loading: balanceLoading, refresh: refreshBalance } = useStudentTuition(alumnus?.id ?? '');
  const tuition = summarizeBalance(balance);

  async function savePatch(patch: Partial<Alumni>) {
    if (!alumnus) return;
    updateLocal(await updateAlumnus(alumnus.id, patch));
    toast.success('הנתונים נשמרו בהצלחה');
  }

  if (loading) {
    return (
      <div className="al-page with-navbar al-card-loading">
        <SkeletonProfile label="טוען כרטיס בוגר..." />
      </div>
    );
  }

  if (error || !alumnus) {
    return (
      <div className="al-page with-navbar al-card-message">
        {error ? <p className="al-card-message-error">{error}</p> : <p>הבוגר לא נמצא</p>}
        <button className="al-card-input" onClick={goBack}>חזרה</button>
      </div>
    );
  }

  return (
    <motion.div className="al-page with-navbar al-card-page" initial={false} animate={{ opacity: 1 }}>
      <div className="al-card-shell">
        <motion.div className="al-card" variants={cardVariants} initial="hidden" animate="visible">
          <motion.div className="al-card-topbar" variants={cardItemVariants}>
            <button className="al-card-btn al-card-btn--back" onClick={goBack}>חזרה</button>
            <div className="al-card-actions">
              {editing ? (
                <>
                  <button className="al-card-btn al-card-btn--save" onClick={edit.save} disabled={saving}>
                    {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
                    {saving ? 'שומר...' : 'שמור'}
                  </button>
                  <button className="al-card-btn al-card-btn--cancel" onClick={edit.cancel}>
                    <X size={15} /> בטל
                  </button>
                </>
              ) : (
                <button className="al-card-btn al-card-btn--edit" onClick={edit.start}>
                  <Pencil size={15} /> ערוך
                </button>
              )}
            </div>
          </motion.div>

          <motion.div className="al-card-hero" variants={cardItemVariants}>
            <div className="al-card-initial">{alumnus.lastName?.[0] ?? '?'}</div>
            <div className="al-card-main">
              {editing ? (
                <div className="al-card-name-edit">
                  <input
                    className="al-card-input al-card-input--name"
                    value={draft.lastName ?? ''}
                    placeholder="שם משפחה"
                    onChange={(e) => edit.change({ lastName: e.target.value })}
                  />
                  <input
                    className="al-card-input al-card-input--name"
                    value={draft.firstName ?? ''}
                    placeholder="שם פרטי"
                    onChange={(e) => edit.change({ firstName: e.target.value })}
                  />
                </div>
              ) : (
                <h2 className="al-card-name">{alumnus.lastName} {alumnus.firstName}</h2>
              )}
              <div className="al-card-meta">
                {alumnus.passportOrId && <span>ת"ז: {alumnus.passportOrId}</span>}
                {editing ? (
                  <input
                    className="al-card-input al-card-input--class"
                    value={draft.className ?? ''}
                    placeholder="שיעור"
                    onChange={(e) => edit.change({ className: e.target.value })}
                  />
                ) : (
                  alumnus.className && <span>שיעור: {alumnus.className}</span>
                )}
                {alumnus.graduatedAt && <span>עזב: {formatDate(alumnus.graduatedAt)}</span>}
              </div>
            </div>
          </motion.div>

          <AnimatePresence>
            {edit.error && (
              <motion.div
                className="al-card-error"
                role="alert"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                ✖ {edit.error}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div className="al-card-grid" variants={cardVariants}>
            <AlumniCardFields alumnus={alumnus} editing={editing} draft={draft} onChange={edit.change} />

            <motion.div className="al-card-item al-card-item--button" variants={cardItemVariants}>
              <button className="al-card-big-btn" onClick={goBack}>חזרה</button>
            </motion.div>

            <motion.div className="al-card-item al-card-item--button" variants={cardItemVariants}>
              <button
                className={`al-card-tuition-btn al-card-tuition-btn--${balanceLoading ? 'unset' : tuition.state}`}
                onClick={() => setShowTuition(true)}
              >
                <span className="al-card-tuition-label">מצב שכ"ל <ChevronLeft size={13} /></span>
                <span className="al-card-tuition-balance">{balanceLoading ? '...' : tuition.label}</span>
              </button>
            </motion.div>
          </motion.div>
        </motion.div>
      </div>

      {showTuition && (
        <TuitionModal student={alumnus} isAlumni onClose={() => setShowTuition(false)} onTransactionAdded={refreshBalance} />
      )}
    </motion.div>
  );
}
