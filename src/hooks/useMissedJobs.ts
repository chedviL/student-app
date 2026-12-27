import { useEffect, useState } from 'react';
import { getMissedJobs } from '../api/automaticJobsApi';
import type { MissedJob } from '../utils/automaticJobs';

const HOUR = 3_600_000;

/** Checked on login, and again when returning to a tab that was left open. */
export function useMissedJobs(): MissedJob[] {
  const [missed, setMissed] = useState<MissedJob[]>([]);
  useEffect(() => {
    let active = true;
    let last = 0;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < HOUR) return;
      last = Date.now();
      getMissedJobs()
        .then((list) => { if (active) setMissed(list); })
        .catch(() => { last = 0; }); // could not check: say nothing, try again next time
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => { active = false; document.removeEventListener('visibilitychange', check); };
  }, []);
  return missed;
}
