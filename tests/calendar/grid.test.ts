import { describe, expect, it } from 'vitest';
import { addDays, weekdayOf } from '@/lib/calendar/days';
import { monthGrid } from '@/lib/calendar/grid';
import { lastDayOf } from '@/lib/calendar/month';
import type { WeekStartsOn } from '@/lib/calendar/week';

const dates = (weeks: ReturnType<typeof monthGrid>) => weeks.flat().map((day) => day.date);
const bounds = (weeks: ReturnType<typeof monthGrid>) => {
  const all = dates(weeks);
  return [all[0], all.at(-1)];
};

describe('monthGrid', () => {
  it('covers a month that fits exactly in four weeks', () => {
    const weeks = monthGrid('2027-02', 1, '');
    expect(weeks).toHaveLength(4);
    expect(bounds(weeks)).toEqual(['2027-02-01', '2027-02-28']);
    expect(weeks.flat().every((day) => day.inMonth)).toBe(true);
  });

  it('adds spillover days from the neighboring months, marked outside the month', () => {
    const weeks = monthGrid('2027-02', 0, '');
    expect(weeks).toHaveLength(5);
    expect(bounds(weeks)).toEqual(['2027-01-31', '2027-03-06']);
    const outside = weeks.flat().filter((day) => !day.inMonth);
    expect(outside.map((day) => day.date)).toEqual([
      '2027-01-31',
      '2027-03-01',
      '2027-03-02',
      '2027-03-03',
      '2027-03-04',
      '2027-03-05',
      '2027-03-06',
    ]);
  });

  it('handles leap years', () => {
    const weeks = monthGrid('2028-02', 1, '');
    expect(dates(weeks)).toContain('2028-02-29');
    expect(weeks.flat().filter((day) => day.inMonth)).toHaveLength(29);
    expect(bounds(weeks)).toEqual(['2028-01-31', '2028-03-05']);
  });

  it('builds six weeks when the month needs them', () => {
    const weeks = monthGrid('2027-05', 0, '');
    expect(weeks).toHaveLength(6);
    expect(bounds(weeks)).toEqual(['2027-04-25', '2027-06-05']);
  });

  it('crosses year boundaries', () => {
    expect(bounds(monthGrid('2027-01', 0, ''))).toEqual(['2026-12-27', '2027-02-06']);
    expect(bounds(monthGrid('2026-12', 1, ''))).toEqual(['2026-11-30', '2027-01-03']);
  });

  it('starts every week on the chosen day and lists each day of the month once', () => {
    for (const month of ['2027-02', '2027-05', '2028-02', '2027-08']) {
      for (let start = 0; start <= 6; start += 1) {
        const weeks = monthGrid(month, start as WeekStartsOn, '');
        expect(weeks.length).toBeGreaterThanOrEqual(4);
        expect(weeks.length).toBeLessThanOrEqual(6);
        for (const week of weeks) {
          expect(week).toHaveLength(7);
          expect(weekdayOf(week[0]!.date)).toBe(start);
        }
        const all = dates(weeks);
        all.forEach((date, i) => i > 0 && expect(date).toBe(addDays(all[i - 1]!, 1)));
        const inMonth = weeks.flat().filter((day) => day.inMonth);
        expect(inMonth[0]?.date).toBe(`${month}-01`);
        expect(inMonth.at(-1)?.date).toBe(lastDayOf(month));
      }
    }
  });

  it('starts on Saturday for Saturday locales', () => {
    expect(bounds(monthGrid('2027-02', 6, ''))).toEqual(['2027-01-30', '2027-03-05']);
  });

  it("flags the visitor's local date as today, also on spillover days", () => {
    const today = monthGrid('2027-02', 0, '2027-02-14')
      .flat()
      .filter((day) => day.today);
    expect(today.map((day) => day.date)).toEqual(['2027-02-14']);

    const spill = monthGrid('2027-02', 0, '2027-01-31').flat()[0];
    expect(spill).toEqual({ date: '2027-01-31', inMonth: false, today: true });

    const elsewhere = monthGrid('2027-02', 0, '2027-04-01').flat();
    expect(elsewhere.some((day) => day.today)).toBe(false);
  });
});
