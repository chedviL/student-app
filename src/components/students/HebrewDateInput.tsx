import { useEffect, useMemo, useState } from "react";
import { israelToday } from "../../utils/graduation";
import {
  HEBREW_MONTH_LABEL, hebrewDayLabel, hebrewMonthDays, hebrewMonths, hebrewToIso, hebrewYearLabel, isoToHebrew,
  type HebrewMonthKey,
} from "../../utils/hebrewCalendar";
import "./HebrewDateInput.css";

type Sel = { year: number | ""; month: HebrewMonthKey | ""; day: number | "" };

const fromIso = (iso: string | null | undefined): Sel => {
  const h = isoToHebrew(iso);
  return h ? { year: h.year, month: h.month, day: h.day } : { year: "", month: "", day: "" };
};

/**
 * A date picked either in Hebrew (day / month / year) or in Gregorian; both stay in step.
 * The value is always the Gregorian YYYY-MM-DD (what the database keeps), or null.
 */
export function HebrewDateInput({
  value, onChange, gregorianClassName = "", autoFocus, onKeyDown, idPrefix = "heb-date",
}: {
  value: string | null | undefined;
  onChange: (iso: string | null) => void;
  gregorianClassName?: string;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  idPrefix?: string;
}) {
  const today = israelToday();
  const thisYear = isoToHebrew(today)?.year ?? 5787;
  const [sel, setSel] = useState<Sel>(() => fromIso(value));

  // follow the value when it changes from outside (the Gregorian field, a reset)
  useEffect(() => {
    const cur = sel.year && sel.month && sel.day ? hebrewToIso(sel.year, sel.month, sel.day) : "";
    if ((value || "") !== cur && (value || sel.year || sel.month || sel.day)) {
      if (value) setSel(fromIso(value));
      else if (cur) setSel({ year: "", month: "", day: "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const years = useMemo(() => {
    const list = [thisYear - 1, thisYear, thisYear + 1, thisYear + 2];
    if (sel.year && !list.includes(sel.year)) list.push(sel.year);
    return list.sort((a, b) => a - b);
  }, [thisYear, sel.year]);

  // without a year, months follow the coming year (so Adar I / II show when relevant)
  const monthYear = sel.year || thisYear;
  const months = hebrewMonths(monthYear);
  const maxDay = sel.month ? hebrewMonthDays(monthYear, sel.month) : 30;

  function update(next: Sel) {
    // a month that does not exist in the chosen year (Adar I in a regular year) is dropped
    if (next.year && next.month && !hebrewMonths(next.year).includes(next.month)) {
      next = { ...next, month: next.month.startsWith("Adar") ? (hebrewMonths(next.year).includes("Adar") ? "Adar" : "Adar II") : "" };
    }
    // day 30 in a 29-day month is dropped rather than moved silently
    if (next.year && next.month && next.day && !hebrewToIso(next.year, next.month, next.day)) next = { ...next, day: "" };
    // day and month without a year: the next time that date comes (this year or next)
    if (!next.year && next.month && next.day) {
      for (const y of [thisYear, thisYear + 1, thisYear + 2]) {
        const m = hebrewMonths(y).includes(next.month) ? next.month
          : next.month.startsWith("Adar") ? (hebrewMonths(y).includes("Adar") ? "Adar" : "Adar II") : next.month;
        const iso = hebrewToIso(y, m as HebrewMonthKey, next.day);
        if (iso && iso >= today) { next = { year: y, month: m as HebrewMonthKey, day: next.day }; break; }
      }
    }
    setSel(next);
    const iso = next.year && next.month && next.day ? hebrewToIso(next.year, next.month, next.day) : "";
    if ((iso || null) !== (value || null)) onChange(iso || null);
  }

  return (
    <span className="hdi" onKeyDown={onKeyDown}>
      <span className="hdi-heb" role="group" aria-label="תאריך עברי">
        <select id={`${idPrefix}-day`} className="hdi-select hdi-day" aria-label="יום בחודש העברי" value={sel.day}
          autoFocus={autoFocus}
          onChange={(e) => update({ ...sel, day: e.target.value ? Number(e.target.value) : "" })}>
          <option value="">יום</option>
          {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>{hebrewDayLabel(d)}</option>
          ))}
        </select>
        <select id={`${idPrefix}-month`} className="hdi-select hdi-month" aria-label="חודש עברי" value={sel.month}
          onChange={(e) => update({ ...sel, month: e.target.value as HebrewMonthKey | "" })}>
          <option value="">חודש</option>
          {months.map((m) => <option key={m} value={m}>{HEBREW_MONTH_LABEL[m]}</option>)}
        </select>
        <select id={`${idPrefix}-year`} className="hdi-select hdi-year" aria-label="שנה עברית" value={sel.year}
          onChange={(e) => update({ ...sel, year: e.target.value ? Number(e.target.value) : "" })}>
          <option value="">שנה</option>
          {years.map((y) => <option key={y} value={y}>{hebrewYearLabel(y)}</option>)}
        </select>
      </span>
      <span className="hdi-or">לועזי</span>
      <input
        id={`${idPrefix}-greg`}
        type="date"
        className={`hdi-greg ${gregorianClassName}`.trim()}
        aria-label="תאריך לועזי"
        value={value ?? ""}
        onChange={(e) => { const v = e.target.value || null; setSel(fromIso(v)); onChange(v); }}
      />
    </span>
  );
}
