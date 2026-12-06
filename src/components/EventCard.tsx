import type { EventSummary } from '@/lib/data/summary';
import { formatLocation } from '@/lib/location';
import { eventPath } from '@/lib/paths';
import { EVENT_FORMAT_LABELS, EVENT_TYPE_LABELS } from '@/lib/schema/enums';
import type { EventTiming } from '@/lib/time/deadline';
import { formatDateRange } from '@/lib/time/format';
import DeadlineBadge from './DeadlineBadge';

export type TimedEvent = EventSummary & { timing: EventTiming };

interface Props {
  event: TimedEvent;
  subfieldNames: Record<string, string>;
  now: number;
  mounted: boolean;
}

export default function EventCard({ event, subfieldNames, now, mounted }: Props) {
  const subfields = event.subfields
    .map((id) => subfieldNames[`${event.discipline}/${id}`])
    .filter((name): name is string => Boolean(name));

  return (
    <article className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-stone-500 uppercase">
            {event.shortName ?? EVENT_TYPE_LABELS[event.eventType]} · {event.organizer}
          </p>
          <h3 className="mt-1 font-serif text-lg leading-snug font-semibold">
            <a href={eventPath(event.id)} className="hover:underline">
              {event.title}
            </a>
          </h3>
        </div>
        <DeadlineBadge timing={event.timing} now={now} mounted={mounted} />
      </div>

      <p className="mt-3 text-sm text-stone-700">
        {formatDateRange(event.dates.start, event.dates.end)} · {formatLocation(event.location)} ·{' '}
        {EVENT_FORMAT_LABELS[event.format]}
        {event.timing.phase === 'ongoing' && (
          <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-xs text-sky-900">
            Happening now
          </span>
        )}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-1.5">
          {subfields.map((name) => (
            <li key={name} className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
              {name}
            </li>
          ))}
          {!event.verified && (
            <li className="rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-900">
              Auto-discovered
            </li>
          )}
        </ul>
        <div className="flex gap-4 text-sm">
          {event.cfp?.url && (
            <a href={event.cfp.url} className="text-stone-700 hover:underline" rel="noopener">
              Call for papers
            </a>
          )}
          <a href={event.websiteUrl} className="text-stone-700 hover:underline" rel="noopener">
            Website
          </a>
        </div>
      </div>
    </article>
  );
}
