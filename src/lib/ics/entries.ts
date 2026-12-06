import {
  HOUR_MS,
  listDeadlines,
  utcDateString,
  type Deadline,
  type DeadlineKind,
} from '@/lib/time/deadline';
import { formatIsoDate } from '@/lib/time/format';
import { describeTimeZone } from '@/lib/time/zones';
import { addDays } from './format';
import type { CalendarSourceEvent } from './source';

/** Frozen so a future custom domain does not duplicate every entry for subscribers. */
export const UID_HOST = 'atharvakej.github.io';

export type EntryKind = 'event' | DeadlineKind | 'notification';

export interface CalendarAlarm {
  /** RFC 5545 duration relative to the entry's start, for example "-P7D". */
  trigger: string;
  description: string;
}

interface EntryBase {
  uid: string;
  kind: EntryKind;
  /** Plain text with `\n` line breaks; escaping happens when the calendar is serialized. */
  summary: string;
  description: string;
  location?: string;
  url?: string;
  categories: string[];
  /** ISO date the listing was last verified. */
  lastModified?: string;
  /** Free rather than busy time. */
  transparent: boolean;
  alarms: CalendarAlarm[];
}

export interface AllDayEntry extends EntryBase {
  allDay: true;
  /** First day, "YYYY-MM-DD". */
  start: string;
  /** The day after the last day (exclusive), "YYYY-MM-DD". */
  end: string;
}

export interface TimedEntry extends EntryBase {
  allDay: false;
  /** Epoch ms. */
  start: number;
  end: number;
}

export type CalendarEntry = AllDayEntry | TimedEntry;

export interface EntryOptions {
  /** Absolute site root with the base path: "https://atharvakej.github.io/agora/". */
  siteUrl: string;
  /** When given, entries already over at this instant are left out (subscribed feeds). */
  now?: number;
}

const DEADLINE_LABELS: Record<DeadlineKind, string> = { abstract: 'Abstracts', paper: 'Papers' };
const DEADLINE_LENGTH_MS = HOUR_MS / 2;
const UNVERIFIED_PREFIX = '[Unverified] ';
const UNVERIFIED_NOTE =
  'This listing was found automatically and has not been reviewed yet. Check the official ' +
  'website before relying on it.';

function entryLocation(event: CalendarSourceEvent): string | undefined {
  if (event.format === 'online') return 'Online';
  const place = [event.location.city, event.location.country].filter(Boolean).join(', ');
  if (!place) return undefined;
  return event.format === 'hybrid' ? `${place} (Hybrid)` : place;
}

/**
 * "Official deadline: end of Feb 25, 2027, Anywhere on Earth (UTC-12), which is 12:00 UTC on
 * Feb 26, 2027." The UTC clause appears only when the deadline ends on a later UTC date.
 */
function deadlineSentence({ date, timeZone, at }: Deadline): string {
  const official = `Official deadline: end of ${formatIsoDate(date)}, ${describeTimeZone(timeZone)}`;
  if (utcDateString(at) === date) return `${official}.`;
  const closes = new Date(at + 1).toISOString();
  const utcTime = closes.slice(11, 16);
  return `${official}, which is ${utcTime} UTC on ${formatIsoDate(closes.slice(0, 10))}.`;
}

function isUpcoming(entry: CalendarEntry, now: number): boolean {
  return entry.allDay ? entry.end > utcDateString(now) : entry.end > now;
}

const paragraphs = (...blocks: (string | undefined)[]) => blocks.filter(Boolean).join('\n\n');

/** The conference dates, each submission deadline, and the notification date of one event. */
export function eventToEntries(event: CalendarSourceEvent, options: EntryOptions): CalendarEntry[] {
  const name = event.shortName ?? event.title;
  const siteRoot = options.siteUrl.endsWith('/') ? options.siteUrl : `${options.siteUrl}/`;
  const pageLink = `Agora: ${new URL(`events/${event.id}/`, siteRoot).href}`;
  const websiteLink = `Official website: ${event.websiteUrl}`;
  const cfpLink = event.cfp?.url ? `Call for papers: ${event.cfp.url}` : websiteLink;
  const cfpUrl = event.cfp?.url ?? event.websiteUrl;
  const note = event.verified ? undefined : UNVERIFIED_NOTE;
  const shared = {
    categories: [event.discipline],
    lastModified: event.lastVerifiedAt,
  };
  const uid = (kind: EntryKind) => `${event.id}.${kind}@${UID_HOST}`;
  const flagged = (text: string) => (event.verified ? text : `${UNVERIFIED_PREFIX}${text}`);

  const entries: CalendarEntry[] = [
    {
      ...shared,
      uid: uid('event'),
      kind: 'event',
      allDay: true,
      start: event.dates.start,
      end: addDays(event.dates.end, 1),
      summary: flagged(name),
      description: paragraphs(note, event.summary, `${websiteLink}\n${pageLink}`),
      location: entryLocation(event),
      url: event.websiteUrl,
      transparent: false,
      alarms: [],
    },
  ];

  for (const deadline of listDeadlines(event.cfp)) {
    const label = DEADLINE_LABELS[deadline.kind];
    const end = deadline.at + 1;
    entries.push({
      ...shared,
      uid: uid(deadline.kind),
      kind: deadline.kind,
      allDay: false,
      start: end - DEADLINE_LENGTH_MS,
      end,
      summary: flagged(`${label} due: ${name}`),
      description: paragraphs(note, deadlineSentence(deadline), `${cfpLink}\n${pageLink}`),
      url: cfpUrl,
      transparent: true,
      alarms: [
        { trigger: '-P7D', description: `${label} due in 7 days: ${name}` },
        { trigger: '-P1D', description: `${label} due tomorrow: ${name}` },
      ],
    });
  }

  const notification = event.cfp?.notification;
  if (notification) {
    entries.push({
      ...shared,
      uid: uid('notification'),
      kind: 'notification',
      allDay: true,
      start: notification,
      end: addDays(notification, 1),
      summary: flagged(`Decisions expected: ${name}`),
      description: paragraphs(
        note,
        `The organizers expect to announce decisions on ${formatIsoDate(notification)}.`,
        `${cfpLink}\n${pageLink}`,
      ),
      url: cfpUrl,
      transparent: true,
      alarms: [],
    });
  }

  const { now } = options;
  return now === undefined ? entries : entries.filter((entry) => isUpcoming(entry, now));
}

/** Entries for a subscribed feed: everything still upcoming at `now`, in event start order. */
export function feedEntries(
  events: readonly CalendarSourceEvent[],
  options: Required<EntryOptions>,
): CalendarEntry[] {
  return [...events]
    .sort((a, b) => a.dates.start.localeCompare(b.dates.start) || a.id.localeCompare(b.id))
    .flatMap((event) => eventToEntries(event, options));
}
