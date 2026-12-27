import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import type { Student } from "../../types/student";
import { useStudents } from "../../context/StudentsContext";
import { useAuth } from "../../context/AuthContext";
import { useDialog } from "../../hooks/useDialog";
import { BILLING_GAP_LABEL, billingGaps, type BillingGap } from "../../utils/billingSetup";
import { useMissedJobs } from "../../hooks/useMissedJobs";
import { missedJobText, type MissedJob } from "../../utils/automaticJobs";
import "./BillingSetupAlert.css";

const SEEN_KEY = "billingSetupAlertSeen:";
function wasShown(userId: string): boolean {
  try { return sessionStorage.getItem(SEEN_KEY + userId) === "1"; } catch { return false; }
}
function markShown(userId: string) {
  try { sessionStorage.setItem(SEEN_KEY + userId, "1"); } catch { /* storage unavailable */ }
}

interface Row { student: Student; gaps: BillingGap[] }

/**
 * Navbar badge + dialog: automatic jobs that did not run, and students whose tuition
 * setup is incomplete.
 * The badge stays while any exist; the dialog opens by itself once per login session.
 * It only reports: values are filled in by a person, student by student.
 */
export default function BillingSetupAlert() {
  const { user } = useAuth();
  // keyed: a different user logging in on the same tab starts fresh
  return user ? <AlertForUser key={user.id} userId={user.id} /> : null;
}

function AlertForUser({ userId }: { userId: string }) {
  const { students, loading } = useStudents();
  const rows = useMemo<Row[]>(
    () => students.map((student) => ({ student, gaps: billingGaps(student) })).filter((r) => r.gaps.length > 0),
    [students],
  );
  const jobs = useMissedJobs();
  // a newly missed job opens the dialog again, even if it was already shown in this session
  const jobsKey = `${userId}:${jobs.map((m) => m.job + m.month).join(",")}`;
  const [auto, setAuto] = useState(() => !wasShown(userId));
  const [closedJobs, setClosedJobs] = useState("");
  const [manual, setManual] = useState(false);
  const count = rows.length + jobs.length;
  const autoRows = auto && !loading && rows.length > 0;
  const autoJobs = jobs.length > 0 && closedJobs !== jobsKey && !wasShown(jobsKey);
  const [opened, setOpened] = useState(false);
  if (!opened && (autoRows || autoJobs)) setOpened(true);
  const open = count > 0 && (manual || opened);

  useEffect(() => {
    if (!open) return;
    if (rows.length > 0) markShown(userId);
    if (jobs.length > 0) markShown(jobsKey);
  }, [open, userId, jobsKey, rows.length, jobs.length]);

  if (count === 0) return null;

  const label = [
    jobs.length > 0 ? "פעולה אוטומטית לא בוצעה" : "",
    rows.length > 0 ? `ל-${rows.length} תלמידים חסרים פרטי גבייה` : "",
  ].filter(Boolean).join(". ");
  const close = () => { setManual(false); setAuto(false); setOpened(false); setClosedJobs(jobsKey); };
  return (
    <>
      <button type="button" className="billing-alert-badge" title={label} aria-label={label} onClick={() => setManual(true)}>
        <AlertTriangle size={14} /> {count}
      </button>
      {/* portal: the navbar clips its content and traps position:fixed children */}
      {open && createPortal(<AlertDialog rows={rows} jobs={jobs} onClose={close} />, document.body)}
    </>
  );
}

function AlertDialog({ rows, jobs, onClose }: { rows: Row[]; jobs: MissedJob[]; onClose: () => void }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const title = jobs.length > 0 ? "דורש טיפול" : "תלמידים שחסרים להם פרטי גבייה";

  return (
    <div className="billing-alert-backdrop" onClick={onClose}>
      <div ref={ref} className="billing-alert-card" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3 className="billing-alert-title"><AlertTriangle size={20} /> {title}</h3>
        {jobs.length > 0 && (
          <>
            <h4 className="billing-alert-group">פעולות אוטומטיות שלא בוצעו</h4>
            <ul className="billing-alert-list">
              {jobs.map((m) => <li key={m.job + m.month}><b>{missedJobText(m)}</b></li>)}
            </ul>
            <p className="billing-alert-hint">
              יש לפנות למי שמטפל במערכת.
              {jobs.some((m) => m.job === "billing") && " לא להוסיף חיובים ידנית, כדי שלא ייווצר חיוב כפול."}
            </p>
          </>
        )}
        {rows.length > 0 && <>
        <h4 className="billing-alert-group">{jobs.length > 0 ? "תלמידים שחסרים להם פרטי גבייה, ולא יחויבו" : "לא יחויבו בחיוב החודשי"} ({rows.length})</h4>
        <ul className="billing-alert-list">
          {rows.map(({ student: s, gaps }) => (
            <li key={s.id}>
              <Link to={`/student/${encodeURIComponent(s.passportOrId || s.id)}`} onClick={onClose}>{s.lastName} {s.firstName}</Link>
              <span>חסר: {gaps.map((g) => BILLING_GAP_LABEL[g]).join(", ")}</span>
            </li>
          ))}
        </ul>
        <p className="billing-alert-hint">
          מחיר אפשר למלא ב<Link to="/payments" onClick={onClose}>עמוד התשלומים</Link>.
          תאריך תחילת גבייה ב<Link to="/edit" onClick={onClose}>עמוד העריכה</Link>.
          מטבע בכרטיס התלמיד, בחלון שכר הלימוד.
        </p>
        </>}
        <button type="button" className="billing-alert-close" onClick={onClose}>סגירה</button>
      </div>
    </div>
  );
}
