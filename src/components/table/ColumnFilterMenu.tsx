import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ColumnFilter } from '../../types/table';
import { toggled } from '../../utils/listHelpers';

/** A column title that opens a filter menu. */
export function ColumnFilterMenu({ filter }: { filter: ColumnFilter }) {
  return filter.kind === 'text' ? <TextFilter {...filter} /> : <ChoiceFilter {...filter} />;
}

function TextFilter({ label, options, value, onChange }: Extract<ColumnFilter, { kind: 'text' }>) {
  const matching = options.filter((o) => o.toLowerCase().includes(value.toLowerCase()));
  return (
    <FilterMenu title={`${label}${value ? ` "${value}"` : ''}`} active={!!value}>
      {(close) => (
        <>
          <input
            autoFocus
            className="filter-search-input"
            placeholder={`חפש ${label}...`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          {value && <button className="filter-clear" onClick={() => { onChange(''); close(); }}>נקה</button>}
          {matching.map((option) => (
            <div
              key={option}
              className={`filter-option${value === option ? ' filter-option-selected' : ''}`}
              onClick={() => { onChange(option); close(); }}
            >
              {option}
            </div>
          ))}
        </>
      )}
    </FilterMenu>
  );
}

function ChoiceFilter({ label, options, selected, onChange }: Extract<ColumnFilter, { kind: 'choice' }>) {
  return (
    <FilterMenu title={`${label}${selected.size ? ` (${selected.size})` : ''}`} active={selected.size > 0}>
      {(close) => (
        <>
          <button className="filter-clear" onClick={() => { onChange(new Set()); close(); }}>נקה הכל</button>
          {options.map((option) => (
            <label key={option} className="filter-option">
              <input type="checkbox" checked={selected.has(option)} onChange={() => onChange(toggled(selected, option))} />
              {option}
            </label>
          ))}
        </>
      )}
    </FilterMenu>
  );
}

/** The button and the menu under it. A click outside closes the menu. */
function FilterMenu({ title, active, children }: {
  title: string;
  active: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function closeOnOutsideClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  return (
    <div className="filter-dropdown" ref={ref}>
      <button className={`filter-btn${active ? ' filter-btn-active' : ''}`} onClick={() => setOpen((o) => !o)}>
        {title} ▾
      </button>
      {open && <div className="filter-menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}
