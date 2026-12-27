import { useState } from 'react';
import { updateStudent } from '../api/studentsApi';
import { useStudents } from '../context/StudentsContext';
import { useToast } from '../context/ToastContext';
import type { Student } from '../types/student';

/** Editing the price and the payment method of one row at a time, in the payments table. */
export function useTuitionRowEdit() {
  const { updateLocal } = useStudents();
  const toast = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ tuition: '', tuitionRank: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function start(student: Student) {
    setEditingId(student.id);
    setDraft({ tuition: student.tuition ?? '', tuitionRank: student.tuitionRank ?? '' });
    setError('');
  }

  function cancel() {
    setEditingId(null);
    setError('');
  }

  function change(patch: Partial<typeof draft>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  async function save() {
    if (!editingId) return;
    setSaving(true);
    setError('');
    try {
      updateLocal(await updateStudent(editingId, draft));
      setEditingId(null);
      toast.success('נשמר');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשמירה');
    } finally {
      setSaving(false);
    }
  }

  return { editingId, draft, saving, error, start, cancel, change, save };
}

export type TuitionRowEdit = ReturnType<typeof useTuitionRowEdit>;
