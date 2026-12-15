import { vi, describe, it, expect, beforeEach } from 'vitest';

// The move to alumni is done by the database in one transaction (migration v7,
// graduate_student). The client only calls the RPC; it must never fall back to
// a client-side insert + delete (which could stop half way and lost the currency).
vi.mock('../../lib/supabaseClient', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

import { graduateStudent } from '../../api/alumniApi';
import { mapToRow } from '../../api/studentsApi';
import { supabase } from '../../lib/supabaseClient';
import {
  fmtIsoDate, graduateErrorMessage, isFutureLeavingDate, israelToday,
} from '../../utils/graduation';

const mockRpc = vi.mocked(supabase.rpc);
const mockFrom = vi.mocked(supabase.from);

const alumniRow = {
  id: 'student-uuid-123', first_name: 'ישראל', last_name: 'כהן', passport_or_id: '123456789',
  tuition: '700', tuition_rank: 'מזומן', tuition_currency: 'USD',
  graduated_at: '2027-01-15T00:00:00+00:00',
};

describe('graduateStudent — server-side move', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('calls graduate_student with the id and the date', async () => {
    mockRpc.mockResolvedValue({ data: alumniRow, error: null } as never);
    await graduateStudent('student-uuid-123', '2027-01-15');
    expect(mockRpc).toHaveBeenCalledWith('graduate_student', {
      p_student_id: 'student-uuid-123', p_graduated_on: '2027-01-15',
    });
  });

  it('sends null when no date is given (database uses today, Israel time)', async () => {
    mockRpc.mockResolvedValue({ data: alumniRow, error: null } as never);
    await graduateStudent('student-uuid-123');
    expect(mockRpc).toHaveBeenCalledWith('graduate_student', { p_student_id: 'student-uuid-123', p_graduated_on: null });
  });

  it('never touches the tables directly', async () => {
    mockRpc.mockResolvedValue({ data: alumniRow, error: null } as never);
    await graduateStudent('student-uuid-123', '2027-01-15');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('returns the alumnus with the same id and the currency', async () => {
    mockRpc.mockResolvedValue({ data: alumniRow, error: null } as never);
    const a = await graduateStudent('student-uuid-123', '2027-01-15');
    expect(a.id).toBe('student-uuid-123');
    expect(a.tuitionCurrency).toBe('USD');
    expect(a.graduatedAt).toContain('2027-01-15');
  });

  it('throws the database error (e.g. student not found / duplicate id)', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'התלמיד לא נמצא' } } as never);
    await expect(graduateStudent('missing', '2027-01-15')).rejects.toThrow('התלמיד לא נמצא');
  });

  it('throws when the database returns nothing', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null } as never);
    await expect(graduateStudent('x', '2027-01-15')).rejects.toThrow();
  });
});

describe('planned leaving date in partial updates', () => {
  it('is sent when set', () => {
    expect(mapToRow({ plannedGraduationDate: '2027-01-15' })).toEqual({ planned_graduation_date: '2027-01-15' });
  });
  it('is cleared with "" or null (cancel)', () => {
    expect(mapToRow({ plannedGraduationDate: '' })).toEqual({ planned_graduation_date: null });
    expect(mapToRow({ plannedGraduationDate: null })).toEqual({ planned_graduation_date: null });
  });
  it('is never sent when not part of the change', () => {
    expect(mapToRow({ className: 'ב' })).toEqual({ class_name: 'ב' });
  });
});

describe('graduation helpers', () => {
  it('uses the Israel date, not UTC', () => {
    // 23:30 UTC on 14.01 is already 15.01 in Israel (UTC+2)
    expect(israelToday(new Date('2027-01-14T23:30:00Z'))).toBe('2027-01-15');
    // 20:00 UTC on 14.07 is 23:00 in Israel (UTC+3), still 14.07
    expect(israelToday(new Date('2027-07-14T20:00:00Z'))).toBe('2027-07-14');
  });

  it('future date = scheduled; today or earlier = now', () => {
    expect(isFutureLeavingDate('2027-01-16', '2027-01-15')).toBe(true);
    expect(isFutureLeavingDate('2027-01-15', '2027-01-15')).toBe(false);
    expect(isFutureLeavingDate('2026-12-01', '2027-01-15')).toBe(false);
    expect(isFutureLeavingDate('', '2027-01-15')).toBe(false);
    expect(isFutureLeavingDate('15.01.2027', '2027-01-01')).toBe(false);
  });

  it('formats dates for display', () => {
    expect(fmtIsoDate('2027-01-15')).toBe('15.01.2027');
    expect(fmtIsoDate(null)).toBe('');
  });

  it('explains common failures in plain words', () => {
    expect(graduateErrorMessage(new Error('duplicate key value violates unique constraint "alumni_passport_or_id_key"')))
      .toBe('בוגר עם ת״ז זו כבר קיים ברשימת הבוגרים');
    expect(graduateErrorMessage(new Error('Could not find the function public.graduate_student(p_graduated_on, p_student_id)')))
      .toContain('עוד לא הותקן');
    expect(graduateErrorMessage(new Error('התלמיד לא נמצא'))).toBe('התלמיד לא נמצא');
  });
});
