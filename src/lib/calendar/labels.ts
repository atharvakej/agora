import { EVENT_TYPE_LABELS } from '@/lib/schema/enums';
import type { DeadlineKind } from '@/lib/time/deadline';
import { formatDateRange, formatInstant, formatIsoDate, formatMonthYear } from '@/lib/time/format';
import type { CalendarEntry, DeadlineEntry } from './entries';
import { firstDayOf } from './month';

const DUE: Record<DeadlineKind, string> = {
  abstract: 'Abstracts due',
  paper: 'Papers due',
};

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

export const entryName = (entry: CalendarEntry) => entry.event.shortName ?? entry.event.title;

/** "Papers due", or "Conference, Aug 6 - 10, 2027" for conference dates. */
export function entryKindLabel(entry: CalendarEntry): string {
  if (entry.type === 'deadline') return DUE[entry.kind];
  return `${EVENT_TYPE_LABELS[entry.event.eventType]}, ${formatDateRange(entry.start, entry.end)}`;
}

/** Accessible name: "ASA 2027, papers due Feb 25, 2027" or "ASA 2027, conference, Aug 6 - 10, 2027". */
export function entryLabel(entry: CalendarEntry): string {
  const name = entryName(entry);
  if (entry.type === 'conference') {
    const type = EVENT_TYPE_LABELS[entry.event.eventType].toLowerCase();
    return `${name}, ${type}, ${formatDateRange(entry.start, entry.end)}`;
  }
  const due = `${DUE[entry.kind].toLowerCase()} ${formatIsoDate(entry.date)}`;
  return `${name}, ${due}${entry.closed ? ', closed' : ''}`;
}

/** "Closes Feb 26, 2027, 12:59 AM EST", in `timeZone` or the visitor's zone when omitted. */
export function closingTime(entry: DeadlineEntry, timeZone?: string): string {
  return `${entry.closed ? 'Closed' : 'Closes'} ${formatInstant(entry.at, timeZone)}`;
}

/** "3 more items on Feb 25, 2027". */
export function moreLabel(count: number, date: string): string {
  return `${plural(count, 'more item')} on ${formatIsoDate(date)}`;
}

/** Announced on navigation: "March 2027, 3 items" or "March 2027, nothing scheduled". */
export function monthSummary(month: string, count: number): string {
  const label = formatMonthYear(firstDayOf(month));
  return `${label}, ${count === 0 ? 'nothing scheduled' : plural(count, 'item')}`;
}
