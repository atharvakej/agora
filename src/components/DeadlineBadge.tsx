import type { EventTiming, Urgency } from '@/lib/time/deadline';
import { formatCountdown, urgencyOf } from '@/lib/time/deadline';
import { formatInstant, formatIsoDate } from '@/lib/time/format';
import { describeTimeZone } from '@/lib/time/zones';

const URGENCY_CLASSES: Record<Urgency, string> = {
  urgent: 'border-red-200 bg-red-50 text-red-800',
  soon: 'border-amber-200 bg-amber-50 text-amber-900',
  later: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  closed: 'border-stone-200 bg-stone-100 text-stone-600',
};

const KIND_LABEL = { abstract: 'Abstracts due', paper: 'Papers due' } as const;

interface Props {
  timing: EventTiming;
  now: number;
  mounted: boolean;
}

export default function DeadlineBadge({ timing, now, mounted }: Props) {
  const { nextDeadline, cfpStatus } = timing;

  if (cfpStatus === 'none') {
    return <span className="text-sm text-stone-500">No call for papers listed</span>;
  }

  if (!nextDeadline) {
    return (
      <span className={`rounded-md border px-2.5 py-1 text-sm ${URGENCY_CLASSES.closed}`}>
        Call for papers closed
      </span>
    );
  }

  const urgency = urgencyOf(nextDeadline.at, now);
  const tooltip = mounted
    ? `Closes ${formatInstant(nextDeadline.at)} in your time zone. Official deadline: end of ` +
      `${formatIsoDate(nextDeadline.date)}, ${describeTimeZone(nextDeadline.timeZone)}.`
    : undefined;

  return (
    <span
      className={`inline-flex flex-wrap items-baseline gap-x-2 rounded-md border px-2.5 py-1 text-sm ${URGENCY_CLASSES[urgency]}`}
      title={tooltip}
    >
      <span className="font-medium">
        {KIND_LABEL[nextDeadline.kind]} {formatIsoDate(nextDeadline.date)}
      </span>
      {mounted && <span>{formatCountdown(nextDeadline.at, now)}</span>}
    </span>
  );
}
