import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { stringify } from 'yaml';
import type { AgoraEvent } from '@/lib/schema';

const KEY_ORDER: (keyof AgoraEvent)[] = [
  'id',
  'title',
  'shortName',
  'organizer',
  'discipline',
  'subfields',
  'eventType',
  'format',
  'location',
  'dates',
  'cfp',
  'websiteUrl',
  'summary',
  'tags',
  'provenance',
];

export function eventFilePath(dataDir: string, event: AgoraEvent): string {
  return path.join(
    dataDir,
    'events',
    event.discipline,
    event.dates.start.slice(0, 4),
    `${event.id}.yaml`,
  );
}

/** Serializes an event with keys in schema order and an optional comment header. */
export function serializeEvent(event: AgoraEvent, headerLines: string[] = []): string {
  const ordered = Object.fromEntries(
    KEY_ORDER.filter((key) => event[key] !== undefined).map((key) => [key, event[key]]),
  );
  const header = headerLines.map((line) => `# ${line}\n`).join('');
  return header + stringify(ordered, { lineWidth: 100 });
}

/** Writes a new event file, refusing to overwrite an existing one. Returns the absolute path. */
export async function writeEventFile(
  dataDir: string,
  event: AgoraEvent,
  headerLines: string[] = [],
): Promise<string> {
  const file = eventFilePath(dataDir, event);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, serializeEvent(event, headerLines), { flag: 'wx' });
  return file;
}
