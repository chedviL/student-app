import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { Pencil, X, Check, Loader2, GraduationCap, ChevronLeft, CalendarClock } from "lucide-react";
import { useStudents } from "../context/StudentsContext";
import { useAlumni } from "../context/AlumniContext";
import { updateStudent } from "../api/studentsApi";
import { diffStudent } from "../utils/studentHelpers";
import type { Alumni, Student } from "../types/student";
import GraduateDialog from "../components/students/GraduateDialog";
import { EngagementEdit, EngagementView } from "../components/students/Engagement";
import { leavesAtWedding } from "../utils/engagement";
import { fmtIsoDate } from "../utils/graduation";
import { useStudentTuition } from "../hooks/useStudentTuition";
import { TuitionModal } from "../components/tuition/TuitionModal";
import { formatDate } from "../utils/dateHelpers";
import "./SearchStudentPage.css";
import "../components/students/GraduateDialog.css";
import { useGoBack } from '../hooks/useGoBack';
import { useToast } from "../context/ToastContext";
import { SkeletonProfile } from "../components/common/Skeleton";

function fmtDate(val: string | undefined): string {
  if (!val) return "";
  if (val.includes(".")) return val;
  const m = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  const m2 = val.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m2) return `${m2[2].padStart(2,"0")}.${m2[1].padStart(2,"0")}.${m2[3]}`;
  const n = Number(val);
  if (!isNaN(n) && n > 1000 && n < 100000) {
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + n * 86400000);
    const d = String(date.getDate()).padStart(2, "0");
    const mo = String(date.getMonth() + 1).padStart(2, "0");
    const y = date.getFullYear();
    return `${d}.${mo}.${y}`;
  }
  return val;
}

// ─── animation variants ───────────────────────────────────────────────────────

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { delayChildren: 0, staggerChildren: 0.03 } },
};
const itemVariants = {
  hidden: { y: 16, opacity: 0 },
  visible: { y: 0, opacity: 1, transition: { duration: 0.2 } },
};

// ─── field definitions ────────────────────────────────────────────────────────

type FieldDef = { key: keyof Student; label: string; type?: "text" | "email" | "tel" };

const DISPLAY_FIELDS: FieldDef[] = [
  { key: "fatherName",         label: "שם האב" },
  { key: "fatherPhone",        label: "טלפון אב",  type: "tel" },
  { key: "homePhone",          label: "טלפון בית", type: "tel" },
  { key: "city",               label: "עיר" },
  { key: "street",             label: "רחוב" },
  { key: "email",              label: "מייל",      type: "email" },
  { key: "age",                label: "גיל" },
  { key: "community",          label: "קהילה" },
  { key: "paymentStatusNotes", label: "הערה" },
  { key: "tuitionStartDate",   label: "תחילת גבייה" },
];

// 12 data fields + 1 birthdate = 13 fields, rows 14+15 = action buttons

// ─── helper: render value in view mode ───────────────────────────────────────

function renderValue(
  field: FieldDef,
  student: Student,
  copied: string | null,
  onCopy: (v: string, key: string) => void
) {
  const val = student[field.key] as string | undefined;

  if (field.key === "tuitionStartDate") {
    return <span className="profile-value">{formatDate(val ?? null)}</span>;
  }

  if (field.type === "email" && val) {
    return (
      <a
        href={`https://mail.google.com/mail/?view=cm&to=${val}`}
        target="_blank"
        rel="noreferrer"
        className="profile-value"
        style={{ fontSize: 15, direction: "ltr", unicodeBidi: "isolate" }}
      >
        {val}
      </a>
    );
  }

  if (field.type === "tel" && val) {
    return (
      <span
        className="profile-value phone-copy"
        onClick={() => onCopy(val, field.key)}
        title="לחץ להעתקה"
      >
        {copied === field.key ? "✔ הועתק!" : val}
      </span>
    );
  }

  return <span className="profile-value">{val || "-"}</span>;
}

// ─── main component ───────────────────────────────────────────────────────────

