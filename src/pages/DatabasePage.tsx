import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, MapPin, Users } from 'lucide-react';
import { SkeletonTable } from '../components/common/Skeleton';
import { AddStudentModal } from '../components/database/AddStudentModal';
import { STUDENT_BALANCE_PRICE, STUDENT_COLUMNS } from '../components/database/studentColumns';
import { StudentsTable } from '../components/database/StudentsTable';
import { StudentsToolbar } from '../components/database/StudentsToolbar';
import GraduateDialog from '../components/students/GraduateDialog';
import '../components/students/GraduateDialog.css';
import { ExportFieldsModal } from '../components/table/ExportFieldsModal';
import { StatCard } from '../components/table/StatCard';
import { useAlumni } from '../context/AlumniContext';
import { useStudents } from '../context/StudentsContext';
import { useToast } from '../context/ToastContext';
import { useBalances } from '../hooks/useBalances';
import { useStudentFilters } from '../hooks/useStudentFilters';
import { useStudentRowEdit } from '../hooks/useStudentRowEdit';
import type { Alumni, Student } from '../types/student';
import { hebrewDateLabel } from '../utils/engagement';
import { exportToExcel, todayStr, type ExportColDef } from '../utils/excelExport';
import { fmtIsoDate } from '../utils/graduation';
import { countUnique } from '../utils/listHelpers';
import { balanceText } from '../utils/tuitionBalance';
import './DatabasePage.css';

/** The table of all current students: search, filters, editing a row, adding, leaving and export to Excel. */
export default function DatabasePage() {
  const { students, loading, error, updateLocal, removeLocal } = useStudents();
  const { addLocal: addAlumniLocal } = useAlumni();
  const toast = useToast();

  const filters = useStudentFilters(students);
  const rowEdit = useStudentRowEdit();
  const balances = useBalances(!loading, students); // again after a student is added or changed

  const [showExport, setShowExport] = useState(false);
  const [exportFields, setExportFields] = useState<Set<string>>(new Set(STUDENT_COLUMNS.map((c) => c.key)));
  const [showAdd, setShowAdd] = useState(false);
  const [graduateTarget, setGraduateTarget] = useState<Student | null>(null);

  const stats = useMemo(() => ({
    classes: countUnique(students.map((s) => s.className)),
    communities: countUnique(students.map((s) => s.community)),
    engaged: students.filter((s) => s.isEngaged === true).length,
    // the engagement columns exist only after the DB update (v9) is installed
    hasEngagement: students.some((s) => s.isEngaged !== undefined),
  }), [students]);

  function handleMoved(student: Student, alumnus: Alumni) {
    removeLocal(student.id);
    addAlumniLocal(alumnus);
    setGraduateTarget(null);
    toast.success(`${student.lastName} ${student.firstName} הועבר לרשימת הבוגרים`);
  }

  function handleScheduled(updated: Student) {
    updateLocal(updated);
    setGraduateTarget(null);
    toast.success(
      updated.plannedGraduationDate
        ? `נקבעה עזיבה ל-${fmtIsoDate(updated.plannedGraduationDate)}. בתאריך הזה ${updated.lastName} ${updated.firstName} יעבור לבוגרים אוטומטית`
        : `העזיבה המתוכננת של ${updated.lastName} ${updated.firstName} בוטלה`,
    );
  }

  function handleExport() {
    const columns: ExportColDef[] = STUDENT_COLUMNS
      .filter((c) => exportFields.has(c.key))
      .map(({ key, label }) => ({
        key,
        label,
        type: key === 'gregorianDate' || key === 'tuitionStartDate' ? 'date' : key === 'tuition' ? 'number' : undefined,
      }));
    if (stats.hasEngagement && filters.engagedOnly) {
      columns.push(
        { key: 'weddingDate', label: 'תאריך חתונה', type: 'date' },
        { key: 'weddingHebrew', label: 'תאריך חתונה עברי' },
      );
    }
    const rows = filters.displayed.map((s) => ({
      ...s,
      balance: balances instanceof Map ? balanceText(balances.get(s.id), STUDENT_BALANCE_PRICE) : '',
      weddingHebrew: hebrewDateLabel(s.weddingDate),
    }));

    setShowExport(false);
    exportToExcel(rows, columns, 'תלמידים', `רשימת_תלמידים_${todayStr()}.xlsx`)
      .then(() => toast.success('הקובץ ירד בהצלחה'))
      .catch(() => toast.error('הייצוא נכשל. רעננו את הדף ונסו שוב'));
  }

  const ready = !loading && !error;

  return (
    <motion.div className="db-page with-navbar" initial={false} animate={{ opacity: 1 }}>
      <div className="db-shell">
        {/* title and numbers in one compact row, so the table gets the screen */}
        <div className="db-header">
          <h1 className="db-title">מסד נתונים</h1>
          {ready && (
            <div className="db-stats-row">
              <StatCard icon={<Users size={15} />} value={students.length} label="תלמידים" />
              <StatCard icon={<BookOpen size={15} />} value={stats.classes} label="שיעורים" />
              <StatCard icon={<MapPin size={15} />} value={stats.communities} label="קהילות" />
            </div>
          )}
        </div>

        {ready && (
          <StudentsToolbar
            filters={filters}
            total={students.length}
            engagedCount={stats.hasEngagement ? stats.engaged : null}
            onExport={() => setShowExport(true)}
            onAdd={() => setShowAdd(true)}
          />
        )}

        {showExport && (
          <ExportFieldsModal
            columns={STUDENT_COLUMNS}
            selected={exportFields}
            onChange={setExportFields}
            onExport={handleExport}
            onClose={() => setShowExport(false)}
          />
        )}
        {showAdd && <AddStudentModal onClose={() => setShowAdd(false)} />}

        {loading && <SkeletonTable rows={10} cols={7} label="טוען תלמידים..." />}
        {error && <p className="search-error">{error}</p>}

        {graduateTarget && (
          <GraduateDialog
            student={graduateTarget}
            onClose={() => setGraduateTarget(null)}
            onMoved={(alumnus) => handleMoved(graduateTarget, alumnus)}
            onScheduled={handleScheduled}
          />
        )}

        {ready && (
          <StudentsTable
            students={filters.displayed}
            columnFilters={filters.columnFilters}
            viewKey={filters.viewKey}
            balances={balances}
            showWedding={stats.hasEngagement}
            rowEdit={rowEdit}
            onGraduate={setGraduateTarget}
          />
        )}
      </div>
    </motion.div>
  );
}
