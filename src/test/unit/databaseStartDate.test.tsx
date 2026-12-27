import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Student } from '../../types/student';

const insertSpy = vi.fn();
vi.mock('../../lib/supabaseClient', () => ({
  supabase: { from: () => ({ insert: (row: Record<string, unknown>) => { insertSpy(row); return { select: () => ({ single: () => Promise.resolve({ data: { id: 'n', ...row }, error: null }) }) }; } }) },
}));
const students = [{ id: 's1', firstName: 'יוסף', lastName: 'כהן', passportOrId: '1', tuitionStartDate: '2026-10-11', gregorianDate: '' }] as Student[];
vi.mock('../../context/StudentsContext', () => ({ useStudents: () => ({ students, loading: false, error: '', updateLocal: vi.fn(), removeLocal: vi.fn(), addLocal: vi.fn() }) }));
vi.mock('../../context/AlumniContext', () => ({ useAlumni: () => ({ addLocal: vi.fn() }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
import DatabasePage from '../../pages/DatabasePage';

beforeEach(() => { insertSpy.mockClear(); sessionStorage.clear(); });
const open = () => {
  render(<MemoryRouter><DatabasePage /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /הוסף תלמיד|הוספת תלמיד|תלמיד חדש/ }));
  fireEvent.change(screen.getByPlaceholderText('שם פרטי'), { target: { value: 'דוד' } });
};

describe('database page: billing start date', () => {
  it('shows the date in the table', () => {
    render(<MemoryRouter><DatabasePage /></MemoryRouter>);
    expect(screen.getByText('תחילת גבייה')).toBeInTheDocument();
    expect(screen.getByText(/^11[./]10[./]2026$/)).toBeInTheDocument();
  });

  it('a new student is saved with date and currency', async () => {
    open();
    fireEvent.change(screen.getByLabelText('תאריך תחילת גבייה'), { target: { value: '2027-01-10' } });
    fireEvent.change(screen.getByLabelText('מטבע'), { target: { value: 'USD' } });
    fireEvent.click(screen.getByText('שמור תלמיד'));
    await waitFor(() => expect(insertSpy).toHaveBeenCalledTimes(1));
    expect(insertSpy.mock.calls[0][0]).toMatchObject({ tuition_start_date: '2027-01-10', tuition_currency: 'USD' });
  });

  it('left empty, nothing is guessed or sent', async () => {
    open();
    fireEvent.click(screen.getByText('שמור תלמיד'));
    await waitFor(() => expect(insertSpy).toHaveBeenCalledTimes(1));
    expect(insertSpy.mock.calls[0][0]).not.toHaveProperty('tuition_start_date');
    expect(insertSpy.mock.calls[0][0]).not.toHaveProperty('tuition_currency');
  });
});
