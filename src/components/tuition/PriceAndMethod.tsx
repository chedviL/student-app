import { Check, Loader2, Pencil } from 'lucide-react';
import type { Student } from '../../types/student';
import type { PriceEdit } from '../../hooks/usePriceEdit';
import { RankSelect } from './RankSelect';
import './Tuition.css';

/** Monthly price and payment method ("אמצעי"): shown, and edited in place. */
export function PriceAndMethod({ student, edit }: { student: Student; edit: PriceEdit }) {
  const { editing, draft, setDraft, saving, error, start, cancel, save } = edit;

  return (
    <div className="price-bar">
      <div className="price-bar-fields">
        <div className="price-field">
          <span className="price-field-label">שכ"ל חודשי</span>
          {editing ? (
            <input className="price-field-input price-field-input--price" value={draft.tuition} dir="ltr"
              onChange={(e) => setDraft((d) => ({ ...d, tuition: e.target.value }))} />
          ) : (
            <span className="price-field-value price-field-value--ltr">{student.tuition || '—'}</span>
          )}
        </div>

        {(student.tuitionRank || editing) && <div className="price-bar-divider" />}

        <div className="price-field">
          <span className="price-field-label">אמצעי</span>
          {editing ? (
            <RankSelect className="price-field-input" value={draft.tuitionRank}
              onChange={(v) => setDraft((d) => ({ ...d, tuitionRank: v }))} />
          ) : (
            <span className="price-field-value">{student.tuitionRank || '—'}</span>
          )}
        </div>
      </div>

      <div className="price-bar-actions">
        {editing ? (
          <>
            {error && <span className="tuition-inline-error">{error}</span>}
            <button className="price-save-btn" onClick={save} disabled={saving}>
              {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
              שמור
            </button>
            <button className="price-cancel-btn" onClick={cancel}>בטל</button>
          </>
        ) : (
          <button className="price-edit-btn" onClick={start} title={'ערוך שכ"ל ואמצעי'}>
            <Pencil size={14} /> עריכה
          </button>
        )}
      </div>
    </div>
  );
}
