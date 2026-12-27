import { describe, it, expect } from 'vitest';
import { runTool, tools, type Db } from '../../../supabase/functions/ai-assistant/tools.ts';
import { systemPrompt } from '../../../supabase/functions/ai-assistant/prompt.ts';

type Row = Record<string, unknown>;
const student = (id: string, last: string, first: string, more: Row = {}): Row => ({ id, last_name: last, first_name: first, class_name: 'א', city: 'אלעד', ...more });
const TABLES: Record<string, Row[]> = {
  students: [
    student('1', 'כהן', 'משה', { tuition: '1400', tuition_rank: 'אשראי' }),
    student('2', 'כהן', 'משה דוד', { class_name: 'ב', is_engaged: true, wedding_date: '2027-01-23' }),
    student('3', 'באב"ד', 'יוסף', { city: 'London' }),
    student('4', 'לוי', 'דן'),
  ],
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
const NO_FILTER = { classes: [], communities: [], cities: [], payment_methods: [], only_in_debt: false, only_engaged: false };
const ids = (r: { students: Row[] }) => r.students.map((s) => s.student_id);

describe('AI assistant tools', () => {
  it('finds by name in any order, without quote marks, and by the start of a word', async () => {
    expect(ids(await run('search_students', { name: 'דוד משה כהן' }))).toEqual(['2']);
    expect(ids(await run('search_students', { name: 'יוסף באבד' }))).toEqual(['3']);
    expect(ids(await run('search_students', { name: 'כהן מש' }))).toEqual(['1', '2']);
    expect((await run('search_students', { name: ' ' })).count).toBe(0);
  });
  it('totals cover active students only, and never mix currencies', async () => {
    expect(await run('get_summary')).toEqual({
      active_students: 4, engaged: 1,
      in_debt_shekels: { students: 2, total: 6400 }, in_debt_dollars: { students: 1, total: 700 },
    });
  });
  it('filters, sorts debts from the highest, and returns the count', async () => {
    const debts = await run('list_students', { ...NO_FILTER, only_in_debt: true });
    expect(debts.count).toBe(3);
    expect(ids(debts)).toEqual(['2', '1', '3']);
    expect(ids(await run('list_students', { ...NO_FILTER, classes: ['א'], cities: ['אלעד'] }))).toEqual(['1', '4']);
    expect((await run('list_students', { ...NO_FILTER, only_engaged: true })).students[0].wedding_date).toBe('2027-01-23');
  });
  it('a long list is cut, but its real size is reported', async () => {
    const many = { ...TABLES, students: Array.from({ length: 1500 }, (_, i) => student(`s${i}`, 'א', `ב${i}`)) };
    const r = await run('list_students', NO_FILTER, fakeDb(many));
    expect([r.count, r.truncated, r.students.length]).toEqual([1500, true, 100]);
  });
  it('student details and payments, without cancelled ones', async () => {
    expect(await run('get_student', { student_id: '1' })).toMatchObject({ found: true, debt: 1400, monthly_price: '1400', community: null });
    expect(await run('get_student', { student_id: 'alumnus' })).toEqual({ found: false });
    expect((await run('get_student_payments', { student_id: '1' })).transactions).toEqual([
      { date: '2026-12-20', month: '2026-12', kind: 'חיוב חודשי', amount: -1400, currency: 'ILS' }]);
  });
  it('a failed read is an error, never an empty answer; unknown names are refused', async () => {
    await expect(run('get_summary', {}, fakeDb(TABLES, true))).rejects.toThrow('down');
    await expect(run('constructor')).rejects.toThrow('Unknown tool');
    await expect(run('list_values', { field: 'father_id' })).rejects.toThrow('unknown field');
  });
  it('every declared tool works, and private fields are never read', async () => {
    for (const t of tools) await run(t.function.name, { ...NO_FILTER, name: 'כהן', student_id: '1', field: 'city' });
    expect(read.join()).not.toMatch(/phone|passport|street|email|father_id|note|address/);
  });
  it('the instructions ask for plain factual answers', () => {
    expect(systemPrompt('27.12.2026')).toContain('בלי שיקוף רגשי');
    expect(systemPrompt('27.12.2026')).not.toMatch(/מטפל|פסיכולוג/);
  });
});
