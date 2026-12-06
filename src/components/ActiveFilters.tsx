import { X } from 'lucide-react';
import { useEffect, useRef, type RefObject } from 'react';
import type { ActiveFilter } from '@/lib/filter/active';
import type { EventFilters } from '@/lib/filter/facets';
import { button, chip } from '@/lib/ui/styles';

interface Props {
  filters: ActiveFilter[];
  onRemove: (patch: Partial<EventFilters>) => void;
  onClearAll: () => void;
  /** Receives focus when the last chip is removed or everything is cleared. */
  fallbackFocus: RefObject<HTMLElement | null>;
}

export default function ActiveFilters({ filters, onRemove, onClearAll, fallbackFocus }: Props) {
  const rowRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<number | null>(null);

  useEffect(() => {
    const index = pendingFocus.current;
    if (index === null) return;
    pendingFocus.current = null;
    const buttons = rowRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [];
    const target = index >= 0 ? buttons[Math.min(index, buttons.length - 1)] : undefined;
    (target ?? fallbackFocus.current)?.focus();
  }, [filters, fallbackFocus]);

  if (filters.length === 0) return null;

  return (
    <div ref={rowRef} className="flex flex-wrap items-center gap-2">
      <ul aria-label="Active filters" className="flex flex-wrap gap-2">
        {filters.map((filter, index) => (
          <li key={filter.key} className="min-w-0">
            <button
              type="button"
              className={chip({ active: true })}
              onClick={() => {
                pendingFocus.current = index;
                onRemove(filter.patch);
              }}
            >
              <span className="sr-only">Remove filter </span>
              <span className="text-clay-700 dark:text-clay-300">{filter.facet}:</span>
              <span className="max-w-48 truncate">{filter.label}</span>
              <X aria-hidden="true" className="size-3.5 shrink-0" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={button({ variant: 'ghost', size: 'sm' })}
        onClick={() => {
          pendingFocus.current = -1;
          onClearAll();
        }}
      >
        Clear all
      </button>
    </div>
  );
}
