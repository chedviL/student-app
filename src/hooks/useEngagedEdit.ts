import { useState } from 'react';
import { updateStudent } from '../api/studentsApi';
import { useStudents } from '../context/StudentsContext';
import { useToast } from '../context/ToastContext';
import type { Student } from '../types/student';
import { fullName } from '../utils/engagedList';
import { fmtIsoDate } from '../utils/graduation';

/** Changing a wedding date, and removing the "engaged" mark, one row at a time. */
export function useEngagedEdit() {
  const toast = useToast();
  const { updateLocal } = useStudents();
  const [editId, setEditId] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function startDate(student: Student) {
    setEditId(student.id);
    setDate(student.weddingDate || '');
    setConfirmRemoveId(null);
  }

  function askRemove(student: Student) {
    setConfirmRemoveId(student.id);
    setEditId(null);
  }

  async function save(student: Student, patch: Partial<Student>, message: (saved: Student) => string): Promise<boolean> {
    setBusyId(student.id);
    try {
      const saved = await updateStudent(student.id, patch);
      updateLocal(saved);
      toast.success(message(saved));
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'שגיאה בשמירה');
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function saveDate(student: Student) {
    const weddingDate = date || null;
    if (weddingDate === (student.weddingDate || null)) {
      setEditId(null);
      return;
    }
    const ok = await save(student, { weddingDate }, (saved) =>
      saved.weddingDate
        ? `תאריך החתונה של ${fullName(saved)} עודכן ל-${fmtIsoDate(saved.weddingDate)}. בתאריך הזה יעבור לבוגרים`
        : `תאריך החתונה של ${fullName(saved)} נמחק`);
    if (ok) setEditId(null);
  }

  async function remove(student: Student) {
    const ok = await save(student, { isEngaged: false, weddingDate: null },
      (saved) => `הסימון "מאורס" של ${fullName(saved)} בוטל`);
    if (ok) setConfirmRemoveId(null);
  }

  return {
    editId, date, setDate, startDate, saveDate, cancelDate: () => setEditId(null),
    confirmRemoveId, askRemove, remove, cancelRemove: () => setConfirmRemoveId(null),
    busyId,
  };
}

export type EngagedEdit = ReturnType<typeof useEngagedEdit>;
