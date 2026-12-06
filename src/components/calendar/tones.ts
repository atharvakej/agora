import type { CalendarEntry } from '@/lib/calendar/entries';
import type { DeadlineKind } from '@/lib/time/deadline';

// Complete class literals only (see `@/lib/ui/styles`). Kinds use sky and clay so they never
// read as the red, amber, and emerald urgency colors; event dates stay neutral stone.

interface DeadlineTone {
  /** A grid marker while the call is open. */
  chip: string;
  dot: string;
  /** The hollow dot of a closed deadline. */
  hollow: string;
  text: string;
}

export const DEADLINE_TONES: Record<DeadlineKind, DeadlineTone> = {
  abstract: {
    chip: 'bg-sky-50 text-sky-950 ring-sky-200 hover:bg-sky-100 dark:bg-sky-950/70 dark:text-sky-50 dark:ring-sky-900 dark:hover:bg-sky-900/70',
    dot: 'bg-sky-600 dark:bg-sky-400',
    hollow: 'border-[1.5px] border-sky-600 dark:border-sky-400',
    text: 'text-sky-800 dark:text-sky-300',
  },
  paper: {
    chip: 'bg-clay-50 text-clay-950 ring-clay-200 hover:bg-clay-100 dark:bg-clay-950/70 dark:text-clay-50 dark:ring-clay-900 dark:hover:bg-clay-900/70',
    dot: 'bg-clay-600 dark:bg-clay-400',
    hollow: 'border-[1.5px] border-clay-600 dark:border-clay-400',
    text: 'text-clay-700 dark:text-clay-300',
  },
};

export const CLOSED_CHIP =
  'bg-white text-stone-600 ring-stone-200 hover:bg-stone-100 dark:bg-stone-900 dark:text-stone-400 dark:ring-stone-700 dark:hover:bg-stone-800';

const MUTED_TEXT = 'text-stone-600 dark:text-stone-400';

export const EVENT_BAR =
  'bg-stone-200 text-stone-900 hover:bg-stone-300 dark:bg-stone-700 dark:text-stone-50 dark:hover:bg-stone-600';

export const EVENT_DOT = 'bg-stone-400 dark:bg-stone-500';

/** The kind dot: filled while a call is open, hollow once it closed, stone for event dates. */
export function entryDot(entry: CalendarEntry): string {
  if (entry.type === 'conference') return EVENT_DOT;
  const tone = DEADLINE_TONES[entry.kind];
  return entry.closed ? tone.hollow : tone.dot;
}

/** Text color for an entry's kind label. */
export function entryText(entry: CalendarEntry): string {
  if (entry.type === 'conference' || entry.closed) return MUTED_TEXT;
  return DEADLINE_TONES[entry.kind].text;
}
