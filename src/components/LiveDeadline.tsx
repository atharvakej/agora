import { getEventTiming, type TimingInput } from '@/lib/time/deadline';
import DeadlineBadge from './DeadlineBadge';
import { useNow } from './useNow';

interface Props {
  event: TimingInput;
  builtAt: number;
}

/** Standalone island for pages that show a single event's next deadline. */
export default function LiveDeadline({ event, builtAt }: Props) {
  const { now, mounted } = useNow(builtAt);
  return <DeadlineBadge timing={getEventTiming(event, now)} now={now} mounted={mounted} />;
}
