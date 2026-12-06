import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stringify } from 'yaml';
import type { AgoraEventInput } from '@/lib/schema';

export const DISCIPLINES_YAML = stringify({
  disciplines: [
    {
      id: 'sociology',
      name: 'Sociology',
      subfields: [
        { id: 'general', name: 'General Sociology' },
        { id: 'urban', name: 'Urban & Community Sociology' },
      ],
    },
  ],
});

export function makeEvent(overrides: Partial<AgoraEventInput> = {}): AgoraEventInput {
  return {
    id: 'test-conf-2027',
    title: 'Test Sociology Conference',
    organizer: 'Test Association',
    discipline: 'sociology',
    subfields: ['general'],
    eventType: 'conference',
    format: 'in-person',
    location: { city: 'Lisbon', country: 'Portugal', region: 'europe' },
    dates: { start: '2027-06-01', end: '2027-06-03' },
    cfp: { abstractDeadline: '2027-02-01' },
    websiteUrl: 'https://example.org/conf-2027',
    provenance: { status: 'verified', source: 'manual', lastVerifiedAt: '2026-12-06' },
    ...overrides,
  };
}

export interface TempDataDir {
  dir: string;
  writeEvent(relativePath: string, event: unknown): Promise<void>;
  cleanup(): Promise<void>;
}

export async function createTempDataDir(disciplinesYaml = DISCIPLINES_YAML): Promise<TempDataDir> {
  const dir = await mkdtemp(path.join(tmpdir(), 'agora-data-'));
  await mkdir(path.join(dir, 'events'), { recursive: true });
  await writeFile(path.join(dir, 'disciplines.yaml'), disciplinesYaml);
  return {
    dir,
    async writeEvent(relativePath, event) {
      const file = path.join(dir, 'events', relativePath);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, typeof event === 'string' ? event : stringify(event));
    },
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}
