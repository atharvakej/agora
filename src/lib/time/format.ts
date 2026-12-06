const DASHES = /\s*[\u2013\u2014]\s*/g;

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

/** "Feb 25, 2027". Date-only values are formatted in UTC so they never shift a day. */
export function formatIsoDate(isoDate: string): string {
  return dateFormat.format(toUtcDate(isoDate));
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
