import { Fragment, useMemo, useState, useCallback, useRef, useEffect, useDeferredValue } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Users, BookOpen, MapPin, Check, X, Loader2, Pencil, Download, UserPlus, GraduationCap, Copy, CalendarClock, Gem } from "lucide-react";
import { exportToExcel, todayStr } from "../utils/excelExport";
import type { ExportColDef } from "../utils/excelExport";
import { useStudents } from "../context/StudentsContext";
import { useAlumni } from "../context/AlumniContext";
import { updateStudent, createStudent } from "../api/studentsApi";
import { diffStudent } from "../utils/studentHelpers";
import GraduateDialog from "../components/students/GraduateDialog";
import "../components/students/GraduateDialog.css";
import { fmtIsoDate } from "../utils/graduation";
import { EngagementChip } from "../components/students/Engagement";
import { hebrewDateLabel, sortByWedding } from "../utils/engagement";
import type { Alumni, Student } from "../types/student";
import { RankSelect } from "../components/tuition/RankSelect";
import { getAllBalances } from "../api/tuitionApi";
import type { TuitionBalance } from "../types/tuition";
import { balanceKind, balanceText } from "../utils/tuitionBalance";
import "./DatabasePage.css";
import { looksLikePhone, matchesPhone, matchesWords, normalizeText, matchesEmail } from "../utils/searchHelpers";
import { usePersistentState } from "../hooks/usePersistentState";
import { useDialog } from "../hooks/useDialog";
import { useToast } from "../context/ToastContext";
import { useFadeOnChange } from "../hooks/useFadeOnChange";
import { formatDateOrEmpty } from "../utils/dateHelpers";
import { SkeletonTable } from "../components/common/Skeleton";

// ─── Column definitions ───────────────────────────────────────────────────────

type ColDef = {
  // "balance" is computed from the tuition transactions, not a field of the student
  key: keyof Student | "balance";
  label: string;
  width?: number;
  dir?: "ltr";
  editable?: boolean;
};

const COLUMNS: ColDef[] = [
  { key: "lastName",      label: "משפחה",       width: 110, editable: true },
  { key: "firstName",     label: "שם",           width: 90,  editable: true },
  { key: "className",     label: "שיעור",        width: 80,  editable: true },
  { key: "passportOrId",  label: 'ת"ז',          width: 110, dir: "ltr" },
  { key: "age",           label: "גיל",          width: 56,  editable: true },
  { key: "community",     label: "קהילה",        width: 100, editable: true },
  { key: "fatherName",    label: "שם האב",       width: 110, editable: true },
  { key: "motherName",    label: "שם האם",       width: 110, editable: true },
  { key: "fatherPhone",   label: "טל׳ אב",       width: 110, dir: "ltr", editable: true },
  { key: "motherPhone",   label: "טל׳ אם",       width: 110, dir: "ltr", editable: true },
  { key: "homePhone",     label: "טל׳ בית",      width: 110, dir: "ltr", editable: true },
  { key: "email",         label: "מייל הורים",   width: 150, dir: "ltr", editable: true },
  { key: "city",          label: "עיר",          width: 90,  editable: true },
  { key: "street",        label: "רחוב",         width: 120, editable: true },
  { key: "tuition",       label: 'שכ"ל',         width: 80,  editable: true },
  { key: "balance",       label: 'מצב שכ"ל',     width: 120 },
  { key: "tuitionRank",   label: "אמצעי",        width: 90,  editable: true },
  // read-only here on purpose: it decides from when a student is billed; changed in the edit page
  { key: "tuitionStartDate", label: "תחילת גבייה", width: 100, dir: "ltr" },
  // paymentMethod is shown merged inside the הערה cell (not a standalone column)
  { key: "paymentStatusNotes", label: "הערה",    width: 160, editable: true },
  { key: "boarding",      label: "פנימייה",      width: 80,  editable: true },
  { key: "hebrewDate",    label: "תאריך עברי",   width: 110, editable: true },
  { key: "gregorianDate", label: "תאריך לועזי",  width: 110, editable: true },
];

// ─── Tuition state badge (same states and amounts as the button in the student card) ──

type Balances = Map<string, TuitionBalance> | "loading" | "error";

// like the card, a 0 balance is shown as 0 also when no price is set yet
const BALANCE_PRICE = "0";
const studentBalanceText = (b: TuitionBalance | undefined) => balanceText(b, BALANCE_PRICE);

function BalanceBadge({ studentId, balances }: { studentId: string; balances: Balances }) {
  if (balances === "loading") return <span>...</span>;
  if (balances === "error") return <span title="היתרה לא נטענה">לא נטען</span>;
  const balance = balances.get(studentId);
  return (
    <span className={`db-balance db-balance--${balanceKind(balance, BALANCE_PRICE)}`}>
      {studentBalanceText(balance)}
    </span>
  );
}

