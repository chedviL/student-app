import { useDeferredValue, useMemo } from 'react';
import type { Alumni } from '../types/student';
import type { ColumnFilter } from '../types/table';
import { compareHebrew, uniqueSorted } from '../utils/listHelpers';
import { inDateRange, matchesWords, toIsoDate } from '../utils/searchHelpers';
import { BALANCE_KIND_LABEL, balanceKind } from '../utils/tuitionBalance';
import type { Balances } from './useBalances';
import { usePersistentState } from './usePersistentState';

export type AlumniSort = 'lastNameAsc' | 'classNameAsc' | 'classThenName' | 'graduatedDesc' | 'graduatedAsc';

/** Search, filters and sorting of the alumni table. Everything is kept when leaving the page and coming back. */
export function useAlumniFilters(alumni: Alumni[], balances: Balances) {
  const [query, setQuery] = usePersistentState('view:alumni:query', '');
  const [sortBy, setSortBy] = usePersistentState<AlumniSort>('view:alumni:sortBy', 'lastNameAsc');
  const [graduatedFrom, setGraduatedFrom] = usePersistentState('view:alumni:graduatedFrom', '');
  const [graduatedTo, setGraduatedTo] = usePersistentState('view:alumni:graduatedTo', '');
  const [lastName, setLastName] = usePersistentState('view:alumni:lastNameFilter', '');
  const [firstName, setFirstName] = usePersistentState('view:alumni:firstNameFilter', '');
  const [communities, setCommunities] = usePersistentState<Set<string>>('view:alumni:communityFilter', new Set());
  const [city, setCity] = usePersistentState('view:alumni:cityFilter', '');
  const [balanceKinds, setBalanceKinds] = usePersistentState<Set<string>>('view:alumni:balanceFilter', new Set());
  const [notes, setNotes] = usePersistentState<Set<string>>('view:alumni:tuitionStatusFilter', new Set());
  const [paymentMethods, setPaymentMethods] = usePersistentState<Set<string>>('view:alumni:paymentMethodFilter', new Set());

  // typing stays responsive: the heavy filtering follows the input a moment later
  const deferredQuery = useDeferredValue(query);

  const displayed = useMemo(() => {
    let list = alumni;
    if (lastName)            list = list.filter((a) => (a.lastName || '').includes(lastName));
    if (firstName)           list = list.filter((a) => (a.firstName || '').includes(firstName));
    if (communities.size)    list = list.filter((a) => communities.has(a.community || ''));
    if (city)                list = list.filter((a) => (a.city || '').includes(city));
    if (notes.size)          list = list.filter((a) => notes.has(a.paymentStatusNotes || ''));
    if (paymentMethods.size) list = list.filter((a) => paymentMethods.has(a.paymentMethod || ''));
    if (balanceKinds.size && balances instanceof Map) {
      list = list.filter((a) => balanceKinds.has(BALANCE_KIND_LABEL[balanceKind(balances.get(a.id), a.tuition)]));
    }
    if (graduatedFrom || graduatedTo) {
      list = list.filter((a) => inDateRange(toIsoDate(a.graduatedAt), graduatedFrom, graduatedTo));
    }
    if (deferredQuery.trim()) {
      list = list.filter((a) => matchesWords(deferredQuery, [a.lastName, a.firstName, a.passportOrId]));
    }
    return sortAlumni(list, sortBy);
  }, [alumni, deferredQuery, lastName, firstName, communities, city, balanceKinds, balances, notes, paymentMethods, graduatedFrom, graduatedTo, sortBy]);

  const options = useMemo(() => ({
    lastName:           uniqueSorted(alumni.map((a) => a.lastName)),
    firstName:          uniqueSorted(alumni.map((a) => a.firstName)),
    community:          uniqueSorted(alumni.map((a) => a.community)),
    city:               uniqueSorted(alumni.map((a) => a.city)),
    paymentStatusNotes: uniqueSorted(alumni.map((a) => a.paymentStatusNotes)),
    paymentMethod:      uniqueSorted(alumni.map((a) => a.paymentMethod)),
  }), [alumni]);

  const columnFilters: Partial<Record<string, ColumnFilter>> = {
    lastName:  { kind: 'text', label: 'משפחה', options: options.lastName, value: lastName, onChange: setLastName },
    firstName: { kind: 'text', label: 'שם', options: options.firstName, value: firstName, onChange: setFirstName },
    community: { kind: 'choice', label: 'קהילה', options: options.community, selected: communities, onChange: setCommunities },
    city:      { kind: 'text', label: 'עיר', options: options.city, value: city, onChange: setCity },
    balance:   { kind: 'choice', label: 'מצב שכ"ל', options: Object.values(BALANCE_KIND_LABEL), selected: balanceKinds, onChange: setBalanceKinds },
    paymentStatusNotes: { kind: 'choice', label: 'הערה', options: options.paymentStatusNotes, selected: notes, onChange: setNotes },
    paymentMethod: { kind: 'choice', label: 'אמצעי תשלום', options: options.paymentMethod, selected: paymentMethods, onChange: setPaymentMethods },
  };

  const activeCount = [lastName, firstName, city, graduatedFrom || graduatedTo].filter(Boolean).length
    + communities.size + balanceKinds.size + notes.size + paymentMethods.size;

  function clearDates() {
    setGraduatedFrom('');
    setGraduatedTo('');
  }

  function reset() {
    setQuery('');
    setLastName('');
    setFirstName('');
    setCommunities(new Set());
    setCity('');
    setBalanceKinds(new Set());
    setNotes(new Set());
    setPaymentMethods(new Set());
    clearDates();
  }

  // changes with every filter and sort, but not with the search text (see useFadeOnChange)
  const viewKey = JSON.stringify([
    sortBy, graduatedFrom, graduatedTo, lastName, firstName, [...communities], city,
    [...balanceKinds], [...notes], [...paymentMethods],
  ]);

  return {
    query, setQuery, sortBy, setSortBy,
    lastName, setLastName, lastNameOptions: options.lastName,
    graduatedFrom, setGraduatedFrom, graduatedTo, setGraduatedTo, clearDates,
    columnFilters, displayed, activeCount, reset, viewKey,
  };
}

export type AlumniFilters = ReturnType<typeof useAlumniFilters>;

function sortAlumni(list: Alumni[], sortBy: AlumniSort): Alumni[] {
  return [...list].sort((a, b) => {
    if (sortBy === 'lastNameAsc') return compareHebrew(a.lastName, b.lastName);
    if (sortBy === 'classNameAsc') return compareHebrew(a.className, b.className);
    if (sortBy === 'classThenName') return compareHebrew(a.className, b.className) || compareHebrew(a.lastName, b.lastName);

    const dateA = toIsoDate(a.graduatedAt);
    const dateB = toIsoDate(b.graduatedAt);
    // someone without a date is always last, in both directions
    if (!dateA || !dateB) return (dateA ? 0 : 1) - (dateB ? 0 : 1) || compareHebrew(a.lastName, b.lastName);
    const byDate = sortBy === 'graduatedDesc' ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
    return byDate || compareHebrew(a.lastName, b.lastName);
  });
}
