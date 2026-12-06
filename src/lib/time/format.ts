const DASHES = /\s*[\u2013\u2014]\s*/g;

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const monthDayFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const monthYearFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const weekdayFormats = {
  short: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }),
  long: new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }),
};

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

/** "Feb 25, 2027". Date-only values are formatted in UTC so they never shift a day. */
export function formatIsoDate(isoDate: string): string {
  return dateFormat.format(toUtcDate(isoDate));
}

/** "Jan 22". */
export function formatMonthDay(isoDate: string): string {
  return monthDayFormat.format(toUtcDate(isoDate));
}

/** "February 2027". */
export function formatMonthYear(isoDate: string): string {
  return monthYearFormat.format(toUtcDate(isoDate));
}

/** "Thu" or "Thursday". */
export function formatWeekday(isoDate: string, style: 'short' | 'long' = 'short'): string {
  return weekdayFormats[style].format(toUtcDate(isoDate));
}

/** The pieces of a calendar date tile: `{ month: 'Jan', day: '22', year: '2027' }`. */
export function dateTileParts(isoDate: string): { month: string; day: string; year: string } {
  const parts = monthDayFormat.formatToParts(toUtcDate(isoDate));
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return { month: pick('month'), day: pick('day'), year: isoDate.slice(0, 4) };
}

/** "Aug 6 - 10, 2027" (Intl's range dash is normalized to a plain hyphen). */
export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatIsoDate(start);
  return dateFormat.formatRange(toUtcDate(start), toUtcDate(end)).replace(DASHES, ' - ');
}

/** Formats an instant in `timeZone`, or in the runtime's local zone when omitted. */
export function formatInstant(at: number, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  }).format(new Date(at));
}
