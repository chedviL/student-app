import { describe, it, expect } from 'vitest';
import { formatDate, formatDateOrEmpty } from '../../utils/dateHelpers';

describe('formatDate', () => {
  it('returns לא הוגדר for null', () => {
    expect(formatDate(null)).toBe('לא הוגדר');
  });

  it('returns לא הוגדר for undefined', () => {
    expect(formatDate(undefined)).toBe('לא הוגדר');
  });

  it('returns לא הוגדר for empty string', () => {
    expect(formatDate('')).toBe('לא הוגדר');
  });

  it('converts YYYY-MM-DD to DD.MM.YYYY', () => {
    expect(formatDate('2026-08-21')).toBe('21.08.2026');
  });

  it('passes through DD.MM.YYYY unchanged', () => {
    expect(formatDate('21.08.2026')).toBe('21.08.2026');
  });

  it('reads D/M/YYYY day first, like the database', () => {
    expect(formatDate('21/8/2026')).toBe('21.08.2026');
  });

  // bug report: 01/05/2010 was shown as 05.01.2010
  it('keeps day and month in place (reported bug)', () => {
    expect(formatDate('01/05/2010')).toBe('01.05.2010');
    expect(formatDate('28/03/2007')).toBe('28.03.2007');
    expect(formatDate('30/04/2005')).toBe('30.04.2005');
    expect(formatDate('12/07/2009')).toBe('12.07.2009');
    expect(formatDate('07/06/2007')).toBe('07.06.2007');
  });

  it('never produces a month above 12 from real birth dates', () => {
    for (let d = 1; d <= 31; d++) {
      for (let m = 1; m <= 12; m++) {
        const out = formatDate(`${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/2008`);
        const [dd, mm] = out.split('.').map(Number);
        expect(dd).toBe(d);
        expect(mm).toBe(m);
      }
    }
  });

  it('pads D.M.YYYY and D-M-YYYY', () => {
    expect(formatDate('1.5.2010')).toBe('01.05.2010');
    expect(formatDate('1-5-2010')).toBe('01.05.2010');
  });

  it('ISO with a time and surrounding spaces', () => {
    expect(formatDate('2026-12-15T22:00:00+00:00')).toBe('15.12.2026');
    expect(formatDate(' 2008-05-01 ')).toBe('01.05.2008');
  });

  it('whitespace only counts as empty', () => {
    expect(formatDate('   ')).toBe('לא הוגדר');
    expect(formatDateOrEmpty('   ')).toBe('');
  });

  it('Excel serial number keeps day first', () => {
    expect(formatDate('40299')).toBe('01.05.2010');
  });

  it('converts Excel serial number to date', () => {
    // Excel serial 46000 = some valid date
    const result = formatDate('46000');
    expect(result).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
  });

  it('returns raw string for unrecognized format', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });

  it('handles January correctly', () => {
    expect(formatDate('2026-01-01')).toBe('01.01.2026');
  });

  it('handles December correctly', () => {
    expect(formatDate('2026-12-31')).toBe('31.12.2026');
  });

  it('handles leap year Feb 29', () => {
    expect(formatDate('2024-02-29')).toBe('29.02.2024');
  });
});

describe('formatDateOrEmpty', () => {
  it('returns empty string for null', () => {
    expect(formatDateOrEmpty(null)).toBe('');
  });

  it('returns empty string for undefined', () => {
    expect(formatDateOrEmpty(undefined)).toBe('');
  });

  it('returns empty string for empty string', () => {
    expect(formatDateOrEmpty('')).toBe('');
  });

  it('converts YYYY-MM-DD to DD.MM.YYYY', () => {
    expect(formatDateOrEmpty('2026-08-21')).toBe('21.08.2026');
  });
});
