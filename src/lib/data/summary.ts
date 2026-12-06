import type { AgoraEvent, Discipline } from '@/lib/schema';

/** The client-side shape of an event: everything the explorer needs, nothing it does not. */
export type EventSummary = Omit<AgoraEvent, 'summary' | 'provenance'> & { verified: boolean };

export function toEventSummary(event: AgoraEvent): EventSummary {
  const { summary: _summary, provenance, ...rest } = event;
  return { ...rest, verified: provenance.status === 'verified' };
}

/** Subfield display names keyed by `${disciplineId}/${subfieldId}`. */
export function subfieldNameMap(disciplines: Discipline[]): Record<string, string> {
  return Object.fromEntries(
    disciplines.flatMap((d) => d.subfields.map((s) => [`${d.id}/${s.id}`, s.name] as const)),
  );
}
