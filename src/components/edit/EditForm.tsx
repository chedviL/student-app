import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronRight, Loader2, Users, X } from 'lucide-react';
import { useStudentEditForm } from '../../hooks/useStudentEditForm';
import type { Student } from '../../types/student';
import type { BulkOperation } from '../../utils/bulkOperations';
import { RankSelect } from '../tuition/RankSelect';
import { EDIT_SECTIONS, type EditField, type EditSection } from './editSections';

const OPERATIONS: { id: BulkOperation; label: string; sign: string }[] = [
  { id: 'set',      label: 'הגדר',    sign: '' },
  { id: 'add',      label: 'הוסף +',  sign: '+' },
  { id: 'subtract', label: 'הפחת −',  sign: '−' },
  { id: 'multiply', label: 'כפל ×',   sign: '×' },
];

interface Props {
  section: EditSection['id'];
  /** One student, or a whole group that gets the same change */
  students: Student[];
  onDone: () => void;
  onBack: () => void;
}

/** The fields of one area, for one student or for a group. */
export function EditForm({ section, students, onDone, onBack }: Props) {
  const { label, icon: Icon, iconClass, fields: allFields } = EDIT_SECTIONS.find((s) => s.id === section)!;
  const fields = students.length > 1 ? allFields.filter((f) => !f.singleOnly) : allFields;
  const form = useStudentEditForm(students, fields, onDone);
  const { isBulk, saving, feedback } = form;

  return (
    <div className="edit-form-wrap">
      {isBulk && (
        <div className="edit-bulk-info">
          <Users size={16} />
          עדכון {students.length} תלמידים — שדות ריקים לא ישתנו
        </div>
      )}
      <div className="edit-form-card">
        <h3 className="edit-form-title">
          <span className={`edit-form-title-icon ${iconClass}`}><Icon size={20} /></span>
          {label}
        </h3>

        <AnimatePresence>
          {feedback && (
            <motion.div
              className={`edit-feedback ${feedback.type}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {feedback.msg}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="edit-fields">
          {fields.map((field) => {
            const operation = form.operationOf(field.key);
            return (
              <div key={field.key} className="edit-field">
                <label className="edit-label">{field.label}</label>

                {isBulk && field.numeric && (
                  <div className="edit-op-tabs">
                    {OPERATIONS.map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        className={`edit-op-tab ${operation === op.id ? 'active' : ''}`}
                        onClick={() => form.setOperation(field.key, op.id)}
                        disabled={saving}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="edit-input-row">
                  {operation !== 'set' && (
                    <span className="edit-op-badge">{OPERATIONS.find((op) => op.id === operation)?.sign}</span>
                  )}
                  <FieldInput
                    field={field}
                    value={(form.draft[field.key] as string) ?? ''}
                    base={form.base}
                    isBulk={isBulk}
                    calculated={operation !== 'set'}
                    disabled={saving}
                    onChange={(value) => form.change(field.key, value)}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="edit-form-actions">
          <button className="edit-back-link" onClick={onBack} type="button">
            <ChevronRight size={15} /> חזרה
          </button>
          <button className="edit-cancel-btn" onClick={onBack} disabled={saving}>
            <X size={16} /> ביטול
          </button>
          <button className="edit-save-btn" onClick={form.save} disabled={saving}>
            {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
            {saving ? 'שומר...' : 'שמור שינויים'}
          </button>
        </div>
      </div>
    </div>
  );
}

function FieldInput({ field, value, base, isBulk, calculated, disabled, onChange }: {
  field: EditField;
  value: string;
  /** The student as it was when the form opened */
  base: Student;
  isBulk: boolean;
  /** The number typed is used in a calculation, it is not the new value */
  calculated: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { type } = field;

  if (type === 'rank') {
    return (
      <RankSelect
        className="edit-input"
        value={value}
        disabled={disabled}
        emptyLabel={isBulk ? 'ללא שינוי' : '—'}
        onChange={onChange}
      />
    );
  }

  if (type === 'currency') {
    return (
      <select className="edit-input" aria-label="מטבע" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {/* a currency that was set can be replaced, not removed */}
        {(isBulk || !base.tuitionCurrency) && <option value="">{isBulk ? 'ללא שינוי' : 'בחירת מטבע'}</option>}
        <option value="ILS">₪ שקל</option>
        <option value="USD">$ דולר</option>
      </select>
    );
  }

  const bulkPlaceholder = calculated ? 'הכנס מספר לפעולה' : 'השאר ריק כדי לא לשנות';
  return (
    <input
      className="edit-input"
      type={type ?? 'text'}
      inputMode={field.numeric ? 'decimal' : undefined}
      dir={type ? 'ltr' : undefined}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={isBulk ? bulkPlaceholder : (base[field.key] as string) || ''}
      disabled={disabled}
    />
  );
}
