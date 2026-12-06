import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { SORT_KEYS, SORT_LABELS, type SortKey } from '@/lib/filter/sort';
import { cx, field } from '@/lib/ui/styles';

interface Props {
  count: number;
  /** Labels the count as filtered events, for views that show only part of them at once. */
  filtered?: boolean;
  sort: SortKey;
  onSortChange: (sort: SortKey) => void;
  /** False in views with their own order, such as the calendar. */
  showSort?: boolean;
  /** Opens the filter drawer below `md`; hidden from `md` up. */
  filtersTrigger: ReactNode;
  /** Controls at the right end of the row, after the sort select. */
  end?: ReactNode;
}

export default function ExplorerToolbar({
  count,
  filtered = false,
  sort,
  onSortChange,
  showSort = true,
  filtersTrigger,
  end,
}: Props) {
  const sortId = useId();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <p aria-live="polite" className="text-sm text-stone-600 dark:text-stone-400">
        <span className="font-semibold text-stone-900 tabular-nums dark:text-stone-100">
          {count}
        </span>{' '}
        {filtered && 'filtered '}
        {count === 1 ? 'event' : 'events'}
      </p>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {filtersTrigger}
        {showSort && (
          <div className="flex items-center gap-2">
            <label
              htmlFor={sortId}
              className="text-sm text-stone-600 max-sm:sr-only dark:text-stone-400"
            >
              Sort by
            </label>
            <div className="relative">
              <select
                id={sortId}
                className={cx(field, 'h-8 appearance-none pr-8 pl-3 text-sm')}
                value={sort}
                onChange={(e) => onSortChange(e.target.value as SortKey)}
              >
                {SORT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {SORT_LABELS[key]}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-stone-500"
              />
            </div>
          </div>
        )}
        {end}
      </div>
    </div>
  );
}
