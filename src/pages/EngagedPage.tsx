import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Gem, CalendarDays, CalendarX2, Plus, Download, Pencil, Check, X, Loader2, ChevronLeft, GraduationCap, Info } from "lucide-react";
import { useStudents } from "../context/StudentsContext";
import { useAlumni } from "../context/AlumniContext";
import { updateStudent } from "../api/studentsApi";
import { exportToExcel, todayStr } from "../utils/excelExport";
import { fmtIsoDate, israelToday } from "../utils/graduation";
import { daysUntil, hebrewDateLabel, hebrewMonthLabel } from "../utils/engagement";
import { usePersistentState } from "../hooks/usePersistentState";
import { useToast } from "../context/ToastContext";
import { SkeletonTable } from "../components/common/Skeleton";
import { HebrewDateInput } from "../components/students/HebrewDateInput";
import type { Student } from "../types/student";
import "./DatabasePage.css";
import "./EngagedPage.css";

const fullName = (s: Pick<Student, "lastName" | "firstName">) => `${s.lastName || ""} ${s.firstName || ""}`.trim();

function whenLabel(date: string, today: string): string {
  const d = daysUntil(date, today);
  if (d === 0) return "היום";
  if (d === 1) return "מחר";
  if (d < 0) return "התאריך עבר";
  return `בעוד ${d} ימים`;
}

