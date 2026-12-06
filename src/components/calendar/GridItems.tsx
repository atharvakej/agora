import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { DeadlineEntry } from '@/lib/calendar/entries';
import { closingTime, entryKindLabel, entryLabel, entryName } from '@/lib/calendar/labels';
import type { PlacedBar } from '@/lib/calendar/layout';
import { eventPath } from '@/lib/paths';
import { formatIsoDate } from '@/lib/time/format';
import { describeTimeZone } from '@/lib/time/zones';
import { cx, focusRing } from '@/lib/ui/styles';
import { CLOSED_CHIP, DEADLINE_TONES, entryDot, entryText, EVENT_BAR } from './tones';

export type TooltipAlign = 'start' | 'end';

/** Escape dismisses a tooltip until the pointer or focus leaves its item. */
function useTooltip() {
  const [dismissed, setDismissed] = useState(false);
  const reset = () => setDismissed(false);
  return {
    dismissed,
    handlers: {
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === 'Escape') setDismissed(true);
      },
      onBlur: reset,
      onMouseLeave: reset,
    },
  };
}

/**
 * Hover and keyboard-focus details for a grid item. Hidden from assistive tech, since the link's
 * name and description carry the same facts.
 */
function Tooltip({
  align,
  dismissed,
  children,
}: {
  align: TooltipAlign;
  dismissed: boolean;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'invisible absolute top-full z-30 w-64 pt-1 text-left whitespace-normal opacity-0 transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100',
        align === 'end' ? 'right-0' : 'left-0',
        dismissed && 'hidden',
      )}
    >
      <span className="block rounded-lg border border-stone-200 bg-white p-2.5 text-xs leading-snug font-normal text-stone-700 shadow-lg dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300">
        {children}
      </span>
    </span>
  );
}

const tooltipTitle = 'block font-semibold text-pretty text-stone-900 dark:text-stone-50';

export function GridMarker({ entry, align }: { entry: DeadlineEntry; align: TooltipAlign }) {
  const descriptionId = useId();
  const { dismissed, handlers } = useTooltip();
  const zone = `End of day, ${describeTimeZone(entry.timeZone)}`;
  const closes = closingTime(entry);
  const title = entry.event.shortName ? `${entry.event.title}. ` : '';
  return (
    <a
      href={eventPath(entry.event.id)}
      aria-label={entryLabel(entry)}
      aria-describedby={descriptionId}
      className={cx(
        'group relative flex h-5 w-full min-w-0 items-center gap-1 rounded px-1 text-xs font-medium ring-1 ring-inset transition-colors duration-150',
        entry.closed ? CLOSED_CHIP : DEADLINE_TONES[entry.kind].chip,
        focusRing,
      )}
      {...handlers}
    >
      <span aria-hidden="true" className={cx('size-1.5 shrink-0 rounded-full', entryDot(entry))} />
      <span className="truncate">{entryName(entry)}</span>
      <span id={descriptionId} className="sr-only">
        {`${title}${zone}. ${closes}.`}
      </span>
      <Tooltip align={align} dismissed={dismissed}>
        <span className={tooltipTitle}>{entry.event.title}</span>
        <span className={cx('mt-1 block font-medium', entryText(entry))}>
          {entryKindLabel(entry)} {formatIsoDate(entry.date)}
        </span>
        <span className="block">{zone}</span>
        <span className="mt-1 block tabular-nums">{closes}</span>
      </Tooltip>
    </a>
  );
}

/**
 * A conference bar segment. Only the first visible segment of a conference in the grid is a tab
 * stop and exposed to assistive tech; its continuations on later rows are pointer-only copies.
 */
export function GridBar({
  bar,
  primary,
  align,
}: {
  bar: PlacedBar;
  primary: boolean;
  align: TooltipAlign;
}) {
  const descriptionId = useId();
  const { dismissed, handlers } = useTooltip();
  const { entry } = bar;
  const describe = primary && entry.event.shortName !== undefined;
  return (
    <a
      href={eventPath(entry.event.id)}
      aria-label={primary ? entryLabel(entry) : undefined}
      aria-describedby={describe ? descriptionId : undefined}
      aria-hidden={primary ? undefined : true}
      tabIndex={primary ? undefined : -1}
      style={{ gridColumn: `${bar.startColumn + 1} / ${bar.endColumn + 2}`, gridRow: bar.lane + 1 }}
      className={cx(
        'group relative flex h-5 min-w-0 items-center rounded px-1.5 text-xs font-medium transition-colors duration-150',
        bar.continuesBefore ? 'rounded-l-none' : 'ml-1',
        bar.continuesAfter ? 'rounded-r-none' : 'mr-1',
        EVENT_BAR,
        focusRing,
      )}
      {...handlers}
    >
      <span className="truncate">{entryName(entry)}</span>
      {describe && (
        <span id={descriptionId} className="sr-only">
          {entry.event.title}
        </span>
      )}
      <Tooltip align={align} dismissed={dismissed}>
        <span className={tooltipTitle}>{entry.event.title}</span>
        <span className="mt-1 block">{entryKindLabel(entry)}</span>
      </Tooltip>
    </a>
  );
}
