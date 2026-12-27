import { useState } from 'react';
import { updateStudent } from '../api/studentsApi';
import { useStudents } from '../context/StudentsContext';
import { useToast } from '../context/ToastContext';
import type { Student } from '../types/student';
import { diffStudent } from '../utils/studentHelpers';

/** Editing one row of the students table at a time. */
export function useStudentRowEdit() {
  const { updateLocal } = useStudents();
  const toast = useToast();
  const [original, setOriginal] = useState<Student | null>(null); // the row as it was when the edit started
  const [draft, setDraft] = useState<Partial<Student>>({});
  const [saving, setSaving] = useState(false);

  function start(student: Student) {
    setOriginal(student);
    setDraft({ ...student });
  }

  function cancel() {
    setOriginal(null);
    setDraft({});
  }

  function change(key: keyof Student, value: string) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (!original) return;
    setSaving(true);
    try {
      // only what changed is sent, so a change made meanwhile by someone else is not overwritten
      const patch = diffStudent(original, draft);
      if (Object.keys(patch).length > 0) {
        updateLocal(await updateStudent(original.id, patch));
        toast.success('השינויים נשמרו');
      }
      cancel();
    } catch (err) {
      // the row stays open, nothing that was typed is lost
      toast.error(err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  }

  return { editingId: original?.id ?? null, draft, saving, start, cancel, change, save };
}

export type StudentRowEdit = ReturnType<typeof useStudentRowEdit>;
