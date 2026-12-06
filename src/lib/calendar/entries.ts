import type { EventType } from '@/lib/schema/enums';
import { listDeadlines, type DeadlineKind, type TimingInput } from '@/lib/time/deadline';
import { monthOf, shiftMonth } from './month';

export interface CalendarEvent extends TimingInput {
  id: string;
  title: string;
  shortName?: string;
  eventType: EventType;
}

export interface DeadlineEntry {
  type: 'deadline';
  key: string;
  event: CalendarEvent;
  kind: DeadlineKind;
  /** The official date; the marker sits here whatever the visitor's time zone. */
  date: string;
  timeZone: string;
  /** Epoch ms of the last moment the deadline is open. */
  at: number;
  closed: boolean;
}

export interface ConferenceEntry {
  type: 'conference';
  key: string;
  event: CalendarEvent;
  start: string;
  end: string;
}

export type CalendarEntry = DeadlineEntry | ConferenceEntry;

export const ENTRY_KINDS = ['deadlines', 'conferences', 'both'] as const;
export type EntryKinds = (typeof ENTRY_KINDS)[number];

export const ENTRY_KIND_LABELS: Record<EntryKinds, string> = {
  deadlines: 'Deadlines',
  conferences: 'Conferences',
  both: 'Both',
};

export function showsEntry(entry: CalendarEntry, kinds: EntryKinds): boolean {
  if (kinds === 'both') return true;
  return kinds === 'deadlines' ? entry.type === 'deadline' : entry.type === 'conference';
}

function compareConferences(a: ConferenceEntry, b: ConferenceEntry): number {
  return (
    a.start.localeCompare(b.start) ||
    b.end.localeCompare(a.end) ||
    a.event.id.localeCompare(b.event.id)
  );
}

function compareDeadlines(a: DeadlineEntry, b: DeadlineEntry): number {
  return a.date.localeCompare(b.date) || a.at - b.at || a.key.localeCompare(b.key);
}

/**
 * Conference dates first (earliest start, then longest, then id), then deadlines by date and
 * closing instant. Within a day this matches the grid, where bars sit above the markers.
 */
export function compareEntries(a: CalendarEntry, b: CalendarEntry): number {
  if (a.type === 'conference') return b.type === 'conference' ? compareConferences(a, b) : -1;
  return b.type === 'deadline' ? compareDeadlines(a, b) : 1;
}

/**
 * Abstract and paper deadlines dated within `from` to `to` (inclusive ISO dates) and conference
 * dates overlapping it. Pass the first and last grid days to include spillover days from the
 * neighboring months. Notification dates are not calendar entries.
 */
export function entriesForRange(
  events: readonly CalendarEvent[],
  from: string,
  to: string,
  now: number,
): CalendarEntry[] {
  const entries: CalendarEntry[] = [];
  for (const event of events) {
    const { start, end } = event.dates;
    if (start <= to && end >= from) {
      entries.push({ type: 'conference', key: `${event.id}/dates`, event, start, end });
    }
    for (const deadline of listDeadlines(event.cfp)) {
      if (deadline.date < from || deadline.date > to) continue;
      entries.push({
        type: 'deadline',
        key: `${event.id}/${deadline.kind}`,
        event,
        kind: deadline.kind,
        date: deadline.date,
        timeZone: deadline.timeZone,
        at: deadline.at,
        closed: deadline.at < now,
      });
    }
  }
  return entries.sort(compareEntries);
}

/** Every month (`YYYY-MM`, sorted) that has at least one entry of the shown kinds. */
export function entryMonths(events: readonly CalendarEvent[], kinds: EntryKinds): string[] {
  const months = new Set<string>();
  for (const event of events) {
    if (kinds !== 'deadlines') {
      const last = monthOf(event.dates.end);
      for (let month = monthOf(event.dates.start); month <= last; month = shiftMonth(month, 1)) {
        months.add(month);
      }
    }
    if (kinds !== 'conferences') {
      for (const deadline of listDeadlines(event.cfp)) months.add(monthOf(deadline.date));
    }
  }
  return [...months].sort();
}

/** The closest months with entries before and after `month`, from a sorted `entryMonths` list. */
export function nearestMonths(
  months: readonly string[],
  month: string,
): { previous?: string; next?: string } {
  const previous = months.findLast((candidate) => candidate < month);
  const next = months.find((candidate) => candidate > month);
  return { previous, next };
}
