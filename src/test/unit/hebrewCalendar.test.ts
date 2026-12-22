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

import { parseHebrewDateText, parseGematria, weekdayLabel, isShabbat } from '../../utils/hebrewCalendar';

describe('typing a Hebrew date', () => {
  const TODAY = '2026-12-22'; // י״ב בטבת תשפ״ז
  const iso = (t: string) => { const r = parseHebrewDateText(t, TODAY); return r.ok ? r.iso : r.reason; };
  it('gematria', () => {
    expect(parseGematria('ט״ו')).toBe(15);
    expect(parseGematria('טו')).toBe(15);
    expect(parseGematria('תשפ"ז')).toBe(787);
    expect(parseGematria('15')).toBe(15);
    expect(parseGematria('abc')).toBeNaN();
  });
  it('the usual ways to write it', () => {
    for (const t of ['ט"ו בשבט', 'ט״ו בשבט', 'טו שבט', '15 שבט', 'ט"ו שבט תשפ"ז', 'ט״ו בשבט ה׳תשפ״ז', '15 בשבט 5787', 'ט"ו, שבט']) {
      expect(iso(t), t).toBe('2027-01-23');
    }
  });
  it('without a year: the next time it comes', () => {
    expect(iso('א טבת')).toBe('2027-12-31');   // 1 Tevet 5787 passed (it was 11.12.2026) → 5788
    expect(iso('יב טבת')).toBe('2026-12-22');  // today counts
    expect(iso('א ניסן')).toBe('2027-04-08');
  });
  it('Adar', () => {
    expect(iso('י"א אדר א')).toBe('2027-02-18');
    expect(iso('י"א באדר א׳')).toBe('2027-02-18');
    expect(iso('יא אדר ראשון')).toBe('2027-02-18');
    expect(iso('י"ד אדר ב')).toBe('2027-03-23');
    expect(iso('יד אדר שני')).toBe('2027-03-23');
    expect(iso('יד אדר')).toBe('whichAdar');                 // 5787 is leap: must say which
    expect(iso('יד אדר תשפ"ח')).toBe(hebrewToIso(5788, 'Adar', 14)); // regular year: plain Adar
    expect(iso('יד אדר ב תשפ"ח')).toBe(hebrewToIso(5788, 'Adar', 14));
  });
  it('other months and spellings', () => {
    expect(iso('ז חשון')).toBe(hebrewToIso(5788, 'Heshvan', 7));
    expect(iso('ז מרחשוון')).toBe(hebrewToIso(5788, 'Heshvan', 7));
    expect(iso('כ"ה כסליו')).toBe(hebrewToIso(5788, 'Kislev', 25));
    expect(iso('ט באב')).toBe(hebrewToIso(5787, 'Av', 9));
    expect(iso('ט מנחם אב')).toBe(hebrewToIso(5787, 'Av', 9));
    expect(iso('ה אייר')).toBe(hebrewToIso(5787, 'Iyar', 5));
    expect(iso('ה איר')).toBe(hebrewToIso(5787, 'Iyar', 5));
    expect(iso('ו סיון')).toBe(hebrewToIso(5787, 'Sivan', 6));
  });
  it('what is wrong is said, not guessed', () => {
    expect(iso('')).toBe('empty');
    expect(iso('ט"ו')).toBe('noMonth');
    expect(iso('שבט')).toBe('noDay');
    expect(iso('ל טבת תשפ"ז')).toBe('badDay');  // Tevet 5787 has 29 days
    expect(iso('בלה בלה')).toBe('noMonth');
    expect(iso('ט"ו שבט 1999')).toBe('unknown');
  });
  it('weekday and Shabbat', () => {
    expect(weekdayLabel('2027-01-23')).toBe('יום שבת');
    expect(isShabbat('2027-01-23')).toBe(true);
    expect(isShabbat('2027-02-18')).toBe(false);
    expect(weekdayLabel('2027-02-18')).toBe('יום חמישי');
  });
});
