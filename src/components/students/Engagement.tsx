import { Gem } from "lucide-react";
import type { Student } from "../../types/student";
import { fmtIsoDate, israelToday } from "../../utils/graduation";
import { daysUntil, hebrewDateLabel, weddingShortLabel, weddingStatus } from "../../utils/engagement";
import { HebrewDateInput } from "./HebrewDateInput";
import "./Engagement.css";

type Fields = Pick<Student, "isEngaged" | "weddingDate">;

/** Chip for the students list. Renders nothing for a student who is not engaged. */
export function EngagementChip({ student, today }: { student: Fields; today?: string }) {
  const st = weddingStatus(student, today);
  if (st === "none") return null;
  const heb = hebrewDateLabel(student.weddingDate);
  return (
    <span className={`eng-chip eng-chip--${st}`} title={heb ? `תאריך החתונה: ${heb}` : undefined}>
      <Gem size={12} aria-hidden="true" />
      {weddingShortLabel(student, today)}
    </span>
  );
}

/** Read-only view for the student card. */
export function EngagementView({ student, today = israelToday() }: { student: Fields; today?: string }) {
  const st = weddingStatus(student, today);
  if (st === "none") return <span className="profile-value">לא</span>;
  if (st === "noDate") return <span className="profile-value">מאורס · תאריך חתונה לא הוזן</span>;
  const d = student.weddingDate as string;
  const days = daysUntil(d, today);
  const heb = hebrewDateLabel(d);
  return (
    <span className="profile-value eng-view">
      <span>מאורס</span>
      <span>חתונה: <b className="eng-date-val">{fmtIsoDate(d)}</b></span>
      {heb && <span className="eng-heb">{heb}</span>}
      <span className={`eng-when eng-when--${st}`}>
        {st === "today" ? "החתונה היום" : st === "past" ? "החתונה כבר התקיימה" : days === 1 ? "מחר" : `בעוד ${days} ימים`}
      </span>
    </span>
  );
}

/** Edit controls for the student card. */
export function EngagementEdit({
  draft, onChange,
}: { draft: Fields; onChange: (patch: Fields) => void }) {
  const engaged = draft.isEngaged === true;
  const heb = hebrewDateLabel(draft.weddingDate);
  return (
    <div className="eng-edit">
      <label className="eng-check">
        <input
          type="checkbox"
          checked={engaged}
          onChange={(e) =>
            onChange(e.target.checked ? { isEngaged: true } : { isEngaged: false, weddingDate: null })
          }
        />
        מאורס
      </label>
      {engaged && (
        <div className="eng-date" role="group" aria-label="תאריך חתונה">
          <span>תאריך חתונה</span>
          <HebrewDateInput
            idPrefix="card-wedding"
            value={draft.weddingDate}
            onChange={(iso) => onChange({ weddingDate: iso })}
          />
          {heb && <span className="eng-heb">{heb}</span>}
        </div>
      )}
      {engaged && draft.weddingDate && (
        <span className={`eng-note${draft.weddingDate <= israelToday() ? " eng-note--now" : ""}`} role="status">
          {draft.weddingDate <= israelToday()
            ? "התאריך היום או שכבר עבר: אחרי השמירה התלמיד יעבור לבוגרים הלילה."
            : "בתאריך החתונה התלמיד יעבור לבוגרים אוטומטית."}
        </span>
      )}
    </div>
  );
}
