import { daysBetween, earlierDate, laterDate } from './days';
import {
  compareEntries,
  type CalendarEntry,
  type ConferenceEntry,
  type DeadlineEntry,
} from './entries';
import type { GridDay } from './grid';

export const MAX_LANES = 2;
export const MAX_MARKERS = 2;

export interface PlacedBar {
  entry: ConferenceEntry;
  /** Zero-based row within the week's bar area. */
  lane: number;
  /** Zero-based, inclusive day columns within the week. */
  startColumn: number;
  endColumn: number;
  /** The conference started before this week, or goes on after it. */
  continuesBefore: boolean;
  continuesAfter: boolean;
}

export interface DayLayout {
  day: GridDay;
  /** Deadline markers shown in the cell, at most `MAX_MARKERS`. */
  markers: DeadlineEntry[];
  /** Everything on this day (conference dates in lane order, then deadlines), for "+N more". */
  entries: CalendarEntry[];
  /** Entries on this day that the week row does not show. */
  hiddenCount: number;
}

export interface WeekLayout {
  /** Bars in visible lanes only. */
  bars: PlacedBar[];
  days: DayLayout[];
  /** Visible lanes in use, from 0 to `maxLanes`. */
  lanes: number;
}

/**
 * Places one week's conference bars in lanes and picks the visible deadline markers per day.
 * Bars are sorted by clamped start, then longest clamped span, then event id, and each takes the
 * first lane that is free from its start column. A bar in a lane at or past `maxLanes` is hidden
 * for the whole week and counted in the "+N more" of every day it spans, as are the deadlines past
 * the first `MAX_MARKERS` of a day.
 */
export function layoutWeek(
  days: readonly GridDay[],
  entries: readonly CalendarEntry[],
  maxLanes = MAX_LANES,
): WeekLayout {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  if (first === undefined || last === undefined) return { bars: [], days: [], lanes: 0 };

  const segments = entries
    .filter(
      (entry): entry is ConferenceEntry =>
        entry.type === 'conference' && entry.start <= last && entry.end >= first,
    )
    .map((entry) => ({
      entry,
      startColumn: daysBetween(first, laterDate(entry.start, first)),
      endColumn: daysBetween(first, earlierDate(entry.end, last)),
      continuesBefore: entry.start < first,
      continuesAfter: entry.end > last,
    }))
    .sort(
      (a, b) =>
        a.startColumn - b.startColumn ||
        b.endColumn - b.startColumn - (a.endColumn - a.startColumn) ||
        a.entry.event.id.localeCompare(b.entry.event.id),
    );

  const laneEnds: number[] = [];
  const placed: PlacedBar[] = segments.map((segment) => {
    const free = laneEnds.findIndex((end) => end < segment.startColumn);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = segment.endColumn;
    return { ...segment, lane };
  });
  const byLane = [...placed].sort((a, b) => a.lane - b.lane);

  return {
    bars: placed.filter((bar) => bar.lane < maxLanes),
    lanes: Math.min(laneEnds.length, maxLanes),
    days: days.map((day, column) => {
      const spanning = byLane.filter((bar) => bar.startColumn <= column && bar.endColumn >= column);
      const deadlines = entries
        .filter((entry): entry is DeadlineEntry => entry.type === 'deadline')
        .filter((entry) => entry.date === day.date)
        .sort(compareEntries);
      const hiddenBars = spanning.filter((bar) => bar.lane >= maxLanes).length;
      return {
        day,
        markers: deadlines.slice(0, MAX_MARKERS),
        entries: [...spanning.map((bar) => bar.entry), ...deadlines],
        hiddenCount: hiddenBars + Math.max(0, deadlines.length - MAX_MARKERS),
      };
    }),
  };
}
