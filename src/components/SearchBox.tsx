import { Search, X } from 'lucide-react';
import { useEffect, useId, type RefObject } from 'react';
import { isSearchShortcut } from '@/lib/ui/shortcut';
import { button, cx, field } from '@/lib/ui/styles';

interface Props {
  value: string;
  onChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

export default function SearchBox({ value, onChange, inputRef }: Props) {
  const id = useId();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const dialogOpen = document.querySelector('dialog[open]') !== null;
      if (!isSearchShortcut(event, dialogOpen)) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [inputRef]);

  return (
    <div className="relative">
      <label className="sr-only" htmlFor={id}>
        Search events
      </label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-500 dark:text-stone-400"
        strokeWidth={1.75}
      />
      <input
        ref={inputRef}
        id={id}
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        aria-keyshortcuts="/"
        placeholder="Search by name, acronym, organizer, or city"
        className={cx(field, 'h-12 w-full pr-12 pl-11 text-base')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          className={cx(
            button({ variant: 'ghost', size: 'icon' }),
            'absolute top-1/2 right-1.5 -translate-y-1/2',
          )}
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 hidden h-6 min-w-6 -translate-y-1/2 items-center justify-center rounded-md border border-stone-300 bg-stone-50 px-1.5 font-sans text-xs text-stone-500 sm:pointer-fine:inline-flex dark:border-stone-700 dark:bg-stone-800 dark:text-stone-400"
        >
          /
        </kbd>
      )}
    </div>
  );
}
