import { Fragment, useMemo } from 'react';
import type { CalendarEntry } from '@/lib/calendar/entries';
import type { GridDay } from '@/lib/calendar/grid';
import { layoutWeek } from '@/lib/calendar/layout';
import { formatMonthDay, formatWeekday } from '@/lib/time/format';
import { cx } from '@/lib/ui/styles';
import DayOverflow from './DayOverflow';
import { GridBar, GridMarker, type TooltipAlign } from './GridItems';

interface Props {
  weeks: GridDay[][];
  /** Entries for the whole grid, spillover days included. */
  entries: readonly CalendarEntry[];
  /** The day whose "+N more" popover is open, if any. */
  openDay: string | null;
  onOpenDayChange: (date: string | null) => void;
  className?: string;
}

const dayNumber = (date: string) =>
  date.endsWith('-01') ? formatMonthDay(date) : String(Number(date.slice(8)));

/**
 * The month as CSS grid week rows. Structure is visual only (no `role="grid"`): every bar and
 * marker is a link whose name carries its date, in date order for the tab sequence.
 */
export default function MonthGrid({ weeks, entries, openDay, onOpenDayChange, className }: Props) {
  const layouts = useMemo(() => weeks.map((week) => layoutWeek(week, entries)), [weeks, entries]);
  const seen = new Set<string>();
  const lastWeek = layouts.length - 1;

  return (
    <div
      className={cx(
        'rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900 dark:shadow-none',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="grid grid-cols-7 rounded-t-xl border-b border-stone-200 bg-stone-100/70 dark:border-stone-800 dark:bg-stone-800/40"
      >
        {weeks[0]?.map((day) => (
          <div
            key={day.date}
            className="px-2 py-2 text-xs font-semibold tracking-wide text-stone-600 uppercase dark:text-stone-400"
          >
            {formatWeekday(day.date)}
          </div>
        ))}
      </div>

      {layouts.map((layout, week) => (
        <div
          key={layout.days[0]?.day.date}
          className={cx(
            'relative min-h-37',
            week > 0 && 'border-t border-stone-200 dark:border-stone-800',
          )}
        >
          <div aria-hidden="true" className="absolute inset-0 grid grid-cols-7">
            {layout.days.map(({ day }, column) => (
              <div
                key={day.date}
                className={cx(
                  'px-1.5 pt-1',
                  column > 0 && 'border-l border-stone-200 dark:border-stone-800',
                  !day.inMonth && 'bg-stone-50 dark:bg-stone-950/50',
                  day.today && 'bg-clay-50/70 dark:bg-clay-950/30',
                  week === lastWeek && column === 0 && 'rounded-bl-xl',
                  week === lastWeek && column === 6 && 'rounded-br-xl',
                )}
              >
                <span
                  className={cx(
                    'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums',
                    day.today
                      ? 'bg-clay-700 text-white dark:bg-clay-300 dark:text-stone-950'
                      : day.inMonth
                        ? 'text-stone-800 dark:text-stone-200'
                        : 'text-stone-500 dark:text-stone-400',
                  )}
                >
                  {dayNumber(day.date)}
                </span>
              </div>
            ))}
          </div>

          <div className="relative grid grid-cols-7 gap-y-0.5 pt-8 pb-1.5">
            {layout.days.map((dayLayout, column) => {
              const align: TooltipAlign = column < 4 ? 'start' : 'end';
              const date = dayLayout.day.date;
              const starting = layout.bars
                .filter((bar) => bar.startColumn === column)
                .sort((a, b) => a.lane - b.lane);
              return (
                <Fragment key={date}>
                  {starting.map((bar) => {
                    const primary = !seen.has(bar.entry.key);
                    seen.add(bar.entry.key);
                    return (
                      <GridBar key={bar.entry.key} bar={bar} primary={primary} align={align} />
                    );
                  })}
                  {(dayLayout.markers.length > 0 || dayLayout.hiddenCount > 0) && (
                    <div
                      className="flex min-w-0 flex-col gap-0.5 px-1"
                      style={{ gridColumn: column + 1, gridRow: layout.lanes + 1 }}
                    >
                      {dayLayout.markers.map((entry) => (
                        <GridMarker key={entry.key} entry={entry} align={align} />
                      ))}
                      {dayLayout.hiddenCount > 0 && (
                        <DayOverflow
                          date={date}
                          hiddenCount={dayLayout.hiddenCount}
                          entries={dayLayout.entries}
                          open={openDay === date}
                          onOpenChange={(open) => onOpenDayChange(open ? date : null)}
                        />
                      )}
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
