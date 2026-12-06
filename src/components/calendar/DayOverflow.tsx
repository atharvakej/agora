import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CalendarEntry } from '@/lib/calendar/entries';
import { moreLabel } from '@/lib/calendar/labels';
import { formatIsoDate, formatWeekday } from '@/lib/time/format';
import { button, cx, focusRing } from '@/lib/ui/styles';
import EntryLink from './EntryLink';

interface Props {
  date: string;
  /** Entries on this day that the week row does not show. */
  hiddenCount: number;
  /** Every entry on this day. */
  entries: readonly CalendarEntry[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const EDGE = 8;
const GAP = 4;
// The sticky site header covers the top of the viewport.
const HEADER = 64;
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]';

/** "+N more" for a calendar day: a button that opens a popover listing all of the day's items. */
export default function DayOverflow({ date, hiddenCount, entries, open, onOpenChange }: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState({ above: false, end: false });
  const panelId = useId();
  const headingId = useId();

  useLayoutEffect(() => {
    const trigger = buttonRef.current;
    const panel = panelRef.current;
    if (!open || !trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const below = rect.bottom + GAP + height <= window.innerHeight - EDGE;
    setPlacement({
      end: rect.left + width > viewportWidth - EDGE && rect.right - width >= EDGE,
      above: !below && rect.top - GAP - height >= HEADER,
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => onOpenChange(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
      buttonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target && wrapperRef.current?.contains(target)) return;
      const hadFocus = wrapperRef.current?.contains(document.activeElement) ?? false;
      close();
      // Clicking a non-focusable spot moves focus to the body after this handler runs.
      if (hadFocus && !target?.closest(FOCUSABLE)) {
        window.setTimeout(() => buttonRef.current?.focus());
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, onOpenChange]);

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (open && next instanceof Node && !wrapperRef.current?.contains(next)) {
          onOpenChange(false);
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={moreLabel(hiddenCount, date)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={cx(
          'flex h-5 w-full cursor-pointer items-center rounded px-1 text-xs font-semibold text-stone-600 transition-colors duration-150 hover:bg-stone-200/70 hover:text-stone-900 aria-expanded:bg-stone-200/70 aria-expanded:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100 dark:aria-expanded:bg-stone-800 dark:aria-expanded:text-stone-100',
          focusRing,
        )}
        onClick={() => onOpenChange(!open)}
      >
        +{hiddenCount} more
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="group"
          aria-labelledby={headingId}
          className={cx(
            'absolute z-30 w-72 rounded-xl border border-stone-200 bg-white p-1.5 shadow-xl dark:border-stone-700 dark:bg-stone-900',
            placement.above ? 'bottom-full mb-1' : 'top-full mt-1',
            placement.end ? 'right-0' : 'left-0',
          )}
        >
          <div className="flex items-center justify-between gap-2 pb-1 pl-2">
            <h4 id={headingId} className="text-sm font-semibold text-stone-900 dark:text-stone-50">
              {formatWeekday(date, 'long')}, {formatIsoDate(date)}
            </h4>
            <button
              type="button"
              aria-label="Close"
              className={button({ variant: 'ghost', size: 'icon-sm' })}
              onClick={() => {
                onOpenChange(false);
                buttonRef.current?.focus();
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          {/* The padding keeps focus rings inside the scrolling list. */}
          <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto p-1">
            {entries.map((entry) => (
              <li key={entry.key}>
                <EntryLink
                  entry={entry}
                  className="rounded-lg p-2 text-sm hover:bg-stone-100 dark:hover:bg-stone-800"
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
