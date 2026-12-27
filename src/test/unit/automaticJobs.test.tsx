import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Student } from '../../types/student';

const db = vi.hoisted(() => ({ billing: new Set<string>(), ages: new Set<string>(), error: null as null | { message: string } }));
vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: (table: string) => {
      let month = '';
      const b = {
        select: () => b, limit: () => b,
        eq: (c: string, v: string) => { if (c === 'billing_month' || c === 'update_date') month = v; return b; },
        then: (ok: (v: unknown) => unknown) => Promise.resolve(db.error ? { data: null, error: db.error }
          : { data: (table === 'monthly_age_updates' ? db.ages : db.billing).has(month) ? [{ id: 1 }] : [], error: null }).then(ok),
      };
      return b;
    },
  },
}));
let students: Student[] = [];
vi.mock('../../context/StudentsContext', () => ({ useStudents: () => ({ students, loading: false }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import BillingSetupAlert from '../../components/tuition/BillingSetupAlert';
import { getMissedJobs } from '../../api/automaticJobsApi';
import { expectedAgeMonth, expectedBillingMonths, missedJobText } from '../../utils/automaticJobs';

const at = (s: string) => new Date(s);
beforeEach(() => {
  sessionStorage.clear(); students = []; db.error = null;
  const now = new Date();
  db.billing = new Set(expectedBillingMonths(now)); db.ages = new Set([expectedAgeMonth(now)]);
});

describe('what should have run by now', () => {
  it('billing: only after the run on the 21st, never before the first month', () => {
    expect(expectedBillingMonths(at('2027-01-21T02:59:00Z'))[0]).toBe('2026-12-01');
    expect(expectedBillingMonths(at('2027-01-21T03:00:00Z'))[0]).toBe('2027-01-01');
    expect(expectedBillingMonths(at('2026-12-27T00:00:00Z'))).toEqual(['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01']);
    expect(expectedBillingMonths(at('2027-12-31T00:00:00Z'))).toHaveLength(6);
  });
  it('ages: after the run on the 1st, across the new year', () => {
    expect(expectedAgeMonth(at('2027-01-01T00:59:00Z'))).toBe('2026-12-01');
    expect(expectedAgeMonth(at('2027-01-01T01:00:00Z'))).toBe('2027-01-01');
  });
});

it('an older missed charge stays reported after the next month was charged', async () => {
  db.billing = new Set(expectedBillingMonths(at('2027-02-25T00:00:00Z')).filter((m) => m !== '2027-01-01'));
  db.ages = new Set(['2027-02-01']);
  expect(await getMissedJobs(at('2027-02-25T00:00:00Z'))).toEqual([{ job: 'billing', month: '2027-01-01' }]);
  expect(missedJobText({ job: 'billing', month: '2027-01-01' })).toBe('החיוב החודשי של ינואר 2027 לא בוצע');
});

describe('alert', () => {
  const ui = () => render(<MemoryRouter><BillingSetupAlert /></MemoryRouter>);
  const settle = () => new Promise((r) => setTimeout(r, 20));

  it('nothing when everything ran', async () => {
    ui(); await settle();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('nothing when the check itself failed', async () => {
    db.error = { message: 'Failed to fetch' };
    ui(); await settle();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('opens once by itself, names the job, and the badge stays', async () => {
    db.billing = new Set([...db.billing].slice(1));
    const first = ui();
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText(/החיוב החודשי של .* לא בוצע/)).toBeInTheDocument();
    expect(within(d).getByText(/לא להוסיף חיובים ידנית/)).toBeInTheDocument();
    expect(within(d).queryByText(/לא יחויבו/)).toBeNull();
    fireEvent.click(within(d).getByText('סגירה'));
    expect(screen.queryByRole('dialog')).toBeNull();
    first.unmount();
    ui();
    fireEvent.click(await screen.findByRole('button', { name: 'פעולה אוטומטית לא בוצעה' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('together with students who miss details: one badge, both groups', async () => {
    db.ages = new Set();
    students = [{ id: 'a', firstName: 'א', lastName: 'ב', passportOrId: '1', tuition: '' } as Student];
    ui();
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByText(/עדכון הגילאים של .* לא בוצע/)).toBeInTheDocument());
    expect(screen.getByText(/ולא יחויבו \(1\)/)).toBeInTheDocument();
    expect(screen.queryByText(/לא להוסיף חיובים ידנית/)).toBeNull();
  });
});
