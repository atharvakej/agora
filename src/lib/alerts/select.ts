import { formatLocation } from '@/lib/location';
import type { AgoraEvent } from '@/lib/schema';
import { EVENT_FORMAT_LABELS } from '@/lib/schema/enums';
import { siteUrl } from '@/lib/site';
import {
  DAY_MS,
  formatCountdown,
  getEventTiming,
  utcDateString,
  type Deadline,
} from '@/lib/time/deadline';
import { formatDateRange, formatIsoDate } from '@/lib/time/format';
import { describeTimeZone } from '@/lib/time/zones';
import { normalizeUrl } from '@/lib/url';

export interface AlertLink {
  label: string;
  url: string;
}

export interface AlertDeadlineLine {
  kind: Deadline['kind'];
  label: string;
  date: string;
  formattedDate: string;
  zone: string;
  countdown: string;
  isPrimary: boolean;
}

export interface AlertEntry {
  id: string;
  title: string;
  agoraUrl: string;
  organizer: string;
  unverified: boolean;
  deadlines: AlertDeadlineLine[];
  eventDates: string;
  location: string;
  formatLabel: string;
  links: AlertLink[];
  nextAt: number;
  nextDate: string;
}

export interface DeadlineDigest {
  today: string;
  soonEnd: string;
  laterStart: string;
  laterEnd: string;
  soon: AlertEntry[];
  later: AlertEntry[];
  moreCount: number;
}

export const SOON_DAYS = 6;
export const WINDOW_DAYS = 30;

function addUtcDays(isoDate: string, days: number): string {
  return utcDateString(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS);
}

const SOURCE_LABELS: Record<string, string> = {
  wikicfp: 'WikiCFP listing',
  hnet: 'H-Net listing',
};

function sourceLabel(source: string): string {
  return SOURCE_LABELS[source.toLowerCase()] ?? `${source} listing`;
}

function buildLinks(event: AgoraEvent, agoraUrl: string): AlertLink[] {
  const candidates: (AlertLink | undefined)[] = [
    { label: 'Agora page', url: agoraUrl },
    event.cfp?.url ? { label: 'Call for papers', url: event.cfp.url } : undefined,
    { label: 'Official site', url: event.websiteUrl },
    event.provenance.sourceUrl
      ? { label: sourceLabel(event.provenance.source), url: event.provenance.sourceUrl }
      : undefined,
  ];
  const seen = new Set<string>();
  const links: AlertLink[] = [];
  for (const item of candidates) {
    if (!item) continue;
    const key = normalizeUrl(item.url);
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(item);
  }
  return links;
}

function formatEntryTitle(event: AgoraEvent): string {
  if (!event.shortName) return event.title;
  return `${event.shortName}: ${event.title}`;
}

function toEntry(event: AgoraEvent, openDeadlines: Deadline[], now: number): AlertEntry {
  const next = openDeadlines[0]!;
  const agoraUrl = siteUrl(`events/${event.id}/`);
  return {
    id: event.id,
    title: formatEntryTitle(event),
    agoraUrl,
    organizer: event.organizer,
    unverified: event.provenance.status === 'auto-discovered',
    deadlines: openDeadlines.map((d, index) => ({
      kind: d.kind,
      label: d.kind === 'abstract' ? 'Abstracts due' : 'Papers due',
      date: d.date,
      formattedDate: formatIsoDate(d.date),
      zone: describeTimeZone(d.timeZone),
      countdown: formatCountdown(d.at, now),
      isPrimary: index === 0,
    })),
    eventDates: formatDateRange(event.dates.start, event.dates.end),
    location: formatLocation(event.location),
    formatLabel: EVENT_FORMAT_LABELS[event.format],
    links: buildLinks(event, agoraUrl),
    nextAt: next.at,
    nextDate: next.date,
  };
}

/**
 * Selects open calls closing within the next 30 UTC days, grouped into
 * "soon" (today..today+6) and "later" (today+7..today+30). Returns undefined
 * when nothing is due within the 30-day window.
 */
export function buildDigest(events: AgoraEvent[], now: number): DeadlineDigest | undefined {
  const today = utcDateString(now);
  const soonEnd = addUtcDays(today, SOON_DAYS);
  const laterStart = addUtcDays(today, SOON_DAYS + 1);
  const laterEnd = addUtcDays(today, WINDOW_DAYS);

  const soon: AlertEntry[] = [];
  const later: AlertEntry[] = [];
  let moreCount = 0;

  for (const event of events) {
    const timing = getEventTiming(event, now);
    if (timing.cfpStatus !== 'open' || !timing.nextDeadline) continue;
    const openDeadlines = timing.deadlines.filter((d) => d.at >= now);
    const nextDate = timing.nextDeadline.date;
    if (nextDate <= soonEnd) {
      soon.push(toEntry(event, openDeadlines, now));
    } else if (nextDate <= laterEnd) {
      later.push(toEntry(event, openDeadlines, now));
    } else {
      moreCount += 1;
    }
  }

  if (soon.length === 0 && later.length === 0) return undefined;

  const byDeadline = (a: AlertEntry, b: AlertEntry) =>
    a.nextAt - b.nextAt || a.title.localeCompare(b.title);
  soon.sort(byDeadline);
  later.sort(byDeadline);

  return { today, soonEnd, laterStart, laterEnd, soon, later, moreCount };
}
