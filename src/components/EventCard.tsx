import { ArrowRight, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import type { EventSummary } from '@/lib/data/summary';
import { eventPath } from '@/lib/paths';
import { EVENT_TYPE_LABELS } from '@/lib/schema/enums';
import type { EventTiming } from '@/lib/time/deadline';
import { badge, card, cx, focusRing, kicker } from '@/lib/ui/styles';
import DateTile from './DateTile';
import EventMeta from './EventMeta';

export type TimedEvent = EventSummary & { timing: EventTiming };

interface Props {
  event: TimedEvent;
  subfieldNames: Record<string, string>;
  now: number;
  mounted: boolean;
  /** Rendered in the card's reserved top-right slot (sized for a single icon button). */
  cornerAction?: ReactNode;
  /** Fades the card, for example after it was removed from the saved list. */
  dimmed?: boolean;
}

const actionLink = cx(
  'inline-flex items-center gap-1 rounded-sm font-medium text-stone-700 underline-offset-4 transition-colors duration-150 hover:text-clay-700 hover:underline dark:text-stone-300 dark:hover:text-clay-300',
  focusRing,
);

export default function EventCard({
  event,
  subfieldNames,
  now,
  mounted,
  cornerAction,
  dimmed = false,
}: Props) {
  const subfields = event.subfields
    .map((id) => subfieldNames[`${event.discipline}/${id}`])
    .filter((name): name is string => Boolean(name));
  const name = event.shortName ?? event.title;

  return (
    <article
      className={cx(
        card(),
        'flex flex-col overflow-hidden transition-opacity duration-150 sm:flex-row sm:gap-5 sm:p-5',
        dimmed && 'opacity-60',
      )}
    >
      <DateTile timing={event.timing} start={event.dates.start} now={now} mounted={mounted} />

      <div className="min-w-0 flex-1 p-4 pt-3 sm:p-0">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className={kicker}>
              {event.shortName ?? EVENT_TYPE_LABELS[event.eventType]} · {event.organizer}
            </p>
            <h3 className="mt-1 font-serif text-lg leading-snug font-semibold text-pretty sm:text-xl">
              <a
                href={eventPath(event.id)}
                className={cx(
                  'rounded-sm text-stone-900 underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:text-clay-700 hover:decoration-current dark:text-stone-50 dark:hover:text-clay-300',
                  focusRing,
                )}
              >
                {event.title}
              </a>
            </h3>
          </div>
          <div className="-mt-1 -mr-1 size-9 shrink-0">{cornerAction}</div>
        </div>

        <EventMeta
          className="mt-3 text-sm"
          dates={event.dates}
          location={event.location}
          format={event.format}
        />

        {(subfields.length > 0 || !event.verified) && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {subfields.map((subfield) => (
              <li key={subfield} className={badge('neutral')}>
                {subfield}
              </li>
            ))}
            {!event.verified && <li className={badge('notice')}>Auto-discovered</li>}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {event.cfp?.url && (
            <a href={event.cfp.url} className={actionLink} rel="noopener">
              Call for papers<span className="sr-only">, {name}</span>
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          )}
          <a href={event.websiteUrl} className={actionLink} rel="noopener">
            Website<span className="sr-only">, {name}</span>
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
          <a href={eventPath(event.id)} className={actionLink}>
            Details<span className="sr-only">, {name}</span>
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}
