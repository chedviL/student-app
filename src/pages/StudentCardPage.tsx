import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarClock, Check, ChevronLeft, GraduationCap, Loader2, Pencil, X } from 'lucide-react';
import { updateStudent } from '../api/studentsApi';
import { SkeletonProfile } from '../components/common/Skeleton';
import { cardItemVariants, cardVariants } from '../components/students/cardMotion';
import GraduateDialog from '../components/students/GraduateDialog';
import { StudentCardFields } from '../components/students/StudentCardFields';
import { TuitionModal } from '../components/tuition/TuitionModal';
import { useAlumni } from '../context/AlumniContext';
import { useStudents } from '../context/StudentsContext';
import { useToast } from '../context/ToastContext';
import { useGoBack } from '../hooks/useGoBack';
import { usePersonEdit } from '../hooks/usePersonEdit';
import { useStudentTuition } from '../hooks/useStudentTuition';
import type { Alumni, Student } from '../types/student';
import { leavesAtWedding } from '../utils/engagement';
import { fmtIsoDate, plannedLeavingMessage } from '../utils/graduation';
import { findByIdOrPassport } from '../utils/studentHelpers';
import { summarizeBalance } from '../utils/tuitionBalance';
import './SearchStudentPage.css';
import '../components/students/GraduateDialog.css';

