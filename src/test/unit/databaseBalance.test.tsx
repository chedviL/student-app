import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Student } from '../../types/student';
import type { TuitionBalance } from '../../types/tuition';

const getAllBalances = vi.fn();
const exportToExcel = vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve());
vi.mock('../../lib/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../api/tuitionApi', () => ({ getAllBalances: () => getAllBalances() }));
vi.mock('../../utils/excelExport', () => ({ exportToExcel: (...a: unknown[]) => exportToExcel(...a), todayStr: () => 'x' }));
const students = ['debt', 'credit', 'zero', 'none'].map((id) => ({ id, firstName: id, lastName: 'כהן', passportOrId: id, tuition: '' })) as Student[];
Object.assign(students[0], { tuition: '1400', tuitionCurrency: 'ILS' });
Object.assign(students[1], { tuition: '700', tuitionCurrency: 'USD' });
Object.assign(students[2], { tuition: '0', tuitionCurrency: 'ILS' });
Object.assign(students[3], { tuition: '900' });
vi.mock('../../context/StudentsContext', () => ({ useStudents: () => ({ students, loading: false, error: '', updateLocal: vi.fn(), removeLocal: vi.fn(), addLocal: vi.fn() }) }));
vi.mock('../../context/AlumniContext', () => ({ useAlumni: () => ({ addLocal: vi.fn() }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
import DatabasePage from '../../pages/DatabasePage';

const bal = (studentId: string, currentBalance: number, currency: 'ILS' | 'USD' | null) =>
  ({ studentId, currentBalance, currency, status: currency ? 'ok' : 'no_currency' }) as unknown as TuitionBalance;
const open = () => render(<MemoryRouter><DatabasePage /></MemoryRouter>);

beforeEach(() => { sessionStorage.clear(); exportToExcel.mockClear(); });

describe('database page: tuition state', () => {
  it('shows the state, the amount and the color of each student, and exports it', async () => {
    getAllBalances.mockResolvedValue([bal('debt', -1400, 'ILS'), bal('credit', 200, 'USD'), bal('zero', 0, 'ILS'), bal('none', 0, null)]);
    open();
    expect((await screen.findByText('חוב 1,400 ₪')).className).toContain('db-balance--debt');
    expect(screen.getByText('זיכוי 200 $').className).toContain('db-balance--credit');
    expect(screen.getByText('0 ₪', { selector: '.db-balance' }).className).toContain('db-balance--zero');
    expect(screen.getByText('לא הוגדר').className).toContain('db-balance--none');

    fireEvent.click(screen.getByRole('button', { name: /^ייצוא$/ }));
    fireEvent.click(screen.getByRole('button', { name: /ייצוא \(/ }));
    await waitFor(() => expect(exportToExcel).toHaveBeenCalled());
    const [rows, cols] = exportToExcel.mock.calls[0] as unknown as [{ id: string; balance: string }[], { key: string; label: string }[]];
    expect(rows.find((r) => r.id === 'debt')?.balance).toBe('חוב 1,400 ₪');
    expect(cols).toContainEqual(expect.objectContaining({ key: 'balance', label: 'מצב שכ"ל' }));
  });

  it('shows the currency next to the price, and guesses none when it is missing', async () => {
    getAllBalances.mockResolvedValue([bal('debt', -1400, 'ILS')]);
    open();
    await screen.findByText('חוב 1,400 ₪');
    for (const price of ['1400 ₪', '700 $', '0 ₪', '900']) expect(screen.getByText(price, { selector: 'td > span:not(.db-balance)' })).toBeInTheDocument();
    // editing works on the bare number
    fireEvent.click(screen.getAllByTitle('ערוך שורה')[0]);
    expect(screen.getByDisplayValue(/^(1400|700|0|900)$/)).toBeInTheDocument();
  });

  it('when loading fails it says so and never shows 0', async () => {
    getAllBalances.mockRejectedValue(new Error('x'));
    open();
    expect(await screen.findAllByText('לא נטען')).toHaveLength(4);
    expect(document.querySelector('.db-balance')).toBeNull();
  });
});
