import { useState } from "react";
import { GraduationCap, Loader2, CalendarClock } from "lucide-react";
import type { Alumni, Student } from "../../types/student";
import { graduateStudent } from "../../api/alumniApi";
import { updateStudent } from "../../api/studentsApi";
import { useDialog } from "../../hooks/useDialog";
import { fmtIsoDate, graduateErrorMessage, isFutureLeavingDate, israelToday } from "../../utils/graduation";
import { leavesAtWedding } from "../../utils/engagement";
import "./GraduateDialog.css";

/**
 * "עזב" dialog, shared by the student card and the database list.
 *  - leaving date today or earlier → the student moves to alumni now
 *  - leaving date in the future   → the date is saved on the student; on that day
 *    the daily job moves him automatically (migration v7)
 *  - a student who already has a planned date can change or cancel it here
 */
export default function GraduateDialog({
  student,
  onClose,
  onMoved,
  onScheduled,
}: {
  student: Student;
  onClose: () => void;
  onMoved: (alumnus: Alumni) => void;
  onScheduled: (updated: Student) => void;
}) {
  const planned = student.plannedGraduationDate || "";
  // engaged with a wedding date: the leaving date is the wedding date (DB rule v10)
  const atWedding = leavesAtWedding(student);
  const [date, setDate] = useState(planned);
  const [busy, setBusy] = useState<"" | "save" | "cancel">("");
  const [error, setError] = useState("");
  const dialogRef = useDialog(() => { if (!busy) onClose(); });

  const today = israelToday();
  const future = isFutureLeavingDate(date, today);
  const unchanged = !!planned && date === planned;
  const name = `${student.lastName} ${student.firstName}`.trim();

  async function confirm() {
    if (!date) { setError("יש להזין תאריך עזיבה"); return; }
    if (atWedding && future) { setError("תאריך העזיבה הוא תאריך החתונה. כדי לשנות אותו, משנים את תאריך החתונה בכרטיס התלמיד."); return; }
    setBusy("save");
    setError("");
    try {
      if (future) {
        onScheduled(await updateStudent(student.id, { plannedGraduationDate: date }));
      } else {
        onMoved(await graduateStudent(student.id, date));
      }
    } catch (err) {
      setError(graduateErrorMessage(err));
      setBusy("");
    }
  }

  async function cancelPlanned() {
    setBusy("cancel");
    setError("");
    try {
      onScheduled(await updateStudent(student.id, { plannedGraduationDate: "" }));
    } catch (err) {
      setError(graduateErrorMessage(err));
      setBusy("");
    }
  }

  return (
    <div className="grad-backdrop" onClick={() => !busy && onClose()}>
      <div ref={dialogRef} aria-label="עזיבה והעברה לבוגרים" className="grad-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="grad-title">{planned ? "עזיבה מתוכננת" : "העברה לבוגרים"}</h3>
        <p className="grad-name">{name}</p>

        {planned && (
          <p className="grad-planned">
            <CalendarClock size={15} />
            {atWedding ? `עזיבה בתאריך החתונה, ${fmtIsoDate(planned)}` : `נקבעה עזיבה ל-${fmtIsoDate(planned)}`}
          </p>
        )}
        {atWedding && (
          <p className="grad-explain grad-explain--future" role="note">
            תאריך העזיבה הוא תאריך החתונה. כדי לשנות אותו, משנים את תאריך החתונה בכרטיס התלמיד.
            אפשר להעביר לבוגרים כבר עכשיו, בבחירת תאריך של היום או מוקדם יותר.
          </p>
        )}

        <label className="grad-label" htmlFor="grad-date">תאריך עזיבה</label>
        <input
          id="grad-date"
          className="grad-date"
          type="date"
          value={date}
          onChange={(e) => { setDate(e.target.value); setError(""); }}
          disabled={!!busy}
        />

        {date && (
          <p className={`grad-explain ${future ? "grad-explain--future" : "grad-explain--now"}`} role="status">
            {future ? (
              <>
                התלמיד יישאר ברשימת התלמידים עד <b>{fmtIsoDate(date)}</b>, ובתחילת אותו יום יעבור אוטומטית לבוגרים.
                עד אז הוא ממשיך להיות מחויב בשכר לימוד כרגיל.
              </>
            ) : (
              <>
                התלמיד יועבר לבוגרים <b>עכשיו</b>, עם תאריך עזיבה {fmtIsoDate(date)}
                {date === today ? " (היום)" : ""}.
              </>
            )}
          </p>
        )}

        {error && <p className="grad-error" role="alert">{error}</p>}

        <div className="grad-actions">
          <button
            className={`grad-btn grad-btn--primary${future ? " grad-btn--future" : ""}`}
            onClick={confirm}
            disabled={!!busy || !date || unchanged || (atWedding && future)}
          >
            {busy === "save" ? <Loader2 size={16} className="spin" /> : future ? <CalendarClock size={16} /> : <GraduationCap size={16} />}
            {busy === "save"
              ? (future ? "שומר..." : "מעביר...")
              : future
                ? (planned ? "עדכן תאריך עזיבה" : "קבע עזיבה")
                : "העבר לבוגרים עכשיו"}
          </button>
          {planned && !atWedding && (
            <button className="grad-btn grad-btn--danger" onClick={cancelPlanned} disabled={!!busy}>
              {busy === "cancel" ? <Loader2 size={16} className="spin" /> : null}
              בטל עזיבה מתוכננת
            </button>
          )}
          <button className="grad-btn" onClick={onClose} disabled={!!busy}>סגור</button>
        </div>
      </div>
    </div>
  );
}
