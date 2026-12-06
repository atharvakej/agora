import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readDataset } from '@/lib/data/load';
import type { AgoraEventInput } from '@/lib/schema';
import { hnetAdapter } from '../../scripts/ingest/adapters/hnet';
import { isStopError, type FetchText } from '../../scripts/ingest/http';
import { renderReport, runIngest } from '../../scripts/ingest/pipeline';
import type { NormalizeResult, SourceAdapter } from '../../scripts/ingest/types';
import { createTempDataDir, makeEvent, type TempDataDir } from '../helpers/data-dir';

const TODAY = '2026-12-06';

function fakeAdapter(events: AgoraEventInput[], id = 'fake'): SourceAdapter<AgoraEventInput> {
  return {
    id,
    name: 'Fake Source',
    fetchRaw: async (ctx) => ({
      items: events
        .filter((e) => !ctx.isKnownSource(e.provenance.sourceUrl ?? ''))
        .slice(0, ctx.maxItems),
    }),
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

  const run = (
    adapters: SourceAdapter[],
    dryRun = false,
    fetchText: FetchText = async () => '',
    maxRequests?: number,
  ) =>
    runIngest({
      dataDir: data.dir,
      adapters,
      fetchText,
      today: TODAY,
      maxItems: 10,
      maxRequests,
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
    expect(body).not.toContain('### Source warnings');
  });

  it('keeps partial results and records a warning when a source stops early', async () => {
    const partial: SourceAdapter<AgoraEventInput> = {
      ...fakeAdapter([]),
      id: 'partial',
      fetchRaw: async () => ({
        items: [discovered(11)],
        stopped: 'GET x was rate limited (HTTP 429)',
      }),
    };
    const other = discovered(12, { title: 'Unrelated Colloquium on Rural Change' });
    const report = await run([partial, fakeAdapter([other])], true);
    expect(report.added.map((a) => a.event.id)).toEqual(['found-11-2027', 'found-12-2027']);
    expect(report.failures).toEqual([]);
    expect(report.warnings).toEqual([
      {
        source: 'partial',
        message: 'stopped early with partial results: GET x was rate limited (HTTP 429)',
      },
    ]);
    const body = renderReport(report);
    expect(body).toContain('### Source warnings');
    expect(body).toContain('- **partial**: stopped early with partial results');
  });

  it('gives each source its own request budget', async () => {
    const greedy = (id: string): SourceAdapter<AgoraEventInput> => ({
      ...fakeAdapter([]),
      id,
      fetchRaw: async (ctx) => {
        expect(ctx.maxRequests).toBe(3);
        let requests = 0;
        try {
          for (;;) {
            await ctx.fetchText(`https://${id}.example/${requests}`);
            requests++;
          }
        } catch (error) {
          if (!isStopError(error)) throw error;
          return { items: [], stopped: `${error.message} after ${requests}` };
        }
      },
    });
    const spending: FetchText = async (_url, options) => {
      options?.budget?.spend();
      return '';
    };
    const report = await run([greedy('one'), greedy('two')], true, spending, 3);
    expect(report.warnings.map((w) => w.message)).toEqual([
      'stopped early with partial results: request budget of 3 exhausted after 3',
      'stopped early with partial results: request budget of 3 exhausted after 3',
    ]);
  });

  it('records a source failure when a listing page has drifted markup', async () => {
    const report = await run([hnetAdapter], true, async () => '<html><body>Gone</body></html>');
    expect(report.failures).toEqual([
      { source: 'hnet', error: expect.stringMatching(/no \.views-row posts; the markup/) },
    ]);
    expect(report.added).toEqual([]);
  });
});
