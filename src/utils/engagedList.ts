import type { Alumni, Student } from '../types/student';
import { daysUntil, hebrewMonthLabel } from './engagement';
import { fmtIsoDate } from './graduation';
import { matchesWords } from './searchHelpers';

export interface WeddingGroup {
  label: string;
  students: Student[];
}

export function fullName(person: Pick<Student, 'lastName' | 'firstName'>): string {
  return `${person.lastName || ''} ${person.firstName || ''}`.trim();
}

export function matchesStudent(student: Student, query: string): boolean {
  return matchesWords(query, [student.lastName, student.firstName, student.passportOrId, student.className]);
}

/** "היום", "מחר", "בעוד 12 ימים" */
export function whenLabel(date: string, today: string): string {
  const days = daysUntil(date, today);
  if (days === 0) return 'היום';
  if (days === 1) return 'מחר';
  if (days < 0) return 'התאריך עבר';
  return `בעוד ${days} ימים`;
}

export function sortByWedding(students: Student[]): Student[] {
  return students
    .filter((s) => !!s.weddingDate)
    .sort((a, b) => a.weddingDate!.localeCompare(b.weddingDate!) || compareNames(a, b));
}

export function withoutWeddingDate(students: Student[]): Student[] {
  return students.filter((s) => !s.weddingDate).sort(compareNames);
}

/** Splits a list that is already sorted by date into Hebrew months. */
export function groupByHebrewMonth(sorted: Student[]): WeddingGroup[] {
  const groups: WeddingGroup[] = [];
  for (const student of sorted) {
    const label = hebrewMonthLabel(student.weddingDate) || fmtIsoDate(student.weddingDate).slice(3);
    const last = groups.at(-1);
    if (last?.label === label) last.students.push(student);
    else groups.push({ label, students: [student] });
  }
  return groups;
}

/** Engaged alumni whose wedding was in the last 180 days, newest first. */
export function marriedRecently(alumni: Alumni[], today: string): Alumni[] {
  const from = new Date(`${today}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 180);
  const fromIso = from.toISOString().slice(0, 10);
  return alumni
    .filter((a) => a.isEngaged === true && a.weddingDate && a.weddingDate >= fromIso && a.weddingDate <= today)
    .sort((a, b) => b.weddingDate!.localeCompare(a.weddingDate!));
}

function compareNames(a: Student, b: Student): number {
  return fullName(a).localeCompare(fullName(b), 'he');
}
