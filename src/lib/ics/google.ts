import type { CalendarEntry } from './entries';
import { formatDate, formatDateTime } from './format';

const GOOGLE_TEMPLATE_URL = 'https://calendar.google.com/calendar/render';
const MAX_DETAILS_CHARS = 1500;

function truncate(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, max - 3).join('')}...`;
}

/** A Google Calendar "add event" link prefilled from an entry's plain (unescaped) text. */
export function googleCalendarUrl(entry: CalendarEntry): string {
  const dates = entry.allDay
    ? `${formatDate(entry.start)}/${formatDate(entry.end)}`
    : `${formatDateTime(entry.start)}/${formatDateTime(entry.end)}`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: entry.summary,
    dates,
    details: truncate(entry.description, MAX_DETAILS_CHARS),
  });
  if (entry.location) params.set('location', entry.location);
  return `${GOOGLE_TEMPLATE_URL}?${params.toString()}`;
}
