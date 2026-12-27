import { useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import type { Alumni } from '../../types/student';
import { fullName } from '../../utils/engagedList';
import { hebrewDateLabel } from '../../utils/engagement';
import { fmtIsoDate } from '../../utils/graduation';

export function RecentlyMarried({ alumni }: { alumni: Alumni[] }) {
  const navigate = useNavigate();
  if (alumni.length === 0) return null;
  return (
    <section className="eng-recent">
      <h2 className="eng-recent-title">
        <GraduationCap size={16} /> התחתנו בחצי השנה האחרונה ועברו לבוגרים ({alumni.length})
      </h2>
      <ul className="eng-recent-list">
        {alumni.map((a) => (
          <li key={a.id}>
            <button className="eng-recent-item" onClick={() => navigate(`/alumni/${encodeURIComponent(a.passportOrId || a.id)}`)}>
              <b>{fullName(a)}</b>
              <span dir="ltr">{fmtIsoDate(a.weddingDate)}</span>
              <span className="eng-heb-small">{hebrewDateLabel(a.weddingDate)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
