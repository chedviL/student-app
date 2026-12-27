import { useMemo, useState, type ReactNode } from 'react';
import { CalendarDays, CalendarX2, Download, Gem, Info, Plus } from 'lucide-react';
import { SkeletonTable } from '../components/common/Skeleton';
import { AddEngaged } from '../components/engaged/AddEngaged';
import { EngagedTable } from '../components/engaged/EngagedTable';
import { RecentlyMarried } from '../components/engaged/RecentlyMarried';
import { useAlumni } from '../context/AlumniContext';
import { useStudents } from '../context/StudentsContext';
import { useToast } from '../context/ToastContext';
import { useEngagedEdit } from '../hooks/useEngagedEdit';
import { usePersistentState } from '../hooks/usePersistentState';
import { marriedRecently, matchesStudent, sortByWedding, whenLabel, withoutWeddingDate } from '../utils/engagedList';
import { daysUntil, hebrewDateLabel } from '../utils/engagement';
import { exportToExcel, todayStr } from '../utils/excelExport';
import { israelToday } from '../utils/graduation';
import './DatabasePage.css';
import './EngagedPage.css';

const EXPORT_COLUMNS = [
  { key: 'lastName', label: 'משפחה' },
  { key: 'firstName', label: 'שם' },
  { key: 'className', label: 'שיעור' },
  { key: 'boarding', label: 'פנימייה' },
  { key: 'passportOrId', label: 'ת"ז' },
  { key: 'weddingDate', label: 'תאריך חתונה', type: 'date' as const },
  { key: 'weddingHebrew', label: 'תאריך עברי' },
  { key: 'when', label: 'מתי' },
];

export default function EngagedPage() {
  const toast = useToast();
  const { students, loading, error } = useStudents();
  const { alumni } = useAlumni();
  const today = israelToday();
  const [query, setQuery] = usePersistentState('view:engaged:query', '');
  const [adding, setAdding] = useState(false);
  const edit = useEngagedEdit();

  // the engagement columns exist only after the DB update (v9) is installed
  const installed = students.some((s) => s.isEngaged !== undefined);

  const engaged = useMemo(() => students.filter((s) => s.isEngaged === true), [students]);
  const shown = useMemo(
    () => (query.trim() ? engaged.filter((s) => matchesStudent(s, query)) : engaged),
    [engaged, query],
  );
  const withDate = useMemo(() => sortByWedding(shown), [shown]);
  const withoutDate = useMemo(() => withoutWeddingDate(shown), [shown]);
  const recentlyMarried = useMemo(() => marriedRecently(alumni, today), [alumni, today]);
  const weddingsSoon = useMemo(() => engaged.filter((s) => {
    if (!s.weddingDate) return false;
    const days = daysUntil(s.weddingDate, today);
    return days >= 0 && days <= 30;
  }).length, [engaged, today]);

  async function handleExport() {
    const rows = [...withDate, ...withoutDate].map((s) => ({
      ...s,
      weddingHebrew: hebrewDateLabel(s.weddingDate),
      when: s.weddingDate ? whenLabel(s.weddingDate, today) : '',
    }));
    try {
      await exportToExcel(rows, EXPORT_COLUMNS, 'מאורסים', `מאורסים_${todayStr()}.xlsx`);
      toast.success('הקובץ ירד בהצלחה');
    } catch {
      toast.error('הייצוא נכשל. רעננו את הדף ונסו שוב');
    }
  }

  const ready = !loading && !error;

  return (
    <div className="db-page with-navbar eng-page">
      <div className="db-shell">
        <div className="db-header">
          <h1 className="db-title">מאורסים</h1>
          {ready && installed && (
            <div className="db-stats-row">
              <Stat icon={<Gem size={15} />} value={engaged.length} label="מאורסים" />
              <Stat icon={<CalendarDays size={15} />} value={weddingsSoon} label="חתונות בחודש הקרוב" />
              <Stat icon={<CalendarX2 size={15} />} value={engaged.filter((s) => !s.weddingDate).length} label="בלי תאריך" />
            </div>
          )}
        </div>

        {loading && <SkeletonTable />}
        {error && <p className="search-error">{error}</p>}
        {ready && !installed && <p className="eng-empty">העדכון במסד הנתונים עוד לא הותקן. פנו למנהלת המערכת.</p>}

        {ready && installed && (
          <>
            <div className="db-toolbar">
              <div className="db-toolbar-row">
                {engaged.length > 0 && (
                  <input
                    className="db-search"
                    placeholder="חיפוש מאורס לפי שם, ת״ז או שיעור..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                )}
                <button className="db-add-btn" onClick={() => setAdding((open) => !open)} aria-expanded={adding}>
                  <Plus size={15} /> הוספת מאורס
                </button>
                <button className="db-export-btn" onClick={handleExport} disabled={engaged.length === 0}>
                  <Download size={15} /> ייצוא
                </button>
              </div>
              {adding && <AddEngaged today={today} onDone={() => setAdding(false)} />}
              <p className="eng-rule">
                <Info size={14} /> תאריך החתונה הוא תאריך העזיבה: ביום החתונה התלמיד עובר לבוגרים אוטומטית.
              </p>
            </div>

            {engaged.length === 0 ? (
              <NoEngaged
                showAddButton={!adding}
                onAdd={() => { setAdding(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              />
            ) : shown.length === 0 ? (
              <p className="eng-empty">לא נמצאו מאורסים לחיפוש הזה.</p>
            ) : (
              <EngagedTable withDate={withDate} withoutDate={withoutDate} today={today} edit={edit} />
            )}

            <RecentlyMarried alumni={recentlyMarried} />
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <span className="db-stat-card">
      <span className="db-stat-icon">{icon}</span>
      <span className="db-stat-value">{value}</span>
      <span className="db-stat-label">{label}</span>
    </span>
  );
}

function NoEngaged({ showAddButton, onAdd }: { showAddButton: boolean; onAdd: () => void }) {
  return (
    <div className="eng-empty-state">
      <span className="eng-empty-icon"><Gem size={26} /></span>
      <h2>אין כרגע מאורסים</h2>
      <p>כשתלמיד מתארס, מסמנים אותו כאן ומוסיפים תאריך חתונה.<br />ביום החתונה הוא עובר לבוגרים אוטומטית.</p>
      {showAddButton && (
        <button className="db-add-btn" onClick={onAdd}><Plus size={15} /> הוספת מאורס</button>
      )}
    </div>
  );
}
