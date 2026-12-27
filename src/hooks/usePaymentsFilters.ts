import { useMemo } from 'react';
import type { Student } from '../types/student';
import type { TuitionBalance } from '../types/tuition';
import { matchesWords, normalizeText } from '../utils/searchHelpers';
import { isFreeOfCharge } from '../utils/tuitionRules';
import { usePersistentState } from './usePersistentState';

export type PaymentsSort = 'name' | 'balance';
export type PaymentsStatus = 'all' | 'debt' | 'ok' | 'attention';

/** Search, filters and sorting of the students tab. Everything is kept when leaving the page and coming back. */
export function usePaymentsFilters(students: Student[], balances: Map<string, TuitionBalance>) {
  const [search, setSearch] = usePersistentState('view:paymentsTable:search', '');
  const [status, setStatus] = usePersistentState<PaymentsStatus>('view:paymentsTable:filterStatus', 'all');
  const [currency, setCurrency] = usePersistentState('view:paymentsTable:filterCurrency', '');
  const [method, setMethod] = usePersistentState('view:paymentsTable:filterRank', '');
  const [sortKey, setSortKey] = usePersistentState<PaymentsSort>('view:paymentsTable:sortKey', 'name');
  const [sortAsc, setSortAsc] = usePersistentState('view:paymentsTable:sortAsc', true);

  const methods = useMemo(() => [...new Set(students.map((s) => s.tuitionRank).filter(Boolean))].sort(), [students]);

  const displayed = useMemo(() => {
    const list = students.filter((s) =>
      (!search || matchesSearch(s, search)) &&
      (!currency || s.tuitionCurrency === currency) &&
      (!method || s.tuitionRank === method) &&
      matchesStatus(s, balances.get(s.id), status));

    const direction = sortAsc ? 1 : -1;
    return list.sort((a, b) => {
      if (sortKey === 'balance') {
        const balanceA = balances.get(a.id)?.currentBalance ?? 0;
        const balanceB = balances.get(b.id)?.currentBalance ?? 0;
        return direction * (balanceA - balanceB);
      }
      return direction * `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'he');
    });
  }, [students, search, status, currency, method, sortKey, sortAsc, balances]);

  /** A click on a title sorts by it, and another click reverses the order. */
  function toggleSort(key: PaymentsSort) {
    if (sortKey === key) {
      setSortAsc((asc) => !asc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  // changes with every filter and sort, but not with the search text (see useFadeOnChange)
  const viewKey = JSON.stringify([status, currency, method, sortKey, sortAsc]);

  return {
    search, setSearch, status, setStatus, currency, setCurrency, method, setMethod, methods,
    sortKey, sortAsc, toggleSort, displayed, viewKey,
  };
}

function matchesSearch(student: Student, search: string): boolean {
  return (
    matchesWords(search, [student.lastName, student.firstName, student.passportOrId]) ||
    matchesWords(search, [student.fatherName]) ||
    // class as a whole phrase: "קיבוץ ב" must not match every "קיבוץ" with a ב in the name
    normalizeText(student.className).includes(normalizeText(search))
  );
}

function matchesStatus(student: Student, balance: TuitionBalance | undefined, status: PaymentsStatus): boolean {
  switch (status) {
    case 'all': return true;
    case 'debt': return !!balance && balance.currentBalance < 0;
    case 'ok': return !!balance && balance.currentBalance >= 0 && balance.status !== 'no_currency';
    case 'attention': return !isFreeOfCharge(student.tuition) && (!student.tuitionCurrency || balance?.status === 'no_currency');
  }
}
