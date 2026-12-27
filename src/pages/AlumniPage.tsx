import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, MapPin, Users } from 'lucide-react';
import { ALUMNI_COLUMNS } from '../components/alumni/alumniColumns';
import { AlumniTable } from '../components/alumni/AlumniTable';
import { AlumniToolbar } from '../components/alumni/AlumniToolbar';
import { SkeletonTable } from '../components/common/Skeleton';
import { ExportFieldsModal } from '../components/table/ExportFieldsModal';
import { StatCard } from '../components/table/StatCard';
import { useAlumni } from '../context/AlumniContext';
import { useToast } from '../context/ToastContext';
import { useAlumniFilters } from '../hooks/useAlumniFilters';
import { useBalances } from '../hooks/useBalances';
import { exportToExcel, todayStr, type ExportColDef } from '../utils/excelExport';
import { countUnique } from '../utils/listHelpers';
import { balanceText } from '../utils/tuitionBalance';
import './DatabasePage.css';
import './AlumniPage.css'; // after DatabasePage.css so the alumni palette wins

/** The table of all alumni: search, filters, editing a field and export to Excel. */
export default function AlumniPage() {
  const { alumni, loading, error } = useAlumni();
  const toast = useToast();
  const balances = useBalances();
  const filters = useAlumniFilters(alumni, balances);

  const [showExport, setShowExport] = useState(false);
  const [exportFields, setExportFields] = useState<Set<string>>(new Set(ALUMNI_COLUMNS.map((c) => c.key)));

  const stats = useMemo(() => ({
    classes: countUnique(alumni.map((a) => a.className)),
    communities: countUnique(alumni.map((a) => a.community)),
  }), [alumni]);

  function handleExport() {
    const columns: ExportColDef[] = ALUMNI_COLUMNS
      .filter((c) => exportFields.has(c.key))
      .map(({ key, label }) => ({ key, label, type: key === 'graduatedAt' ? 'date' : undefined }));
    const rows = filters.displayed.map((a) => ({
      ...a,
      balance: balances instanceof Map ? balanceText(balances.get(a.id), a.tuition) : '',
    }));

    setShowExport(false);
    exportToExcel(rows, columns, 'בוגרים', `רשימת_בוגרים_${todayStr()}.xlsx`)
      .then(() => toast.success('הקובץ ירד בהצלחה'))
      .catch(() => toast.error('הייצוא נכשל. רעננו את הדף ונסו שוב'));
  }

  const ready = !loading && !error;

  return (
    <motion.div className="db-page al-page with-navbar" initial={false} animate={{ opacity: 1 }}>
      <div className="db-shell">
        {/* title and numbers in one row, the table is the main thing */}
        <div className="db-header">
          <h1 className="db-title">בוגרים</h1>
          {ready && (
            <div className="db-stats-row">
              <StatCard icon={<Users size={15} />} value={alumni.length} label="בוגרים" />
              <StatCard icon={<BookOpen size={15} />} value={stats.classes} label="שיעורים" />
              <StatCard icon={<MapPin size={15} />} value={stats.communities} label="קהילות" />
            </div>
          )}
        </div>

        {ready && <AlumniToolbar filters={filters} total={alumni.length} onExport={() => setShowExport(true)} />}

        {showExport && (
          <ExportFieldsModal
            columns={ALUMNI_COLUMNS}
            selected={exportFields}
            onChange={setExportFields}
            onExport={handleExport}
            onClose={() => setShowExport(false)}
          />
        )}

        {loading && <SkeletonTable rows={10} cols={7} label="טוען בוגרים..." />}
        {error && <p className="search-error">{error}</p>}

        {ready && (
          <AlumniTable
            alumni={filters.displayed}
            columnFilters={filters.columnFilters}
            viewKey={filters.viewKey}
            balances={balances}
          />
        )}
      </div>
    </motion.div>
  );
}