/** The card of one student: details, editing, tuition state and leaving to the alumni. */
export default function StudentCardPage() {
  const { studentId } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack('/database');
  const toast = useToast();
  const { students, loading, error, updateLocal, removeLocal } = useStudents();
  const { addLocal: addAlumniLocal } = useAlumni();
  const [showGraduate, setShowGraduate] = useState(false);
  const [showTuition, setShowTuition] = useState(false);

  const student = useMemo(() => findByIdOrPassport(students, studentId), [students, studentId]);
  const edit = usePersonEdit(student, savePatch);
  const { editing, draft, saving } = edit;

  const { balance, loading: balanceLoading, refresh: refreshBalance } = useStudentTuition(student?.id ?? '');
  const tuition = summarizeBalance(balance);

  async function savePatch(patch: Partial<Student>) {
    if (!student || Object.keys(patch).length === 0) return;
    const saved = await updateStudent(student.id, patch);
    updateLocal(saved);
    const weddingChanged = 'isEngaged' in patch || 'weddingDate' in patch;
    toast.success(
      weddingChanged && leavesAtWedding(saved) && saved.plannedGraduationDate
        ? `נשמר. ב-${fmtIsoDate(saved.plannedGraduationDate)} התלמיד יעבור לבוגרים אוטומטית`
        : 'הנתונים נשמרו בהצלחה',
    );
  }

  function handleMoved(alumnus: Alumni) {
    if (!student) return;
    removeLocal(student.id);
    addAlumniLocal(alumnus);
    toast.success(`${student.lastName} ${student.firstName} הועבר לרשימת הבוגרים`);
    navigate('/database');
  }

  function handleScheduled(updated: Student) {
    updateLocal(updated);
    setShowGraduate(false);
    toast.success(plannedLeavingMessage(updated));
  }

  if (loading || error || !student) {
    return (
      <div className="search-page with-navbar">
        <div className="search-shell">
          {loading ? (
            <SkeletonProfile label="טוען כרטיס תלמיד..." />
          ) : error ? (
            <>
              <p className="search-error">{error}</p>
              <button className="back-button" onClick={goBack}>חזרה</button>
            </>
          ) : (
            <>
              <p className="search-state">התלמיד לא נמצא</p>
              <button className="back-button" onClick={goBack}>חזרה לחיפוש</button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <motion.div className="search-page with-navbar" initial={false} animate={{ opacity: 1 }}>
      {showGraduate && (
        <GraduateDialog
          student={student}
          onClose={() => setShowGraduate(false)}
          onMoved={handleMoved}
          onScheduled={handleScheduled}
        />
      )}

      <motion.div className="search-shell" variants={cardVariants} initial="hidden" animate="visible">
        <motion.section className="student-profile-card" variants={cardItemVariants}>
          <div className="profile-card-topbar">
            <div className="profile-action-btns">
              {editing ? (
                <>
                  <button className="profile-save-btn" onClick={edit.save} disabled={saving}>
                    {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                    {saving ? 'שומר...' : 'שמור'}
                  </button>
                  <button className="profile-cancel-btn" onClick={edit.cancel}>
                    <X size={16} />
                    בטל
                  </button>
                </>
              ) : (
                <button className="profile-edit-btn" onClick={edit.start}>
                  <Pencil size={16} />
                  ערוך
                </button>
              )}
            </div>
          </div>

          <PlannedLeavingBanner student={student} onChange={() => setShowGraduate(true)} />

          <div className="student-profile-hero">
            <div className="student-photo-placeholder" />
            <div className="student-profile-main">
              {editing ? (
                <div className="profile-name-edit-row">
                  <input
                    className="profile-edit-input profile-name-input"
                    value={draft.lastName ?? ''}
                    onChange={(e) => edit.change({ lastName: e.target.value })}
                    placeholder="שם משפחה"
                  />
                  <input
                    className="profile-edit-input profile-name-input"
                    value={draft.firstName ?? ''}
                    onChange={(e) => edit.change({ firstName: e.target.value })}
                    placeholder="שם פרטי"
                  />
                </div>
              ) : (
                <h2 className="student-profile-name">{student.lastName || '-'} {student.firstName || ''}</h2>
              )}

              <div className="student-profile-secondary">
                <span>ת"ז: {student.passportOrId || '-'}</span>
                <span className="student-profile-dot">•</span>
                {editing ? (
                  <input
                    className="profile-edit-input profile-class-input"
                    value={draft.className ?? ''}
                    onChange={(e) => edit.change({ className: e.target.value })}
                    placeholder="שיעור"
                  />
                ) : (
                  <span>שיעור: {student.className || '-'}</span>
                )}
              </div>
            </div>
          </div>

          {/* always takes its place, so the card does not jump when a message appears */}
          <div className="profile-feedback-slot">
            <AnimatePresence>
              {edit.error && (
                <motion.div
                  className="profile-save-error"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  ✖ {edit.error}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <motion.div className="student-profile-grid" variants={cardVariants}>
            <StudentCardFields student={student} editing={editing} draft={draft} onChange={edit.change} />

            <motion.div className="profile-item profile-item-btn" variants={cardItemVariants}>
              <button className="profile-grid-btn profile-grid-btn--back" onClick={goBack}>חזרה</button>
            </motion.div>

            <motion.div className="profile-item profile-item-btn" variants={cardItemVariants}>
              <button
                className={`profile-grid-btn profile-grid-btn--tuition-${balanceLoading ? 'unset' : tuition.state}`}
                onClick={() => setShowTuition(true)}
              >
                <span className="profile-tuition-label">מצב שכ"ל <ChevronLeft size={14} /></span>
                <span className="profile-tuition-balance">{balanceLoading ? '...' : tuition.label}</span>
              </button>
            </motion.div>

            <motion.div className="profile-item profile-item-btn" variants={cardItemVariants}>
              {editing ? (
                <span className="profile-item-blank">—</span>
              ) : (
                <button className="profile-grid-btn profile-grid-btn--graduate" onClick={() => setShowGraduate(true)}>
                  <GraduationCap size={16} />
                  {student.plannedGraduationDate ? `עוזב ב-${fmtIsoDate(student.plannedGraduationDate)}` : 'עזב'}
                </button>
              )}
            </motion.div>
          </motion.div>
        </motion.section>
      </motion.div>

      {showTuition && (
        <TuitionModal student={student} onClose={() => setShowTuition(false)} onTransactionAdded={refreshBalance} />
      )}
    </motion.div>
  );
}

/** Shown when a date was set on which the student moves to the alumni by itself. */
function PlannedLeavingBanner({ student, onChange }: { student: Student; onChange: () => void }) {
  if (!student.plannedGraduationDate) return null;
  const atWedding = leavesAtWedding(student);

  return (
    <div className="grad-banner" role="note">
      <CalendarClock size={16} />
      <span>
        {atWedding ? 'עזיבה בתאריך החתונה, ' : 'עזיבה מתוכננת ב-'}
        <b>{fmtIsoDate(student.plannedGraduationDate)}</b>. בתאריך הזה התלמיד יעבור לבוגרים אוטומטית.
      </span>
      {atWedding ? (
        <span className="grad-banner-hint">לשינוי: עריכת תאריך החתונה</span>
      ) : (
        <button className="grad-banner-btn" onClick={onChange}>שינוי או ביטול</button>
      )}
    </div>
  );
}
