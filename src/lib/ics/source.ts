import type { AgoraEvent } from '@/lib/schema';
import type { EventFormat } from '@/lib/schema/enums';

/** The fields calendar files need. `EventSummary` satisfies it as is. */
export interface CalendarSourceEvent {
  id: string;
  title: string;
  shortName?: string;
  discipline: string;
  format: EventFormat;
  location: { city?: string; country?: string };
  dates: { start: string; end: string };
  cfp?: {
    abstractDeadline?: string;
    paperDeadline?: string;
    notification?: string;
    timezone: string;
    url?: string;
  };
  websiteUrl: string;
  summary?: string;
  verified: boolean;
  lastVerifiedAt?: string;
}

export function toCalendarSource(event: AgoraEvent): CalendarSourceEvent {
  return {
    id: event.id,
    title: event.title,
    shortName: event.shortName,
    discipline: event.discipline,
    format: event.format,
    location: { city: event.location.city, country: event.location.country },
    dates: event.dates,
    cfp: event.cfp,
    websiteUrl: event.websiteUrl,
    summary: event.summary,
    verified: event.provenance.status === 'verified',
    lastVerifiedAt: event.provenance.lastVerifiedAt,
  };
}
