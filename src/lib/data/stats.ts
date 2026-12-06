import { DAY_MS, getEventTiming, type Deadline, type TimingInput } from '@/lib/time/deadline';
import { formatIsoDate, formatMonthDay } from '@/lib/time/format';

export interface HeroStats {
  upcomingEvents: number;
  openCalls: number;
  /** The open deadline that closes first, across all events. */
  nextDeadline?: Deadline;
}

// Within this window "closes Jan 22" can only mean the next Jan 22, so the year is dropped.
const SHORT_DATE_WINDOW_MS = 180 * DAY_MS;

export function computeHeroStats(events: readonly TimingInput[], now: number): HeroStats {
  let upcomingEvents = 0;
  let openCalls = 0;
  let nextDeadline: Deadline | undefined;
  for (const event of events) {
    const timing = getEventTiming(event, now);
    if (timing.phase !== 'past') upcomingEvents += 1;
    if (!timing.nextDeadline) continue;
    openCalls += 1;
    if (!nextDeadline || timing.nextDeadline.at < nextDeadline.at) {
      nextDeadline = timing.nextDeadline;
    }
  }
  return { upcomingEvents, openCalls, nextDeadline };
}

/** "3 calls for papers open, next one closes Jan 22". */
export function describeOpenCalls({ openCalls, nextDeadline }: HeroStats, now: number): string {
  if (openCalls === 0 || !nextDeadline) return 'No calls for papers open right now';
  const date =
    nextDeadline.at - now < SHORT_DATE_WINDOW_MS
      ? formatMonthDay(nextDeadline.date)
      : formatIsoDate(nextDeadline.date);
  return openCalls === 1
    ? `1 call for papers open, closing ${date}`
    : `${openCalls} calls for papers open, next one closes ${date}`;
}

/** "7 upcoming events". */
export function describeUpcomingEvents({ upcomingEvents }: HeroStats): string {
  if (upcomingEvents === 0) return 'No upcoming events listed';
  return `${upcomingEvents} upcoming ${upcomingEvents === 1 ? 'event' : 'events'}`;
}
