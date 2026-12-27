/** Regression tests for the second full review. */
import { Suspense } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Student } from '../../types/student';

const ctx = vi.hoisted(() => ({ updateLocal: vi.fn(), updateAlumnus: vi.fn(), students: [] as unknown[] }));
const api = vi.hoisted(() => ({ month: vi.fn(), setCurrency: vi.fn() }));
vi.mock('../../lib/supabaseClient', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../../context/StudentsContext', () => ({ useStudents: () => ({ students: ctx.students, loading: false, error: '', updateLocal: ctx.updateLocal }) }));
vi.mock('../../context/AlumniContext', () => ({ useAlumni: () => ({ alumni: [], updateLocal: ctx.updateAlumnus }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../api/tuitionApi', async (orig) => ({
  ...(await orig<object>()),
  getStudentBalance: () => Promise.resolve({ studentId: '1', currentBalance: 0, currency: null, status: 'no_currency' }),
  getStudentMonthlyHistory: () => Promise.resolve([]),
  setStudentCurrency: api.setCurrency, setAlumniCurrency: api.setCurrency,
  getMonthTransactions: api.month,
}));

import ErrorBoundary from '../../components/common/ErrorBoundary';
import { lazyPage } from '../../utils/lazyPage';
import { matchesWords, normalizeText } from '../../utils/searchHelpers';
import { authErrorMessage, loadErrorMessage } from '../../utils/dbErrors';
import { TuitionModal } from '../../components/tuition/TuitionModal';
import { MonthRow } from '../../components/tuition/TuitionSection';
import SearchStudentPage from '../../pages/SearchStudentPage';

const st = { id: '1', firstName: 'יוסף אשר', lastName: 'באב"ד', className: 'א', passportOrId: '11/22', tuition: '700', tuitionRank: '', tuitionCurrency: null } as unknown as Student;
beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); ctx.students = [st]; });

describe('a screen that fails', () => {
  let quiet: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { quiet = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => quiet.mockRestore());

  it('shows a message with a refresh button instead of a blank page', () => {
    const Broken = () => { throw new Error('x'); };
    render(<ErrorBoundary><Broken /></ErrorBoundary>);
    expect(screen.getByText('המסך הזה לא נטען')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'רענון הדף' })).toBeInTheDocument();
  });

  it('missing page code after a new version: one automatic reload, then the message', async () => {
    const reload = vi.fn();
    const load = () => Promise.reject(new Error('Failed to fetch dynamically imported module'));
    const show = () => { const P = lazyPage(load, reload); return render(<ErrorBoundary><Suspense fallback="טוען"><P /></Suspense></ErrorBoundary>); };
    const first = show();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.getByText('טוען')).toBeInTheDocument();
    first.unmount();
    show();
    expect(await screen.findByText('המסך הזה לא נטען')).toBeInTheDocument();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('search', () => {
  it('quote marks and word order do not matter', () => {
    for (const q of ['באבד', 'באב"ד', 'באב״ד', "באב''ד", 'יוסף באבד', 'באבד יוסף', '11/22', ''])
      expect(matchesWords(q, [st.lastName, st.firstName, st.passportOrId]), q).toBe(true);
    expect(matchesWords('באבד משה', [st.lastName, st.firstName])).toBe(false);
    expect(normalizeText("דז'דק")).toBe(normalizeText('דז׳דק'));
  });
  it('search page finds the name typed without quote marks', async () => {
    render(<MemoryRouter><SearchStudentPage /></MemoryRouter>);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'באבד' } });
    expect(await screen.findByText(/באב"ד יוסף אשר/)).toBeInTheDocument();
  });
});

it('currency set on the card is updated in the shared list, so the alert goes away', async () => {
  api.setCurrency.mockResolvedValue(undefined);
  render(<TuitionModal student={st} onClose={vi.fn()} />);
  fireEvent.click((await screen.findAllByRole('button', { name: /שקל/ }))[0]);
  await waitFor(() => expect(ctx.updateLocal).toHaveBeenCalledWith(expect.objectContaining({ id: '1', tuitionCurrency: 'ILS' })));
});

it('month details that failed to load say so, not "no transactions"', async () => {
  api.month.mockRejectedValue(new Error('Failed to fetch'));
  render(<MonthRow studentId="1" billingMonth="2026-12-01" charges={-700} credits={0} monthlyTotal={-700} balanceAfterMonth={-700} currency="ILS" />);
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByText(/אין חיבור לשרת/)).toBeInTheDocument();
  expect(screen.queryByText('אין פעולות')).toBeNull();
});

it('login errors: no connection is not "wrong password"', () => {
  expect(authErrorMessage('Invalid login credentials')).toBe('אימייל או סיסמה שגויים');
  expect(authErrorMessage('Failed to fetch')).toMatch(/אין חיבור/);
  expect(authErrorMessage('Request rate limit reached')).toMatch(/יותר מדי/);
  expect(loadErrorMessage(new Error('JWT expired'))).toMatch(/פג/);
});
