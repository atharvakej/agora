import { describe, expect, it } from 'vitest';
import { agendaDays } from '@/lib/calendar/agenda';
import { entriesForRange, showsEntry } from '@/lib/calendar/entries';
import { monthGrid } from '@/lib/calendar/grid';
import { calendarEvent } from './helpers';

const NOW = Date.parse('2027-01-01T00:00:00Z');

const events = [
  calendarEvent('crossing', { start: '2027-01-29', end: '2027-02-02' }),
  calendarEvent('inside', { start: '2027-02-17', end: '2027-02-19', abstract: '2027-01-31' }),
  calendarEvent('spanning', { start: '2027-01-15', end: '2027-03-15' }),
  calendarEvent('next-month', { start: '2027-03-02', paper: '2027-02-17' }),
  calendarEvent('deadlines', { start: '2027-07-01', abstract: '2027-02-01', paper: '2027-02-25' }),
];

/** Entries for the February 2027 grid (Sunday start), as the calendar computes them. */
function february() {
  const weeks = monthGrid('2027-02', 0, '');
  return entriesForRange(events, weeks[0]![0]!.date, weeks.at(-1)!.at(-1)!.date, NOW);
}

const summary = (days: ReturnType<typeof agendaDays>) =>
  days.map((day) => [day.date, day.entries.map((entry) => entry.key)]);

describe('agendaDays', () => {
  it('lists the days of the month with entries, in order', () => {
    expect(summary(agendaDays(february(), '2027-02', ''))).toEqual([
      ['2027-02-01', ['spanning/dates', 'crossing/dates', 'deadlines/abstract']],
      ['2027-02-17', ['inside/dates', 'next-month/paper']],
      ['2027-02-25', ['deadlines/paper']],
    ]);
  });

  it('shows each conference once, on its start or the first day of the month', () => {
    const days = agendaDays(february(), '2027-02', '');
    const conferenceDays = days.flatMap((day) =>
      day.entries.filter((entry) => entry.type === 'conference').map(() => day.date),
    );
    expect(conferenceDays).toEqual(['2027-02-01', '2027-02-01', '2027-02-17']);
  });

  it('leaves out spillover days from the neighboring months', () => {
    const dates = agendaDays(february(), '2027-02', '').map((day) => day.date);
    expect(dates.every((date) => date.startsWith('2027-02'))).toBe(true);
    expect(february().some((entry) => entry.key === 'inside/abstract')).toBe(true);
  });

  it('ignores conferences outside the month even when passed in', () => {
    const january = calendarEvent('january', { start: '2027-01-05', end: '2027-01-07' });
    const entries = entriesForRange([...events, january], '2027-01-01', '2027-03-31', NOW);
    const keys = agendaDays(entries, '2027-02', '').flatMap((day) =>
      day.entries.map((entry) => entry.key),
    );
    expect(keys).not.toContain('next-month/dates');
    expect(keys).not.toContain('january/dates');
    expect(keys).toContain('crossing/dates');
  });

  it('flags today and follows the Entries filter', () => {
    const days = agendaDays(february(), '2027-02', '2027-02-17');
    expect(days.filter((day) => day.today).map((day) => day.date)).toEqual(['2027-02-17']);
    const onlyDeadlines = february().filter((entry) => showsEntry(entry, 'deadlines'));
    expect(summary(agendaDays(onlyDeadlines, '2027-02', ''))).toEqual([
      ['2027-02-01', ['deadlines/abstract']],
      ['2027-02-17', ['next-month/paper']],
      ['2027-02-25', ['deadlines/paper']],
    ]);
  });
});
