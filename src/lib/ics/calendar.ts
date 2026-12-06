import type { CalendarEntry } from './entries';
import {
  escapeText,
  formatDate,
  formatDateTime,
  serializeLines,
  textProperty,
  valueProperty,
} from './format';

export const ICS_CONTENT_TYPE = 'text/calendar; charset=utf-8';
const PRODID = '-//Agora//Conference calendar//EN';

/**
 * Subscribed feeds only. One-off downloads must not carry these headers, or Outlook opens a
 * separate calendar instead of importing the entries.
 */
export interface CalendarFeed {
  name: string;
  description: string;
}

export interface CalendarOptions {
  entries: readonly CalendarEntry[];
  /** Generation time in epoch ms, written as every entry's DTSTAMP. */
  now: number;
  feed?: CalendarFeed;
}

function feedLines(feed: CalendarFeed): string[] {
  return [
    textProperty('NAME', feed.name),
    textProperty('X-WR-CALNAME', feed.name),
    textProperty('DESCRIPTION', feed.description),
    textProperty('X-WR-CALDESC', feed.description),
    'REFRESH-INTERVAL;VALUE=DURATION:P1D',
    'X-PUBLISHED-TTL:P1D',
  ];
}

function entryLines(entry: CalendarEntry, stamp: string): string[] {
  const lines = [
    'BEGIN:VEVENT',
    valueProperty('UID', entry.uid),
    `DTSTAMP:${stamp}`,
    ...(entry.allDay
      ? [
          `DTSTART;VALUE=DATE:${formatDate(entry.start)}`,
          `DTEND;VALUE=DATE:${formatDate(entry.end)}`,
        ]
      : [`DTSTART:${formatDateTime(entry.start)}`, `DTEND:${formatDateTime(entry.end)}`]),
    textProperty('SUMMARY', entry.summary),
  ];
  if (entry.location) lines.push(textProperty('LOCATION', entry.location));
  lines.push(textProperty('DESCRIPTION', entry.description));
  if (entry.url) lines.push(valueProperty('URL', entry.url));
  if (entry.categories.length > 0) {
    lines.push(`CATEGORIES:${entry.categories.map(escapeText).join(',')}`);
  }
  if (entry.lastModified) lines.push(`LAST-MODIFIED:${formatDate(entry.lastModified)}T000000Z`);
  if (entry.transparent) lines.push('TRANSP:TRANSPARENT');
  for (const alarm of entry.alarms) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      valueProperty('TRIGGER', alarm.trigger),
      textProperty('DESCRIPTION', alarm.description),
      'END:VALARM',
    );
  }
  lines.push('END:VEVENT');
  return lines;
}

/** A complete VCALENDAR file body with CRLF line endings and folded lines. */
export function buildCalendar({ entries, now, feed }: CalendarOptions): string {
  const stamp = formatDateTime(now);
  return serializeLines([
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${PRODID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...(feed ? feedLines(feed) : []),
    ...entries.flatMap((entry) => entryLines(entry, stamp)),
    'END:VCALENDAR',
  ]);
}
