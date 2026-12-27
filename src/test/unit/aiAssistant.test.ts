import { describe, it, expect } from 'vitest';
import { ageInMonths, runTool, tools, type Db } from '../../../supabase/functions/ai-assistant/tools.ts';
import { systemPrompt } from '../../../supabase/functions/ai-assistant/prompt.ts';

type Row = Record<string, unknown>;
const student = (id: string, last: string, first: string, more: Row = {}): Row => ({ id, last_name: last, first_name: first, class_name: 'א', city: 'אלעד', ...more });
const TABLES: Record<string, Row[]> = {
  students: [
    student('1', 'כהן', 'משה', { passport_or_id: '12-345 678', father_phone: '050-0000000', tuition: '1400', tuition_rank: 'אשראי' }),
    student('2', 'כהן', 'משה דוד', { class_name: 'ב', is_engaged: true, wedding_date: '2027-01-23' }),
    student('3', 'באב"ד', 'יוסף', { city: 'London' }),
    student('4', 'לוי', 'דן'),
  ],
  alumni: [student('alumnus', 'ותיק', 'אשר', { graduated_at: '2026-09-10T00:00:00Z', alumni_phone: '052-0000000' })],
  tuition_balances: [
    { student_id: '1', currency: 'ILS', current_balance: -1400 },
    { student_id: '2', currency: 'ILS', current_balance: -5000 },
    { student_id: '3', currency: 'USD', current_balance: -700 },
    { student_id: '4', currency: 'ILS', current_balance: 200 },
    { student_id: 'alumnus', currency: 'ILS', current_balance: -9000 },
  ],
  tuition_transactions: [
    { student_id: '1', transaction_date: '2026-12-20', billing_month: '2026-12-01', amount: -1400, currency: 'ILS', transaction_type: 'monthly_charge', cancelled_at: null },
    { student_id: '1', transaction_date: '2026-12-21', billing_month: '2026-12-01', amount: 9, currency: 'ILS', transaction_type: 'manual_payment', cancelled_at: '2026-12-22' },
    { student_id: '2', transaction_date: '2026-12-20', billing_month: '2026-12-01', amount: -1, currency: 'ILS', transaction_type: 'monthly_charge', cancelled_at: null },
  ],
};

