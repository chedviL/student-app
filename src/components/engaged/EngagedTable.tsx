import type { ReactNode } from 'react';
import type { EngagedEdit } from '../../hooks/useEngagedEdit';
import type { Student } from '../../types/student';
import { groupByHebrewMonth } from '../../utils/engagedList';
import { EngagedRow } from './EngagedRow';

interface Props {
  /** Sorted by wedding date */
  withDate: Student[];
  withoutDate: Student[];
  today: string;
  edit: EngagedEdit;
}

/** The engaged students, grouped by the Hebrew month of the wedding. */
export function EngagedTable({ withDate, withoutDate, today, edit }: Props) {
  const numbers = new Map([...withDate, ...withoutDate].map((s, index) => [s.id, index + 1]));

  const rows = (students: Student[]) => students.map((s) => (
    <EngagedRow key={s.id} student={s} number={numbers.get(s.id)!} today={today} edit={edit} />
  ));

  return (
    <div className="db-table-card">
      <div className="db-table-scroll eng-table-scroll">
        <table className="db-table eng-table">
          <thead>
            <tr>
              <th className="db-th-row-num">#</th>
              <th>משפחה</th>
              <th>שם</th>
              <th>שיעור</th>
              <th>פנימייה</th>
              <th>תאריך חתונה</th>
              <th>תאריך עברי</th>
              <th>מתי</th>
              <th>פעולות</th>
            </tr>
          </thead>
          <tbody>
            {groupByHebrewMonth(withDate).map((group) => (
              <Group key={group.label} label={group.label} count={group.students.length}>
                {rows(group.students)}
              </Group>
            ))}
            {withoutDate.length > 0 && (
              <Group label="בלי תאריך חתונה" count={withoutDate.length} muted>
                {rows(withoutDate)}
              </Group>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Group({ label, count, muted, children }: { label: string; count: number; muted?: boolean; children: ReactNode }) {
  return (
    <>
      <tr className={`eng-group-row${muted ? ' eng-group-row--muted' : ''}`}>
        <td colSpan={9}>{label} <span className="eng-group-count">({count})</span></td>
      </tr>
      {children}
    </>
  );
}
