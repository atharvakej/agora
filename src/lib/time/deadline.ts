import { TZDate } from '@date-fns/tz';
import { AOE } from './zones';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
const AOE_OFFSET_MS = 12 * HOUR_MS;

export type DeadlineKind = 'abstract' | 'paper';
export type CfpStatus = 'open' | 'closed' | 'none';
export type EventPhase = 'upcoming' | 'ongoing' | 'past';
export type Urgency = 'urgent' | 'soon' | 'later' | 'closed';

export interface Deadline {
  kind: DeadlineKind;
  date: string;
  timeZone: string;
  /** Epoch ms of the last moment the deadline is still open. */
  at: number;
}

export interface TimingInput {
  dates: { start: string; end: string };
  cfp?: { abstractDeadline?: string; paperDeadline?: string; timezone: string };
}

export interface EventTiming {
  deadlines: Deadline[];
  nextDeadline?: Deadline;
  cfpStatus: CfpStatus;
  phase: EventPhase;
}

function parseIsoDate(date: string): [number, number, number] {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) throw new Error(`invalid ISO date "${date}"`);
  return [year, month, day];
}

/** Epoch ms of 23:59:59.999 on `date` in `timeZone`, where "AoE" means UTC-12. */
export function endOfDayInstant(date: string, timeZone: string): number {
  const [year, month, day] = parseIsoDate(date);
  if (timeZone === AOE) {
    return Date.UTC(year, month - 1, day, 23, 59, 59, 999) + AOE_OFFSET_MS;
  }
  return new TZDate(year, month - 1, day, 23, 59, 59, 999, timeZone).getTime();
}

export function listDeadlines(cfp: TimingInput['cfp']): Deadline[] {
  if (!cfp) return [];
  const entries: [DeadlineKind, string | undefined][] = [
    ['abstract', cfp.abstractDeadline],
    ['paper', cfp.paperDeadline],
  ];
  return entries
    .filter((entry): entry is [DeadlineKind, string] => entry[1] !== undefined)
    .map(([kind, date]) => ({
      kind,
      date,
      timeZone: cfp.timezone,
      at: endOfDayInstant(date, cfp.timezone),
    }))
    .sort((a, b) => a.at - b.at);
}

export function utcDateString(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function getEventTiming(event: TimingInput, now: number): EventTiming {
  const deadlines = listDeadlines(event.cfp);
  const nextDeadline = deadlines.find((d) => d.at >= now);
  const cfpStatus: CfpStatus = deadlines.length === 0 ? 'none' : nextDeadline ? 'open' : 'closed';

  const today = utcDateString(now);
  const phase: EventPhase =
    event.dates.end < today ? 'past' : event.dates.start <= today ? 'ongoing' : 'upcoming';

  return { deadlines, nextDeadline, cfpStatus, phase };
}

export function urgencyOf(at: number, now: number): Urgency {
  const remaining = at - now;
  if (remaining < 0) return 'closed';
  if (remaining <= 7 * DAY_MS) return 'urgent';
  if (remaining <= 30 * DAY_MS) return 'soon';
  return 'later';
}

export function formatCountdown(at: number, now: number): string {
  const remaining = at - now;
  if (remaining < 0) return 'Closed';
  if (remaining < DAY_MS) {
    const hours = Math.floor(remaining / HOUR_MS);
    return hours < 1 ? 'Closes within the hour' : `${hours} hour${hours === 1 ? '' : 's'} left`;
  }
  const days = Math.floor(remaining / DAY_MS);
  return `${days} day${days === 1 ? '' : 's'} left`;
}
