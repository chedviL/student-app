import { useMemo, useState, useCallback, useRef, useEffect, useDeferredValue } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Users, BookOpen, MapPin, Check, X, Loader2, Pencil, Download } from "lucide-react";
import { exportToExcel, todayStr } from "../utils/excelExport";
import type { ExportColDef } from "../utils/excelExport";
import { useAlumni } from "../context/AlumniContext";
import { updateAlumnus } from "../api/alumniApi";
import { getAllBalances } from "../api/tuitionApi";
import type { TuitionBalance } from "../types/tuition";
import { BALANCE_KIND_LABEL, balanceKind, balanceText, type BalanceKind } from "../utils/tuitionBalance";
import type { Alumni } from "../types/student";
import { toIsoDate, inDateRange } from "../utils/searchHelpers";
import "./DatabasePage.css";
import "./AlumniPage.css"; // after DatabasePage.css so the alumni palette wins
import { usePersistentState } from "../hooks/usePersistentState";
import { useDialog } from "../hooks/useDialog";
import { useToast } from "../context/ToastContext";
import { useFadeOnChange } from "../hooks/useFadeOnChange";
import { formatDateOrEmpty } from "../utils/dateHelpers";
import { SkeletonTable } from "../components/common/Skeleton";

// ─── Column definitions ───────────────────────────────────────────────────────

type ColDef = {
  // "balance" is computed from the tuition transactions, not a field of the alumnus
  key: keyof Alumni | "balance";
  label: string;
  width?: number;
  dir?: "ltr";
  editable?: boolean;
};

const ALUMNI_COLUMNS: ColDef[] = [
  { key: "lastName",           label: "משפחה",              width: 110, editable: true },
  { key: "firstName",          label: "שם",                 width: 90,  editable: true },
  { key: "passportOrId",       label: 'ת"ז',                width: 110, dir: "ltr" },
  { key: "age",                label: "גיל",                width: 56,  editable: true },
  { key: "community",          label: "קהילה",              width: 100, editable: true },
  { key: "fatherName",         label: "שם האב",             width: 110, editable: true },
  { key: "fatherPhone",        label: "טל׳ אב",             width: 110, dir: "ltr", editable: true },
  { key: "motherPhone",        label: "טל׳ אם",             width: 110, dir: "ltr", editable: true },
  { key: "alumniPhone",        label: "טל׳ בוגר",           width: 110, dir: "ltr" as const, editable: true },
  { key: "city",               label: "עיר",                width: 90,  editable: true },
  { key: "tuition",            label: 'שכ"ל',               width: 80,  editable: true },
  { key: "tuitionRank",        label: "אמצעי",               width: 90,  editable: true },
  { key: "balance",            label: 'מצב שכ"ל',           width: 110, editable: false },
  { key: "paymentStatusNotes", label: "הערה",               width: 110, editable: true },
  { key: "paymentMethod",      label: "אמצעי תשלום",        width: 110, editable: true },
  { key: "tuitionStartDate",   label: "תחילת שכ״ל",         width: 110, editable: false },
  { key: "graduatedAt",        label: "תאריך יציאה",        width: 120, editable: false },
];

// ─── Format date DD.MM.YYYY ───────────────────────────────────────────────────

const fmtDate = (val: string | undefined) => formatDateOrEmpty(val);

// ─── Filter components ────────────────────────────────────────────────────────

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

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  icon, value, label,
}: {
  icon: React.ReactNode; value: string | number; label: string;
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
    </motion.div>
  );
}

// ─── Inline editable cell ─────────────────────────────────────────────────────

