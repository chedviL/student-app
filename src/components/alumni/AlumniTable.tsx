import { AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import type { Balances } from '../../hooks/useBalances';
import { useFadeOnChange } from '../../hooks/useFadeOnChange';
import type { Alumni } from '../../types/student';
import type { ColumnFilter } from '../../types/table';
import { BalanceBadge } from '../table/BalanceBadge';
import { ColumnFilterMenu } from '../table/ColumnFilterMenu';
import { ALUMNI_COLUMNS } from './alumniColumns';
import { EditableCell } from './EditableCell';

interface Props {
  alumni: Alumni[];
  columnFilters: Partial<Record<string, ColumnFilter>>;
  /** Changes with every filter and sort: the rows then fade in */
  viewKey: string;
  balances: Balances;
}

export function AlumniTable({ alumni, columnFilters, viewKey, balances }: Props) {
  const navigate = useNavigate();
  const rowsRef = useFadeOnChange<HTMLTableSectionElement>(viewKey);

  return (
    <div className="db-table-card">
      <div className="db-table-scroll">
        <table className="db-table al-table">
          <thead>
            <tr>
              <th className="db-th-row-num">#</th>
              {ALUMNI_COLUMNS.map((col) => {
                const filter = columnFilters[col.key];
                return (
                  <th key={col.key} style={{ minWidth: col.width, overflow: 'visible' }}>
                    {filter ? <ColumnFilterMenu filter={filter} /> : col.label}
                  </th>
                );
              })}
              <th className="db-th-link">כרטיס</th>
            </tr>
          </thead>
          <tbody ref={rowsRef}>
            <AnimatePresence>
              {alumni.map((person, index) => (
                <tr
                  key={person.id}
                  className="db-row"
                  // the rows appear one after the other; from row 30 on, together
                  style={{ animationDelay: `${Math.min(index, 30) * 25}ms` }}
                >
                  <td className="db-td-num">{index + 1}</td>
                  {ALUMNI_COLUMNS.map(({ key, ...col }) => (
                    <td key={key} className="db-td">
                      {key === 'balance' ? (
                        <BalanceBadge personId={person.id} balances={balances} price={person.tuition} palette="al" />
                      ) : (
                        <EditableCell alumni={person} col={{ key, ...col }} />
                      )}
                    </td>
                  ))}
                  <td className="db-td-link">
                    <button
                      className="db-card-btn"
                      onClick={() => navigate(`/alumni/${encodeURIComponent(person.passportOrId || person.id)}`)}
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

        {alumni.length === 0 && <p className="db-empty">לא נמצאו בוגרים</p>}
      </div>
    </div>
  );
}