export default function StudentCardPage() {
  const { studentId } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack("/database");
  const { students, loading, error, updateLocal, removeLocal } = useStudents();
  const { addLocal: addAlumniLocal } = useAlumni();

  const [copied, setCopied]           = useState<string | null>(null);
  const [editMode, setEditMode]       = useState(false);
  const [draft, setDraft]             = useState<Partial<Student>>({});
  const [saving, setSaving]           = useState(false);
  const [saveError, setSaveError]     = useState("");
  const toast = useToast();
  const [graduateOpen, setGraduateOpen]       = useState(false);
  const [showTuition, setShowTuition]         = useState(false);

  const student = useMemo(
    () =>
      students.find(
        (s) => {
          const sid = String(studentId || "");
          if (s.passportOrId && String(s.passportOrId) === sid) return true;
          if (String(s.id) === sid) return true;
          return false;
        }
      ) ?? null,
    [students, studentId]
  );

  const { balance, loading: balLoading, refresh: refreshBalance } = useStudentTuition(student?.id ?? '');
  const tuitionCurrency = balance?.currency ?? null;
  const tuitionBal = balance?.currentBalance ?? 0;
  const tuitionSym = tuitionCurrency === 'USD' ? '$' : '₪';
  const tuitionLabel =
    balLoading
      ? '...'
      : !tuitionCurrency || balance?.status === 'no_currency'
      ? 'לא הוגדר'
      : tuitionBal === 0
      ? `0 ${tuitionSym}`
      : `${tuitionBal > 0 ? '+' : ''}${tuitionBal.toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${tuitionSym}`;
  const tuitionBtnColor =
    balLoading || !tuitionCurrency || balance?.status === 'no_currency'
      ? { bg: 'linear-gradient(180deg,#f5f5f5,#e0e0e0)', color: '#666', border: '1px solid #ccc' }
      : tuitionBal < 0
      ? { bg: 'linear-gradient(180deg,#ffebee,#ef9a9a)', color: '#b71c1c', border: '1px solid rgba(198,40,40,0.4)' }
      : { bg: 'linear-gradient(180deg,#e8f5e9,#a5d6a7)', color: '#1b5e20', border: '1px solid rgba(46,125,50,0.4)' };

  function copyPhone(phone: string, key: string) {
    navigator.clipboard.writeText(phone);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }

  function enterEdit() {
    if (!student) return;
    setDraft({ ...student });
    setSaveError("");
    setEditMode(true);
  }

  function cancelEdit() {
    setEditMode(false);
    setDraft({});
    setSaveError("");
  }

  async function saveEdit() {
    if (!student) return;
    setSaving(true);
    setSaveError("");
    try {
      const patch = diffStudent(student, draft);
      if (Object.keys(patch).length === 0) {
        setEditMode(false);
        setDraft({});
        return;
      }
      const saved = await updateStudent(student.id, patch);
      // עדכון מיידי ב-Context — בלי המתנה ל-Realtime
      updateLocal(saved);
      toast.success(
        ("isEngaged" in patch || "weddingDate" in patch) && leavesAtWedding(saved) && saved.plannedGraduationDate
          ? `נשמר. ב-${fmtIsoDate(saved.plannedGraduationDate)} התלמיד יעבור לבוגרים אוטומטית`
          : "הנתונים נשמרו בהצלחה"
      );
      setEditMode(false);
      setDraft({});
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "שגיאה בשמירה");
    } finally {
      setSaving(false);
    }
  }

  function handleMoved(alumnus: Alumni) {
    if (!student) return;
    removeLocal(student.id);
    addAlumniLocal(alumnus);
    toast.success(`${student.lastName} ${student.firstName} הועבר לרשימת הבוגרים`);
    navigate("/database");
  }

  function handleScheduled(updated: Student) {
    updateLocal(updated);
    setGraduateOpen(false);
    toast.success(
      updated.plannedGraduationDate
        ? `נקבעה עזיבה ל-${fmtIsoDate(updated.plannedGraduationDate)}. בתאריך הזה ${updated.lastName} ${updated.firstName} יעבור לבוגרים אוטומטית`
        : `העזיבה המתוכננת של ${updated.lastName} ${updated.firstName} בוטלה`
    );
  }

  // ── loading / error / not-found states ──────────────────────────────────────

  if (loading) {
    return (
      <div className="search-page with-navbar">
        <div className="search-shell">
          <SkeletonProfile label="טוען כרטיס תלמיד..." />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="search-page with-navbar">
        <div className="search-shell">
          <p className="search-error">{error}</p>
          <button className="back-button" onClick={goBack}>חזרה</button>
        </div>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="search-page with-navbar">
        <div className="search-shell">
          <p className="search-state">התלמיד לא נמצא</p>
          <button className="back-button" onClick={goBack}>חזרה לחיפוש</button>
        </div>
      </div>
    );
  }

  // ── main render ──────────────────────────────────────────────────────────────

  return (
    <motion.div
      className="search-page with-navbar"
      initial={false}
      animate={{ opacity: 1 }}
    >
      {graduateOpen && student && (
        <GraduateDialog
          student={student}
          onClose={() => setGraduateOpen(false)}
          onMoved={handleMoved}
          onScheduled={handleScheduled}
        />
      )}
      <motion.div
        className="search-shell"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.section className="student-profile-card" variants={itemVariants}>

          {/* ── Action buttons row ──────────────────────────────────────────── */}
          <div className="profile-card-topbar">
            <div className="profile-action-btns">
              {!editMode ? (
                <>
                  <button className="profile-edit-btn" onClick={enterEdit}>
                    <Pencil size={16} />
                    ערוך
                  </button>
                </>
              ) : (
                <>
                  <button className="profile-save-btn" onClick={saveEdit} disabled={saving}>
                    {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                    {saving ? "שומר..." : "שמור"}
                  </button>
                  <button className="profile-cancel-btn" onClick={cancelEdit}>
                    <X size={16} />
                    בטל
                  </button>
                </>
              )}
            </div>
          </div>

          {student.plannedGraduationDate && (
            <div className="grad-banner" role="note">
              <CalendarClock size={16} />
              <span>
                {leavesAtWedding(student) ? "עזיבה בתאריך החתונה, " : "עזיבה מתוכננת ב-"}
                <b>{fmtIsoDate(student.plannedGraduationDate)}</b>. בתאריך הזה התלמיד יעבור לבוגרים אוטומטית.
              </span>
              {leavesAtWedding(student) ? (
                <span className="grad-banner-hint">לשינוי: עריכת תאריך החתונה</span>
              ) : (
                <button className="grad-banner-btn" onClick={() => setGraduateOpen(true)}>שינוי או ביטול</button>
              )}
            </div>
          )}

          {/* ── Hero ────────────────────────────────────────────────────────── */}
          <div className="student-profile-hero">
            <div className="student-photo-placeholder" />

            <div className="student-profile-main">
              {editMode ? (
                <div className="profile-name-edit-row">
                  <input
                    className="profile-edit-input profile-name-input"
                    value={draft.lastName ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, lastName: e.target.value }))}
                    placeholder="שם משפחה"
                  />
                  <input
                    className="profile-edit-input profile-name-input"
                    value={draft.firstName ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, firstName: e.target.value }))}
                    placeholder="שם פרטי"
                  />
                </div>
              ) : (
                <h2 className="student-profile-name">
                  {student.lastName || "-"} {student.firstName || ""}
                </h2>
              )}

              <div className="student-profile-secondary">
                <span>ת"ז: {student.passportOrId || "-"}</span>
                <span className="student-profile-dot">•</span>
                {editMode ? (
                  <input
                    className="profile-edit-input profile-class-input"
                    value={draft.className ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, className: e.target.value }))}
                    placeholder="שיעור"
                  />
                ) : (
                  <span>שיעור: {student.className || "-"}</span>
                )}
              </div>
            </div>
          </div>

          {/* ── Feedback banner — תמיד תופס מקום, רק הנראות משתנה ── */}
          <div className="profile-feedback-slot">
            <AnimatePresence>
              {saveError && (
                <motion.div
                  className="profile-save-error"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  ✖ {saveError}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Unified grid: 12 data fields + birthdate + 2 action buttons ─── */}
          <motion.div className="student-profile-grid" variants={containerVariants}>
            {/* Data fields */}
            {DISPLAY_FIELDS.map((field) => (
              <motion.div className="profile-item" key={field.key} variants={itemVariants}>
                <span className="profile-label">{field.label}</span>
                {editMode ? (
                  <input
                    className="profile-edit-input"
                    type={field.type ?? "text"}
                    value={(draft[field.key] as string) ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, [field.key]: e.target.value }))}
                    placeholder={field.label}
                    dir={field.type === "tel" ? "ltr" : field.type === "email" ? "ltr" : undefined}
                  />
                ) : (
                  renderValue(field, student, copied, copyPhone)
                )}
              </motion.div>
            ))}

            {/* תאריך לידה — עברי ולועזי באותו תא */}
            <motion.div className="profile-item" variants={itemVariants}>
              <span className="profile-label">תאריך לידה</span>
              {editMode ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, width: "100%" }}>
                  <input
                    className="profile-edit-input"
                    value={draft.hebrewDate ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, hebrewDate: e.target.value }))}
                    placeholder="עברי"
                  />
                  <input
                    className="profile-edit-input"
                    value={draft.gregorianDate ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, gregorianDate: e.target.value }))}
                    placeholder="לועזי"
                  />
                </div>
              ) : (
                <span className="profile-value" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {student.hebrewDate && <span>{student.hebrewDate}</span>}
                  {student.gregorianDate && <span style={{ direction: "ltr", unicodeBidi: "isolate", fontSize: 14 }}>{fmtDate(student.gregorianDate)}</span>}
                  {!student.hebrewDate && !student.gregorianDate && "-"}
                </span>
              )}
            </motion.div>

            {/* אירוסין — מוצג רק כשהעדכון במסד הנתונים הותקן */}
            {student.isEngaged !== undefined && (
              <motion.div className="profile-item" variants={itemVariants}>
                <span className="profile-label">אירוסין</span>
                {editMode ? (
                  <EngagementEdit draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
                ) : (
                  <EngagementView student={student} />
                )}
              </motion.div>
            )}

            {/* מקורות תקציב */}
            <motion.div className="profile-item" variants={itemVariants}>
              <span className="profile-label">מקורות תקציב</span>
              <span className="profile-value" style={{ display: "flex", flexDirection: "column", gap: 6 }}>

                {/* חינוך */}
                {editMode ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      className="profile-edit-input"
                      value={draft.education ?? ""}
                      onChange={(e) => setDraft((d) => ({ ...d, education: e.target.value }))}
                      placeholder="חינוך"
                      style={{ flex: 1 }}
                    />
                  </span>
                ) : (
                  <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    {student.education
                      ? <Check size={13} strokeWidth={3} style={{ color: "#2e7d32", flexShrink: 0 }} />
                      : <X size={13} strokeWidth={3} style={{ color: "#c62828", flexShrink: 0 }} />
                    }
                    <span style={{ color: student.education ? "#2e7d32" : "#c62828", fontWeight: student.education ? 700 : 400 }}>חינוך</span>
                  </span>
                )}

                {/* דתות */}
                {editMode ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      className="profile-edit-input"
                      value={draft.religion ?? ""}
                      onChange={(e) => setDraft((d) => ({ ...d, religion: e.target.value }))}
                      placeholder="דתות"
                      style={{ flex: 1 }}
                    />
                  </span>
                ) : (
                  <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    {student.religion
                      ? <Check size={13} strokeWidth={3} style={{ color: "#2e7d32", flexShrink: 0 }} />
                      : <X size={13} strokeWidth={3} style={{ color: "#c62828", flexShrink: 0 }} />
                    }
                    <span style={{ color: student.religion ? "#2e7d32" : "#c62828", fontWeight: student.religion ? 700 : 400 }}>דתות</span>
                  </span>
                )}

              </span>
            </motion.div>

            {/* כפתור חזרה */}
            <motion.div className="profile-item profile-item-btn" variants={itemVariants}>
              <button className="profile-grid-btn profile-grid-btn--back" onClick={goBack}>
                חזרה
              </button>
            </motion.div>

            {/* כפתור מצב שכ"ל */}
            <motion.div className="profile-item profile-item-btn" variants={itemVariants}>
              <button
                className="profile-grid-btn"
                onClick={() => setShowTuition(true)}
                style={{ background: tuitionBtnColor.bg, color: tuitionBtnColor.color, border: tuitionBtnColor.border }}
              >
                <span className="profile-tuition-label" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  מצב שכ"ל <ChevronLeft size={14} />
                </span>
                <span className="profile-tuition-balance">{tuitionLabel}</span>
              </button>
            </motion.div>

            {/* כפתור עזב / ריק במצב עריכה */}
            <motion.div className="profile-item profile-item-btn" variants={itemVariants}>
              {!editMode ? (
                <button
                  className="profile-grid-btn profile-grid-btn--graduate"
                  onClick={() => setGraduateOpen(true)}
                >
                  <GraduationCap size={16} />
                  {student.plannedGraduationDate ? `עוזב ב-${fmtIsoDate(student.plannedGraduationDate)}` : "עזב"}
                </button>
              ) : (
                <span style={{ color: "transparent" }}>—</span>
              )}
            </motion.div>

          </motion.div>

        </motion.section>
      </motion.div>

      {/* ── Tuition modal ─────────────────────────────────────────────── */}
      {showTuition && (
        <TuitionModal student={student} onClose={() => setShowTuition(false)} onTransactionAdded={refreshBalance} />
      )}
    </motion.div>
  );
}