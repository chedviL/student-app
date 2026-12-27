import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { createStudent } from '../../api/studentsApi';
import { useStudents } from '../../context/StudentsContext';
import { useToast } from '../../context/ToastContext';
import { useDialog } from '../../hooks/useDialog';
import type { Student } from '../../types/student';
import { RankSelect } from '../tuition/RankSelect';

interface TextField {
  key: keyof Student;
  label: string;
}

const PERSONAL_FIELDS: TextField[] = [
  { key: 'lastName',      label: 'שם משפחה' },
  { key: 'firstName',     label: 'שם פרטי' },
  { key: 'passportOrId',  label: 'ת"ז / דרכון' },
  { key: 'age',           label: 'גיל' },
  { key: 'hebrewDate',    label: 'תאריך לידה עברי' },
  { key: 'gregorianDate', label: 'תאריך לידה לועזי' },
];

const CLASS_FIELDS: TextField[] = [
  { key: 'className',  label: 'שיעור' },
  { key: 'community',  label: 'קהילה' },
  { key: 'fatherName', label: 'שם האב' },
  { key: 'motherName', label: 'שם האם' },
];

const CONTACT_FIELDS: TextField[] = [
  { key: 'homePhone',   label: 'טלפון בית' },
  { key: 'fatherPhone', label: 'טלפון אב' },
  { key: 'motherPhone', label: 'טלפון אם' },
  { key: 'city',        label: 'עיר' },
  { key: 'street',      label: 'רחוב' },
  { key: 'email',       label: 'מייל' },
];

const TUITION_FIELDS: TextField[] = [
  { key: 'tuition',            label: 'שכר לימוד' },
  { key: 'paymentMethod',      label: 'אמצעי תשלום' },
  { key: 'paymentStatusNotes', label: 'הערות' },
  { key: 'boarding',           label: 'פנימייה' },
];

export function AddStudentModal({ onClose }: { onClose: () => void }) {
  const { addLocal } = useStudents();
  const toast = useToast();
  const dialogRef = useDialog(onClose);
  const [draft, setDraft] = useState<Partial<Student>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function change(key: keyof Student, value: string | undefined) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (!draft.firstName?.trim() && !draft.lastName?.trim()) {
      setError('נדרש לפחות שם פרטי או שם משפחה');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const fullName = `${draft.lastName || ''} ${draft.firstName || ''}`.trim();
      addLocal(await createStudent({ ...draft, fullName } as Omit<Student, 'id'>));
      onClose();
      toast.success(`${fullName || 'התלמיד'} נוסף בהצלחה`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשמירה');
    } finally {
      setSaving(false);
    }
  }

  const textFields = (fields: TextField[]) => fields.map(({ key, label }) => (
    <div key={key} className="db-add-field">
      <label className="edit-label">{label}</label>
      <input
        className="edit-input"
        value={String(draft[key] ?? '')}
        onChange={(e) => change(key, e.target.value)}
        placeholder={label}
      />
    </div>
  ));

  return (
    <div className="export-modal-overlay" onClick={onClose}>
      <div className="export-modal db-add-modal" ref={dialogRef} aria-label="הוספת תלמיד חדש" onClick={(e) => e.stopPropagation()}>
        <h3 className="export-modal-title">הוספת תלמיד חדש</h3>

        {error && <div className="edit-feedback error">{error}</div>}

        <div className="db-add-fields">
          <div className="db-add-section-title">פרטים אישיים</div>
          {textFields(PERSONAL_FIELDS)}

          <div className="db-add-section-title">שיעור וקהילה</div>
          {textFields(CLASS_FIELDS)}

          <div className="db-add-section-title">טלפונים וכתובת</div>
          {textFields(CONTACT_FIELDS)}

          <div className="db-add-section-title">שכר לימוד</div>
          <p className="db-add-hint">בלי מחיר, מטבע ותאריך תחילת גבייה התלמיד לא יחויב בחיוב החודשי.</p>
          <div className="db-add-field">
            <label className="edit-label" htmlFor="new-start-date">תאריך תחילת גבייה</label>
            <input
              className="edit-input"
              id="new-start-date"
              type="date"
              value={draft.tuitionStartDate ?? ''}
              onChange={(e) => change('tuitionStartDate', e.target.value || undefined)}
            />
          </div>
          <div className="db-add-field">
            <label className="edit-label" htmlFor="new-rank">אמצעי</label>
            <RankSelect
              id="new-rank"
              className="edit-input"
              value={draft.tuitionRank ?? ''}
              emptyLabel="בחירת אמצעי"
              onChange={(value) => change('tuitionRank', value)}
            />
          </div>
          <div className="db-add-field">
            <label className="edit-label" htmlFor="new-currency">מטבע</label>
            <select
              className="edit-input"
              id="new-currency"
              value={draft.tuitionCurrency ?? ''}
              onChange={(e) => change('tuitionCurrency', e.target.value || undefined)}
            >
              <option value="">בחירת מטבע</option>
              <option value="ILS">₪ שקל</option>
              <option value="USD">$ דולר</option>
            </select>
          </div>
          {textFields(TUITION_FIELDS)}
        </div>

        <div className="export-modal-footer">
          <button className="db-add-btn" onClick={save} disabled={saving}>
            {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
            {saving ? 'שומר...' : 'שמור תלמיד'}
          </button>
          <button className="export-modal-cancel" onClick={onClose}>בטל</button>
        </div>
      </div>
    </div>
  );
}
