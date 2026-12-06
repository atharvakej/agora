import type { AgendaDay } from '@/lib/calendar/agenda';
import { formatIsoDate, formatWeekday } from '@/lib/time/format';
import { card, cx } from '@/lib/ui/styles';
import EntryLink from './EntryLink';

interface Props {
  days: readonly AgendaDay[];
  className?: string;
}

/** The month as a list of days with entries, for screens too narrow for seven columns. */
export default function MonthAgenda({ days, className }: Props) {
  return (
    <ol className={cx('flex flex-col gap-5', className)}>
      {days.map((day) => (
        <li key={day.date} className="flex gap-3 sm:gap-4">
          <h4 className="w-11 shrink-0 pt-1 text-center">
            <span
              aria-hidden="true"
              className="block text-[0.6875rem] font-semibold tracking-wider text-stone-600 uppercase dark:text-stone-400"
            >
              {formatWeekday(day.date)}
            </span>
            <span
              aria-hidden="true"
              className={cx(
                'mx-auto mt-0.5 flex size-9 items-center justify-center rounded-full font-serif text-xl font-semibold tabular-nums',
                day.today
                  ? 'bg-clay-700 text-white dark:bg-clay-300 dark:text-stone-950'
                  : 'text-stone-900 dark:text-stone-50',
              )}
            >
              {Number(day.date.slice(8))}
            </span>
            {day.today && (
              <span
                aria-hidden="true"
                className="mt-1 block text-[0.625rem] font-semibold tracking-wider text-clay-700 uppercase dark:text-clay-300"
              >
                Today
              </span>
            )}
            <span className="sr-only">
              {`${formatWeekday(day.date, 'long')}, ${formatIsoDate(day.date)}${day.today ? ', today' : ''}`}
            </span>
          </h4>
          <ul className="flex min-w-0 flex-1 flex-col gap-2">
            {day.entries.map((entry) => (
              <li key={entry.key}>
                <EntryLink
                  entry={entry}
                  className={cx(
                    card(),
                    'p-3 text-sm hover:border-stone-300 dark:hover:border-stone-700',
                  )}
                />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
