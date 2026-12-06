import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, earlierDate, laterDate, weekdayOf } from '@/lib/calendar/days';
import {
  clampMonth,
  firstDayOf,
  lastDayOf,
  localDate,
  monthOf,
  parseMonth,
  shiftMonth,
} from '@/lib/calendar/month';

describe('parseMonth', () => {
  it('accepts YYYY-MM from 2000-01 to 2100-12', () => {
    expect(parseMonth('2027-02')).toBe('2027-02');
    expect(parseMonth('2000-01')).toBe('2000-01');
    expect(parseMonth('2100-12')).toBe('2100-12');
  });

  it('rejects malformed and out-of-range months', () => {
    for (const value of [
      '2027-13',
      '2027-00',
      '1999-12',
      '2101-01',
      '2027-2',
      '27-02',
      '2027-02-01',
      ' 2027-02',
      '2027/02',
      'abcd-ef',
      '',
      null,
      undefined,
    ]) {
      expect(parseMonth(value)).toBeNull();
    }
  });
});

describe('month arithmetic', () => {
  it('shifts across year boundaries in both directions', () => {
    expect(shiftMonth('2027-12', 1)).toBe('2028-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2027-03', -15)).toBe('2025-12');
    expect(shiftMonth('2027-03', 24)).toBe('2029-03');
    expect(shiftMonth('2027-03', 0)).toBe('2027-03');
  });

  it('clamps to the range the URL accepts', () => {
    expect(clampMonth(shiftMonth('2000-01', -1))).toBe('2000-01');
    expect(clampMonth(shiftMonth('2100-12', 1))).toBe('2100-12');
    expect(clampMonth('2027-05')).toBe('2027-05');
  });

  it('finds the first and last day, including leap years', () => {
    expect(firstDayOf('2027-02')).toBe('2027-02-01');
    expect(lastDayOf('2027-02')).toBe('2027-02-28');
    expect(lastDayOf('2028-02')).toBe('2028-02-29');
    expect(lastDayOf('2000-02')).toBe('2000-02-29');
    expect(lastDayOf('2100-02')).toBe('2100-02-28');
    expect(lastDayOf('2027-04')).toBe('2027-04-30');
    expect(lastDayOf('2027-12')).toBe('2027-12-31');
    expect(monthOf('2027-08-06')).toBe('2027-08');
  });
});

describe('localDate', () => {
  const now = Date.parse('2027-02-25T20:00:00Z');

  it('uses the given time zone', () => {
    expect(localDate(now, 'Asia/Kolkata')).toBe('2027-02-26');
    expect(localDate(now, 'America/Los_Angeles')).toBe('2027-02-25');
    expect(localDate(now, 'Pacific/Kiritimati')).toBe('2027-02-26');
    expect(localDate(Date.parse('2027-01-01T03:00:00Z'), 'America/New_York')).toBe('2026-12-31');
  });

  it("defaults to the runtime's local zone", () => {
    const local = new Date(now);
    const expected = [local.getFullYear(), local.getMonth() + 1, local.getDate()]
      .map((part) => String(part).padStart(2, '0'))
      .join('-');
    expect(localDate(now)).toBe(expected);
  });
});

describe('date-only arithmetic', () => {
  it('adds days across months, years, leap days, and daylight saving changes', () => {
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2027-03-13', 1)).toBe('2027-03-14');
    expect(addDays('2027-10-31', 7)).toBe('2027-11-07');
  });

  it('counts days and weekdays', () => {
    expect(daysBetween('2027-02-01', '2027-03-01')).toBe(28);
    expect(daysBetween('2027-03-01', '2027-02-01')).toBe(-28);
    expect(weekdayOf('2027-02-01')).toBe(1);
    expect(weekdayOf('2027-02-28')).toBe(0);
    expect(weekdayOf('2027-05-01')).toBe(6);
  });

  it('picks the later and earlier date', () => {
    expect(laterDate('2027-01-31', '2027-02-01')).toBe('2027-02-01');
    expect(earlierDate('2027-01-31', '2027-02-01')).toBe('2027-01-31');
  });
});
