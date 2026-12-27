import { useEffect, useState } from 'react';
import { getAllBalances } from '../api/tuitionApi';
import type { TuitionBalance } from '../types/tuition';

/** Balance by person id. Not loaded yet or failed are separate states, so they are never shown as 0. */
export type Balances = Map<string, TuitionBalance> | 'loading' | 'error';

/**
 * Loads the tuition balance of everyone.
 * @param ready    false: wait (the people themselves are still loading)
 * @param reloadOn the balances are loaded again when this value changes
 */
export function useBalances(ready = true, reloadOn?: unknown): Balances {
  const [balances, setBalances] = useState<Balances>('loading');

  useEffect(() => {
    if (!ready) return;
    let active = true; // the answer is ignored if the page was closed meanwhile
    getAllBalances()
      .then((list) => { if (active) setBalances(new Map(list.map((b) => [b.studentId, b]))); })
      .catch(() => { if (active) setBalances('error'); });
    return () => { active = false; };
  }, [ready, reloadOn]);

  return balances;
}
