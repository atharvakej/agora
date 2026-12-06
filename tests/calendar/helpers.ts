import type { CalendarEvent } from '@/lib/calendar/entries';
import type { GridDay } from '@/lib/calendar/grid';
import { addDays } from '@/lib/calendar/days';
import type { EventType } from '@/lib/schema/enums';

export interface EventOptions {
  start: string;
  end?: string;
  abstract?: string;
  paper?: string;
  notification?: string;
  timezone?: string;
  shortName?: string;
  eventType?: EventType;
}

export function calendarEvent(id: string, options: EventOptions): CalendarEvent {
  const { start, end = start, abstract, paper, notification, timezone = 'AoE' } = options;
  const hasCfp = abstract !== undefined || paper !== undefined;
  return {
    id,
    title: `Event ${id}`,
    shortName: options.shortName,
    eventType: options.eventType ?? 'conference',
    dates: { start, end },
    cfp: hasCfp
      ? { abstractDeadline: abstract, paperDeadline: paper, notification, timezone }
      : undefined,
  } as CalendarEvent;
}

/** Seven consecutive in-month grid days starting at `start`. */
export function week(start: string): GridDay[] {
  return Array.from({ length: 7 }, (_, i) => ({
    date: addDays(start, i),
    inMonth: true,
    today: false,
  }));
}
