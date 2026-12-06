import { ArrowLeft, ArrowRight, CalendarX2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { agendaDays } from '@/lib/calendar/agenda';
import {
  ENTRY_KIND_LABELS,
  ENTRY_KINDS,
  entriesForRange,
  entryMonths,
  nearestMonths,
  showsEntry,
  type CalendarEvent,
  type EntryKinds,
} from '@/lib/calendar/entries';
import { monthGrid } from '@/lib/calendar/grid';
import { monthSummary } from '@/lib/calendar/labels';
import {
  clampMonth,
  FIRST_MONTH,
  firstDayOf,
  LAST_MONTH,
  lastDayOf,
  localDate,
  monthOf,
  shiftMonth,
} from '@/lib/calendar/month';
import { detectWeekStartsOn } from '@/lib/calendar/week';
import { formatMonthYear } from '@/lib/time/format';
import { button, cx, segmented } from '@/lib/ui/styles';
import MonthAgenda from './MonthAgenda';
import MonthGrid from './MonthGrid';
import { DEADLINE_TONES } from './tones';

interface Props {
  /** The filtered events, with the calendar's status rules applied. */
  events: readonly CalendarEvent[];
  /** The visitor's clock; the calendar only renders after mount. */
  now: number;
  /** `YYYY-MM`, or null for the current month in the visitor's time zone. */
  month: string | null;
  onMonthChange: (month: string | null) => void;
  /** Polite live region shared with the rest of the explorer. */
  announce: (message: string) => void;
  /** Whether any filter or search narrows the events, for the empty-month message. */
  filtered: boolean;
}

const legendSwatch = 'size-2 shrink-0 rounded-full';
const monthName = (month: string) => formatMonthYear(firstDayOf(month));

function Legend({ kinds, className }: { kinds: EntryKinds; className?: string }) {
  return (
    <ul
      aria-label="Legend"
      className={cx(
        'flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 dark:text-stone-400',
        className,
      )}
    >
      {kinds !== 'conferences' && (
        <>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cx(legendSwatch, DEADLINE_TONES.abstract.dot)} />
            Abstracts due
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cx(legendSwatch, DEADLINE_TONES.paper.dot)} />
            Papers due
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cx(legendSwatch, 'border-[1.5px] border-stone-500 dark:border-stone-400')}
            />
            Closed
          </li>
        </>
      )}
      {kinds !== 'deadlines' && (
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-4 shrink-0 rounded-sm bg-stone-300 dark:bg-stone-600"
          />
          Event dates
        </li>
      )}
    </ul>
  );
}

/**
 * The month calendar: a grid from `lg` up and an agenda below it, with month navigation, the
 * Entries control, and jumps to the nearest months with entries when this one is empty.
 */
export default function EventCalendar({
  events,
  now,
  month,
  onMonthChange,
  announce,
  filtered,
}: Props) {
  const [kinds, setKinds] = useState<EntryKinds>('both');
  const [openDay, setOpenDay] = useState<{ month: string; date: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const entriesLabelId = useId();
  const entriesName = useId();
  const weekStartsOn = useMemo(() => detectWeekStartsOn(navigator.language), []);
  const control = segmented({ size: 'sm' });

  const today = localDate(now);
  const currentMonth = monthOf(today);
  const shown = month ?? currentMonth;
  const weeks = useMemo(() => monthGrid(shown, weekStartsOn, today), [shown, weekStartsOn, today]);
  const gridStart = weeks[0]?.[0]?.date ?? firstDayOf(shown);
  const gridEnd = weeks.at(-1)?.at(-1)?.date ?? lastDayOf(shown);

  const entries = useMemo(
    () =>
      entriesForRange(events, gridStart, gridEnd, now).filter((entry) => showsEntry(entry, kinds)),
    [events, gridStart, gridEnd, now, kinds],
  );
  const days = useMemo(() => agendaDays(entries, shown, today), [entries, shown, today]);
  const months = useMemo(() => entryMonths(events, kinds), [events, kinds]);
  const { previous, next } = nearestMonths(months, shown);

  const goTo = (target: string | null, focusHeading = false) => {
    const key = target ?? currentMonth;
    const count = entriesForRange(events, firstDayOf(key), lastDayOf(key), now).filter((entry) =>
      showsEntry(entry, kinds),
    ).length;
    setOpenDay(null);
    onMonthChange(target);
    announce(monthSummary(key, count));
    if (focusHeading) headingRef.current?.focus();
  };

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="font-serif text-2xl leading-tight font-semibold tracking-tight text-stone-950 outline-none dark:text-white"
        >
          {monthName(shown)}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous month"
            className={button({ variant: 'secondary', size: 'icon-sm' })}
            disabled={shown <= FIRST_MONTH}
            onClick={() => goTo(clampMonth(shiftMonth(shown, -1)))}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            className={button({ variant: 'secondary', size: 'sm' })}
            onClick={() => goTo(null)}
          >
            Today
          </button>
          <button
            type="button"
            aria-label="Next month"
            className={button({ variant: 'secondary', size: 'icon-sm' })}
            disabled={shown >= LAST_MONTH}
            onClick={() => goTo(clampMonth(shiftMonth(shown, 1)))}
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span id={entriesLabelId} className="text-sm text-stone-600 dark:text-stone-400">
            Entries
          </span>
          <div role="radiogroup" aria-labelledby={entriesLabelId} className={control.group}>
            {ENTRY_KINDS.map((value) => (
              <label key={value} className={control.option}>
                <input
                  type="radio"
                  name={entriesName}
                  value={value}
                  className={control.input}
                  checked={kinds === value}
                  onChange={() => {
                    setKinds(value);
                    setOpenDay(null);
                  }}
                />
                {ENTRY_KIND_LABELS[value]}
              </label>
            ))}
          </div>
        </div>
        <Legend kinds={kinds} className="max-lg:hidden" />
      </div>

      {days.length === 0 ? (
        <div className="mt-5 flex flex-col items-center rounded-xl border border-dashed border-stone-300 px-6 py-12 text-center dark:border-stone-700">
          <CalendarX2
            aria-hidden="true"
            className="size-8 text-stone-400 dark:text-stone-500"
            strokeWidth={1.5}
          />
          <p className="mt-3 font-medium text-pretty text-stone-900 dark:text-stone-100">
            Nothing scheduled in {monthName(shown)}
            {filtered || kinds !== 'both' ? ' for these filters' : ''}.
          </p>
          {(previous || next) && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {previous && (
                <button
                  type="button"
                  className={button({ variant: 'secondary', size: 'sm' })}
                  onClick={() => goTo(previous, true)}
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  Jump to previous
                  <span className="font-normal text-stone-600 dark:text-stone-400">
                    <span className="sr-only">,</span> {monthName(previous)}
                  </span>
                </button>
              )}
              {next && (
                <button
                  type="button"
                  className={button({ variant: 'secondary', size: 'sm' })}
                  onClick={() => goTo(next, true)}
                >
                  Jump to next
                  <span className="font-normal text-stone-600 dark:text-stone-400">
                    <span className="sr-only">,</span> {monthName(next)}
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <MonthGrid
            className="mt-4 max-lg:hidden"
            weeks={weeks}
            entries={entries}
            openDay={openDay?.month === shown ? openDay.date : null}
            onOpenDayChange={(date) => setOpenDay(date ? { month: shown, date } : null)}
          />
          <MonthAgenda className="mt-5 lg:hidden" days={days} />
        </>
      )}
    </div>
  );
}
