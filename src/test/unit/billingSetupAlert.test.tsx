import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Student } from '../../types/student';
import { billingGaps } from '../../utils/billingSetup';

let students: Student[] = [];
let loading = false;
let user: { id: string } | null = { id: 'u1' };
vi.mock('../../context/StudentsContext', () => ({ useStudents: () => ({ students, loading }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user }) }));
import BillingSetupAlert from '../../components/tuition/BillingSetupAlert';

const mk = (id: string, o: Partial<Student> = {}) => ({
  id, passportOrId: id, firstName: id, lastName: 'כהן', tuition: '700', tuitionRank: 'אשראי',
  tuitionCurrency: 'ILS', tuitionStartDate: '2026-08-20', ...o,
}) as Student;
const ui = () => <MemoryRouter><BillingSetupAlert /></MemoryRouter>;

beforeEach(() => { sessionStorage.clear(); loading = false; user = { id: 'u1' }; });

describe('billingGaps', () => {
  it('complete setup has no gaps', () => expect(billingGaps(mk('a'))).toEqual([]));
  it.each(['', ' ', 'שלילי', '1,000', '-5'])('price %j counts as missing', (tuition) =>
    expect(billingGaps(mk('a', { tuition }))).toEqual(['price']));
  it.each(['', '0', ' '])('method %j is not a gap (charged like cash)', (tuitionRank) =>
    expect(billingGaps(mk('a', { tuitionRank }))).toEqual([]));
  it('price 0 is deliberate, never a gap', () =>
    expect(billingGaps(mk('a', { tuition: '0', tuitionStartDate: null, tuitionCurrency: null }))).toEqual([]));
  it('missing date and currency', () =>
    expect(billingGaps(mk('a', { tuitionStartDate: null, tuitionCurrency: null }))).toEqual(['currency', 'startDate']));
});

describe('BillingSetupAlert', () => {
  it('shows nothing when everyone is complete', () => {
    students = [mk('a')];
    render(ui());
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens once per session, says what is missing, and the badge reopens it', () => {
    students = [mk('a'), mk('b', { tuition: '' }), mk('c', { tuitionStartDate: null }), mk('d', { tuitionRank: '' })];
    const { unmount } = render(ui());
    const d = screen.getByRole('dialog');
    expect(within(d).getAllByRole('listitem')).toHaveLength(2);
    expect(within(d).getByText('לא יחויבו בחיוב החודשי (2)')).toBeInTheDocument();
    expect(within(d).getByText('חסר: מחיר')).toBeInTheDocument();
    expect(within(d).getByText('חסר: תאריך תחילת גבייה')).toBeInTheDocument();
    fireEvent.click(within(d).getByText('סגירה'));
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    render(ui());
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ל-2 תלמידים חסרים פרטי גבייה' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('waits for loading, and opens again for another user', () => {
    students = [mk('b', { tuitionStartDate: null })];
    loading = true;
    const { rerender } = render(ui());
    expect(screen.queryByRole('dialog')).toBeNull();
    loading = false;
    rerender(ui());
    fireEvent.click(screen.getByText('סגירה'));
    user = { id: 'u2' };
    rerender(ui());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