// ─── Filter components (same pattern as SortedListsPage) ─────────────────────

const fmtDate = (val: string | undefined) => formatDateOrEmpty(val);

function FilterInput({
  label, options, value, onChange,
}: {
  label: string; options: string[]; value: string; onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const filtered = options.filter((o) => o.toLowerCase().includes(value.toLowerCase()));
  return (
    <div className="filter-dropdown" ref={ref}>
      <button className={`filter-btn${value ? " filter-btn-active" : ""}`} onClick={() => setOpen((o) => !o)}>
        {label}{value ? ` "${value}"` : ""} ▾
      </button>
      {open && (
        <div className="filter-menu">
          <input autoFocus className="filter-search-input" placeholder={`חפש ${label}...`}
            value={value} onChange={(e) => onChange(e.target.value)} />
          {value && <button className="filter-clear" onClick={() => { onChange(""); setOpen(false); }}>נקה</button>}
          {filtered.map((opt) => (
            <div key={opt} className={`filter-option${value === opt ? " filter-option-selected" : ""}`}
              onClick={() => { onChange(opt); setOpen(false); }}>{opt}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function FilterDropdown({
  label, options, selected, onChange, onClear,
}: {
  label: string; options: string[]; selected: Set<string>;
  onChange: (v: string) => void; onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  return (
    <div className="filter-dropdown" ref={ref}>
      <button className={`filter-btn${selected.size ? " filter-btn-active" : ""}`} onClick={() => setOpen((o) => !o)}>
        {label}{selected.size ? ` (${selected.size})` : ""} ▾
      </button>
      {open && (
        <div className="filter-menu">
          <button className="filter-clear" onClick={() => { onClear(); setOpen(false); }}>נקה הכל</button>
          {options.map((opt) => (
            <label key={opt} className="filter-option">
              <input type="checkbox" checked={selected.has(opt)} onChange={() => onChange(opt)} />
              {opt}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({
  icon,
  value,
  label,
  sub,
}: {
  icon: React.ReactNode;
  value: string | number;
  label: string;
  sub?: string;
}) {
  return (
    <motion.div
      className="db-stat-card"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="db-stat-icon">{icon}</div>
      <div className="db-stat-value">{value}</div>
      <div className="db-stat-label">{label}</div>
      {sub && <div className="db-stat-sub">{sub}</div>}
    </motion.div>
  );
}

// ─── Row cell (read-only or edit, controlled by parent) ──────────────────────

function RowCell({
  student,
  col,
  editing,
  draft,
  onDraftChange,
  emailCopied,
  onEmailCopy,
}: {
  student: Student;
  col: ColDef & { key: keyof Student };
  editing: boolean;
  draft: Partial<Student>;
  onDraftChange: (key: keyof Student, value: string) => void;
  emailCopied: boolean;
  onEmailCopy: (val: string) => void;
}) {
  const original = String(student[col.key] ?? "");

  // ── Edit mode ──
  if (editing && col.key === "tuitionRank") {
    return (
      <RankSelect className="db-cell-input db-cell-input-row" value={String(draft.tuitionRank ?? original)}
        onChange={(v) => onDraftChange("tuitionRank", v)} />
    );
  }
  if (editing && col.editable) {
    return (
      <input
        className="db-cell-input db-cell-input-row"
        value={String(draft[col.key] ?? original)}
        dir={col.dir}
        onChange={(e) => onDraftChange(col.key, e.target.value)}
      />
    );
  }

  // ── Read-only: non-editable columns ──
  if (!col.editable) {
    return (
      <span dir={col.dir} style={col.dir === "ltr" ? { unicodeBidi: "isolate" } : undefined}>
        {col.key === "gregorianDate" || col.key === "tuitionStartDate" ? (fmtDate(original) || "—") : (original || "—")}
      </span>
    );
  }

  // ── Read-only: email — copy on click ──
  if (col.key === "email") {
    if (!original) return <span className="db-cell-empty">—</span>;
    return (
      <span
        className="db-cell-email-copy"
        onClick={() => onEmailCopy(original)}
        title="לחץ להעתקת המייל"
        dir="ltr"
        style={{ unicodeBidi: "isolate" }}
      >
        {emailCopied ? (
          <span className="db-cell-copied"><Check size={11} /> הועתק</span>
        ) : (
          <><Copy size={11} className="db-cell-copy-icon" />{original}</>
        )}
      </span>
    );
  }

  // ── Read-only: הערה cell — show paymentMethod + paymentStatusNotes merged ──
  if (col.key === "paymentStatusNotes") {
    const method = student.paymentMethod || "";
    const notes  = original;
    if (!method && !notes) return <span className="db-cell-empty">—</span>;
    return (
      <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {method && <span style={{ fontSize: 12, fontWeight: 700, color: "#5a3420" }}>{method}</span>}
        {notes  && <span style={{ fontSize: 12, color: "#6b4c2a" }}>{notes}</span>}
      </span>
    );
  }

  // ── Read-only: price with its currency; free text and a missing currency stay as written ──
  if (col.key === "tuition" && /^\d+(\.\d+)?$/.test(original.trim())) {
    const symbol = { ILS: "₪", USD: "$" }[student.tuitionCurrency ?? ""];
    return <span style={{ whiteSpace: "nowrap" }}>{original.trim()}{symbol ? ` ${symbol}` : ""}</span>;
  }

  // ── Read-only: gregorian date ──
  if (col.key === "gregorianDate") {
    return (
      <span dir={col.dir} style={col.dir === "ltr" ? { unicodeBidi: "isolate" } : undefined}>
        {fmtDate(original) || <span className="db-cell-empty">—</span>}
      </span>
    );
  }

  // ── Read-only: all other editable fields ──
  return (
    <span dir={col.dir} style={col.dir === "ltr" ? { unicodeBidi: "isolate" } : undefined}>
      {original || <span className="db-cell-empty">—</span>}
    </span>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function DatabasePage() {
  const { students: raw, loading, error, removeLocal, addLocal } = useStudents();
  const { updateLocal } = useStudents();
  const { addLocal: addAlumniLocal } = useAlumni();
  const navigate = useNavigate();

  const [query, setQuery] = usePersistentState("view:db:query", "");
  const [sortBy, setSortBy] = usePersistentState<"lastNameAsc" | "classNameAsc" | "classThenName">("view:db:sortBy", "lastNameAsc");
  const [lastNameFilter, setLastNameFilter] = usePersistentState("view:db:lastNameFilter", "");
  const [firstNameFilter, setFirstNameFilter] = usePersistentState("view:db:firstNameFilter", "");
  const [classFilter, setClassFilter] = usePersistentState<Set<string>>("view:db:classFilter", new Set());
  const [communityFilter, setCommunityFilter] = usePersistentState<Set<string>>("view:db:communityFilter", new Set());
  const [cityFilter, setCityFilter] = usePersistentState("view:db:cityFilter", "");
  const [boardingFilter, setBoardingFilter] = usePersistentState<Set<string>>("view:db:boardingFilter", new Set());
  // "engaged only": shows engaged students, soonest wedding first
  const [engagedOnly, setEngagedOnly] = usePersistentState<boolean>("view:db:engagedOnly", false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [selectedExportFields, setSelectedExportFields] = useState<Set<string>>(
    new Set(COLUMNS.map((c) => c.key))
  );
  const [showAddModal, setShowAddModal] = useState(false);
  const [newStudent, setNewStudent] = useState<Partial<Student>>({});
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState("");
  const [graduateTarget, setGraduateTarget] = useState<Student | null>(null);
  const toast = useToast();
  const exportDialogRef   = useDialog(() => setShowExportModal(false), showExportModal);
  const addDialogRef      = useDialog(() => setShowAddModal(false), showAddModal);

  // ── Row-level edit state ──
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [rowDraft, setRowDraft] = useState<Partial<Student>>({});
  const [rowBase, setRowBase] = useState<Student | null>(null); // the values the edit started from
  const [rowSaving, setRowSaving] = useState(false);

  // ── Tuition balance per student; never shown as 0 before it is loaded ──
  const [balances, setBalances] = useState<Balances>("loading");
  useEffect(() => {
    if (loading) return;
    let active = true;
    getAllBalances()
      .then((list) => { if (active) setBalances(new Map(list.map((b) => [b.studentId, b]))); })
      .catch(() => { if (active) setBalances("error"); });
    return () => { active = false; };
    // raw: also after a student is added or changed
  }, [loading, raw]);

  // ── Email copy state ──
  const [copiedEmailId, setCopiedEmailId] = useState<string | null>(null);

  // local copy so row edits reflect immediately without full re-fetch
  const [localStudents, setLocalStudents] = useState<Student[]>([]);
  // sync from context when raw changes (initial load / realtime)
  useMemo(() => setLocalStudents(raw), [raw]);

  const handleSaved = useCallback((updated: Student) => {
    setLocalStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }, []);

  function startEditRow(student: Student) {
    setEditingRowId(student.id);
    setRowDraft({ ...student });
    setRowBase(student);
  }

  function cancelEditRow() {
    setEditingRowId(null);
    setRowDraft({});
  }

  async function saveEditRow(studentId: string) {
    setRowSaving(true);
    try {
      const original = rowBase ?? localStudents.find((s) => s.id === studentId);
      const patch = original ? diffStudent(original, rowDraft) : rowDraft;
      if (Object.keys(patch).length === 0) {
        setEditingRowId(null);
        setRowDraft({});
        return;
      }
      const saved = await updateStudent(studentId, patch);
      updateLocal(saved);
      handleSaved(saved);
      setEditingRowId(null);
      setRowDraft({});
      toast.success("השינויים נשמרו");
    } catch (err) {
      // keep edit open on failure
      toast.error(err instanceof Error ? `השמירה נכשלה: ${err.message}` : "השמירה נכשלה");
    } finally {
      setRowSaving(false);
    }
  }

  function handleDraftChange(key: keyof Student, value: string) {
    setRowDraft((prev) => ({ ...prev, [key]: value }));
  }

  function copyEmail(val: string, studentId: string) {
    navigator.clipboard.writeText(val);
    setCopiedEmailId(studentId);
    setTimeout(() => setCopiedEmailId(null), 2000);
  }

  // ── filter + search + sort ──
  // typing stays responsive: the heavy filtering follows the input a moment later
  const deferredQuery = useDeferredValue(query);
  // gentle fade of the rows when a filter or the sort changes (not on every keystroke)
  const rowsRef = useFadeOnChange<HTMLTableSectionElement>(JSON.stringify([sortBy, engagedOnly, lastNameFilter, firstNameFilter, [...classFilter], [...communityFilter], cityFilter, [...boardingFilter]]));
  const displayed = useMemo(() => {
    const query = deferredQuery;
    let list = localStudents;
    if (lastNameFilter)       list = list.filter((s) => (s.lastName  || "").includes(lastNameFilter));
    if (firstNameFilter)      list = list.filter((s) => (s.firstName || "").includes(firstNameFilter));
    if (classFilter.size)     list = list.filter((s) => classFilter.has(s.className || ""));
    if (communityFilter.size) list = list.filter((s) => communityFilter.has(s.community || ""));
    if (cityFilter)           list = list.filter((s) => (s.city || "").includes(cityFilter));
    if (boardingFilter.size)  list = list.filter((s) => boardingFilter.has(s.boarding || ""));
    if (engagedOnly)          list = list.filter((s) => s.isEngaged === true);
    if (query.trim().length >= 1 && looksLikePhone(query)) {
      // מספר (טלפון או ת"ז): משווים ספרות בלבד, בלי תלות במקפים, רווחים או ‎+972
      const digits = query.replace(/\D/g, "");
      list = list.filter(
        (s) =>
          (s.passportOrId || "").replace(/\D/g, "").includes(digits) ||
          matchesPhone(query, [s.homePhone, s.fatherPhone, s.motherPhone, s.contactPhone])
      );
    } else if (query.trim().length >= 1) {
      // פצל לפי רווחים, הסר ריקים — כל מילה חייבת להיות תת-מחרוזת באחד מהשדות
      const words = normalizeText(query).split(" ").filter(Boolean);
      const rawWords = query.trim().split(/\s+/);
      list = list.filter((s) =>
        words.every((w) => matchesWords(w, [s.lastName, s.firstName, s.passportOrId])) ||
        rawWords.every((w) => matchesWords(w, [s.lastName, s.firstName, s.passportOrId]) || matchesEmail(w, s.email)));
    }
    const cmp = (a: string, b: string) => a.localeCompare(b, "he", { sensitivity: "base" });
    list = [...list].sort((a, b) => {
      if (sortBy === "lastNameAsc")    return cmp(a.lastName || "", b.lastName || "");
      if (sortBy === "classNameAsc")   return cmp(a.className || "", b.className || "");
      const cc = cmp(a.className || "", b.className || "");
      return cc !== 0 ? cc : cmp(a.lastName || "", b.lastName || "");
    });
    // engaged list: by wedding date (stable sort keeps the name order within the same date)
    if (engagedOnly) list = sortByWedding(list);
    return list;
  }, [localStudents, deferredQuery, lastNameFilter, firstNameFilter, classFilter, communityFilter, cityFilter, boardingFilter, sortBy, engagedOnly]);

  // the engagement columns exist only after the DB update (v9) is installed
  const hasEngagement = useMemo(() => localStudents.some((s) => s.isEngaged !== undefined), [localStudents]);
  const engagedCount = useMemo(() => localStudents.filter((s) => s.isEngaged === true).length, [localStudents]);

  // ── stats ──
  const stats = useMemo(() => {
    const total = localStudents.length;
    const classes = new Set(localStudents.map((s) => s.className).filter(Boolean));
    const communities = new Set(localStudents.map((s) => s.community).filter(Boolean));
    return { total, classes: classes.size, communities: communities.size };
  }, [localStudents]);

  const lastNameOptions  = useMemo(() => [...new Set(localStudents.map((s) => s.lastName ).filter(Boolean))].sort((a,b) => a.localeCompare(b,"he")), [localStudents]);
  const firstNameOptions = useMemo(() => [...new Set(localStudents.map((s) => s.firstName).filter(Boolean))].sort((a,b) => a.localeCompare(b,"he")), [localStudents]);
  const classOptions     = useMemo(() => [...new Set(localStudents.map((s) => s.className).filter(Boolean))].sort((a,b) => a.localeCompare(b,"he")), [localStudents]);
  const communityOptions = useMemo(() => [...new Set(localStudents.map((s) => s.community).filter(Boolean))].sort((a,b) => a.localeCompare(b,"he")), [localStudents]);
  const cityOptions      = useMemo(() => [...new Set(localStudents.map((s) => s.city     ).filter(Boolean))].sort((a,b) => a.localeCompare(b,"he")), [localStudents]);
  const boardingOptions  = useMemo(() => [...new Set(localStudents.map((s) => s.boarding ).filter(Boolean))].sort((a,b) => a.localeCompare(b,"he")), [localStudents]);

  function toggleSet(set: Set<string>, setFn: (s: Set<string>) => void, val: string) {
    const next = new Set(set); next.has(val) ? next.delete(val) : next.add(val); setFn(next);
  }

  const activeFilters = [lastNameFilter, firstNameFilter, cityFilter].filter(Boolean).length
    + classFilter.size + communityFilter.size + boardingFilter.size + (engagedOnly ? 1 : 0);

  function resetFilters() {
    setQuery(""); setLastNameFilter(""); setFirstNameFilter("");
    setClassFilter(new Set()); setCommunityFilter(new Set());
    setCityFilter(""); setBoardingFilter(new Set()); setEngagedOnly(false);
  }

  async function saveNewStudent() {
    if (!newStudent.firstName?.trim() && !newStudent.lastName?.trim()) {
      setAddError("נדרש לפחות שם פרטי או שם משפחה");
      return;
    }
    setAddSaving(true);
    setAddError("");
    try {
      const fullName = `${newStudent.lastName || ""} ${newStudent.firstName || ""}`.trim();
      const created = await createStudent({ ...newStudent, fullName } as Omit<Student, "id">);
      addLocal(created);
      setShowAddModal(false);
      setNewStudent({});
      toast.success(`${fullName || "התלמיד"} נוסף בהצלחה`);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "שגיאה בשמירה");
    } finally {
      setAddSaving(false);
    }
  }

  function handleMoved(student: Student, alumnus: Alumni) {
    removeLocal(student.id);
    addAlumniLocal(alumnus);
    setGraduateTarget(null);
    toast.success(`${student.lastName} ${student.firstName} הועבר לרשימת הבוגרים`);
  }

  function handleScheduled(updated: Student) {
    updateLocal(updated);
    setLocalStudents((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    setGraduateTarget(null);
    toast.success(
      updated.plannedGraduationDate
        ? `נקבעה עזיבה ל-${fmtIsoDate(updated.plannedGraduationDate)}. בתאריך הזה ${updated.lastName} ${updated.firstName} יעבור לבוגרים אוטומטית`
        : `העזיבה המתוכננת של ${updated.lastName} ${updated.firstName} בוטלה`
    );
  }

  function handleExportToExcel() {
    const exportCols: ExportColDef[] = COLUMNS
      .filter((c) => selectedExportFields.has(c.key))
      .map((c) => ({
        key: c.key,
        label: c.label,
        type: c.key === 'gregorianDate' || c.key === 'tuitionStartDate' ? 'date'
            : c.key === 'tuition' ? 'number'
            : undefined,
      }));
    const withBalance = displayed.map((s) => ({
      ...s, balance: balances instanceof Map ? studentBalanceText(balances.get(s.id)) : "",
    }));
    let rows = withBalance as unknown as Record<string, unknown>[];
    if (hasEngagement && engagedOnly) {
      exportCols.push(
        { key: "weddingDate", label: "תאריך חתונה", type: "date" },
        { key: "weddingHebrew", label: "תאריך חתונה עברי" },
      );
      rows = withBalance.map((s) => ({ ...s, weddingHebrew: hebrewDateLabel(s.weddingDate) }));
    }
    setShowExportModal(false);
    exportToExcel(
      rows,
      exportCols,
      'תלמידים',
      `רשימת_תלמידים_${todayStr()}.xlsx`,
    )
      .then(() => toast.success("הקובץ ירד בהצלחה"))
      .catch(() => toast.error("הייצוא נכשל. רעננו את הדף ונסו שוב"));
  }

  return (
    <motion.div
      className="db-page with-navbar"
      initial={false}
      animate={{ opacity: 1 }}
    >
      <div className="db-shell">

        {/* ── Header: title and numbers in one compact row, so the table gets the screen ── */}
        <div className="db-header">
          <h1 className="db-title">מסד נתונים</h1>
          {!loading && !error && (
            <div className="db-stats-row">
              <StatCard icon={<Users size={15} />}     value={stats.total}       label="תלמידים" />
              <StatCard icon={<BookOpen size={15} />}  value={stats.classes}     label="שיעורים" />
              <StatCard icon={<MapPin size={15} />}    value={stats.communities} label="קהילות"  />
            </div>
          )}
        </div>

        {/* ── Toolbar ── */}
        {!loading && !error && (
          <div className="db-toolbar">
            <div className="db-toolbar-row">
              <input
                className="db-search"
                placeholder="חיפוש לפי שם, ת״ז, טלפון או מייל..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                className="db-filter-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              >
                <option value="lastNameAsc">מיון: שם משפחה א-ת</option>
                <option value="classNameAsc">מיון: שיעור</option>
                <option value="classThenName">מיון: שיעור + משפחה</option>
              </select>
              {hasEngagement && (
                <button
                  className={`db-engaged-btn${engagedOnly ? " db-engaged-btn--on" : ""}`}
                  aria-pressed={engagedOnly}
                  onClick={() => setEngagedOnly((v) => !v)}
                  title="הצג רק מאורסים, לפי תאריך החתונה הקרוב"
                >
                  <Gem size={14} aria-hidden="true" /> מאורסים ({engagedCount})
                </button>
              )}
              <span className="db-count">
                מציג <strong>{displayed.length}</strong> מתוך {localStudents.length}
              </span>
              {(activeFilters > 0 || query) && (
                <button className="db-reset-btn" onClick={resetFilters}>
                  ✕ נקה סינון {activeFilters > 0 && `(${activeFilters})`}
                </button>
              )}
              <button className="db-export-btn" onClick={() => setShowExportModal(true)}>
                <Download size={15} /> ייצוא
              </button>
              <button className="db-add-btn" onClick={() => { setNewStudent({}); setAddError(""); setShowAddModal(true); }}>
                <UserPlus size={15} /> הוסף תלמיד
              </button>
            </div>
          </div>
        )}

        {/* ── Export modal ── */}
        {showExportModal && (
          <div className="export-modal-overlay" onClick={() => setShowExportModal(false)}>
            <div className="export-modal" ref={exportDialogRef} aria-label="בחירת שדות לייצוא" onClick={(e) => e.stopPropagation()}>
              <h3 className="export-modal-title">בחר שדות לייצוא</h3>
              <div className="export-modal-actions">
                <button className="export-modal-btn" onClick={() => setSelectedExportFields(new Set(COLUMNS.map((c) => c.key)))}>בחר הכל</button>
                <button className="export-modal-btn" onClick={() => setSelectedExportFields(new Set())}>נקה הכל</button>
              </div>
              <div className="export-fields-grid">
                {COLUMNS.map((c) => (
                  <label key={c.key} className="export-field-option">
                    <input
                      type="checkbox"
                      checked={selectedExportFields.has(c.key)}
                      onChange={() => {
                        const next = new Set(selectedExportFields);
                        next.has(c.key) ? next.delete(c.key) : next.add(c.key);
                        setSelectedExportFields(next);
                      }}
                    />
                    {c.label}
                  </label>
                ))}
              </div>
              <div className="export-modal-footer">
                <button className="db-export-btn" onClick={handleExportToExcel} disabled={selectedExportFields.size === 0}>
                  <Download size={15} /> ייצוא ({selectedExportFields.size} שדות)
                </button>
                <button className="export-modal-cancel" onClick={() => setShowExportModal(false)}>בטל</button>
              </div>
            </div>
          </div>
        )}

        {/* ── Add student modal ── */}
        {showAddModal && (
          <div className="export-modal-overlay" onClick={() => setShowAddModal(false)}>
            <div className="export-modal db-add-modal" ref={addDialogRef} aria-label="הוספת תלמיד חדש" onClick={(e) => e.stopPropagation()}>
              <h3 className="export-modal-title">הוספת תלמיד חדש</h3>

              {addError && <div className="edit-feedback error" style={{ marginBottom: 12 }}>{addError}</div>}

              <div className="db-add-fields">
                {/* שם */}
                <div className="db-add-section-title">פרטים אישיים</div>
                {[
                  { key: "lastName",      label: "שם משפחה" },
                  { key: "firstName",     label: "שם פרטי" },
                  { key: "passportOrId",  label: 'ת"ז / דרכון' },
                  { key: "age",           label: "גיל" },
                  { key: "hebrewDate",    label: "תאריך לידה עברי" },
                  { key: "gregorianDate", label: "תאריך לידה לועזי" },
                ].map((f) => (
                  <div key={f.key} className="db-add-field">
                    <label className="edit-label">{f.label}</label>
                    <input className="edit-input"
                      value={(newStudent as Record<string,string>)[f.key] ?? ""}
                      onChange={(e) => setNewStudent((p) => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.label} />
                  </div>
                ))}

                <div className="db-add-section-title">שיעור וקהילה</div>
                {[
                  { key: "className",  label: "שיעור" },
                  { key: "community",  label: "קהילה" },
                  { key: "fatherName", label: "שם האב" },
                  { key: "motherName", label: "שם האם" },
                ].map((f) => (
                  <div key={f.key} className="db-add-field">
                    <label className="edit-label">{f.label}</label>
                    <input className="edit-input"
                      value={(newStudent as Record<string,string>)[f.key] ?? ""}
                      onChange={(e) => setNewStudent((p) => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.label} />
                  </div>
                ))}

                <div className="db-add-section-title">טלפונים וכתובת</div>
                {[
                  { key: "homePhone",   label: "טלפון בית" },
                  { key: "fatherPhone", label: "טלפון אב" },
                  { key: "motherPhone", label: "טלפון אם" },
                  { key: "city",        label: "עיר" },
                  { key: "street",      label: "רחוב" },
                  { key: "email",       label: "מייל" },
                ].map((f) => (
                  <div key={f.key} className="db-add-field">
                    <label className="edit-label">{f.label}</label>
                    <input className="edit-input"
                      value={(newStudent as Record<string,string>)[f.key] ?? ""}
                      onChange={(e) => setNewStudent((p) => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.label} />
                  </div>
                ))}

                <div className="db-add-section-title">שכר לימוד</div>
                <p className="db-add-hint">בלי מחיר, מטבע ותאריך תחילת גבייה התלמיד לא יחויב בחיוב החודשי.</p>
                <div className="db-add-field">
                  <label className="edit-label" htmlFor="new-start-date">תאריך תחילת גבייה</label>
                  <input className="edit-input" id="new-start-date" type="date"
                    value={newStudent.tuitionStartDate ?? ""}
                    onChange={(e) => setNewStudent((p) => ({ ...p, tuitionStartDate: e.target.value || undefined }))} />
                </div>
                <div className="db-add-field">
                  <label className="edit-label" htmlFor="new-rank">אמצעי</label>
                  <RankSelect id="new-rank" className="edit-input" value={newStudent.tuitionRank ?? ""} emptyLabel="בחירת אמצעי"
                    onChange={(v) => setNewStudent((p) => ({ ...p, tuitionRank: v }))} />
                </div>
                <div className="db-add-field">
                  <label className="edit-label" htmlFor="new-currency">מטבע</label>
                  <select className="edit-input" id="new-currency"
                    value={newStudent.tuitionCurrency ?? ""}
                    onChange={(e) => setNewStudent((p) => ({ ...p, tuitionCurrency: e.target.value || undefined }))}>
                    <option value="">בחירת מטבע</option>
                    <option value="ILS">₪ שקל</option>
                    <option value="USD">$ דולר</option>
                  </select>
                </div>
                {[
                  { key: "tuition",            label: "שכר לימוד" },
                  { key: "paymentMethod",       label: "אמצעי תשלום" },
                  { key: "paymentStatusNotes",  label: "הערות" },
                  { key: "boarding",            label: "פנימייה" },
                ].map((f) => (
                  <div key={f.key} className="db-add-field">
                    <label className="edit-label">{f.label}</label>
                    <input className="edit-input"
                      value={(newStudent as Record<string,string>)[f.key] ?? ""}
                      onChange={(e) => setNewStudent((p) => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.label} />
                  </div>
                ))}
              </div>

              <div className="export-modal-footer" style={{ marginTop: 20 }}>
                <button className="db-add-btn" onClick={saveNewStudent} disabled={addSaving}>
                  {addSaving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
                  {addSaving ? "שומר..." : "שמור תלמיד"}
                </button>
                <button className="export-modal-cancel" onClick={() => setShowAddModal(false)}>בטל</button>
              </div>
            </div>
          </div>
        )}
        {loading && <SkeletonTable rows={10} cols={7} label="טוען תלמידים..." />}
        {error   && <p className="search-error">{error}</p>}

        {graduateTarget && (
          <GraduateDialog
            student={graduateTarget}
            onClose={() => setGraduateTarget(null)}
            onMoved={(alumnus) => handleMoved(graduateTarget, alumnus)}
            onScheduled={handleScheduled}
          />
        )}

        {/* ── Table ── */}
        {!loading && !error && (
          <div className="db-table-card">
            <div className="db-table-scroll" data-scroll-key="students-table">
              <table className="db-table">
                <thead>
                  <tr>
                    <th className="db-th-row-num">#</th>
                    <th className="db-th-link">עריכה</th>
                    <th className="db-th-link">כרטיס</th>
                    {COLUMNS.map((col) => (
                      <Fragment key={col.key}>
                      <th style={{ minWidth: col.width, overflow: "visible" }}>
                        {col.key === "lastName" ? (
                          <FilterInput label="משפחה" options={lastNameOptions} value={lastNameFilter} onChange={setLastNameFilter} />
                        ) : col.key === "firstName" ? (
                          <FilterInput label="שם" options={firstNameOptions} value={firstNameFilter} onChange={setFirstNameFilter} />
                        ) : col.key === "className" ? (
                          <FilterDropdown label="שיעור" options={classOptions} selected={classFilter}
                            onChange={(v) => toggleSet(classFilter, setClassFilter, v)} onClear={() => setClassFilter(new Set())} />
                        ) : col.key === "community" ? (
                          <FilterDropdown label="קהילה" options={communityOptions} selected={communityFilter}
                            onChange={(v) => toggleSet(communityFilter, setCommunityFilter, v)} onClear={() => setCommunityFilter(new Set())} />
                        ) : col.key === "city" ? (
                          <FilterInput label="עיר" options={cityOptions} value={cityFilter} onChange={setCityFilter} />
                        ) : col.key === "boarding" ? (
                          <FilterDropdown label="פנימייה" options={boardingOptions} selected={boardingFilter}
                            onChange={(v) => toggleSet(boardingFilter, setBoardingFilter, v)} onClear={() => setBoardingFilter(new Set())} />
                        ) : (
                          col.label
                        )}
                      </th>
                      {col.key === "age" && hasEngagement && <th className="db-th-wedding">חתונה</th>}
                      </Fragment>
                    ))}
                    <th className="db-th-link">עזב</th>
                  </tr>
                </thead>
                <tbody ref={rowsRef}>
                  <AnimatePresence>
                    {displayed.map((student, idx) => {
                      const isEditing = editingRowId === student.id;
                      return (
                        <tr
                          key={student.id}
                          className={`db-row${isEditing ? " db-row-editing" : ""}`}
                          style={{ animationDelay: `${Math.min(idx, 30) * 25}ms` }}
                        >
                          <td className="db-td-num">{idx + 1}</td>
                          <td className="db-td-link">
                            {isEditing ? (
                              <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                                {rowSaving
                                  ? <Loader2 size={14} className="spin" />
                                  : <>
                                      <button className="db-cell-ok" onClick={() => saveEditRow(student.id)} title="שמור"><Check size={13} /></button>
                                      <button className="db-cell-cancel" onClick={cancelEditRow} title="בטל"><X size={13} /></button>
                                    </>
                                }
                              </div>
                            ) : (
                              <button
                                className="db-edit-row-btn"
                                onClick={() => startEditRow(student)}
                                title="ערוך שורה"
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                          </td>
                          <td className="db-td-link">
                            <button
                              className="db-card-btn"
                              onClick={() => navigate(`/student/${encodeURIComponent(student.passportOrId || student.id)}`)}
                              title="פתח כרטיס"
                            >
                              ←
                            </button>
                          </td>
                          {COLUMNS.map((col) => (
                            <Fragment key={col.key}>
                            <td className="db-td">
                              {col.key === "balance" ? (
                                <BalanceBadge studentId={student.id} balances={balances} />
                              ) : (
                              <RowCell
                                student={student}
                                col={{ ...col, key: col.key }}
                                editing={isEditing}
                                draft={rowDraft}
                                onDraftChange={handleDraftChange}
                                emailCopied={copiedEmailId === student.id}
                                onEmailCopy={(val) => copyEmail(val, student.id)}
                              />
                              )}
                            </td>
                            {col.key === "age" && hasEngagement && (
                              <td className="db-td db-td-wedding"><EngagementChip student={student} /></td>
                            )}
                            </Fragment>
                          ))}
                          <td className="db-td-link">
                            {student.plannedGraduationDate ? (
                              <button
                                className="grad-chip"
                                onClick={() => setGraduateTarget(student)}
                                title={`עזיבה מתוכננת ב-${fmtIsoDate(student.plannedGraduationDate)} — לחצו לשינוי או ביטול`}
                              >
                                <CalendarClock size={12} />
                                עוזב {fmtIsoDate(student.plannedGraduationDate)}
                              </button>
                            ) : (
                              <button
                                className="db-graduate-btn"
                                onClick={() => setGraduateTarget(student)}
                                title="עזב — העבר לבוגרים"
                              >
                                <GraduationCap size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>

              {displayed.length === 0 && (
                <p className="db-empty">לא נמצאו תלמידים</p>
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}