import type { EventTiming } from '@/lib/time/deadline';
import { formatCountdown, urgencyOf } from '@/lib/time/deadline';
import { dateTileParts } from '@/lib/time/format';
import { cx, URGENCY_TEXT } from '@/lib/ui/styles';

type TileKind = 'abstract' | 'paper' | 'event';

const LABELS: Record<TileKind, { visible: string; hidden: string }> = {
  abstract: { visible: 'Abstracts', hidden: ' due' },
  paper: { visible: 'Papers', hidden: ' due' },
  event: { visible: 'Event', hidden: ' starts' },
};

// The column is a full-bleed strip below `sm` and a fixed-width tile column from `sm` up.
const TONES = {
  accent: {
    column: 'max-sm:bg-clay-50 max-sm:dark:bg-clay-950/50',
    tile: 'border-clay-200 text-clay-800 sm:bg-clay-50 dark:border-clay-900 dark:text-clay-200 sm:dark:bg-clay-950/50',
  },
  muted: {
    column: 'max-sm:bg-stone-100 max-sm:dark:bg-stone-800/60',
    tile: 'border-stone-200 text-stone-700 sm:bg-stone-100 dark:border-stone-700 dark:text-stone-300 sm:dark:bg-stone-800/60',
  },
} as const;

interface Props {
  timing: EventTiming;
  start: string;
  now: number;
  mounted: boolean;
}

function StatusLine({ timing, now, mounted }: Omit<Props, 'start'>) {
  const { nextDeadline, phase, cfpStatus } = timing;
  if (nextDeadline) {
    if (!mounted) return null;
    return (
      <span className={URGENCY_TEXT[urgencyOf(nextDeadline.at, now)]}>
        {formatCountdown(nextDeadline.at, now)}
      </span>
    );
  }
  if (phase === 'ongoing')
    return <span className="text-sky-700 dark:text-sky-300">Happening now</span>;
  if (phase === 'past') return <span>Event ended</span>;
  return <span>{cfpStatus === 'closed' ? 'CFP closed' : 'No CFP listed'}</span>;
}

/**
 * The next open deadline (accent) or, when none is open, the event start (muted, so a closed call
 * never looks open). The status line keeps its height before mount, when countdowns are hidden.
 */
export default function DateTile({ timing, start, now, mounted }: Props) {
  const kind: TileKind = timing.nextDeadline?.kind ?? 'event';
  const date = timing.nextDeadline?.date ?? start;
  const { month, day, year } = dateTileParts(date);
  const tone = timing.nextDeadline ? TONES.accent : TONES.muted;

  return (
    <div
      className={cx(
        'flex h-11 shrink-0 items-center justify-between gap-3 px-4 sm:h-auto sm:w-22 sm:flex-col sm:items-stretch sm:justify-start sm:gap-2 sm:px-0',
        tone.column,
      )}
    >
      <p
        className={cx(
          'flex shrink-0 items-baseline gap-2 sm:flex-col sm:items-center sm:gap-0.5 sm:rounded-lg sm:border sm:px-1 sm:py-2',
          tone.tile,
        )}
      >
        <span className="text-[0.6875rem] font-semibold tracking-wider uppercase">
          {LABELS[kind].visible}
          <span className="sr-only">{LABELS[kind].hidden}</span>
        </span>
        <time
          dateTime={date}
          className="flex items-baseline gap-1 text-sm font-semibold tabular-nums sm:flex-col sm:items-center sm:gap-0"
        >
          <span className="sm:text-xs sm:tracking-wide sm:uppercase">{month}</span>
          <span className="sm:font-serif sm:text-3xl sm:leading-none">{day}</span>
          <span className="sr-only">, {year}</span>
        </time>
      </p>
      <p className="min-w-0 text-right text-xs leading-4 font-medium text-stone-600 tabular-nums sm:min-h-8 sm:text-center dark:text-stone-400">
        <StatusLine timing={timing} now={now} mounted={mounted} />
      </p>
    </div>
  );
}
