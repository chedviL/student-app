import { describe, it, expect } from 'vitest';
import { ageInMonths, note, runTool, tools, type Db } from '../../../supabase/functions/ai-assistant/tools.ts';
import { systemPrompt } from '../../../supabase/functions/ai-assistant/prompt.ts';

type Row = Record<string, unknown>;
const student = (id: string, last: string, first: string, more: Row = {}): Row => ({ id, last_name: last, first_name: first, class_name: 'א', city: 'אלעד', tuition_currency: 'ILS', ...more });
const tx = (student_id: string, date: string, amount: number, more: Row = {}): Row => ({
  id: `${student_id}${date}${amount}`, student_id, transaction_date: date, billing_month: `${date.slice(0, 7)}-01`, amount, currency: 'ILS',
  transaction_type: amount < 0 ? 'monthly_charge' : 'manual_payment', source: amount < 0 ? 'automatic' : 'manual', cancelled_at: null, ...more,
});
const TABLES: Record<string, Row[]> = {
  students: [
    student('1', 'כהן', 'משה', { passport_or_id: '12-345 678', father_phone: '050-0000000', tuition: '1,400', gregorian_date: '20/08/2006', payment_status_notes: 'כרטיס 4580 0000 0000 0000 בתוקף' }),
    student('2', 'כהן', 'משה דוד', { class_name: 'קיבוץ ב', is_engaged: true, wedding_date: '2027-01-23', gregorian_date: '10/08/2006' }),
    student('3', 'באב"ד', 'יוסף', { city: 'ארה"ב', tuition_currency: 'USD', age: '15.2' }),
    student('4', 'לוי', 'דן', { class_name: 'קיבוץ' }),
  ],
  alumni: [student('9', 'ותיק', 'אשר', { graduated_at: '2026-09-10T00:00:00Z', alumni_phone: '052-0000000' })],
  tuition_balances: [['1', -1400], ['2', -5000], ['3', -700], ['4', 200], ['9', -9000]].map(([student_id, current_balance]) => ({ student_id, current_balance })),
  tuition_transactions: [
    tx('1', '2026-12-20', -1400), tx('1', '2026-11-20', -1400), tx('1', '2026-11-25', 1400, { created_by: 'u' }),
    tx('1', '2026-12-21', 9, { cancelled_at: '2026-12-22T00:00:00Z', cancellation_reason: 'טעות' }), tx('3', '2026-12-20', -700, { currency: 'USD' }),
  ],
  student_tuition_audit: [{ id: 1, student_id: '1', operation: 'UPDATE', field: 'tuition', old_value: '1000', new_value: '1400', changed_at: '2026-12-01T00:00:00Z', changed_by: 'u' }],
  profiles: [{ id: 'u', display_name: 'שרה' }],
};

