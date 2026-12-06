import { describe, expect, it } from 'vitest';
import { entriesForRange } from '@/lib/calendar/entries';
import { layoutWeek, MAX_LANES, MAX_MARKERS } from '@/lib/calendar/layout';
import { calendarEvent, week, type EventOptions } from './helpers';

const NOW = Date.parse('2027-01-01T00:00:00Z');
// Sunday Feb 7 to Saturday Feb 13, 2027.
const WEEK = week('2027-02-07');

function layout(events: [string, EventOptions][], maxLanes?: number) {
  const entries = entriesForRange(
    events.map(([id, options]) => calendarEvent(id, options)),
    WEEK[0]!.date,
    WEEK[6]!.date,
    NOW,
  );
  return layoutWeek(WEEK, entries, maxLanes);
}

const bars = (result: ReturnType<typeof layoutWeek>) =>
  result.bars.map((bar) => [bar.entry.event.id, bar.lane, bar.startColumn, bar.endColumn]);
const hidden = (result: ReturnType<typeof layoutWeek>) => result.days.map((day) => day.hiddenCount);

describe('layoutWeek', () => {
  it('uses two lanes and two markers by default', () => {
    expect(MAX_LANES).toBe(2);
    expect(MAX_MARKERS).toBe(2);
  });

  it('places a single-day bar in its column', () => {
    const result = layout([['one', { start: '2027-02-10' }]]);
    expect(bars(result)).toEqual([['one', 0, 3, 3]]);
    expect(result.bars[0]).toMatchObject({ continuesBefore: false, continuesAfter: false });
    expect(result.lanes).toBe(1);
  });

  it('stacks overlapping bars and reuses a lane once it is free', () => {
    const result = layout([
      ['a', { start: '2027-02-08', end: '2027-02-10' }],
      ['b', { start: '2027-02-09', end: '2027-02-11' }],
      ['c', { start: '2027-02-11', end: '2027-02-12' }],
    ]);
    expect(bars(result)).toEqual([
      ['a', 0, 1, 3],
      ['b', 1, 2, 4],
      ['c', 0, 4, 5],
    ]);
    expect(result.lanes).toBe(2);
    expect(hidden(result)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('clips bars that cross week and month boundaries', () => {
    const result = layout([
      ['from-january', { start: '2027-01-29', end: '2027-02-08' }],
      ['into-next-week', { start: '2027-02-12', end: '2027-02-16' }],
      ['whole-week', { start: '2027-02-01', end: '2027-03-01' }],
    ]);
    const byId = Object.fromEntries(result.bars.map((bar) => [bar.entry.event.id, bar]));
    expect(byId['whole-week']).toMatchObject({
      startColumn: 0,
      endColumn: 6,
      continuesBefore: true,
      continuesAfter: true,
    });
    expect(byId['from-january']).toMatchObject({
      startColumn: 0,
      endColumn: 1,
      continuesBefore: true,
      continuesAfter: false,
    });
    expect(byId['into-next-week']).toMatchObject({
      startColumn: 5,
      endColumn: 6,
      continuesBefore: false,
      continuesAfter: true,
      lane: 1,
    });
  });

  it('sorts by clamped start, then the longest clamped span, then event id', () => {
    const result = layout(
      [
        ['c-short', { start: '2027-02-08', end: '2027-02-09' }],
        ['a-short', { start: '2027-02-08', end: '2027-02-09' }],
        ['b-long', { start: '2027-02-08', end: '2027-02-12' }],
        ['clamped', { start: '2027-01-20', end: '2027-02-07' }],
      ],
      4,
    );
    expect(bars(result)).toEqual([
      ['clamped', 0, 0, 0],
      ['b-long', 0, 1, 5],
      ['a-short', 1, 1, 2],
      ['c-short', 2, 1, 2],
    ]);
  });

  it('compares spans after clamping to the week', () => {
    // Both start in column 0 once clamped; the longer one inside this week wins the first lane.
    const result = layout([
      ['long-before', { start: '2027-01-01', end: '2027-02-08' }],
      ['longer-here', { start: '2027-02-07', end: '2027-02-10' }],
    ]);
    expect(bars(result)).toEqual([
      ['longer-here', 0, 0, 3],
      ['long-before', 1, 0, 1],
    ]);
  });

  it('hides bars past the lane limit for the whole week and counts them on every spanned day', () => {
    const result = layout([
      ['a', { start: '2027-02-08', end: '2027-02-10' }],
      ['b', { start: '2027-02-08', end: '2027-02-10' }],
      ['c', { start: '2027-02-08', end: '2027-02-12' }],
    ]);
    expect(bars(result)).toEqual([
      ['c', 0, 1, 5],
      ['a', 1, 1, 3],
    ]);
    expect(result.lanes).toBe(2);
    expect(hidden(result)).toEqual([0, 1, 1, 1, 0, 0, 0]);

    const late = layout([
      ['a', { start: '2027-02-08', end: '2027-02-09' }],
      ['b', { start: '2027-02-08', end: '2027-02-09' }],
      ['c', { start: '2027-02-09', end: '2027-02-12' }],
    ]);
    expect(bars(late)).toEqual([
      ['a', 0, 1, 2],
      ['b', 1, 1, 2],
    ]);
    // c is hidden even on Thursday and Friday, where lanes would be free.
    expect(hidden(late)).toEqual([0, 0, 1, 1, 1, 1, 0]);
  });

  it('honors a custom lane limit', () => {
    const result = layout(
      [
        ['a', { start: '2027-02-08' }],
        ['b', { start: '2027-02-08' }],
      ],
      1,
    );
    expect(bars(result)).toEqual([['a', 0, 1, 1]]);
    expect(result.lanes).toBe(1);
    expect(hidden(result)[1]).toBe(1);
  });

  it('shows two deadline markers per day and counts the rest', () => {
    const result = layout([
      ['d1', { start: '2027-06-01', abstract: '2027-02-10', timezone: 'Asia/Tokyo' }],
      ['d2', { start: '2027-06-01', paper: '2027-02-10' }],
      ['d3', { start: '2027-06-01', abstract: '2027-02-10', timezone: 'Europe/London' }],
      ['d4', { start: '2027-06-01', abstract: '2027-02-11' }],
    ]);
    const wednesday = result.days[3]!;
    expect(wednesday.markers.map((entry) => entry.key)).toEqual(['d1/abstract', 'd3/abstract']);
    expect(wednesday.hiddenCount).toBe(1);
    expect(wednesday.entries.map((entry) => entry.key)).toEqual([
      'd1/abstract',
      'd3/abstract',
      'd2/paper',
    ]);
    expect(result.days[4]!.markers).toHaveLength(1);
    expect(result.days[4]!.hiddenCount).toBe(0);
  });

  it('adds hidden bars and extra markers together, and lists every entry of the day', () => {
    const result = layout([
      ['a', { start: '2027-02-09', end: '2027-02-10' }],
      ['b', { start: '2027-02-09', end: '2027-02-10' }],
      ['c', { start: '2027-02-10' }],
      ['d1', { start: '2027-06-01', abstract: '2027-02-10' }],
      ['d2', { start: '2027-06-01', abstract: '2027-02-10' }],
      ['d3', { start: '2027-06-01', abstract: '2027-02-10' }],
    ]);
    const day = result.days[3]!;
    expect(day.hiddenCount).toBe(2);
    expect(day.entries.map((entry) => entry.key)).toEqual([
      'a/dates',
      'b/dates',
      'c/dates',
      'd1/abstract',
      'd2/abstract',
      'd3/abstract',
    ]);
    expect(result.days[2]!.entries.map((entry) => entry.key)).toEqual(['a/dates', 'b/dates']);
  });

  it('handles an empty week and an empty day list', () => {
    const result = layout([]);
    expect(result.bars).toEqual([]);
    expect(result.lanes).toBe(0);
    expect(result.days.map((day) => day.day.date)).toEqual(WEEK.map((day) => day.date));
    expect(layoutWeek([], [])).toEqual({ bars: [], days: [], lanes: 0 });
  });
});
