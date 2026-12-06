import type { EventTiming } from '@/lib/time/deadline';

export const SORT_KEYS = ['deadline', 'start-date', 'recent'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_LABELS: Record<SortKey, string> = {
  deadline: 'Nearest deadline',
  'start-date': 'Event date (soonest)',
  recent: 'Event date (latest)',
};

export interface SortableEvent {
  title: string;
  dates: { start: string };
  timing: EventTiming;
}

const byStart = (a: SortableEvent, b: SortableEvent) =>
  a.dates.start.localeCompare(b.dates.start) || a.title.localeCompare(b.title);

/** Open deadlines first (soonest at the top), then everything else by event start date. */
function byDeadline(a: SortableEvent, b: SortableEvent): number {
  const aAt = a.timing.nextDeadline?.at;
  const bAt = b.timing.nextDeadline?.at;
  if (aAt !== undefined && bAt !== undefined) return aAt - bAt || byStart(a, b);
  if (aAt !== undefined) return -1;
  if (bAt !== undefined) return 1;
  return byStart(a, b);
}

export function sortEvents<T extends SortableEvent>(events: readonly T[], key: SortKey): T[] {
  const sorted = [...events];
  switch (key) {
    case 'deadline':
      return sorted.sort(byDeadline);
    case 'start-date':
      return sorted.sort(byStart);
    case 'recent':
      return sorted.sort((a, b) => byStart(b, a));
  }
}