function EditableCell({
  alumni,
  col,
  onSaved,
}: {
  alumni: Alumni;
  col: ColDef & { key: keyof Alumni };
  onSaved: (updated: Alumni) => void;
}) {
  const { updateLocal } = useAlumni();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(alumni[col.key] ?? ""));
  const [saving, setSaving] = useState(false);

  const original = String(alumni[col.key] ?? "");

  async function save() {
    if (value === original) { setEditing(false); return; }
    setSaving(true);
    try {
      const saved = await updateAlumnus(alumni.id, { [col.key]: value });
      updateLocal(saved);
      onSaved(saved);
      setEditing(false);
      toast.success("נשמר");
    } catch (err) {
      setValue(original);
      setEditing(false);
      toast.error(err instanceof Error ? `השמירה נכשלה: ${err.message}` : "השמירה נכשלה");
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setValue(original);
    setEditing(false);
  }

  if (!col.editable) {
    return (
      <span dir={col.dir} style={col.dir === "ltr" ? { unicodeBidi: "isolate" } : undefined}>
        {col.key === "graduatedAt"
          ? (fmtDate(original) || "—")
          : col.key === "gregorianDate"
            ? fmtDate(original) || "—"
            : (original || "—")}
      </span>
    );
  }

  if (editing) {
    return (
      <div className="db-cell-edit">
        <input
          className="db-cell-input"
          autoFocus
          value={value}
          dir={col.dir}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") cancel();
          }}
          disabled={saving}
        />
        <div className="db-cell-actions">
          {saving
            ? <Loader2 size={13} className="spin" />
            : <>
                <button className="db-cell-ok" onClick={save}><Check size={13} /></button>
                <button className="db-cell-cancel" onClick={cancel}><X size={13} /></button>
              </>
          }
        </div>
      </div>
    );
  }

  return (
    <span
      className="db-cell-view"
      onClick={() => { setValue(original); setEditing(true); }}
      title="לחץ לעריכה"
      dir={col.dir}
    >
      {col.key === "gregorianDate"
        ? (fmtDate(original) || <span className="db-cell-empty">—</span>)
        : (original || <span className="db-cell-empty">—</span>)}
      <Pencil size={11} className="db-cell-edit-icon" />
    </span>
  );
}

// ─── Tuition balance cell ─────────────────────────────────────────────────────

