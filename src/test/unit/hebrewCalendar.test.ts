import { describe, it, expect } from 'vitest';
import {
  hebrewToIso, isoToHebrew, hebrewMonths, isHebrewLeapYear, hebrewMonthDays, hebrewYearLabel, hebrewDayLabel,
} from '../../utils/hebrewCalendar';
import { hebrewDateLabel } from '../../utils/engagement';

describe('Hebrew → Gregorian', () => {
  it('known dates', () => {
    expect(hebrewToIso(5787, 'Tishri', 1)).toBe('2026-09-12');   // Rosh Hashana 5787
    expect(hebrewToIso(5787, 'Adar I', 11)).toBe('2027-02-18');  // the date used on the engaged page
    expect(hebrewToIso(5787, 'Nisan', 15)).toBe('2027-04-22');   // Pesach 5787
    expect(hebrewToIso(5788, 'Tishri', 1)).toBe('2027-10-02');
    expect(hebrewToIso(5787, 'Tevet', 15)).toBe('2026-12-25');  // shown on the engaged page as ט״ו בטבת תשפ״ז
  });
  it('a day that does not exist gives ""', () => {
    expect(hebrewToIso(5787, 'Tevet', 30)).toBe('');           // Tevet has 29 days
    expect(hebrewToIso(5788, 'Adar I', 1)).toBe('');           // 5788 is not a leap year
    expect(hebrewToIso(5787, 'Adar', 1)).toBe('');             // 5787 is a leap year: Adar I / II
  });
});

describe('leap years and months', () => {
  it('5787 is leap, 5788 is not', () => {
    expect(isHebrewLeapYear(5787)).toBe(true);
    expect(isHebrewLeapYear(5788)).toBe(false);
    expect(hebrewMonths(5787)).toContain('Adar II');
    expect(hebrewMonths(5788)).toEqual(['Tishri','Heshvan','Kislev','Tevet','Shevat','Adar','Nisan','Iyar','Sivan','Tamuz','Av','Elul']);
  });
  it('month lengths', () => {
    expect(hebrewMonthDays(5787, 'Tishri')).toBe(30);
    expect(hebrewMonthDays(5787, 'Tevet')).toBe(29);
    expect(hebrewMonthDays(5787, 'Elul')).toBe(29);
  });
});

describe('Gregorian → Hebrew and back', () => {
  it('every day for three years round-trips and matches the label', () => {
    let n = 0;
    for (let t = Date.UTC(2026, 0, 1); t <= Date.UTC(2028, 11, 31); t += 86400000) {
      const iso = new Date(t).toISOString().slice(0, 10);
      const h = isoToHebrew(iso)!;
      expect(h).not.toBeNull();
      expect(hebrewToIso(h.year, h.month, h.day)).toBe(iso);
      // same day as the Hebrew label shown everywhere else in the app
      expect(hebrewDateLabel(iso).startsWith(hebrewDayLabel(h.day) + ' ')).toBe(true);
      expect(hebrewDateLabel(iso).endsWith(hebrewYearLabel(h.year))).toBe(true);
      n++;
    }
    expect(n).toBe(1096);
  });
  it('labels', () => {
    expect(hebrewYearLabel(5787)).toBe('תשפ״ז');
    expect(hebrewDayLabel(15)).toBe('ט״ו');
    expect(hebrewDayLabel(1)).toBe('א׳');
    expect(isoToHebrew('bad')).toBeNull();
  });
});
