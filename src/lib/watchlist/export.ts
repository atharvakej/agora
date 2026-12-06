import { MAX_SHARED_IDS } from '@/lib/filter/query';
import { buildCalendar, eventToEntries, type CalendarSourceEvent } from '@/lib/ics';

export const SAVED_CALENDAR_FILE = 'agora-saved-events.ics';

/** Longer links get cut off by some mail clients and chat apps. */
export const MAX_SHARE_URL_LENGTH = 2000;

/**
 * A one-off calendar file of saved events, past ones included. It has no feed headers, so
 * calendar apps import the entries instead of creating a separate calendar.
 */
export function buildSavedCalendar(
  events: readonly CalendarSourceEvent[],
  { siteUrl, now }: { siteUrl: string; now: number },
): string {
  return buildCalendar({
    entries: events.flatMap((event) => eventToEntries(event, { siteUrl })),
    now,
  });
}

/**
 * `<pageUrl>?ids=a,b,c`, or null when the list is empty or the link would be too long to share
 * reliably (more ids than `?ids=` accepts, or more than `MAX_SHARE_URL_LENGTH` characters).
 */
export function shareListUrl(pageUrl: string, ids: readonly string[]): string | null {
  if (ids.length === 0 || ids.length > MAX_SHARED_IDS) return null;
  const url = `${pageUrl}?ids=${ids.join(',')}`;
  return url.length <= MAX_SHARE_URL_LENGTH ? url : null;
}
