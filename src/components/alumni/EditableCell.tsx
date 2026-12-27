import { useState } from 'react';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import { updateAlumnus } from '../../api/alumniApi';
import { useAlumni } from '../../context/AlumniContext';
import { useToast } from '../../context/ToastContext';
import type { Alumni } from '../../types/student';
import type { TableColumn } from '../../types/table';
import { formatDateOrEmpty } from '../../utils/dateHelpers';

/** One field in the alumni table. A click on it opens it for editing, and it is saved on its own. */
export function EditableCell({ alumni, col }: { alumni: Alumni; col: TableColumn<Alumni> & { key: keyof Alumni } }) {
  const { updateLocal } = useAlumni();
  const toast = useToast();
  const original = String(alumni[col.key] ?? '');
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(original);
  const [saving, setSaving] = useState(false);

  function cancel() {
    setValue(original);
    setEditing(false);
  }

  async function save() {
    if (value === original) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      updateLocal(await updateAlumnus(alumni.id, { [col.key]: value }));
      setEditing(false);
      toast.success('נשמר');
    } catch (err) {
      cancel();
      toast.error(err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  }

  if (!col.editable) {
    const text = col.key === 'graduatedAt' ? formatDateOrEmpty(original) : original;
    return <span dir={col.dir}>{text || '—'}</span>;
  }

  if (!editing) {
    return (
      <span
        className="db-cell-view"
        onClick={() => { setValue(original); setEditing(true); }}
        title="לחץ לעריכה"
        dir={col.dir}
      >
        {original || <span className="db-cell-empty">—</span>}
        <Pencil size={11} className="db-cell-edit-icon" />
      </span>
    );
  }

  return (
    <div className="db-cell-edit">
      <input
        className="db-cell-input"
        autoFocus
        value={value}
        dir={col.dir}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          if (e.key === 'Escape') cancel();
        }}
        disabled={saving}
      />
      <div className="db-cell-actions">
        {saving ? (
          <Loader2 size={13} className="spin" />
        ) : (
          <>
            <button className="db-cell-ok" onClick={save}><Check size={13} /></button>
            <button className="db-cell-cancel" onClick={cancel}><X size={13} /></button>
          </>
        )}
      </div>
    </div>
  );
}
