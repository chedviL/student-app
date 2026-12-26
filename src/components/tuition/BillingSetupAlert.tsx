import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import type { Student } from "../../types/student";
import { useStudents } from "../../context/StudentsContext";
import { useAuth } from "../../context/AuthContext";
import { useDialog } from "../../hooks/useDialog";
import { BILLING_GAP_LABEL, billingGaps, isSkippedByBilling, type BillingGap } from "../../utils/billingSetup";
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
 * Navbar badge + dialog listing students whose tuition setup is incomplete.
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
  const [auto, setAuto] = useState(() => !wasShown(userId));
  const [manual, setManual] = useState(false);
  const open = rows.length > 0 && (manual || (auto && !loading));

  useEffect(() => {
    if (open) markShown(userId);
  }, [open, userId]);

  if (rows.length === 0) return null;

  const label = `ל-${rows.length} תלמידים חסרים פרטי גבייה`;
  return (
    <>
      <button type="button" className="billing-alert-badge" title={label} aria-label={label} onClick={() => setManual(true)}>
        <AlertTriangle size={14} /> {rows.length}
      </button>
      {/* portal: the navbar clips its content and traps position:fixed children */}
      {open && createPortal(<AlertDialog rows={rows} onClose={() => { setManual(false); setAuto(false); }} />, document.body)}
    </>
  );
}

function AlertDialog({ rows, onClose }: { rows: Row[]; onClose: () => void }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const skipped = rows.filter((r) => isSkippedByBilling(r.gaps));
  const noMethod = rows.filter((r) => !isSkippedByBilling(r.gaps));

  return (
    <div className="billing-alert-backdrop" onClick={onClose}>
      <div ref={ref} className="billing-alert-card" aria-label="תלמידים שחסרים להם פרטי גבייה" onClick={(e) => e.stopPropagation()}>
        <h3 className="billing-alert-title"><AlertTriangle size={20} /> תלמידים שחסרים להם פרטי גבייה</h3>
        <Group title="לא יחויבו בחיוב החודשי" rows={skipped} onClose={onClose} />
        <Group title="יחויבו, אבל לא יירשם להם תשלום אוטומטי" rows={noMethod} onClose={onClose} />
        <p className="billing-alert-hint">
          מחיר ואמצעי תשלום אפשר למלא ב<Link to="/payments" onClick={onClose}>עמוד התשלומים</Link>.
          תאריך תחילת גבייה ב<Link to="/edit" onClick={onClose}>עמוד העריכה</Link>.
          מטבע בכרטיס התלמיד, בחלון שכר הלימוד.
        </p>
        <button type="button" className="billing-alert-close" onClick={onClose}>סגירה</button>
      </div>
    </div>
  );
}

function Group({ title, rows, onClose }: { title: string; rows: Row[]; onClose: () => void }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h4 className="billing-alert-group">{title} ({rows.length})</h4>
      <ul className="billing-alert-list">
        {rows.map(({ student: s, gaps }) => (
          <li key={s.id}>
            <Link to={`/student/${s.passportOrId || s.id}`} onClick={onClose}>{s.lastName} {s.firstName}</Link>
            <span>חסר: {gaps.map((g) => BILLING_GAP_LABEL[g]).join(", ")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
