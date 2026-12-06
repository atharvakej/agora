import { useState } from 'react';
import { MAX_SAVED } from '@/lib/watchlist/store';
import SaveButton from './SaveButton';
import { useAnnouncer } from './useAnnouncer';
import { useWatchlist } from './useWatchlist';

interface Props {
  id: string;
  /** Short name or title. */
  name: string;
}

/** The event page's Save button, with its own status region (the page has no explorer). */
export default function EventSaveButton({ id, name }: Props) {
  const { savedIds, mounted, store } = useWatchlist();
  const [message, announce] = useAnnouncer();
  const [full, setFull] = useState(false);

  const onToggle = () => {
    const { added, capped } = store.toggle(id);
    setFull(capped);
    if (capped)
      announce(`Your saved list is full (${MAX_SAVED} events). Remove some to save more.`);
    else announce(added > 0 ? `Saved ${name}` : `Removed ${name}`);
  };

  return (
    <>
      <SaveButton
        size="md"
        name={name}
        saved={savedIds.has(id)}
        mounted={mounted}
        onToggle={onToggle}
      />
      <span role="status" className="sr-only">
        {message}
      </span>
      {full && (
        <p className="basis-full text-sm text-amber-900 dark:text-amber-200">
          Your saved list is full ({MAX_SAVED} events). Remove some to save more.
        </p>
      )}
    </>
  );
}
