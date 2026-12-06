import { endOfDayInstant, type DeadlineKind } from './deadline';

export type KeyDateKind = DeadlineKind | 'notification' | 'event';
export type KeyDateState = 'past' | 'next' | 'later';

export interface KeyDate {
  kind: KeyDateKind;
  /** Official date; the first day for the event row. */
  date: string;
  /** Last day, for the event row only. */
  endDate?: string;
  /** Time zone the deadline is defined in, for deadline rows only. */
  timeZone?: string;
  /** Epoch ms of the last moment the row is still current. */
  until: number;
  state: KeyDateState;
}

export interface KeyDatesInput {
  dates: { start: string; end: string };
  cfp?: {
    abstractDeadline?: string;
    paperDeadline?: string;
    notification?: string;
    timezone: string;
  };
}

/**
 * The event's dates in chronological order. Rows whose moment has passed are `past`, the first
 * remaining row is `next`, and the rest are `later`. Notification and event dates carry no time
 * zone, so they end with the UTC day, matching how the event phase is computed.
 */
export function keyDates({ dates, cfp }: KeyDatesInput, now: number): KeyDate[] {
  const rows: Omit<KeyDate, 'state'>[] = [];
  if (cfp?.abstractDeadline) {
    const date = cfp.abstractDeadline;
    rows.push({
      kind: 'abstract',
      date,
      timeZone: cfp.timezone,
      until: endOfDayInstant(date, cfp.timezone),
    });
  }
  if (cfp?.paperDeadline) {
    const date = cfp.paperDeadline;
    rows.push({
      kind: 'paper',
      date,
      timeZone: cfp.timezone,
      until: endOfDayInstant(date, cfp.timezone),
    });
  }
  if (cfp?.notification) {
    const date = cfp.notification;
    rows.push({ kind: 'notification', date, until: endOfDayInstant(date, 'UTC') });
  }
  rows.push({
    kind: 'event',
    date: dates.start,
    endDate: dates.end,
    until: endOfDayInstant(dates.end, 'UTC'),
  });

  const ordered = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => a.row.date.localeCompare(b.row.date) || a.index - b.index)
    .map(({ row }) => row);

  let nextAssigned = false;
  return ordered.map((row): KeyDate => {
    if (row.until < now) return { ...row, state: 'past' };
    if (nextAssigned) return { ...row, state: 'later' };
    nextAssigned = true;
    return { ...row, state: 'next' };
  });
}
