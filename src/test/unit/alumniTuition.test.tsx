import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Alumni } from '../../types/student';
import type { TuitionBalance } from '../../types/tuition';
import { balanceText } from '../../utils/tuitionBalance';

const mk = (id: string, o: Partial<Alumni> = {}) => ({ id, passportOrId: id, firstName: id, lastName: 'כהן', tuition: '700', tuitionRank: 'מזומן', tuitionCurrency: 'USD', graduatedAt: '2026-09-15', ...o }) as Alumni;
const bal = (studentId: string, currency: 'ILS' | 'USD' | null, currentBalance: number): TuitionBalance =>
  ({ studentId, currency, currentBalance, status: currency ? (currentBalance < 0 ? 'debt' : 'ok') : 'no_currency' }) as TuitionBalance;

const alumni = [mk('a'), mk('b'), mk('c'), mk('d', { tuitionCurrency: null })];
const alumniLocal = vi.fn();
const studentsLocal = vi.fn();
vi.mock('../../context/AlumniContext', () => ({ useAlumni: () => ({ alumni, loading: false, error: '', updateLocal: alumniLocal }) }));
vi.mock('../../context/StudentsContext', () => ({ useStudents: () => ({ updateLocal: studentsLocal }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

const getAllBalances = vi.fn();
const setAlumniCurrency = vi.fn().mockResolvedValue(undefined);
const setStudentCurrency = vi.fn().mockResolvedValue(undefined);
vi.mock('../../api/tuitionApi', async (orig) => ({
  ...(await orig<typeof import('../../api/tuitionApi')>()),
  getAllBalances: () => getAllBalances(),
  getStudentBalance: async () => bal('d', null, 0),
  getStudentMonthlyHistory: async () => [],
  setAlumniCurrency: (...a: unknown[]) => setAlumniCurrency(...a),
  setStudentCurrency: (...a: unknown[]) => setStudentCurrency(...a),
}));
const updateAlumnus = vi.fn();
const updateStudent = vi.fn();
vi.mock('../../api/alumniApi', () => ({ updateAlumnus: (id: string, f: unknown) => updateAlumnus(id, f) }));
vi.mock('../../api/studentsApi', () => ({ updateStudent: (id: string, f: unknown) => updateStudent(id, f) }));

import AlumniPage from '../../pages/AlumniPage';
import { TuitionModal } from '../../components/tuition/TuitionModal';

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); vi.clearAllMocks(); });

describe('balanceText', () => {
  it.each([
    [bal('x', 'USD', -700), 'חוב 700 $'], [bal('x', 'ILS', 1250.5), 'זיכוי 1,250.5 ₪'],
    [bal('x', 'ILS', 0), '0 ₪'], [bal('x', null, 0), 'לא הוגדר'], [undefined, 'לא הוגדר'],
  ])('%#', (b, text) => expect(balanceText(b, '700')).toBe(text));
  it.each(['', ' (חוב) להמשיך לגבות'])('0 without a price is no data: %j', (price) => {
    expect(balanceText(bal('x', 'ILS', 0), price)).toBe('—');
    expect(balanceText(bal('x', 'ILS', -300), price)).toBe('חוב 300 ₪');
  });
});

describe('AlumniPage tuition column', () => {
  it('shows the amount, coloured by debt or credit, and filters by it', async () => {
    getAllBalances.mockResolvedValue([bal('a', 'USD', -700), bal('b', 'ILS', 200), bal('c', 'ILS', 0), bal('d', null, 0)]);
    render(<MemoryRouter><AlumniPage /></MemoryRouter>);
    expect(await screen.findByText('חוב 700 $')).toHaveClass('al-balance--debt');
    expect(screen.getByText('זיכוי 200 ₪')).toHaveClass('al-balance--credit');
    expect(screen.getByText('0 ₪')).toHaveClass('al-balance--zero');
    fireEvent.click(screen.getByRole('button', { name: /מצב שכ"ל/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'חוב' }));
    await waitFor(() => expect(screen.queryByText('זיכוי 200 ₪')).toBeNull());
    expect(screen.getByText('חוב 700 $')).toBeInTheDocument();
  });

  it('a failed load is never shown as zero', async () => {
    getAllBalances.mockRejectedValue(new Error('x'));
    render(<MemoryRouter><AlumniPage /></MemoryRouter>);
    expect(await screen.findAllByText('לא נטען')).toHaveLength(4);
    expect(screen.queryByText(/^0 /)).toBeNull();
  });
});

describe('tuition window of an alumnus saves to alumni', () => {
  it('currency and price go to alumni, never to students', async () => {
    updateAlumnus.mockResolvedValue(mk('d', { tuition: '900' }));
    render(<TuitionModal student={alumni[3]} isAlumni onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: '₪ שקל' }));
    await waitFor(() => expect(setAlumniCurrency).toHaveBeenCalledWith('d', 'ILS'));
    fireEvent.click(await screen.findByRole('button', { name: /עריכה/ }));
    fireEvent.change(screen.getByDisplayValue('700'), { target: { value: '900' } });
    fireEvent.click(screen.getByRole('button', { name: /שמור/ }));
    await waitFor(() => expect(updateAlumnus).toHaveBeenCalledWith('d', { tuition: '900', tuitionRank: 'מזומן' }));
    await waitFor(() => expect(alumniLocal).toHaveBeenCalled());
    expect(setStudentCurrency).not.toHaveBeenCalled();
    expect(updateStudent).not.toHaveBeenCalled();
    expect(studentsLocal).not.toHaveBeenCalled();
  });
});
