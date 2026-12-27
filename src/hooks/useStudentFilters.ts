import { useDeferredValue, useMemo } from 'react';
import type { Student } from '../types/student';
import type { ColumnFilter } from '../types/table';
import { sortByWedding } from '../utils/engagement';
import { compareHebrew, uniqueSorted } from '../utils/listHelpers';
import { looksLikePhone, matchesEmail, matchesPhone, matchesWords, normalizeText } from '../utils/searchHelpers';
import { usePersistentState } from './usePersistentState';

export type StudentSort = 'lastNameAsc' | 'classNameAsc' | 'classThenName';

/** Search, filters and sorting of the students table. Everything is kept when leaving the page and coming back. */
export function useStudentFilters(students: Student[]) {
  const [query, setQuery] = usePersistentState('view:db:query', '');
  const [sortBy, setSortBy] = usePersistentState<StudentSort>('view:db:sortBy', 'lastNameAsc');
  const [lastName, setLastName] = usePersistentState('view:db:lastNameFilter', '');
  const [firstName, setFirstName] = usePersistentState('view:db:firstNameFilter', '');
  const [classNames, setClassNames] = usePersistentState<Set<string>>('view:db:classFilter', new Set());
  const [communities, setCommunities] = usePersistentState<Set<string>>('view:db:communityFilter', new Set());
  const [city, setCity] = usePersistentState('view:db:cityFilter', '');
  const [boarding, setBoarding] = usePersistentState<Set<string>>('view:db:boardingFilter', new Set());
  const [engagedOnly, setEngagedOnly] = usePersistentState<boolean>('view:db:engagedOnly', false);

  // typing stays responsive: the heavy filtering follows the input a moment later
  const deferredQuery = useDeferredValue(query);

  const displayed = useMemo(() => {
    let list = students;
    if (lastName)         list = list.filter((s) => (s.lastName || '').includes(lastName));
    if (firstName)        list = list.filter((s) => (s.firstName || '').includes(firstName));
    if (classNames.size)  list = list.filter((s) => classNames.has(s.className || ''));
    if (communities.size) list = list.filter((s) => communities.has(s.community || ''));
    if (city)             list = list.filter((s) => (s.city || '').includes(city));
    if (boarding.size)    list = list.filter((s) => boarding.has(s.boarding || ''));
    if (engagedOnly)      list = list.filter((s) => s.isEngaged === true);
    list = sortStudents(searchStudents(list, deferredQuery), sortBy);
    // the soonest wedding first; within the same date the order above is kept
    return engagedOnly ? sortByWedding(list) : list;
  }, [students, deferredQuery, lastName, firstName, classNames, communities, city, boarding, engagedOnly, sortBy]);

  const options = useMemo(() => ({
    lastName:  uniqueSorted(students.map((s) => s.lastName)),
    firstName: uniqueSorted(students.map((s) => s.firstName)),
    className: uniqueSorted(students.map((s) => s.className)),
    community: uniqueSorted(students.map((s) => s.community)),
    city:      uniqueSorted(students.map((s) => s.city)),
    boarding:  uniqueSorted(students.map((s) => s.boarding)),
  }), [students]);

  const columnFilters: Partial<Record<string, ColumnFilter>> = {
    lastName:  { kind: 'text', label: 'משפחה', options: options.lastName, value: lastName, onChange: setLastName },
    firstName: { kind: 'text', label: 'שם', options: options.firstName, value: firstName, onChange: setFirstName },
    className: { kind: 'choice', label: 'שיעור', options: options.className, selected: classNames, onChange: setClassNames },
    community: { kind: 'choice', label: 'קהילה', options: options.community, selected: communities, onChange: setCommunities },
    city:      { kind: 'text', label: 'עיר', options: options.city, value: city, onChange: setCity },
    boarding:  { kind: 'choice', label: 'פנימייה', options: options.boarding, selected: boarding, onChange: setBoarding },
  };

  const activeCount = [lastName, firstName, city].filter(Boolean).length
    + classNames.size + communities.size + boarding.size + (engagedOnly ? 1 : 0);

  function reset() {
    setQuery('');
    setLastName('');
    setFirstName('');
    setClassNames(new Set());
    setCommunities(new Set());
    setCity('');
    setBoarding(new Set());
    setEngagedOnly(false);
  }

  // changes with every filter and sort, but not with the search text (see useFadeOnChange)
  const viewKey = JSON.stringify([sortBy, engagedOnly, lastName, firstName, [...classNames], [...communities], city, [...boarding]]);

  return { query, setQuery, sortBy, setSortBy, engagedOnly, setEngagedOnly, columnFilters, displayed, activeCount, reset, viewKey };
}

export type StudentFilters = ReturnType<typeof useStudentFilters>;

function searchStudents(list: Student[], query: string): Student[] {
  if (!query.trim()) return list;

  // a number (phone or ID): only the digits are compared, so dashes, spaces and +972 don't matter
  if (looksLikePhone(query)) {
    const digits = query.replace(/\D/g, '');
    return list.filter((s) =>
      (s.passportOrId || '').replace(/\D/g, '').includes(digits) ||
      matchesPhone(query, [s.homePhone, s.fatherPhone, s.motherPhone, s.contactPhone]));
  }

  // text: every word must appear in the name, the ID or the email
  const words = normalizeText(query).split(' ').filter(Boolean);
  const rawWords = query.trim().split(/\s+/);
  const inNameOrId = (word: string, s: Student) => matchesWords(word, [s.lastName, s.firstName, s.passportOrId]);
  return list.filter((s) =>
    words.every((w) => inNameOrId(w, s)) ||
    rawWords.every((w) => inNameOrId(w, s) || matchesEmail(w, s.email)));
}

function sortStudents(list: Student[], sortBy: StudentSort): Student[] {
  return [...list].sort((a, b) => {
    if (sortBy === 'lastNameAsc') return compareHebrew(a.lastName, b.lastName);
    if (sortBy === 'classNameAsc') return compareHebrew(a.className, b.className);
    return compareHebrew(a.className, b.className) || compareHebrew(a.lastName, b.lastName);
  });
}