function BalanceCell({ balance, price, state }: { balance: TuitionBalance | undefined; price: string; state: "ready" | "error" | "loading" }) {
  if (state !== "ready") return <span title={state === "error" ? "היתרה לא נטענה" : undefined}>{state === "error" ? "לא נטען" : "..."}</span>;
  const kind: BalanceKind = balanceKind(balance, price);
  return <span className={`al-balance al-balance--${kind}`}>{balanceText(balance, price)}</span>;
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AlumniPage() {
  const { alumni: raw, loading, error } = useAlumni();
  const navigate = useNavigate();

  const [query, setQuery] = usePersistentState("view:alumni:query", "");
  const [sortBy, setSortBy] = usePersistentState<"lastNameAsc" | "classNameAsc" | "classThenName" | "graduatedDesc" | "graduatedAsc">("view:alumni:sortBy", "lastNameAsc");
  const [graduatedFrom, setGraduatedFrom] = usePersistentState("view:alumni:graduatedFrom", "");
  const [graduatedTo, setGraduatedTo] = usePersistentState("view:alumni:graduatedTo", "");
  const [lastNameFilter, setLastNameFilter] = usePersistentState("view:alumni:lastNameFilter", "");
  const [firstNameFilter, setFirstNameFilter] = usePersistentState("view:alumni:firstNameFilter", "");
  const [classFilter, setClassFilter] = usePersistentState<Set<string>>("view:alumni:classFilter", new Set());
  const [communityFilter, setCommunityFilter] = usePersistentState<Set<string>>("view:alumni:communityFilter", new Set());
  const [cityFilter, setCityFilter] = usePersistentState("view:alumni:cityFilter", "");
  const [boardingFilter, setBoardingFilter] = usePersistentState<Set<string>>("view:alumni:boardingFilter", new Set());
  const [balanceFilter, setBalanceFilter] = usePersistentState<Set<string>>("view:alumni:balanceFilter", new Set());
  const [noteFilter, setNoteFilter] = usePersistentState<Set<string>>("view:alumni:tuitionStatusFilter", new Set());
  const [paymentMethodFilter, setPaymentMethodFilter] = usePersistentState<Set<string>>("view:alumni:paymentMethodFilter", new Set());
  const [showExportModal, setShowExportModal] = useState(false);
  const exportDialogRef = useDialog(() => setShowExportModal(false), showExportModal);
  const toast = useToast();
  const [selectedExportFields, setSelectedExportFields] = useState<Set<string>>(
    new Set(ALUMNI_COLUMNS.map((c) => c.key))
  );

  // current tuition balance per alumnus; null until loaded (never shown as 0)
  const [balances, setBalances] = useState<Map<string, TuitionBalance> | null>(null);
  const [balancesError, setBalancesError] = useState(false);
  useEffect(() => {
    let active = true;
    getAllBalances()
      .then((list) => { if (active) setBalances(new Map(list.map((b) => [b.studentId, b]))); })
      .catch(() => { if (active) setBalancesError(true); });
    return () => { active = false; };
  }, []);

  // local copy so inline edits reflect immediately
  const [localAlumni, setLocalAlumni] = useState<Alumni[]>([]);
  useMemo(() => setLocalAlumni(raw), [raw]);

  const handleSaved = useCallback((updated: Alumni) => {
    setLocalAlumni((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  }, []);

  // ── filter + search + sort ──
  // typing stays responsive: the heavy filtering follows the input a moment later
  const deferredQuery = useDeferredValue(query);
  // gentle fade of the rows when a filter or the sort changes (not on every keystroke)
  const rowsRef = useFadeOnChange<HTMLTableSectionElement>(JSON.stringify([sortBy, graduatedFrom, graduatedTo, lastNameFilter, firstNameFilter, [...classFilter], [...communityFilter], cityFilter, [...boardingFilter], [...balanceFilter], [...noteFilter], [...paymentMethodFilter]]));
  const displayed = useMemo(() => {
    const query = deferredQuery;
    let list = localAlumni;
    if (lastNameFilter)           list = list.filter((a) => (a.lastName  || "").includes(lastNameFilter));
    if (firstNameFilter)          list = list.filter((a) => (a.firstName || "").includes(firstNameFilter));
    if (classFilter.size)         list = list.filter((a) => classFilter.has(a.className || ""));
    if (communityFilter.size)     list = list.filter((a) => communityFilter.has(a.community || ""));
    if (cityFilter)               list = list.filter((a) => (a.city || "").includes(cityFilter));
    if (boardingFilter.size)      list = list.filter((a) => boardingFilter.has(a.boarding || ""));
    if (balanceFilter.size && balances) list = list.filter((a) => balanceFilter.has(BALANCE_KIND_LABEL[balanceKind(balances.get(a.id), a.tuition)]));
    if (noteFilter.size)          list = list.filter((a) => noteFilter.has(a.paymentStatusNotes || ""));
    if (paymentMethodFilter.size) list = list.filter((a) => paymentMethodFilter.has(a.paymentMethod || ""));
    if (graduatedFrom || graduatedTo) list = list.filter((a) => inDateRange(toIsoDate(a.graduatedAt), graduatedFrom, graduatedTo));
    if (query.trim().length >= 1) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (a) =>
          (a.lastName || "").toLowerCase().includes(q) ||
          (a.firstName || "").toLowerCase().includes(q) ||
          (a.passportOrId || "").includes(q)
      );
    }
    const cmp = (a: string, b: string) => a.localeCompare(b, "he", { sensitivity: "base" });
    list = [...list].sort((a, b) => {
      if (sortBy === "lastNameAsc")  return cmp(a.lastName || "", b.lastName || "");
      if (sortBy === "classNameAsc") return cmp(a.className || "", b.className || "");
      if (sortBy === "graduatedDesc" || sortBy === "graduatedAsc") {
        // תאריך חסר תמיד בסוף הרשימה
        const da = toIsoDate(a.graduatedAt), db = toIsoDate(b.graduatedAt);
        if (!da || !db) return (da ? 0 : 1) - (db ? 0 : 1) || cmp(a.lastName || "", b.lastName || "");
        const d = sortBy === "graduatedDesc" ? db.localeCompare(da) : da.localeCompare(db);
        return d !== 0 ? d : cmp(a.lastName || "", b.lastName || "");
      }
      const cc = cmp(a.className || "", b.className || "");
      return cc !== 0 ? cc : cmp(a.lastName || "", b.lastName || "");
    });
    return list;
  }, [localAlumni, deferredQuery, lastNameFilter, firstNameFilter, classFilter, communityFilter, cityFilter, boardingFilter, balanceFilter, balances, noteFilter, paymentMethodFilter, graduatedFrom, graduatedTo, sortBy]);

  // ── stats ──
  const stats = useMemo(() => {
    const total = localAlumni.length;
    const classes = new Set(localAlumni.map((a) => a.className).filter(Boolean));
    const communities = new Set(localAlumni.map((a) => a.community).filter(Boolean));
    return { total, classes: classes.size, communities: communities.size };
  }, [localAlumni]);

  const lastNameOptions     = useMemo(() => [...new Set(localAlumni.map((a) => a.lastName ).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);
  const firstNameOptions    = useMemo(() => [...new Set(localAlumni.map((a) => a.firstName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);
  const classOptions        = useMemo(() => [...new Set(localAlumni.map((a) => a.className).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);
  const communityOptions    = useMemo(() => [...new Set(localAlumni.map((a) => a.community).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);
  const cityOptions         = useMemo(() => [...new Set(localAlumni.map((a) => a.city     ).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);
  const boardingOptions     = useMemo(() => [...new Set(localAlumni.map((a) => a.boarding ).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);
  const noteOptions = useMemo(() => [...new Set(localAlumni.map((a) => a.paymentStatusNotes).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);
  const paymentMethodOptions = useMemo(() => [...new Set(localAlumni.map((a) => a.paymentMethod    ).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [localAlumni]);

  function toggleSet(set: Set<string>, setFn: (s: Set<string>) => void, val: string) {
    const next = new Set(set); next.has(val) ? next.delete(val) : next.add(val); setFn(next);
  }

  const activeFilters =
    [lastNameFilter, firstNameFilter, cityFilter].filter(Boolean).length +
    (graduatedFrom || graduatedTo ? 1 : 0) +
    classFilter.size + communityFilter.size + boardingFilter.size +
    balanceFilter.size + noteFilter.size + paymentMethodFilter.size;

  function resetFilters() {
    setQuery(""); setLastNameFilter(""); setFirstNameFilter("");
    setClassFilter(new Set()); setCommunityFilter(new Set());
    setCityFilter(""); setBoardingFilter(new Set());
    setBalanceFilter(new Set()); setNoteFilter(new Set()); setPaymentMethodFilter(new Set());
    setGraduatedFrom(""); setGraduatedTo("");
  }

  function handleExportToExcel() {
    const exportCols: ExportColDef[] = ALUMNI_COLUMNS
      .filter((c) => selectedExportFields.has(c.key))
      .map((c) => ({
        key: c.key,
        label: c.label,
        type: c.key === 'graduatedAt' || c.key === 'gregorianDate' ? 'date' : undefined,
      }));
    setShowExportModal(false);
    exportToExcel(
      displayed.map((a) => ({ ...a, balance: balances ? balanceText(balances.get(a.id), a.tuition) : "" })) as unknown as Record<string, unknown>[],
      exportCols,
      'בוגרים',
      `רשימת_בוגרים_${todayStr()}.xlsx`,
    )
      .then(() => toast.success("הקובץ ירד בהצלחה"))
      .catch(() => toast.error("הייצוא נכשל, נסה שוב"));
  }

  return (
    <motion.div
      className="db-page al-page with-navbar"
      initial={false}
      animate={{ opacity: 1 }}
    >
      <div className="db-shell">

        {/* ── Header: title and numbers in one row, the table is the main thing ── */}
        <div className="db-header">
          <h1 className="db-title">בוגרים</h1>
          {!loading && !error && (
            <div className="db-stats-row">
              <StatCard icon={<Users size={15} />}    value={stats.total}       label="בוגרים" />
              <StatCard icon={<BookOpen size={15} />} value={stats.classes}     label="שיעורים" />
              <StatCard icon={<MapPin size={15} />}   value={stats.communities} label="קהילות" />
            </div>
          )}
        </div>

        {/* ── Toolbar ── */}
        {!loading && !error && (
          <div className="db-toolbar">
            <div className="db-toolbar-row">
              <input
                className="db-search"
                placeholder="חיפוש לפי שם או ת״ז..."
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
                <option value="graduatedDesc">מיון: תאריך עזיבה (מהחדש לישן)</option>
                <option value="graduatedAsc">מיון: תאריך עזיבה (מהישן לחדש)</option>
              </select>
              <span className="db-count">
                מציג <strong>{displayed.length}</strong> מתוך {localAlumni.length}
              </span>
              {(activeFilters > 0 || query) && (
                <button className="db-reset-btn" onClick={resetFilters}>
                  ✕ נקה סינון {activeFilters > 0 && `(${activeFilters})`}
                </button>
              )}
              <button className="db-export-btn" onClick={() => setShowExportModal(true)}>
                <Download size={15} /> ייצוא
              </button>
            </div>
            <div className="db-toolbar-row al-filter-row">
              <label className="al-filter-field">
                <span>שם משפחה</span>
                <input
                  className="al-filter-text"
                  list="al-lastname-options"
                  placeholder="כל המשפחות"
                  value={lastNameFilter}
                  onChange={(e) => setLastNameFilter(e.target.value)}
                />
                <datalist id="al-lastname-options">
                  {lastNameOptions.map((n) => <option key={n} value={n} />)}
                </datalist>
              </label>
              <label className="al-filter-field">
                <span>עזיבה מתאריך</span>
                <input
                  type="date"
                  className="al-filter-date"
                  aria-label="תאריך עזיבה מתאריך"
                  value={graduatedFrom}
                  max={graduatedTo || undefined}
                  onChange={(e) => setGraduatedFrom(e.target.value)}
                />
              </label>
              <label className="al-filter-field">
                <span>עד</span>
                <input
                  type="date"
                  className="al-filter-date"
                  aria-label="תאריך עזיבה עד תאריך"
                  value={graduatedTo}
                  min={graduatedFrom || undefined}
                  onChange={(e) => setGraduatedTo(e.target.value)}
                />
              </label>
              {(graduatedFrom || graduatedTo) && (
                <button className="al-date-clear" onClick={() => { setGraduatedFrom(""); setGraduatedTo(""); }}>
                  ✕ נקה תאריכים
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Export modal ── */}
        {showExportModal && (
          <div className="export-modal-overlay" onClick={() => setShowExportModal(false)}>
            <div className="export-modal" ref={exportDialogRef} aria-label="בחירת שדות לייצוא" onClick={(e) => e.stopPropagation()}>
              <h3 className="export-modal-title">בחר שדות לייצוא</h3>
              <div className="export-modal-actions">
                <button className="export-modal-btn" onClick={() => setSelectedExportFields(new Set(ALUMNI_COLUMNS.map((c) => c.key)))}>בחר הכל</button>
                <button className="export-modal-btn" onClick={() => setSelectedExportFields(new Set())}>נקה הכל</button>
              </div>
              <div className="export-fields-grid">
                {ALUMNI_COLUMNS.map((c) => (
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

        {loading && <SkeletonTable rows={10} cols={7} label="טוען בוגרים..." />}
        {error   && <p className="search-error">{error}</p>}

        {/* ── Table ── */}
        {!loading && !error && (
          <div className="db-table-card">
            <div className="db-table-scroll">
              <table className="db-table al-table">
                <thead>
                  <tr>
                    <th className="db-th-row-num">#</th>
                    {ALUMNI_COLUMNS.map((col) => (
                      <th key={col.key} style={{ minWidth: col.width, overflow: "visible" }}>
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
                        ) : col.key === "paymentStatusNotes" ? (
                          <FilterDropdown label="הערה" options={noteOptions} selected={noteFilter}
                            onChange={(v) => toggleSet(noteFilter, setNoteFilter, v)} onClear={() => setNoteFilter(new Set())} />
                        ) : col.key === "balance" ? (
                          <FilterDropdown label='מצב שכ"ל' options={Object.values(BALANCE_KIND_LABEL)} selected={balanceFilter}
                            onChange={(v) => toggleSet(balanceFilter, setBalanceFilter, v)} onClear={() => setBalanceFilter(new Set())} />
                        ) : col.key === "paymentMethod" ? (
                          <FilterDropdown label="אמצעי תשלום" options={paymentMethodOptions} selected={paymentMethodFilter}
                            onChange={(v) => toggleSet(paymentMethodFilter, setPaymentMethodFilter, v)} onClear={() => setPaymentMethodFilter(new Set())} />
                        ) : (
                          col.label
                        )}
                      </th>
                    ))}
                    <th className="db-th-link">כרטיס</th>
                  </tr>
                </thead>
                <tbody ref={rowsRef}>
                  <AnimatePresence>
                    {displayed.map((alumni, idx) => (
                      <tr
                        key={alumni.id}
                        className="db-row"
                        style={{ animationDelay: `${Math.min(idx, 30) * 25}ms` }}
                      >
                        <td className="db-td-num">{idx + 1}</td>
                        {ALUMNI_COLUMNS.map((col) => (
                          <td key={col.key} className="db-td">
                            {col.key === "balance" ? (
                              <BalanceCell balance={balances?.get(alumni.id)} price={alumni.tuition} state={balances ? "ready" : balancesError ? "error" : "loading"} />
                            ) : (
                              <EditableCell
                                alumni={alumni}
                                col={{ ...col, key: col.key }}
                                onSaved={handleSaved}
                              />
                            )}
                          </td>
                        ))}
                        <td className="db-td-link">
                          <button
                            className="db-card-btn"
                            onClick={() => navigate(`/alumni/${encodeURIComponent(alumni.passportOrId || alumni.id)}`)}
                            title="פתח כרטיס"
                          >
                            ←
                          </button>
                        </td>
                      </tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>

              {displayed.length === 0 && (
                <p className="db-empty">לא נמצאו בוגרים</p>
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
