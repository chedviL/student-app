import { Download, Gem, UserPlus } from 'lucide-react';
import type { StudentFilters, StudentSort } from '../../hooks/useStudentFilters';

interface Props {
  filters: StudentFilters;
  total: number;
  /** null: the database has no engagement fields yet, so there is no such button */
  engagedCount: number | null;
  onExport: () => void;
  onAdd: () => void;
}

/** Search, sorting and the main actions, above the students table. */
export function StudentsToolbar({ filters, total, engagedCount, onExport, onAdd }: Props) {
  return (
    <div className="db-toolbar">
      <div className="db-toolbar-row">
        <input
          className="db-search"
          placeholder="חיפוש לפי שם, ת״ז, טלפון או מייל..."
          value={filters.query}
          onChange={(e) => filters.setQuery(e.target.value)}
        />
        <select
          className="db-filter-select"
          value={filters.sortBy}
          onChange={(e) => filters.setSortBy(e.target.value as StudentSort)}
        >
          <option value="lastNameAsc">מיון: שם משפחה א-ת</option>
          <option value="classNameAsc">מיון: שיעור</option>
          <option value="classThenName">מיון: שיעור + משפחה</option>
        </select>
        {engagedCount !== null && (
          <button
            className={`db-engaged-btn${filters.engagedOnly ? ' db-engaged-btn--on' : ''}`}
            aria-pressed={filters.engagedOnly}
            onClick={() => filters.setEngagedOnly((on) => !on)}
            title="הצג רק מאורסים, לפי תאריך החתונה הקרוב"
          >
            <Gem size={14} aria-hidden="true" /> מאורסים ({engagedCount})
          </button>
        )}
        <span className="db-count">
          מציג <strong>{filters.displayed.length}</strong> מתוך {total}
        </span>
        {(filters.activeCount > 0 || filters.query) && (
          <button className="db-reset-btn" onClick={filters.reset}>
            ✕ נקה סינון {filters.activeCount > 0 && `(${filters.activeCount})`}
          </button>
        )}
        <button className="db-export-btn" onClick={onExport}>
          <Download size={15} /> ייצוא
        </button>
        <button className="db-add-btn" onClick={onAdd}>
          <UserPlus size={15} /> הוסף תלמיד
        </button>
      </div>
    </div>
  );
}
