import { CalendarDays, Cast, MapPin, Users, Video, type LucideIcon } from 'lucide-react';
import { formatLocation } from '@/lib/location';
import type { EventFormat } from '@/lib/schema/enums';
import { EVENT_FORMAT_LABELS } from '@/lib/schema/enums';
import { formatDateRange } from '@/lib/time/format';
import { cx } from '@/lib/ui/styles';

const FORMAT_ICONS: Record<EventFormat, LucideIcon> = {
  'in-person': Users,
  hybrid: Cast,
  online: Video,
};

interface Props {
  dates: { start: string; end: string };
  location: { city?: string; country?: string };
  format: EventFormat;
  className?: string;
}

/** Dates, location, and format with icons. Renders statically in Astro pages and in islands. */
export default function EventMeta({ dates, location, format, className }: Props) {
  const items: { key: string; icon: LucideIcon; text: string; numeric?: boolean }[] = [
    {
      key: 'dates',
      icon: CalendarDays,
      text: formatDateRange(dates.start, dates.end),
      numeric: true,
    },
    { key: 'location', icon: MapPin, text: formatLocation(location) },
    { key: 'format', icon: FORMAT_ICONS[format], text: EVENT_FORMAT_LABELS[format] },
  ];
  return (
    <ul
      className={cx(
        'flex flex-wrap gap-x-4 gap-y-1.5 text-stone-700 dark:text-stone-300',
        className,
      )}
    >
      {items.map(({ key, icon: Icon, text, numeric }) => (
        <li key={key} className="flex min-w-0 items-center gap-1.5">
          <Icon
            aria-hidden="true"
            className="size-4 shrink-0 text-stone-500 dark:text-stone-400"
            strokeWidth={1.75}
          />
          <span className={numeric ? 'tabular-nums' : undefined}>{text}</span>
        </li>
      ))}
    </ul>
  );
}
