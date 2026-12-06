import { useEffect, useState } from 'react';

interface Clock {
  now: number;
  /** False during server rendering and hydration; true once running in the browser. */
  mounted: boolean;
}

/**
 * Starts at `initial` (the build time) so server and client render identical markup, then
 * switches to the real clock after mount and ticks every `intervalMs`.
 */
export function useNow(initial: number, intervalMs = 60_000): Clock {
  const [clock, setClock] = useState<Clock>({ now: initial, mounted: false });

  useEffect(() => {
    const tick = () => setClock({ now: Date.now(), mounted: true });
    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return clock;
}