const read: string[] = [];
function fakeDb(tables = TABLES, fail = false): Db {
  const query = (rows: Row[]) => ({
    eq: (c: string, v: unknown) => query(rows.filter((r) => r[c] === v)),
    is: (c: string, v: null) => query(rows.filter((r) => r[c] === v)),
    order: () => query(rows),
    range: (a: number, b: number) => query(rows.slice(a, b + 1)),
    then: (ok: (v: unknown) => unknown) => Promise.resolve(fail ? { data: null, error: { message: 'down' } } : { data: rows, error: null }).then(ok),
  });
  return { from: (t: string) => ({ select: (c: string) => { read.push(c); return query(tables[t]); } }) } as unknown as Db;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = (name: string, args: Row = {}, db = fakeDb()) => runTool(db, name, args) as Promise<any>;
const NO_FILTER = { group: 'active', classes: [], communities: [], cities: [], payment_methods: [], only_in_debt: false, only_engaged: false, sort_by: 'name' };
const ids = (r: { students: Row[] }) => r.students.map((s) => s.student_id);

describe('AI assistant tools', () => {
  it('finds by name in any order, without quote marks, and by the start of a word', async () => {
    expect(ids(await run('search_students', { name: 'דוד משה כהן' }))).toEqual(['2']);
    expect(ids(await run('search_students', { name: 'יוסף באבד' }))).toEqual(['3']);
    expect(ids(await run('search_students', { name: 'כהן מש' }))).toEqual(['1', '2']);
    expect((await run('search_students', { name: ' ' })).count).toBe(0);
  });
  it('finds by ID number however it is written, and gives phones and IDs', async () => {
    const found = await run('search_students', { name: '12345678' });
    expect(found.students).toMatchObject([{ student_id: '1', id_number: '12-345 678', status: 'תלמיד פעיל' }]);
    expect(await run('get_student', { student_id: '1' })).toMatchObject({ father_phone: '050-0000000', mother_phone: null });
  });
  it('alumni are found and listed separately from students', async () => {
    expect((await run('search_students', { name: 'אשר ותיק' })).students).toMatchObject([{ status: 'בוגר' }]);
    expect(await run('get_student', { student_id: 'alumnus' })).toMatchObject({ status: 'בוגר', left_on: '2026-09-10', own_phone: '052-0000000', debt: 9000 });
    expect(ids(await run('list_students', { ...NO_FILTER, group: 'alumni', only_in_debt: true }))).toEqual(['alumnus']);
  });
  it('totals keep alumni apart, and never mix currencies', async () => {
    expect(await run('get_summary')).toEqual({
      active_students: 4, engaged: 1,
      in_debt_shekels: { students: 2, total: 6400 }, in_debt_dollars: { students: 1, total: 700 },
      alumni: 1, alumni_in_debt_shekels: { alumni: 1, total: 9000 }, alumni_in_debt_dollars: { alumni: 0, total: 0 },
    });
  });
  it('filters, sorts debts from the highest, and returns the count', async () => {
    const debts = await run('list_students', { ...NO_FILTER, only_in_debt: true });
    expect(debts.count).toBe(3);
    expect(ids(debts)).toEqual(['2', '1', '3']);
    expect(ids(await run('list_students', { ...NO_FILTER, classes: ['א'], cities: ['אלעד'] }))).toEqual(['1', '4']);
    expect((await run('list_students', { ...NO_FILTER, only_engaged: true })).students[0].wedding_date).toBe('2027-01-23');
  });
  it('sorts by age: exact birth date first, stored age when there is none, unknown last', async () => {
    const at = new Date(2026, 11, 27);
    expect(ageInMonths({ gregorian_date: '28/12/2006', age: '30' }, at)).toBe(19 * 12 + 11);
    expect(ageInMonths({ gregorian_date: '27/12/2006' }, at)).toBe(20 * 12);
    expect(ageInMonths({ age: '18.10' }, at)).toBe(18 * 12 + 10);
    const born = { ...TABLES, students: [
      student('a', 'א', 'א', { gregorian_date: '20/08/2006' }), student('b', 'ב', 'ב', { gregorian_date: '10/08/2006' }),
      student('c', 'ג', 'ג'), student('d', 'ד', 'ד', { age: '99.1' }), student('e', 'ה', 'ה', { gregorian_date: '01/01/2010' }),
    ] };
    expect(ids(await run('list_students', { ...NO_FILTER, sort_by: 'oldest_first' }, fakeDb(born)))).toEqual(['d', 'b', 'a', 'e', 'c']);
    expect(ids(await run('list_students', { ...NO_FILTER, sort_by: 'youngest_first' }, fakeDb(born)))).toEqual(['e', 'a', 'b', 'd', 'c']);
  });
  it('explains a debt with totals', async () => {
    expect((await run('get_student_payments', { student_id: '1' })).totals).toEqual([
      { currency: 'ILS', charged: 1400, charges: 1, paid: 0, payments: 0, first_month: '2026-12' }]);
  });
  it('a long list is cut, but its real size is reported', async () => {
    const many = { ...TABLES, students: Array.from({ length: 1500 }, (_, i) => student(`s${i}`, 'א', `ב${i}`)) };
    const r = await run('list_students', NO_FILTER, fakeDb(many));
    expect([r.count, r.truncated, r.students.length]).toEqual([1500, true, 100]);
  });
  it('student details and payments, without cancelled ones', async () => {
    expect(await run('get_student', { student_id: '1' })).toMatchObject({ found: true, debt: 1400, monthly_price: '1400', community: null });
    expect(await run('get_student', { student_id: 'nobody' })).toEqual({ found: false });
    expect((await run('get_student_payments', { student_id: '1' })).transactions).toEqual([
      { date: '2026-12-20', month: '2026-12', kind: 'חיוב חודשי', amount: -1400, currency: 'ILS' }]);
  });
  it('a failed read is an error, never an empty answer; unknown names are refused', async () => {
    await expect(run('get_summary', {}, fakeDb(TABLES, true))).rejects.toThrow('down');
    await expect(run('constructor')).rejects.toThrow('Unknown tool');
    await expect(run('list_values', { field: 'father_id' })).rejects.toThrow('unknown field');
  });
  it('every declared tool works, and payment notes are never read', async () => {
    for (const t of tools) await run(t.function.name, { ...NO_FILTER, name: 'כהן', student_id: '1', field: 'city' });
    expect(read.join()).not.toMatch(/note/);
  });
  it('the instructions ask for plain factual answers', () => {
    expect(systemPrompt('27.12.2026')).toContain('בלי שיקוף רגשי');
    expect(systemPrompt('27.12.2026')).not.toMatch(/מטפל|פסיכולוג/);
  });
});
