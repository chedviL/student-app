import type { CSSProperties } from 'react';
import { useStudents } from '../../context/StudentsContext';
import { PAYMENT_METHODS } from '../../utils/tuitionRules';

/**
 * Payment method ("אמצעי"). A list rather than free text: a typing mistake would
 * silently stop the automatic credit. Methods already in use are offered too, and
 * the current value is always listed, so opening the form never hides it.
 */
export function RankSelect({
  value, onChange, emptyLabel = '—', className, style, disabled, id,
}: {
  value: string;
  onChange: (value: string) => void;
  emptyLabel?: string;
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
  id?: string;
}) {
  const { students } = useStudents();
  const inUse = students.map((s) => (s.tuitionRank ?? '').trim()).filter((r) => r && !/^\d+$/.test(r));
  const options = [...new Set([...PAYMENT_METHODS, ...inUse, ...(value ? [value] : [])])];
  return (
    <select id={id} aria-label="אמצעי" className={className} style={style} disabled={disabled}
      value={value} onClick={(e) => e.stopPropagation()} onChange={(e) => onChange(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}
