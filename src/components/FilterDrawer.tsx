import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { badge, button, cx } from '@/lib/ui/styles';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeCount: number;
  resultCount: number;
  canClear: boolean;
  onClearAll: () => void;
  /** The filter panel; mounted only while the drawer is open. */
  children: ReactNode;
}

const WIDE = '(min-width: 48rem)';

export default function FilterDrawer({
  open,
  onOpenChange,
  activeCount,
  resultCount,
  canClear,
  onClearAll,
  children,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pressedBackdrop = useRef(false);
  const dialogId = useId();
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    if (!dialog.open) dialog.showModal();

    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';

    // The sidebar takes over from `md` up, so a drawer left open across a resize closes itself.
    const wide = window.matchMedia(WIDE);
    const onWide = (event: MediaQueryListEvent) => {
      if (event.matches) dialog.close();
    };
    wide.addEventListener('change', onWide);

    return () => {
      root.style.overflow = previousOverflow;
      wide.removeEventListener('change', onWide);
    };
  }, [open]);

  const close = () => dialogRef.current?.close();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={cx(button({ variant: 'secondary', size: 'sm' }), 'md:hidden')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        onClick={() => onOpenChange(true)}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Filters
        {activeCount > 0 && (
          <>
            <span aria-hidden="true" className={cx(badge('accent'), 'tabular-nums')}>
              {activeCount}
            </span>
            <span className="sr-only"> ({activeCount} active)</span>
          </>
        )}
      </button>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={headingId}
        className="mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-2xl bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-stone-950/50 dark:bg-stone-900 dark:text-stone-100 dark:backdrop:bg-black/70"
        onClose={() => {
          onOpenChange(false);
          triggerRef.current?.focus();
        }}
        onPointerDown={(event) => {
          pressedBackdrop.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (pressedBackdrop.current && event.target === event.currentTarget) close();
          pressedBackdrop.current = false;
        }}
      >
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-stone-200 py-2 pr-2 pl-5 dark:border-stone-800">
            <h2 id={headingId} className="font-serif text-xl font-semibold">
              Filters
            </h2>
            <button
              type="button"
              aria-label="Close filters"
              className={button({ variant: 'ghost', size: 'icon' })}
              onClick={close}
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
            {open && children}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-stone-200 px-5 py-3 dark:border-stone-800">
            <button
              type="button"
              className={button({ variant: 'ghost', size: 'md' })}
              disabled={!canClear}
              onClick={onClearAll}
            >
              Clear all
            </button>
            <button
              type="button"
              className={button({ variant: 'primary', size: 'md' })}
              onClick={close}
            >
              Show {resultCount} {resultCount === 1 ? 'event' : 'events'}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
