import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useStudents } from '../../context/StudentsContext';
import type { Student } from '../../types/student';
import { normalizeText } from '../../utils/searchHelpers';

/** Search for the one student to edit. */
export function StudentPicker({ onSelect }: { onSelect: (student: Student) => void }) {
  const { students, loading } = useStudents();
  const [query, setQuery] = useState('');
  const searching = normalizeText(query).length >= 2;
  const results = useMemo(() => (searching ? findStudents(students, query) : []), [searching, students, query]);

  return (
    <div className="edit-search-wrap">
      <div className="search-toolbar edit-toolbar">
        <div className="search-input-wrap">
          <Search size={20} className="search-icon" />
          <input
            className="search-input"
            placeholder='חפש תלמיד לפי שם או ת"ז'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
      </div>
      {loading && <p className="search-state is-loading" role="status">טוען...</p>}
      {!loading && searching && results.length === 0 && <p className="search-state">לא נמצאו תוצאות</p>}
      {results.length > 0 && (
        <div className="students-list">
          {results.map((s) => (
            <div key={s.id} className="student-row-card clickable-student-row" onClick={() => onSelect(s)}>
              <div className="student-row-main">
                <h3 className="student-row-name">{s.lastName || '-'} {s.firstName || ''}</h3>
                <div className="student-row-meta">
                  <span className="student-row-meta-item">
                    <span className="meta-label">ת"ז:</span>
                    <span className="meta-value meta-id">{s.passportOrId || '-'}</span>
                  </span>
                  <span className="student-row-separator">•</span>
                  <span className="student-row-meta-item">
                    <span className="meta-label">שיעור:</span>
                    <span className="meta-value">{s.className || '-'}</span>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** By the beginning of the names (every word that was typed), or by part of the ID number. */
function findStudents(students: Student[], query: string): Student[] {
  const terms = normalizeText(query).split(' ').filter(Boolean);
  const digits = query.replace(/\D/g, '');
  return students.filter((s) => {
    const names = `${normalizeText(s.firstName)} ${normalizeText(s.lastName)}`.split(' ');
    const byName = terms.every((term) => names.some((name) => name.startsWith(term)));
    const byId = digits.length >= 2 && (s.passportOrId || '').replace(/\D/g, '').includes(digits);
    return byName || byId;
  });
}
