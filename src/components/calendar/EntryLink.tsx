import { useId } from 'react';
import type { CalendarEntry } from '@/lib/calendar/entries';
import { closingTime, entryKindLabel, entryLabel, entryName } from '@/lib/calendar/labels';
import { eventPath } from '@/lib/paths';
import { cx, focusRing } from '@/lib/ui/styles';
import { entryDot, entryText } from './tones';

interface Props {
  entry: CalendarEntry;
  className?: string;
}

/** A calendar entry as a row with its kind and, for deadlines, the local closing time. */
export default function EntryLink({ entry, className }: Props) {
  const timeId = useId();
  const deadline = entry.type === 'deadline' ? entry : null;
  return (
    <a
      href={eventPath(entry.event.id)}
      aria-label={entryLabel(entry)}
      aria-describedby={deadline ? timeId : undefined}
      className={cx(
        'group flex items-start gap-2.5 transition-colors duration-150',
        focusRing,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx('mt-[0.4375rem] size-2 shrink-0 rounded-full', entryDot(entry))}
      />
      <span className="min-w-0 flex-1">
        <span
          className={cx(
            'block font-medium text-pretty transition-colors duration-150 group-hover:text-clay-700 dark:group-hover:text-clay-300',
            deadline?.closed
              ? 'text-stone-600 dark:text-stone-400'
              : 'text-stone-900 dark:text-stone-50',
          )}
        >
          {entryName(entry)}
        </span>
        <span className={cx('block', entryText(entry))}>{entryKindLabel(entry)}</span>
        {deadline && (
          <span id={timeId} className="block text-stone-600 tabular-nums dark:text-stone-400">
            {closingTime(deadline)}
          </span>
        )}
      </span>
    </a>
  );
}
