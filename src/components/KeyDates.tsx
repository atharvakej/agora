import { formatCountdown, urgencyOf, utcDateString } from '@/lib/time/deadline';
import { formatDateRange, formatInstant, formatIsoDate } from '@/lib/time/format';
import {
  keyDates,
  type KeyDate,
  type KeyDateKind,
  type KeyDateState,
  type KeyDatesInput,
} from '@/lib/time/timeline';
import { describeTimeZone } from '@/lib/time/zones';
import { badge, cx, kicker, URGENCY_TEXT } from '@/lib/ui/styles';
import { useNow } from './useNow';

interface Props {
  event: KeyDatesInput;
  builtAt: number;
}

const LABELS: Record<KeyDateKind, string> = {
  abstract: 'Abstract deadline',
  paper: 'Paper deadline',
  notification: 'Notification',
  event: 'Event dates',
};

const PAST_LABELS: Record<KeyDateKind, string> = {
  abstract: 'Closed',
  paper: 'Closed',
  notification: 'Passed',
  event: 'Ended',
};

const DOTS: Record<KeyDateState, string> = {
  past: 'bg-stone-400 dark:bg-stone-500',
  next: 'bg-clay-600 ring-4 ring-clay-100 dark:bg-clay-400 dark:ring-clay-950',
  later: 'border-2 border-stone-300 bg-white dark:border-stone-600 dark:bg-stone-900',
};

function RowStatus({ row, now, mounted }: { row: KeyDate; now: number; mounted: boolean }) {
  if (row.state === 'past') {
    return (
      <span className="text-xs text-stone-600 dark:text-stone-400">{PAST_LABELS[row.kind]}</span>
    );
  }
  if (row.kind === 'event' && row.date <= utcDateString(now)) {
    return <span className={badge('info')}>Happening now</span>;
  }
  if (row.state === 'next' && row.timeZone && mounted) {
    return (
      <span
        className={cx('text-sm font-medium tabular-nums', URGENCY_TEXT[urgencyOf(row.until, now)])}
      >
        {formatCountdown(row.until, now)}
      </span>
    );
  }
  return null;
}

/**
 * Vertical timeline of the call and event dates. Dot states start from the build time so the
 * server HTML and the first client render match, then follow the visitor's clock.
 */
export default function KeyDates({ event, builtAt }: Props) {
  const { now, mounted } = useNow(builtAt);
  const rows = keyDates(event, now);

  return (
    <ol className="flex flex-col">
      {rows.map((row, index) => (
        <li key={row.kind} className="relative flex gap-4 pb-6 last:pb-0">
          {index < rows.length - 1 && (
            <span
              aria-hidden="true"
              className="absolute top-5 -bottom-1 left-[7.5px] w-px bg-stone-200 dark:bg-stone-700"
            />
          )}
          <span
            aria-hidden="true"
            className={cx('mt-1 size-4 shrink-0 rounded-full', DOTS[row.state])}
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <p className={kicker}>
                {row.state === 'next' && <span className="sr-only">Next: </span>}
                {LABELS[row.kind]}
              </p>
              <RowStatus row={row} now={now} mounted={mounted} />
            </div>
            <p
              className={cx(
                'mt-1 font-medium tabular-nums',
                row.state === 'past'
                  ? 'text-stone-600 dark:text-stone-400'
                  : 'text-stone-900 dark:text-stone-50',
              )}
            >
              <time dateTime={row.date}>
                {row.endDate ? formatDateRange(row.date, row.endDate) : formatIsoDate(row.date)}
              </time>
            </p>
            {row.timeZone && (
              <p className="mt-0.5 text-sm text-stone-600 dark:text-stone-400">
                End of day, {describeTimeZone(row.timeZone)}
              </p>
            )}
            {row.timeZone && row.state !== 'past' && (
              <p className="mt-0.5 min-h-5 text-sm text-stone-600 tabular-nums dark:text-stone-400">
                {mounted && `Your time: ${formatInstant(row.until)}`}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
