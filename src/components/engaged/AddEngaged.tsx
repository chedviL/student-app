import { useMemo, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { updateStudent } from '../../api/studentsApi';
import { useStudents } from '../../context/StudentsContext';
import { useToast } from '../../context/ToastContext';
import type { Student } from '../../types/student';
import { fullName, matchesStudent } from '../../utils/engagedList';
import { hebrewDateLabel } from '../../utils/engagement';
import { fmtIsoDate } from '../../utils/graduation';
import { HebrewDateInput } from '../students/HebrewDateInput';
import { PastDateWarning } from './PastDateWarning';

/** Marking a student as engaged: first choose the student, then a wedding date (optional). */
export function AddEngaged({ today, onDone }: { today: string; onDone: () => void }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Student | null>(null);
  return (
    <div className="eng-add" role="group" aria-label="הוספת מאורס">
      {picked
        ? <WeddingForm student={picked} today={today} onBack={() => setPicked(null)} onDone={onDone} />
        : <StudentSearch query={query} onQuery={setQuery} onPick={setPicked} onDone={onDone} />}
    </div>
  );
}

interface StudentSearchProps {
  query: string;
  onQuery: (query: string) => void;
  onPick: (student: Student) => void;
  onDone: () => void;
}

function StudentSearch({ query, onQuery, onPick, onDone }: StudentSearchProps) {
  const { students } = useStudents();
  const searching = query.trim().length >= 2;
  const options = useMemo(
    () => (searching ? students.filter((s) => s.isEngaged !== true && matchesStudent(s, query)).slice(0, 8) : []),
    [students, query, searching],
  );

  return (
    <>
      <input
        className="db-search eng-add-search"
        autoFocus
        placeholder="הקלידו שם או ת״ז של התלמיד..."
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && options.length === 1) onPick(options[0]);
          if (e.key === 'Escape') onDone();
        }}
      />
      {searching && (
        <ul className="eng-add-options">
          {options.length === 0 && <li className="eng-add-none">לא נמצא תלמיד (או שהוא כבר מסומן כמאורס)</li>}
          {options.map((s) => (
            <li key={s.id}>
              <button className="eng-add-option" onClick={() => onPick(s)}>
                <b>{fullName(s)}</b> <span>{s.className}</span> <span dir="ltr">{s.passportOrId}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="eng-small-btn" onClick={onDone}>סגור</button>
    </>
  );
}

interface WeddingFormProps {
  student: Student;
  today: string;
  onBack: () => void;
  onDone: () => void;
}

function WeddingForm({ student, today, onBack, onDone }: WeddingFormProps) {
  const toast = useToast();
  const { updateLocal } = useStudents();
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const hebrewDate = hebrewDateLabel(date);

  async function submit() {
    setBusy(true);
    try {
      const saved = await updateStudent(student.id, { isEngaged: true, weddingDate: date || null });
      updateLocal(saved);
      toast.success(saved.weddingDate
        ? `${fullName(saved)} סומן כמאורס. ב-${fmtIsoDate(saved.weddingDate)} יעבור לבוגרים אוטומטית`
        : `${fullName(saved)} סומן כמאורס`);
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'שגיאה בשמירה');
      setBusy(false);
    }
  }

  return (
    <div className="eng-add-form">
      <span className="eng-add-picked"><b>{fullName(student)}</b> {student.className && `· ${student.className}`}</span>
      <div className="eng-add-date" role="group" aria-label="תאריך חתונה">
        <span>תאריך חתונה</span>
        <HebrewDateInput
          idPrefix="add-wedding"
          gregorianClassName="eng-date-input"
          autoFocus
          value={date || null}
          onChange={(iso) => setDate(iso || '')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !busy) submit(); }}
        />
        {hebrewDate && <span className="eng-heb-small">{hebrewDate}</span>}
      </div>
      <PastDateWarning date={date} today={today} />
      {!date && <span className="eng-heb-small">אפשר לשמור גם בלי תאריך ולהוסיף אותו אחר כך</span>}
      <span className="eng-add-actions">
        <button className="db-add-btn" onClick={submit} disabled={busy}>
          {busy ? <Loader2 size={15} className="spin" /> : <Check size={15} />} שמירה
        </button>
        <button className="eng-small-btn" onClick={onBack} disabled={busy}>תלמיד אחר</button>
        <button className="eng-small-btn" onClick={onDone} disabled={busy}>סגור</button>
      </span>
    </div>
  );
}
