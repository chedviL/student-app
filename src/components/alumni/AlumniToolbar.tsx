import { Download } from 'lucide-react';
import type { AlumniFilters, AlumniSort } from '../../hooks/useAlumniFilters';

interface Props {
  filters: AlumniFilters;
  total: number;
  onExport: () => void;
}

/** Search, sorting and the leaving-date filter, above the alumni table. */
export function AlumniToolbar({ filters, total, onExport }: Props) {
  const { graduatedFrom, graduatedTo } = filters;

  return (
    <div className="db-toolbar">
      <div className="db-toolbar-row">
        <input
          className="db-search"
          placeholder="חיפוש לפי שם או ת״ז..."
          value={filters.query}
          onChange={(e) => filters.setQuery(e.target.value)}
        />
        <select
          className="db-filter-select"
          value={filters.sortBy}
          onChange={(e) => filters.setSortBy(e.target.value as AlumniSort)}
        >
          <option value="lastNameAsc">מיון: שם משפחה א-ת</option>
          <option value="classNameAsc">מיון: שיעור</option>
          <option value="classThenName">מיון: שיעור + משפחה</option>
          <option value="graduatedDesc">מיון: תאריך עזיבה (מהחדש לישן)</option>
          <option value="graduatedAsc">מיון: תאריך עזיבה (מהישן לחדש)</option>
        </select>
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
      </div>

      <div className="db-toolbar-row al-filter-row">
        <label className="al-filter-field">
          <span>שם משפחה</span>
          <input
            className="al-filter-text"
            list="al-lastname-options"
            placeholder="כל המשפחות"
            value={filters.lastName}
            onChange={(e) => filters.setLastName(e.target.value)}
          />
          <datalist id="al-lastname-options">
            {filters.lastNameOptions.map((name) => <option key={name} value={name} />)}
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
            onChange={(e) => filters.setGraduatedFrom(e.target.value)}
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
            onChange={(e) => filters.setGraduatedTo(e.target.value)}
          />
        </label>
        {(graduatedFrom || graduatedTo) && (
          <button className="al-date-clear" onClick={filters.clearDates}>✕ נקה תאריכים</button>
        )}
      </div>
    </div>
  );
}
