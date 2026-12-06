import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readDataset } from '@/lib/data/load';
import type { AgoraEventInput } from '@/lib/schema';
import { renderReport, runIngest } from '../../scripts/ingest/pipeline';
import type { NormalizeResult, SourceAdapter } from '../../scripts/ingest/types';
import { createTempDataDir, makeEvent, type TempDataDir } from '../helpers/data-dir';

const TODAY = '2026-12-06';

function fakeAdapter(events: AgoraEventInput[], id = 'fake'): SourceAdapter<AgoraEventInput> {
  return {
    id,
    name: 'Fake Source',
    fetchRaw: async (ctx) =>
      events.filter((e) => !ctx.isKnownSource(e.provenance.sourceUrl ?? '')).slice(0, ctx.maxItems),
    normalize: (event): NormalizeResult => ({
      ok: true,
      candidate: { event, sourceUrl: event.provenance.sourceUrl ?? '', notes: ['check me'] },
    }),
  };
}

const discovered = (n: number, overrides: Partial<AgoraEventInput> = {}): AgoraEventInput =>
  makeEvent({
    id: `found-${n}-2027`,
    title: `Discovered Gathering Number ${n}`,
    websiteUrl: `https://found-${n}.example.org/`,
    provenance: {
      status: 'auto-discovered',
      source: 'fake',
      sourceUrl: `https://source.example.org/listing/${n}`,
      lastVerifiedAt: TODAY,
    },
    ...overrides,
  });

describe('runIngest', () => {
  let data: TempDataDir;

  beforeEach(async () => {
    data = await createTempDataDir();
    await data.writeEvent('sociology/2027/test-conf-2027.yaml', makeEvent());
  });

  afterEach(async () => {
    await data.cleanup();
  });

  const run = (adapters: SourceAdapter[], dryRun = false) =>
    runIngest({
      dataDir: data.dir,
      adapters,
      fetchText: async () => '',
      today: TODAY,
      maxItems: 10,
      dryRun,
    });

  it('writes new events that keep the dataset valid', async () => {
    const report = await run([fakeAdapter([discovered(1)])]);
    expect(report.added.map((a) => a.file)).toEqual([
      path.join('events', 'sociology', '2027', 'found-1-2027.yaml'),
    ]);

    const { dataset, issues } = await readDataset(data.dir);
    expect(issues).toEqual([]);
    expect(dataset.events.map((e) => e.id)).toContain('found-1-2027');

    const written = await readFile(path.join(data.dir, report.added[0]!.file), 'utf8');
    expect(written).toMatch(/^# Auto-discovered from Fake Source/);
  });

  it('skips duplicates of existing events and within the same run', async () => {
    const copyOfExisting = discovered(2, { websiteUrl: 'https://example.org/conf-2027' });
    const report = await run([fakeAdapter([copyOfExisting, discovered(3), discovered(3)])]);
    expect(report.added.map((a) => a.event.id)).toEqual(['found-3-2027']);
    expect(report.skipped.map((s) => s.reason)).toEqual([
      expect.stringMatching(/same website and year as test-conf-2027/),
      expect.stringMatching(/duplicate/),
    ]);
  });

  it('gives colliding ids a numeric suffix', async () => {
    const report = await run([fakeAdapter([discovered(4, { id: 'test-conf-2027' })])]);
    expect(report.added[0]?.event.id).toBe('test-conf-2027-2');
    expect((await readDataset(data.dir)).issues).toEqual([]);
  });

  it('rejects candidates that fail validation', async () => {
    const report = await run([fakeAdapter([discovered(5, { websiteUrl: 'ftp://nope' })])]);
    expect(report.added).toEqual([]);
    expect(report.skipped[0]?.reason).toMatch(/failed validation/);
  });

  it('honors the ignore list', async () => {
    await mkdir(path.join(data.dir, 'ingest'), { recursive: true });
    await writeFile(
      path.join(data.dir, 'ingest', 'ignore.yaml'),
      'ignore:\n  - url: https://source.example.org/listing/6\n    reason: test\n',
    );
    const report = await run([fakeAdapter([discovered(6), discovered(7)])]);
    expect(report.added.map((a) => a.event.id)).toEqual(['found-7-2027']);
  });

  it('isolates a failing source from the others', async () => {
    const broken: SourceAdapter = {
      id: 'broken',
      name: 'Broken',
      fetchRaw: async () => {
        throw new Error('feed is down');
      },
      normalize: () => ({ ok: false, sourceUrl: '', reason: 'unused' }),
    };
    const report = await run([broken, fakeAdapter([discovered(8)])]);
    expect(report.failures).toEqual([{ source: 'broken', error: 'feed is down' }]);
    expect(report.added).toHaveLength(1);
  });

  it('writes nothing in dry-run mode', async () => {
    const report = await run([fakeAdapter([discovered(9)])], true);
    expect(report.added).toHaveLength(1);
    expect((await readDataset(data.dir)).dataset.events).toHaveLength(1);
  });

  it('renders a pull request body with the checklist, table, and notes', async () => {
    const report = await run([fakeAdapter([discovered(10)])], true);
    const body = renderReport(report);
    expect(body).toContain('### Review checklist');
    expect(body).toContain('`found-10-2027`');
    expect(body).toContain('| Feb 1, 2027 |');
    expect(body).toContain('check me');
  });
});
