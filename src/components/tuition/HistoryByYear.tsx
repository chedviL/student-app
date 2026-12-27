import { useMemo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ManualTransactionEdit, TuitionMonthSummary } from '../../types/tuition';
import { MonthHeader, MonthRow } from './MonthHistory';
import './Tuition.css';

/** Tuition history grouped by year, newest first. The current year is always open. */
export function HistoryByYear({ history, studentName, expandedYears, onToggleYear, onEdit, onCancel }: {
  history: TuitionMonthSummary[];
  studentName: string;
  expandedYears: Set<string>;
  onToggleYear: (year: string) => void;
  onEdit: (id: string, fields: ManualTransactionEdit) => Promise<void>;
  onCancel: (id: string, reason: string) => Promise<void>;
}) {
  const currentYear = String(new Date().getFullYear());

  const years = useMemo(() => {
    const byYear = new Map<string, TuitionMonthSummary[]>();
    for (const month of history) {
      const year = month.billingMonth.slice(0, 4);
      byYear.set(year, [...(byYear.get(year) ?? []), month]);
    }
    return [...byYear].sort(([a], [b]) => b.localeCompare(a));
  }, [history]);

  return (
    <div>
      {years.map(([year, months]) => {
        const isCurrent = year === currentYear;
        const isOpen = isCurrent || expandedYears.has(year);
        return (
          <div key={year} className={`history-year${isCurrent ? ' history-year--current' : ''}${isOpen ? ' history-year--open' : ''}`}>
            <button className="history-year-title" onClick={() => !isCurrent && onToggleYear(year)}>
              <span className="history-year-name">
                {isCurrent ? `${year} — שנה נוכחית` : year}
                <span className="history-year-count">({months.length} חודשים)</span>
              </span>
              {!isCurrent && (isOpen ? <ChevronUp size={15} className="history-chevron" /> : <ChevronDown size={15} className="history-chevron" />)}
            </button>
            {isOpen && (
              <div className="history-year-months">
                <MonthHeader className="month-header--in-year" />
                {months.map((month) => (
                  <MonthRow key={month.billingMonth} {...month} studentName={studentName} onEdit={onEdit} onCancel={onCancel} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