function fakeDb(tables = TABLES, fail = false): Db {
  const q = (rows: Row[]) => ({
    order: () => q(rows),
    range: (a: number, b: number) => q(rows.slice(a, b + 1)),
    then: (ok: (v: unknown) => unknown) => Promise.resolve(fail ? { data: null, error: { message: 'down' } } : { data: rows, error: null }).then(ok),
  });
  return { from: (t: string) => ({ select: (columns: string) => { if (t === 'profiles') expect(columns).toBe('id, display_name'); return q(tables[t]); } }) } as unknown as Db;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = (name: string, args: Row = {}, db = fakeDb()) => runTool(db, name, args) as Promise<any>;
const ask = (source: string, more: Row = {}, db = fakeDb()) => run('query', { source, filters: [], ...more }, db);
const f = (field: string, op: string, value = '') => ({ field, op, value });
const ids = (rows: Row[]) => rows.map((r) => r.student_id);

describe('AI assistant tools', () => {
  it('finds a person: any word order, no quote marks, part of a name, ID in any form, alumni', async () => {
    expect(ids((await run('find_person', { name: 'דוד משה כהן' })).people)).toEqual(['2']);
    expect(ids((await run('find_person', { name: 'יוסף באבד' })).people)).toEqual(['3']);
    expect(ids((await run('find_person', { name: 'כהן מש' })).people)).toEqual(['1', '2']);
    expect(ids((await run('find_person', { name: '12345678' })).people)).toEqual(['1']);
    expect((await run('find_person', { name: 'אשר ותיק' })).people[0].status).toBe('בוגר');
    const near = await run('find_person', { name: 'לוי שמעון' });
    expect([near.count, ids(near.similar)]).toEqual([0, ['4']]);
  });
  it('one person: everything recorded, with totals, and no cancelled payments', async () => {
    const p = await run('get_person', { student_id: '1' });
    expect(p).toMatchObject({ father_phone: '050-0000000', mother_phone: null, monthly_price: 1400, debt: 1400, total_charged: 2800, total_paid: 1400, last_payment_date: '2026-11-25', cancelled_payments: 1 });
    expect(p.payments).toHaveLength(3);
    await expect(run('get_person', { student_id: 'x' })).rejects.toThrow('find_person');
  });
  it('a card number in a note never leaves the server; ordinary numbers stay', async () => {
    expect((await run('get_person', { student_id: '1' })).payment_notes).toBe('כרטיס [מספר ארוך הוסתר] בתוקף');
    expect(note('4580-0000-0000-0000')).not.toMatch(/\d/);
    expect(note('שולם 1,400 ב-26.08.26, טל 050-0000000')).toBe('שולם 1,400 ב-26.08.26, טל 050-0000000');
  });
  it('filters by text, number, date, yes/no and missing values', async () => {
    const list = async (...filters: Row[]) => ids((await ask('students', { filters })).rows ?? []);
    expect(await list(f('city', 'equals', 'ארהב'))).toEqual(['3']);
    expect(await list(f('class', 'contains', 'קיבוץ'))).toEqual(['2', '4']);
    expect(await list(f('class', 'equals', 'קיבוץ'))).toEqual(['4']);
    expect(await list(f('debt', 'at_least', '1,400'))).toEqual(['1', '2']);
    expect(await list(f('is_engaged', 'equals', 'true'))).toEqual(['2']);
    expect(await list(f('wedding_date', 'less', '2027-02-01'))).toEqual(['2']);
    expect(await list(f('father_phone', 'is_empty'))).toEqual(['3', '2', '4']);
    expect(await list(f('city', 'one_of', 'ארה"ב | לונדון'))).toEqual(['3']);
  });
  it('sorting: oldest by exact birth date, unknown last; money separately per currency', async () => {
    expect(ids((await ask('students', { sort_by: 'age_in_months', descending: true })).rows)).toEqual(['2', '1', '3', '4']);
    expect(ids((await ask('students', { sort_by: 'age_in_months' })).rows)).toEqual(['3', '1', '2', '4']);
    const debts = (await ask('students', { sort_by: 'debt', descending: true, limit: 1 })).rows_by_currency;
    expect([ids(debts.ILS), ids(debts.USD)]).toEqual([['2'], ['3']]);
  });
  it('counts and sums, never mixing currencies or students with alumni', async () => {
    expect((await ask('students', { sum_field: 'debt' })).sum).toEqual({ ILS: 6400, USD: 700 });
    expect((await ask('alumni', { sum_field: 'debt' })).sum).toEqual({ ILS: 9000 });
    expect((await ask('students', { group_by: 'class' })).groups).toContainEqual({ value: 'א', count: 2 });
    expect((await ask('payments', { filters: [f('direction', 'equals', 'חיוב')], group_by: 'month', sum_field: 'amount' })).groups)
      .toEqual([{ value: '2026-12', count: 2, sum: { USD: 700, ILS: 1400 } }, { value: '2026-11', count: 1, sum: { ILS: 1400 } }]);
  });
  it('payments: who entered, cancelled only on request; the change log', async () => {
    expect((await ask('payments')).count).toBe(4);
    expect((await ask('payments', { filters: [f('cancelled', 'equals', 'true')], fields: ['cancellation_reason'] })).rows[0].cancellation_reason).toBe('טעות');
    expect((await ask('payments', { filters: [f('entered_by', 'equals', 'שרה')] })).count).toBe(1);
    expect((await ask('changes')).rows).toMatchObject([{ name: 'כהן משה', old_value: '1000', new_value: '1400' }]);
  });
  it('no match shows the recorded spellings; a wrong field names the right ones', async () => {
    expect((await ask('students', { filters: [f('city', 'equals', 'אמריקה')] })).recorded_values).toEqual([{ field: 'city', values: ['אלעד', 'ארה"ב'] }]);
    await expect(ask('students', { sort_by: 'age_years' })).rejects.toThrow(/age_in_months/);
    await expect(ask('students', { filters: [f('constructor', 'equals', 'x')] })).rejects.toThrow('Unknown field');
    await expect(run('constructor')).rejects.toThrow('Unknown tool');
  });
  it('a long list is cut but its real size is reported; a failed read is an error', async () => {
    const many = { ...TABLES, students: Array.from({ length: 1500 }, (_, i) => student(`s${i}`, 'א', `ב${i}`)) };
    const r = await ask('students', {}, fakeDb(many));
    expect([r.count, r.shown_all, r.rows.length]).toEqual([1500, false, 100]);
    await expect(ask('students', {}, fakeDb(TABLES, true))).rejects.toThrow('down');
  });
  it('age: the birth date first, the stored age when there is none', () => {
    const at = new Date(2026, 11, 27);
    expect(ageInMonths({ gregorian_date: '28/12/2006', age: '30' }, at)).toBe(19 * 12 + 11);
    expect(ageInMonths({ gregorian_date: '27/12/2006' }, at)).toBe(20 * 12);
    expect(ageInMonths({ age: '18.10' }, at)).toBe(18 * 12 + 10);
  });
  it('the instructions ask for plain factual answers', () => {
    expect(tools.map((t) => t.function.name)).toEqual(['find_person', 'get_person', 'query']);
    expect(systemPrompt('27.12.2026')).toContain('בלי שיקוף רגשי');
    expect(systemPrompt('27.12.2026')).not.toMatch(/מטפל|פסיכולוג/);
  });
});
