/** Regression tests for the faults found in the full system review. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { useState } from 'react';
import type { Student } from '../../types/student';

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  updates: [] as { table: string; id: string; row: Record<string, unknown> }[],
  failIds: new Set<string>(),
  error: null as null | { message: string; code?: string },
}));

// A small in-memory stand-in that also cuts every answer at 1000 rows, like the real API.
vi.mock('../../lib/supabaseClient', () => {
  const from = (table: string) => {
    let rows = [...(db.tables[table] ?? [])];
    let patch: Row | null = null;
    let id = '';
    const result = () => {
      if (db.error) return { data: null, error: db.error };
      if (patch) {
        if (db.failIds.has(id)) return { data: null, error: { message: 'boom' } };
        db.updates.push({ table, id, row: patch });
        const row = (db.tables[table] ?? []).find((r) => r.id === id);
        if (row) Object.assign(row, patch);
        return { data: { id, ...row, ...patch }, error: null };
      }
      return { data: rows.slice(0, 1000), error: null };
    };
    const b: Row = {
      select: () => b, order: () => b,
      update: (p: Row) => { patch = p; return b; },
      eq: (c: string, v: string) => { if (c === 'id') id = v; rows = rows.filter((r) => r[c] === v); return b; },
      neq: (c: string, v: unknown) => { rows = rows.filter((r) => r[c] !== v); return b; },
      is: (c: string, v: unknown) => { rows = rows.filter((r) => (r[c] ?? null) === v); return b; },
      in: (c: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(r[c])); return b; },
      limit: (n: number) => { rows = rows.slice(0, n); return b; },
      range: (a: number, z: number) => { rows = rows.slice(a, z + 1); return b; },
      single: () => Promise.resolve(result()),
      maybeSingle: () => { const r = result(); return Promise.resolve(r.error ? r : { data: (r.data as Row[])[0] ?? null, error: null }); },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(result()).then(ok),
    };
    return b;
  };
  return { supabase: { from, rpc: vi.fn() } };
});

const mk = (id: string, o: Partial<Student> = {}) =>
  ({ id, firstName: 'יוסף', lastName: 'כהן', className: 'א', passportOrId: `P${id}`, tuition: '1400', tuitionRank: 'אשראי',
     tuitionCurrency: 'ILS', tuitionStartDate: '2026-08-20', credit: '', ...o }) as Student;
let students: Student[] = [];
let rerenderAll = () => {};
const updateLocal = vi.fn((u: Student) => { students = students.map((s) => (s.id === u.id ? { ...s, ...Object.fromEntries(Object.entries(u).filter(([, v]) => v !== '' && v != null)) } : s)); rerenderAll(); });
vi.mock('../../context/StudentsContext', () => ({ useStudents: () => ({ students, loading: false, error: '', updateLocal }) }));

import { EditForm } from '../../components/edit/EditForm';
import EditPage from '../../pages/EditPage';
import PaymentsStudentsTable from '../../components/payments/PaymentsStudentsTable';
import TuitionPage from '../../pages/TuitionPage';
import { updateStudent, mapToRow } from '../../api/studentsApi';
import { getAllTransactions, getMonthAggregates, getStudentBalance, setAlumniCurrency, setStudentCurrency } from '../../api/tuitionApi';
import { diffStudent } from '../../utils/studentHelpers';
import { isFreeOfCharge, normalizePrice, signedAmount } from '../../utils/tuitionRules';
import { dbErrorMessage } from '../../utils/dbErrors';
import { firstOfMonth } from '../../utils/tuitionFormat';

vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

beforeEach(() => { db.tables = {}; db.updates = []; db.failIds = new Set(); db.error = null; students = [mk('1')]; rerenderAll = () => {}; });
const save = () => fireEvent.click(screen.getByText(/שמור שינויים/));
const field = (label: string) => screen.getByText(label, { selector: 'label' }).closest('.edit-field')!.querySelector('input')!;

describe('edit page, payments section', () => {
  const form = (list: Student[]) => render(<EditForm section="payment" students={list} onDone={vi.fn()} onBack={vi.fn()} />);

  it('shows the current method in words and saves another one', async () => {
    form(students);
    const select = screen.getByLabelText('אמצעי') as HTMLSelectElement;
    expect(select.value).toBe('אשראי');
    fireEvent.change(select, { target: { value: 'בנקאי' } });
    save();
    await waitFor(() => expect(db.updates).toHaveLength(1));
    expect(db.updates[0].row).toEqual({ tuition_rank: 'בנקאי' });
  });

  it('currency can be set', async () => {
    form([mk('1', { tuitionCurrency: null })]);
    fireEvent.change(screen.getByLabelText('מטבע'), { target: { value: 'USD' } });
    save();
    await waitFor(() => expect(db.updates[0]?.row).toEqual({ tuition_currency: 'USD' }));
  });

  it('a field can be emptied', async () => {
    form([mk('1', { dueDateNote: 'ישן' })]);
    fireEvent.change(field('הערת מועד'), { target: { value: '' } });
    save();
    await waitFor(() => expect(db.updates[0]?.row).toEqual({ due_date_note: '' }));
  });

  it('a price that is not a number is refused', async () => {
    form(students);
    fireEvent.change(field('שכר לימוד'), { target: { value: '700$' } });
    save();
    expect(await screen.findByText(/חייב להיות מספר/)).toBeInTheDocument();
    expect(db.updates).toHaveLength(0);
  });

  it('group: a relative change skips students without a price', async () => {
    form([mk('1'), mk('2', { tuition: '' })]);
    fireEvent.click(screen.getAllByText('הוסף +')[0]);
    fireEvent.change(field('שכר לימוד'), { target: { value: '100' } });
    save();
    await screen.findByText(/עודכנו 1 .*1 דולגו/);
    expect(db.updates).toEqual([{ table: 'students', id: '1', row: { tuition: '1500' } }]);
  });

  it('group: one failure does not stop the rest, is reported, and a retry never adds twice', async () => {
    db.failIds.add('2');
    form([mk('1'), mk('2', { lastName: 'לוי' }), mk('3')]);
    fireEvent.click(screen.getAllByText('הוסף +')[0]);
    fireEvent.change(field('שכר לימוד'), { target: { value: '100' } });
    save();
    await screen.findByText(/עודכנו 2 .*1 לא עודכנו: לוי/);
    db.failIds.clear();
    save();
    await waitFor(() => expect(db.updates.map((u) => u.id)).toEqual(['1', '3', '2']));
  });

  it('group: ID and first name are not offered', () => {
    render(<EditForm section="personal" students={[mk('1'), mk('2')]} onDone={vi.fn()} onBack={vi.fn()} />);
    expect(screen.queryByText('ת"ז / דרכון', { selector: 'label' })).toBeNull();
    expect(screen.queryByText('שם פרטי', { selector: 'label' })).toBeNull();
    expect(screen.getByText('שם משפחה', { selector: 'label' })).toBeInTheDocument();
  });
});

it('a second edit starts from the saved values and does not bring back the old ones', async () => {
  // eslint-disable-next-line react-hooks/globals -- the mocked context has to re-render the page
  function App() { const [, set] = useState(0); rerenderAll = () => set((n) => n + 1); return <EditPage />; }
  render(<MemoryRouter><App /></MemoryRouter>);
  fireEvent.click(await screen.findByText('תלמיד בודד'));
  fireEvent.change(await screen.findByPlaceholderText(/חפש תלמיד/), { target: { value: 'כהן' } });
  fireEvent.click(await screen.findByText(/כהן יוסף/));
  fireEvent.click(await screen.findByText('שכר לימוד ותשלומים'));
  await screen.findByText('שמור שינויים');
  fireEvent.change(field('שכר לימוד'), { target: { value: '1500' } });
  save();
  await waitFor(() => expect(db.updates).toHaveLength(1));
  fireEvent.click(await screen.findByText('שכר לימוד ותשלומים', { selector: '.edit-mode-label' }, { timeout: 4000 }));
  await waitFor(() => expect(field('שכר לימוד').value).toBe('1500'));
  fireEvent.change(field('הערת מועד'), { target: { value: 'x' } });
  save();
  await waitFor(() => expect(db.updates).toHaveLength(2));
  expect(db.updates[1].row).toEqual({ due_date_note: 'x' });
}, 10000);

describe('more than 1000 rows', () => {
  beforeEach(() => {
    db.tables.tuition_transactions = Array.from({ length: 2428 }, (_, i) => ({ id: `t${i}`, student_id: `s${i % 300}`, billing_month: '2026-12-01', source: 'manual', amount: 1, currency: 'ILS', cancelled_at: i < 10 ? '2026-12-26' : null }));
    db.tables.tuition_monthly_history = Array.from({ length: 1363 }, () => ({ billing_month: '2026-12-01', charges: -10, credits: 10, currency: 'ILS' }));
    db.tables.students = Array.from({ length: 300 }, (_, i) => ({ id: `s${i}`, first_name: 'א', last_name: 'ב' }));
  });
  it('the transactions list is complete and every name is found', async () => {
    const all = await getAllTransactions();
    expect(all).toHaveLength(2428);
    expect(all.every((t) => t.studentName === 'ב א')).toBe(true);
  });
  it('month totals are complete and cancelled rows are not counted', async () => {
    const [m] = await getMonthAggregates();
    expect(m).toMatchObject({ chargesILS: 13630, creditsILS: 13630, countManual: 2418 });
  });
});

describe('currency', () => {
  it.each([['student', setStudentCurrency], ['alumnus', setAlumniCurrency]])('%s: refused while the other currency has active rows', async (_n, fn) => {
    db.tables.tuition_transactions = [{ id: 't', student_id: '1', currency: 'USD' }];
    await expect(fn('1', 'ILS')).rejects.toThrow(/אי אפשר לשנות מטבע/);
    await expect(updateStudent('1', { tuitionCurrency: 'ILS' })).rejects.toThrow(/אי אפשר לשנות מטבע/);
    expect(db.updates).toHaveLength(0);
  });
  it('allowed once they are cancelled', async () => {
    db.tables.tuition_transactions = [{ id: 't', student_id: '1', currency: 'USD', cancelled_at: '2026-12-01' }];
    await updateStudent('1', { tuitionCurrency: 'ILS' });
    expect(db.updates).toHaveLength(1);
  });
  it('a failed balance request is an error, not "no currency"', async () => {
    db.error = { message: 'Failed to fetch' };
    await expect(getStudentBalance('1')).rejects.toThrow();
  });
});

describe('small rules', () => {
  it('price', () => {
    expect(normalizePrice(' 1,400 ')).toBe('1400');
    expect(normalizePrice('0')).toBe('0');
    expect(normalizePrice('')).toBe('');
    for (const bad of ['700$', '-5', '1,4', 'אלף']) expect(() => normalizePrice(bad)).toThrow();
  });
  it('a price of 0 is never marked as needing attention', () => {
    expect(['0', ' 0 ', '0.0', '', null, '700'].map(isFreeOfCharge)).toEqual([true, true, true, false, false, false]);
    render(<MemoryRouter><PaymentsStudentsTable balances={[]} students={[mk('1', { tuition: '0', tuitionCurrency: null }), mk('2', { tuition: '700', tuitionCurrency: null })]} /></MemoryRouter>);
    expect(screen.getAllByText('דורש טיפול', { selector: 'span' })).toHaveLength(1);
  });
  it('sign of a manual transaction', () => {
    expect([signedAmount('manual_charge', 50), signedAmount('manual_payment', -50), signedAmount('adjustment', -50)]).toEqual([-50, 50, -50]);
  });
  it('billing month is taken from the date as written', () => expect(firstOfMonth('2027-01-01')).toBe('2027-01-01'));
  it('changing a name updates the full name', () =>
    expect(diffStudent(mk('1'), { firstName: 'משה' })).toEqual({ firstName: 'משה', fullName: 'כהן משה' }));
  it('an empty ID is stored as NULL', () => expect(mapToRow({ passportOrId: ' ' })).toEqual({ passport_or_id: null }));
  it('duplicate ID in Hebrew', () =>
    expect(dbErrorMessage({ code: '23505', message: 'duplicate key value violates unique constraint "students_passport_or_id_unique"' })).toMatch(/כבר קיים/));
  it('unknown student: a message instead of loading for ever', () => {
    render(<MemoryRouter initialEntries={['/student/none/tuition']}><Routes><Route path="/student/:studentId/tuition" element={<TuitionPage />} /></Routes></MemoryRouter>);
    expect(screen.getByText(/התלמיד לא נמצא/)).toBeInTheDocument();
  });
});
