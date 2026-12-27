import { useState } from 'react';
import type { Student } from '../types/student';
import { normalizePrice } from '../utils/tuitionRules';

type PriceFields = Pick<Student, 'tuition' | 'tuitionRank'>;

const currentValues = (student: Student): PriceFields => ({
  tuition: student.tuition ?? '',
  tuitionRank: student.tuitionRank ?? '',
});

/** State of the price form. Kept in the window, so reloading the balance does not close an open edit. */
export function usePriceEdit(student: Student, onSave: (changed: Partial<PriceFields>) => Promise<void>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => currentValues(student));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function start() {
    setDraft(currentValues(student));
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
    setDraft(currentValues(student));
    setError('');
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      const current = currentValues(student);
      const changed: Partial<PriceFields> = {};
      // the price is checked only when it was changed (an old text note may be stored in it)
      if (draft.tuition !== current.tuition) changed.tuition = normalizePrice(draft.tuition);
      if (draft.tuitionRank !== current.tuitionRank) changed.tuitionRank = draft.tuitionRank;
      if (Object.keys(changed).length > 0) await onSave(changed);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בשמירה');
    } finally {
      setSaving(false);
    }
  }

  return { editing, draft, setDraft, saving, error, start, cancel, save };
}

export type PriceEdit = ReturnType<typeof usePriceEdit>;
