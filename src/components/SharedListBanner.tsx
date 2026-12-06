import { BookmarkPlus, ListChecks } from 'lucide-react';
import { button, cx } from '@/lib/ui/styles';

interface Props {
  /** Events in the shared list that are still listed. Unknown ids are never shown. */
  count: number;
  allSaved: boolean;
  onSaveAll: () => void;
  onExit: () => void;
}

export default function SharedListBanner({ count, allSaved, onSaveAll, onExit }: Props) {
  const available = count > 0;
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-clay-200 bg-clay-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-clay-900 dark:bg-clay-950/40">
      <div className="flex gap-3">
        <ListChecks
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-clay-700 dark:text-clay-300"
        />
        <div>
          <p className="font-medium text-stone-950 dark:text-white">
            {available
              ? `Viewing a shared list of ${count} ${count === 1 ? 'event' : 'events'}`
              : 'This shared list is unavailable'}
          </p>
          <p className="mt-0.5 text-sm text-pretty text-stone-700 dark:text-stone-300">
            {!available
              ? 'Its events are no longer listed, or the link is incomplete.'
              : allSaved
                ? 'All of these events are in your saved list.'
                : 'Nothing is added to your saved list unless you choose Save all.'}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 max-sm:pl-8">
        {/* aria-disabled once everything is saved, so the focused button keeps focus. */}
        <button
          type="button"
          className={cx(
            button({ variant: 'primary', size: 'sm' }),
            'aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
          )}
          disabled={!available}
          aria-disabled={available && allSaved ? true : undefined}
          onClick={() => {
            if (!allSaved) onSaveAll();
          }}
        >
          <BookmarkPlus aria-hidden="true" className="size-4" />
          Save all
        </button>
        <button
          type="button"
          className={button({ variant: 'secondary', size: 'sm' })}
          onClick={onExit}
        >
          View all events
        </button>
      </div>
    </div>
  );
}