/** Text that matches a student by name or ID. */
function matches(s: Student, q: string): boolean {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${s.lastName || ""} ${s.firstName || ""} ${s.passportOrId || ""} ${s.className || ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

export default function EngagedPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { students, loading, error, updateLocal } = useStudents();
  const { alumni } = useAlumni();
  const today = israelToday();

  const [query, setQuery] = usePersistentState("view:engaged:query", "");
  const [editId, setEditId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // the engagement columns exist only after the DB update (v9) is installed
  const installed = students.some((s) => s.isEngaged !== undefined);

  const engaged = useMemo(() => students.filter((s) => s.isEngaged === true), [students]);
  const shown = useMemo(() => (query.trim() ? engaged.filter((s) => matches(s, query)) : engaged), [engaged, query]);

  const withDate = useMemo(
    () => shown.filter((s) => !!s.weddingDate).sort((a, b) => (a.weddingDate as string).localeCompare(b.weddingDate as string) || fullName(a).localeCompare(fullName(b), "he")),
    [shown],
  );
  const noDate = useMemo(() => shown.filter((s) => !s.weddingDate).sort((a, b) => fullName(a).localeCompare(fullName(b), "he")), [shown]);

  // weddings grouped by Hebrew month
  const groups = useMemo(() => {
    const out: { label: string; rows: Student[] }[] = [];
    for (const s of withDate) {
      const label = hebrewMonthLabel(s.weddingDate) || fmtIsoDate(s.weddingDate).slice(3);
      const last = out[out.length - 1];
      if (last && last.label === label) last.rows.push(s);
      else out.push({ label, rows: [s] });
    }
    return out;
  }, [withDate]);

  const recentlyMarried = useMemo(() => {
    const from = new Date(`${today}T00:00:00Z`); from.setUTCDate(from.getUTCDate() - 180);
    const fromIso = from.toISOString().slice(0, 10);
    return alumni
      .filter((a) => a.isEngaged === true && a.weddingDate && a.weddingDate >= fromIso && a.weddingDate <= today)
      .sort((a, b) => (b.weddingDate as string).localeCompare(a.weddingDate as string));
  }, [alumni, today]);

  const stats = useMemo(() => {
    const in30 = engaged.filter((s) => s.weddingDate && daysUntil(s.weddingDate, today) >= 0 && daysUntil(s.weddingDate, today) <= 30).length;
    return { total: engaged.length, in30, noDate: engaged.filter((s) => !s.weddingDate).length };
  }, [engaged, today]);

  async function save(s: Student, patch: Partial<Student>, message: (saved: Student) => string) {
    setBusyId(s.id);
    try {
      const saved = await updateStudent(s.id, patch);
      updateLocal(saved);
      toast.success(message(saved));
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "שגיאה בשמירה");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function saveDate(s: Student) {
    if ((editDate || null) === (s.weddingDate || null)) { setEditId(null); return; }
    const ok = await save(s, { weddingDate: editDate || null }, (saved) =>
      saved.weddingDate
        ? `תאריך החתונה של ${fullName(saved)} עודכן ל-${fmtIsoDate(saved.weddingDate)}. בתאריך הזה יעבור לבוגרים`
        : `תאריך החתונה של ${fullName(saved)} נמחק`);
    if (ok) setEditId(null);
  }

  async function removeEngagement(s: Student) {
    const ok = await save(s, { isEngaged: false, weddingDate: null }, (saved) => `הסימון "מאורס" של ${fullName(saved)} בוטל`);
    if (ok) setConfirmRemoveId(null);
  }

  function handleExport() {
    const rows = [...withDate, ...noDate].map((s) => ({
      ...s,
      weddingHebrew: hebrewDateLabel(s.weddingDate),
      when: s.weddingDate ? whenLabel(s.weddingDate, today) : "",
    }));
    exportToExcel(
      rows as unknown as Record<string, unknown>[],
      [
        { key: "lastName", label: "משפחה" },
        { key: "firstName", label: "שם" },
        { key: "className", label: "שיעור" },
        { key: "boarding", label: "פנימייה" },
        { key: "passportOrId", label: 'ת"ז' },
        { key: "weddingDate", label: "תאריך חתונה", type: "date" },
        { key: "weddingHebrew", label: "תאריך עברי" },
        { key: "when", label: "מתי" },
      ],
      "מאורסים",
      `מאורסים_${todayStr()}.xlsx`,
    )
      .then(() => toast.success("הקובץ ירד בהצלחה"))
      .catch(() => toast.error("הייצוא נכשל, נסה שוב"));
  }

  function row(s: Student, idx: number) {
    const editing = editId === s.id;
    const busy = busyId === s.id;
    const d = s.weddingDate ? daysUntil(s.weddingDate, today) : null;
    const soon = d !== null && d <= 7;
    return (
      <tr key={s.id} className={`db-row eng-row${soon ? " eng-row--soon" : ""}`}>
        <td className="db-td-num">{idx + 1}</td>
        <td className="db-td eng-name" data-label="משפחה">{s.lastName}</td>
        <td className="db-td eng-first" data-label="שם">{s.firstName}</td>
        <td className="db-td eng-class" data-label="שיעור">
          {s.className || "—"}
          {s.boarding && <span className="eng-board-inline">· פנימייה: {s.boarding}</span>}
        </td>
        <td className="db-td eng-boarding" data-label="פנימייה">{s.boarding || "—"}</td>
        <td className="db-td eng-date-cell" data-label="תאריך חתונה">
          {editing ? (
            <span className="eng-inline-edit">
              <HebrewDateInput idPrefix={`wed-${s.id}`} gregorianClassName="eng-date-input" autoFocus
                value={editDate || null}
                onChange={(iso) => setEditDate(iso || "")}
                onKeyDown={(e) => { if (e.key === "Enter") saveDate(s); if (e.key === "Escape") setEditId(null); }} />
              <button className="eng-icon-btn eng-icon-btn--ok" onClick={() => saveDate(s)} disabled={busy} title="שמור">
                {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
              </button>
              <button className="eng-icon-btn" onClick={() => setEditId(null)} disabled={busy} title="בטל"><X size={14} /></button>
            </span>
          ) : (
            <button className="eng-date-btn" onClick={() => { setEditId(s.id); setEditDate(s.weddingDate || ""); setConfirmRemoveId(null); }} title="שינוי תאריך החתונה">
              {s.weddingDate ? <b dir="ltr">{fmtIsoDate(s.weddingDate)}</b> : <span className="eng-missing">להוסיף תאריך</span>}
              <Pencil size={12} />
            </button>
          )}
          {editing && editDate && editDate <= today && (
            <span className="eng-warn">התאריך היום או שכבר עבר: התלמיד יעבור לבוגרים הלילה</span>
          )}
        </td>
        <td className={`db-td eng-heb${s.weddingDate ? "" : " eng-heb--empty"}`} data-label="תאריך עברי">{s.weddingDate ? hebrewDateLabel(s.weddingDate) : "—"}</td>
        <td className="db-td eng-when-cell" data-label="מתי">
          {s.weddingDate ? <span className={`eng-when${soon ? " eng-when--soon" : ""}${d !== null && d <= 1 ? " eng-when--now" : ""}`}>{whenLabel(s.weddingDate, today)}</span> : <span className="eng-when eng-when--none">אין תאריך</span>}
        </td>
        <td className="db-td-link eng-actions">
          <button className="eng-card-btn" onClick={() => navigate(`/student/${encodeURIComponent(s.passportOrId || s.id)}`)} title="לכרטיס התלמיד">כרטיס <ChevronLeft size={14} /></button>
          {confirmRemoveId === s.id ? (
            <span className="eng-confirm">
              <span>לבטל את הסימון?</span>
              <button className="eng-small-btn eng-small-btn--danger" onClick={() => removeEngagement(s)} disabled={busy}>
                {busy ? <Loader2 size={13} className="spin" /> : null} כן, לבטל
              </button>
              <button className="eng-small-btn" onClick={() => setConfirmRemoveId(null)} disabled={busy}>לא</button>
            </span>
          ) : (
            <button className="eng-small-btn eng-remove-btn" onClick={() => { setConfirmRemoveId(s.id); setEditId(null); }} title="ביטול הסימון מאורס">
              ביטול סימון
            </button>
          )}
        </td>
      </tr>
    );
  }

  const head = (
    <thead>
      <tr>
        <th className="db-th-row-num">#</th>
        <th>משפחה</th><th>שם</th><th>שיעור</th><th>פנימייה</th>
        <th>תאריך חתונה</th><th>תאריך עברי</th><th>מתי</th><th>פעולות</th>
      </tr>
    </thead>
  );

  let n = 0;
  return (
    <div className="db-page with-navbar eng-page">
      <div className="db-shell">
        <div className="db-header">
          <h1 className="db-title">מאורסים</h1>
          {!loading && !error && installed && (
            <div className="db-stats-row">
              <span className="db-stat-card"><span className="db-stat-icon"><Gem size={15} /></span><span className="db-stat-value">{stats.total}</span><span className="db-stat-label">מאורסים</span></span>
              <span className="db-stat-card"><span className="db-stat-icon"><CalendarDays size={15} /></span><span className="db-stat-value">{stats.in30}</span><span className="db-stat-label">חתונות בחודש הקרוב</span></span>
              <span className="db-stat-card"><span className="db-stat-icon"><CalendarX2 size={15} /></span><span className="db-stat-value">{stats.noDate}</span><span className="db-stat-label">בלי תאריך</span></span>
            </div>
          )}
        </div>

        {loading && <SkeletonTable />}
        {error && <p className="search-error">{error}</p>}
        {!loading && !error && !installed && (
          <p className="eng-empty">העדכון במסד הנתונים עוד לא הותקן. פנו למנהלת המערכת.</p>
        )}

        {!loading && !error && installed && (
          <>
            <div className="db-toolbar">
              <div className="db-toolbar-row">
                {engaged.length > 0 && <input className="db-search" placeholder="חיפוש מאורס לפי שם, ת״ז או שיעור..." value={query} onChange={(e) => setQuery(e.target.value)} />}
                <button className="db-add-btn" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
                  <Plus size={15} /> הוספת מאורס
                </button>
                <button className="db-export-btn" onClick={handleExport} disabled={engaged.length === 0}>
                  <Download size={15} /> ייצוא
                </button>
              </div>
              {adding && <AddEngaged students={students} today={today} onDone={() => setAdding(false)} onSaved={updateLocal} />}
              <p className="eng-rule"><Info size={14} /> תאריך החתונה הוא תאריך העזיבה: ביום החתונה התלמיד עובר לבוגרים אוטומטית.</p>
            </div>

            {engaged.length === 0 ? (
              <div className="eng-empty-state">
                <span className="eng-empty-icon"><Gem size={26} /></span>
                <h2>אין כרגע מאורסים</h2>
                <p>כשתלמיד מתארס, מסמנים אותו כאן ומוסיפים תאריך חתונה.<br />ביום החתונה הוא עובר לבוגרים אוטומטית.</p>
                {!adding && (
                  <button className="db-add-btn" onClick={() => { setAdding(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    <Plus size={15} /> הוספת מאורס
                  </button>
                )}
              </div>
            ) : shown.length === 0 ? (
              <p className="eng-empty">לא נמצאו מאורסים לחיפוש הזה.</p>
            ) : (
              <div className="db-table-card">
                <div className="db-table-scroll eng-table-scroll">
                  <table className="db-table eng-table">
                    {head}
                    <tbody>
                      {groups.map((g) => (
                        <FragmentGroup key={g.label} label={g.label} count={g.rows.length}>
                          {g.rows.map((s) => row(s, n++))}
                        </FragmentGroup>
                      ))}
                      {noDate.length > 0 && (
                        <FragmentGroup label="בלי תאריך חתונה" count={noDate.length} muted>
                          {noDate.map((s) => row(s, n++))}
                        </FragmentGroup>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {recentlyMarried.length > 0 && (
              <section className="eng-recent">
                <h2 className="eng-recent-title"><GraduationCap size={16} /> התחתנו בחצי השנה האחרונה ועברו לבוגרים ({recentlyMarried.length})</h2>
                <ul className="eng-recent-list">
                  {recentlyMarried.map((a) => (
                    <li key={a.id}>
                      <button className="eng-recent-item" onClick={() => navigate(`/alumni/${encodeURIComponent(a.passportOrId || a.id)}`)}>
                        <b>{fullName(a)}</b>
                        <span dir="ltr">{fmtIsoDate(a.weddingDate)}</span>
                        <span className="eng-heb-small">{hebrewDateLabel(a.weddingDate)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function FragmentGroup({ label, count, muted, children }: { label: string; count: number; muted?: boolean; children: React.ReactNode }) {
  return (
    <>
      <tr className={`eng-group-row${muted ? " eng-group-row--muted" : ""}`}>
        <td colSpan={9}>{label} <span className="eng-group-count">({count})</span></td>
      </tr>
      {children}
    </>
  );
}

/** Pick a student who is not engaged yet and give a wedding date (optional). */
function AddEngaged({ students, today, onDone, onSaved }: {
  students: Student[]; today: string; onDone: () => void; onSaved: (s: Student) => void;
}) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Student | null>(null);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const options = useMemo(
    () => (q.trim().length < 2 ? [] : students.filter((s) => s.isEngaged !== true && matches(s, q)).slice(0, 8)),
    [students, q],
  );
  const heb = hebrewDateLabel(date);

  async function submit() {
    if (!picked) return;
    setBusy(true);
    try {
      const saved = await updateStudent(picked.id, { isEngaged: true, weddingDate: date || null });
      onSaved(saved);
      toast.success(saved.weddingDate
        ? `${fullName(saved)} סומן כמאורס. ב-${fmtIsoDate(saved.weddingDate)} יעבור לבוגרים אוטומטית`
        : `${fullName(saved)} סומן כמאורס`);
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "שגיאה בשמירה");
      setBusy(false);
    }
  }

  return (
    <div className="eng-add" role="group" aria-label="הוספת מאורס">
      {!picked ? (
        <>
          <input className="db-search eng-add-search" autoFocus placeholder="הקלידו שם או ת״ז של התלמיד..." value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && options.length === 1) setPicked(options[0]); if (e.key === "Escape") onDone(); }} />
          {q.trim().length >= 2 && (
            <ul className="eng-add-options">
              {options.length === 0 && <li className="eng-add-none">לא נמצא תלמיד (או שהוא כבר מסומן כמאורס)</li>}
              {options.map((s) => (
                <li key={s.id}>
                  <button className="eng-add-option" onClick={() => setPicked(s)}>
                    <b>{fullName(s)}</b> <span>{s.className}</span> <span dir="ltr">{s.passportOrId}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button className="eng-small-btn" onClick={onDone}>סגור</button>
        </>
      ) : (
        <div className="eng-add-form">
          <span className="eng-add-picked"><b>{fullName(picked)}</b> {picked.className && `· ${picked.className}`}</span>
          <div className="eng-add-date" role="group" aria-label="תאריך חתונה">
            <span>תאריך חתונה</span>
            <HebrewDateInput idPrefix="add-wedding" gregorianClassName="eng-date-input" autoFocus
              value={date || null} onChange={(iso) => setDate(iso || "")}
              onKeyDown={(e) => { if (e.key === "Enter" && !busy) submit(); }} />
            {heb && <span className="eng-heb-small">{heb}</span>}
          </div>
          {date && date <= today && <span className="eng-warn">התאריך היום או שכבר עבר: התלמיד יעבור לבוגרים הלילה</span>}
          {!date && <span className="eng-heb-small">אפשר לשמור גם בלי תאריך ולהוסיף אותו אחר כך</span>}
          <span className="eng-add-actions">
            <button className="db-add-btn" onClick={submit} disabled={busy}>
              {busy ? <Loader2 size={15} className="spin" /> : <Check size={15} />} שמירה
            </button>
            <button className="eng-small-btn" onClick={() => { setPicked(null); setDate(""); }} disabled={busy}>תלמיד אחר</button>
            <button className="eng-small-btn" onClick={onDone} disabled={busy}>סגור</button>
          </span>
        </div>
      )}
    </div>
  );
}
