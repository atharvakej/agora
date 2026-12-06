import { describe, expect, it } from 'vitest';
import {
  dateTileParts,
  formatDateRange,
  formatInstant,
  formatIsoDate,
  formatMonthDay,
  formatMonthYear,
  formatWeekday,
} from '@/lib/time/format';
import { describeTimeZone, isValidTimeZone } from '@/lib/time/zones';

describe('date formatting', () => {
  it('formats date-only values without shifting the day', () => {
    expect(formatIsoDate('2027-02-25')).toBe('Feb 25, 2027');
  });

  it('formats ranges with a plain hyphen', () => {
    expect(formatDateRange('2027-08-06', '2027-08-10')).toBe('Aug 6 - 10, 2027');
    expect(formatDateRange('2027-03-31', '2027-04-02')).toBe('Mar 31 - Apr 2, 2027');
    expect(formatDateRange('2027-06-01', '2027-06-01')).toBe('Jun 1, 2027');
  });

  it('formats month and day for tiles and short labels', () => {
    expect(formatMonthDay('2027-01-22')).toBe('Jan 22');
    expect(formatMonthDay('2027-12-01')).toBe('Dec 1');
    expect(dateTileParts('2027-01-02')).toEqual({ month: 'Jan', day: '2', year: '2027' });
    expect(dateTileParts('2026-12-31')).toEqual({ month: 'Dec', day: '31', year: '2026' });
  });

  it('formats months and weekdays for the calendar', () => {
    expect(formatMonthYear('2027-02-01')).toBe('February 2027');
    expect(formatMonthYear('2026-12-31')).toBe('December 2026');
    expect(formatWeekday('2027-02-25')).toBe('Thu');
    expect(formatWeekday('2027-02-28', 'long')).toBe('Sunday');
  });

  it('formats instants in a given zone', () => {
    const at = Date.parse('2027-02-26T04:59:59.999Z');
    expect(formatInstant(at, 'America/New_York')).toMatch(/^Feb 25, 2027, 11:59\sPM EST$/);
  });
});

describe('time zones', () => {
  it('accepts AoE and IANA zones only', () => {
    expect(isValidTimeZone('AoE')).toBe(true);
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });

  it('describes zones for display', () => {
    expect(describeTimeZone('AoE')).toBe('Anywhere on Earth (UTC-12)');
    expect(describeTimeZone('America/New_York')).toBe('America/New York');
  });
});
