import { Download } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import { toggled } from '../../utils/listHelpers';

interface Props {
  columns: { key: string; label: string }[];
  selected: Set<string>;
  onChange: (selected: Set<string>) => void;
  onExport: () => void;
  onClose: () => void;
}

/** Choosing which columns go into the Excel file. */
export function ExportFieldsModal({ columns, selected, onChange, onExport, onClose }: Props) {
  const dialogRef = useDialog(onClose);

  return (
    <div className="export-modal-overlay" onClick={onClose}>
      <div className="export-modal" ref={dialogRef} aria-label="בחירת שדות לייצוא" onClick={(e) => e.stopPropagation()}>
        <h3 className="export-modal-title">בחר שדות לייצוא</h3>
        <div className="export-modal-actions">
          <button className="export-modal-btn" onClick={() => onChange(new Set(columns.map((c) => c.key)))}>בחר הכל</button>
          <button className="export-modal-btn" onClick={() => onChange(new Set())}>נקה הכל</button>
        </div>
        <div className="export-fields-grid">
          {columns.map((c) => (
            <label key={c.key} className="export-field-option">
              <input type="checkbox" checked={selected.has(c.key)} onChange={() => onChange(toggled(selected, c.key))} />
              {c.label}
            </label>
          ))}
        </div>
        <div className="export-modal-footer">
          <button className="db-export-btn" onClick={onExport} disabled={selected.size === 0}>
            <Download size={15} /> ייצוא ({selected.size} שדות)
          </button>
          <button className="export-modal-cancel" onClick={onClose}>בטל</button>
        </div>
      </div>
    </div>
  );
}
