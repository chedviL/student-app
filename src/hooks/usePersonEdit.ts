import { useState } from 'react';
import type { Student } from '../types/student';
import { diffStudent } from '../utils/studentHelpers';

/**
 * Editing a whole card (student or alumnus).
 * @param person    the person on screen, null while loading
 * @param savePatch saves only the fields that changed. If it throws, the form stays open with the message
 */
export function usePersonEdit<Person extends Student>(
  person: Person | null,
  savePatch: (patch: Partial<Person>) => Promise<void>,
) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Partial<Person>>({});
  const [original, setOriginal] = useState<Person | null>(null); // the values the edit started from
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function start() {
    if (!person) return;
    setDraft({ ...person });
    setOriginal(person);
    setError('');
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
    setDraft({});
    setError('');
  }

  function change(patch: Partial<Person>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  async function save() {
    if (!original) return;
    setSaving(true);
    setError('');
    try {
      await savePatch(diffStudent(original, draft) as Partial<Person>);
      setEditing(false);
      setDraft({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשמירה');
    } finally {
      setSaving(false);
    }
  }

  return { editing, draft, change, saving, error, start, cancel, save };
}
