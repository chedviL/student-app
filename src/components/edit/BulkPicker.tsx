import { useMemo, useState } from 'react';
import { ChevronRight, Search, Users } from 'lucide-react';
import { useStudents } from '../../context/StudentsContext';
import type { Student } from '../../types/student';
import { toggled } from '../../utils/listHelpers';
import { normalizeText } from '../../utils/searchHelpers';

type GroupBy = 'class' | 'community' | 'manual' | 'all';

/** Choosing the group to edit: a class, a community, students one by one, or everyone. */
export function BulkPicker({ onConfirm }: { onConfirm: (students: Student[]) => void }) {
  const { students } = useStudents();
  const [groupBy, setGroupBy] = useState<GroupBy>('class');
  const [groupValue, setGroupValue] = useState('');
  const [manualIds, setManualIds] = useState<Set<string>>(new Set());
  const [manualQuery, setManualQuery] = useState('');
  const [allConfirmed, setAllConfirmed] = useState(false);

  const groupField = groupBy === 'community' ? 'community' : 'className';
  const groupOptions = useMemo(
    () => [...new Set(students.map((s) => s[groupField]).filter(Boolean))].sort(),
    [students, groupField],
  );

  const chosen = useMemo(() => {
    if (groupBy === 'all') return students;
    if (groupBy === 'manual') return students.filter((s) => manualIds.has(s.id));
    return groupValue ? students.filter((s) => s[groupField] === groupValue) : [];
  }, [groupBy, groupField, groupValue, manualIds, students]);

  function chooseTab(tab: GroupBy) {
    setGroupBy(tab);
    setGroupValue('');
    setAllConfirmed(false);
  }

  const tabs: { id: GroupBy; label: string }[] = [
    { id: 'class', label: 'לפי שיעור' },
    { id: 'community', label: 'לפי קהילה' },
    { id: 'manual', label: 'בחירה ידנית' },
    { id: 'all', label: `כל התלמידים (${students.length})` },
  ];

  return (
    <div className="edit-search-wrap">
      <div className="bulk-tabs">
        {tabs.map((tab) => (
          <button key={tab.id} className={`bulk-tab ${groupBy === tab.id ? 'active' : ''}`} onClick={() => chooseTab(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>

      {groupBy === 'all' && !allConfirmed && (
        <div className="bulk-all-warning">
          <span className="bulk-all-warning-icon">⚠️</span>
          <div>
            <strong>שים לב — פעולה זו תשפיע על {students.length} תלמידים</strong>
            <p>כל שדה שתמלא ישוכתב לכל התלמידים במסד הנתונים.</p>
          </div>
          <button className="bulk-all-confirm-btn" onClick={() => setAllConfirmed(true)}>
            אני מבין, המשך
          </button>
        </div>
      )}
      {groupBy === 'all' && allConfirmed && (
        <ConfirmRow text={`כל ${students.length} התלמידים נבחרו`} onConfirm={() => onConfirm(students)} />
      )}

      {(groupBy === 'class' || groupBy === 'community') && (
        <div className="search-toolbar edit-toolbar">
          <select className="edit-input edit-select" value={groupValue} onChange={(e) => setGroupValue(e.target.value)}>
            <option value="">{groupBy === 'class' ? '-- בחר שיעור --' : '-- בחר קהילה --'}</option>
            {groupOptions.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      )}

      {groupBy === 'manual' && (
        <ManualPicker
          query={manualQuery}
          onQueryChange={setManualQuery}
          selected={manualIds}
          onToggle={(id) => setManualIds((prev) => toggled(prev, id))}
        />
      )}

      {chosen.length > 0 && <ConfirmRow text={`${chosen.length} תלמידים נבחרו`} onConfirm={() => onConfirm(chosen)} />}
    </div>
  );
}

function ConfirmRow({ text, onConfirm }: { text: string; onConfirm: () => void }) {
  return (
    <div className="bulk-confirm-row">
      <span className="bulk-count"><Users size={16} /> {text}</span>
      <button className="edit-save-btn" onClick={onConfirm}>
        המשך לעריכה <ChevronRight size={16} />
      </button>
    </div>
  );
}

/** Search by name, where every click adds a student to the group or removes them from it. */
function ManualPicker({ query, onQueryChange, selected, onToggle }: {
  query: string;
  onQueryChange: (query: string) => void;
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  const { students } = useStudents();
  const results = useMemo(() => {
    const start = normalizeText(query);
    if (start.length < 2) return [];
    return students.filter((s) =>
      [s.firstName, s.lastName].some((name) => normalizeText(name).split(' ').some((word) => word.startsWith(start))));
  }, [query, students]);

  return (
    <>
      <div className="search-toolbar edit-toolbar edit-toolbar--manual">
        <div className="search-input-wrap">
          <Search size={20} className="search-icon" />
          <input
            className="search-input"
            placeholder="חפש תלמידים להוספה לקבוצה"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
          />
        </div>
      </div>

      {results.length > 0 && (
        <div className="students-list bulk-results">
          {results.map((s) => (
            <div
              key={s.id}
              className={`student-row-card clickable-student-row ${selected.has(s.id) ? 'bulk-selected' : ''}`}
              onClick={() => onToggle(s.id)}
            >
              <div className="student-row-main">
                <h3 className="student-row-name">{selected.has(s.id) ? '✔ ' : ''}{s.lastName} {s.firstName}</h3>
                <div className="student-row-meta">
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
    </>
  );
}
