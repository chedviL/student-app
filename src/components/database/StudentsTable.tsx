import { Fragment, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { Balances } from '../../hooks/useBalances';
import { useFadeOnChange } from '../../hooks/useFadeOnChange';
import type { StudentRowEdit } from '../../hooks/useStudentRowEdit';
import type { Student } from '../../types/student';
import type { ColumnFilter } from '../../types/table';
import { ColumnFilterMenu } from '../table/ColumnFilterMenu';
import { StudentRow } from './StudentRow';
import { STUDENT_COLUMNS } from './studentColumns';

interface Props {
  students: Student[];
  columnFilters: Partial<Record<string, ColumnFilter>>;
  /** Changes with every filter and sort: the rows then fade in */
  viewKey: string;
  balances: Balances;
  showWedding: boolean;
  rowEdit: StudentRowEdit;
  onGraduate: (student: Student) => void;
}

export function StudentsTable({ students, columnFilters, viewKey, balances, showWedding, rowEdit, onGraduate }: Props) {
  const rowsRef = useFadeOnChange<HTMLTableSectionElement>(viewKey);
  const [copiedEmailId, setCopiedEmailId] = useState<string | null>(null);

  function copyEmail(student: Student) {
    navigator.clipboard.writeText(student.email);
    setCopiedEmailId(student.id);
    setTimeout(() => setCopiedEmailId(null), 2000);
  }

  return (
    <div className="db-table-card">
      <div className="db-table-scroll" data-scroll-key="students-table">
        <table className="db-table">
          <thead>
            <tr>
              <th className="db-th-row-num">#</th>
              <th className="db-th-link">עריכה</th>
              <th className="db-th-link">כרטיס</th>
              {STUDENT_COLUMNS.map((col) => {
                const filter = columnFilters[col.key];
                return (
                  <Fragment key={col.key}>
                    <th style={{ minWidth: col.width, overflow: 'visible' }}>
                      {filter ? <ColumnFilterMenu filter={filter} /> : col.label}
                    </th>
                    {col.key === 'age' && showWedding && <th className="db-th-wedding">חתונה</th>}
                  </Fragment>
                );
              })}
              <th className="db-th-link">עזב</th>
            </tr>
          </thead>
          <tbody ref={rowsRef}>
            <AnimatePresence>
              {students.map((student, index) => (
                <StudentRow
                  key={student.id}
                  student={student}
                  index={index}
                  balances={balances}
                  showWedding={showWedding}
                  rowEdit={rowEdit}
                  emailCopied={copiedEmailId === student.id}
                  onCopyEmail={() => copyEmail(student)}
                  onGraduate={onGraduate}
                />
              ))}
            </AnimatePresence>
          </tbody>
        </table>

        {students.length === 0 && <p className="db-empty">לא נמצאו תלמידים</p>}
      </div>
    </div>
  );
}
