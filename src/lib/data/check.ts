import type { AgoraEvent, Discipline } from '@/lib/schema';
import { normalizeUrl } from '@/lib/url';

export interface DataIssue {
  file: string;
  message: string;
}

export interface LocatedEvent {
  file: string;
  event: AgoraEvent;
}

/** Cross-file rules that a single-entry schema cannot express. */
export function checkDataset(events: LocatedEvent[], disciplines: Discipline[]): DataIssue[] {
  const issues: DataIssue[] = [];
  const disciplineById = new Map(disciplines.map((d) => [d.id, d]));
  const fileById = new Map<string, string>();
  const fileByUrlYear = new Map<string, string>();

  for (const { file, event } of events) {
    const seenIdIn = fileById.get(event.id);
    if (seenIdIn) {
      issues.push({ file, message: `duplicate id "${event.id}" (also in ${seenIdIn})` });
    } else {
      fileById.set(event.id, file);
    }

    const urlYearKey = `${normalizeUrl(event.websiteUrl)}@${event.dates.start.slice(0, 4)}`;
    const seenUrlIn = fileByUrlYear.get(urlYearKey);
    if (seenUrlIn) {
      issues.push({
        file,
        message: `websiteUrl ${event.websiteUrl} is already used by an event in the same year (${seenUrlIn})`,
      });
    } else {
      fileByUrlYear.set(urlYearKey, file);
    }

    const discipline = disciplineById.get(event.discipline);
    if (!discipline) {
      issues.push({ file, message: `unknown discipline "${event.discipline}"` });
      continue;
    }
    const subfieldIds = new Set(discipline.subfields.map((s) => s.id));
    for (const subfield of event.subfields) {
      if (!subfieldIds.has(subfield)) {
        issues.push({
          file,
          message: `unknown subfield "${subfield}" for discipline "${discipline.id}"`,
        });
      }
    }
  }

  return issues;
}
