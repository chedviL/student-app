import { useState } from 'react';
import { updateStudent } from '../api/studentsApi';
import type { EditField } from '../components/edit/editSections';
import { useStudents } from '../context/StudentsContext';
import type { Student } from '../types/student';
import { applyOperation, type BulkOperation } from '../utils/bulkOperations';
import { diffStudent } from '../utils/studentHelpers';

type Feedback = { type: 'success' | 'error'; msg: string };

/** The values and the saving of the edit form, for one student or for a group. */
export function useStudentEditForm(students: Student[], fields: EditField[], onDone: () => void) {
  const { updateLocal } = useStudents();
  const isBulk = students.length > 1;
  // what the form was opened with: only what the user changed from it is saved
  const [base] = useState<Student>(students[0]);
  // one student: a full copy. A group: empty, and only the fields that were filled are changed
  const [draft, setDraft] = useState<Partial<Student>>(isBulk ? {} : { ...students[0] });
  const [operations, setOperations] = useState<Partial<Record<keyof Student, BulkOperation>>>({});
  const [saving, setSaving] = useState(false);
  // a group edit that partly failed: a retry must not touch (or add to) those already saved
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const operationOf = (key: keyof Student): BulkOperation => operations[key] ?? 'set';

  function change(key: keyof Student, value: string) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function setOperation(key: keyof Student, operation: BulkOperation) {
    setOperations((prev) => ({ ...prev, [key]: operation }));
  }

  function save() {
    return isBulk ? saveGroup() : saveOne();
  }

  function succeed(msg: string) {
    setFeedback({ type: 'success', msg });
    setTimeout(onDone, 1200); // time to read the message
  }

  async function saveOne() {
    const patch = diffStudent(base, draft);
    if ('tuitionStartDate' in patch && !patch.tuitionStartDate) {
      setFeedback({ type: 'error', msg: 'אי אפשר למחוק תאריך תחילת גבייה. אפשר לבחור תאריך אחר.' });
      return;
    }
    if (Object.keys(patch).length === 0) {
      setFeedback({ type: 'error', msg: 'לא בוצעו שינויים' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      updateLocal(await updateStudent(students[0].id, patch));
      succeed('✔ הנתונים נשמרו בהצלחה');
    } catch (err) {
      setFeedback({ type: 'error', msg: err instanceof Error ? err.message : 'שגיאה בשמירה' });
    } finally {
      setSaving(false);
    }
  }

  async function saveGroup() {
    const filled = fields.filter((f) => draft[f.key]);
    if (filled.length === 0) {
      setFeedback({ type: 'error', msg: 'לא בוצעו שינויים' });
      return;
    }
    setSaving(true);
    setFeedback(null);

    const updatedIds: string[] = [];
    const failed: string[] = [];
    let skipped = 0;
    for (const student of students) {
      if (savedIds.has(student.id)) continue;

      const wanted: Record<string, string> = {};
      for (const { key } of filled) {
        const value = applyOperation(student[key] as string, operationOf(key), draft[key] as string);
        if (value === undefined) skipped++;
        else wanted[key] = value;
      }
      const patch = diffStudent(student, wanted);
      if (Object.keys(patch).length === 0) continue;

      try {
        updateLocal(await updateStudent(student.id, patch));
        updatedIds.push(student.id);
      } catch (err) {
        // one refusal must not stop the rest, and must not go unnoticed
        failed.push(`${student.lastName} ${student.firstName}: ${err instanceof Error ? err.message : 'שגיאה'}`);
      }
    }

    const skippedNote = skipped ? ` (${skipped} דולגו: אין להם מספר לחשב ממנו)` : '';
    if (failed.length > 0) {
      setSavedIds((prev) => new Set([...prev, ...updatedIds]));
      const names = failed.slice(0, 5).join(' | ') + (failed.length > 5 ? ' ועוד' : '');
      setFeedback({
        type: 'error',
        msg: `עודכנו ${updatedIds.length} תלמידים. ${failed.length} לא עודכנו: ${names}${skippedNote}. לחיצה נוספת על שמירה תנסה רק אותם.`,
      });
    } else {
      succeed(`✔ עודכנו ${updatedIds.length} תלמידים בהצלחה${skippedNote}`);
    }
    setSaving(false);
  }

  return { isBulk, base, draft, change, operationOf, setOperation, saving, feedback, save };
}
