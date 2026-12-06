import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DataValidationError, loadDataset, readDataset } from '@/lib/data/load';
import { createTempDataDir, makeEvent, type TempDataDir } from '../helpers/data-dir';

describe('repository data', () => {
  it('passes validation', async () => {
    const dataset = await loadDataset();
    expect(dataset.events.length).toBeGreaterThan(0);
    expect(dataset.disciplines.map((d) => d.id)).toContain('sociology');
  });
});

describe('readDataset', () => {
  let data: TempDataDir;

  beforeEach(async () => {
    data = await createTempDataDir();
  });

  afterEach(async () => {
    await data.cleanup();
  });

  const messages = async () => (await readDataset(data.dir)).issues.map((i) => i.message);

  it('accepts a valid event and applies defaults', async () => {
    await data.writeEvent('sociology/2027/test-conf-2027.yaml', makeEvent());
    const { dataset, issues } = await readDataset(data.dir);
    expect(issues).toEqual([]);
    expect(dataset.events[0]?.cfp?.timezone).toBe('AoE');
    expect(dataset.events[0]?.tags).toEqual([]);
  });

  it('requires the id to match the file name', async () => {
    await data.writeEvent('sociology/2027/other-name.yaml', makeEvent());
    expect(await messages()).toContainEqual(expect.stringContaining('must match file name'));
  });

  it('requires the event to live in its discipline folder', async () => {
    await data.writeEvent('history/2027/test-conf-2027.yaml', makeEvent());
    expect(await messages()).toContainEqual(expect.stringContaining('must match folder'));
  });

  it('rejects subfields missing from the taxonomy', async () => {
    await data.writeEvent(
      'sociology/2027/test-conf-2027.yaml',
      makeEvent({ subfields: ['astrology'] }),
    );
    expect(await messages()).toContainEqual(
      expect.stringContaining('unknown subfield "astrology"'),
    );
  });

  it('flags two events sharing a website URL in the same year', async () => {
    await data.writeEvent('sociology/2027/test-conf-2027.yaml', makeEvent());
    await data.writeEvent(
      'sociology/2027/test-conf-copy-2027.yaml',
      makeEvent({ id: 'test-conf-copy-2027', websiteUrl: 'http://www.example.org/conf-2027/' }),
    );
    expect(await messages()).toContainEqual(expect.stringContaining('already used'));
  });

  it('rejects unknown keys, non-http URLs, and invalid time zones', async () => {
    await data.writeEvent('sociology/2027/test-conf-2027.yaml', {
      ...makeEvent({ websiteUrl: 'javascript:alert(1)' }),
      cfp: { abstractDeadline: '2027-02-01', timezone: 'Mars/Olympus' },
      venue: 'typo field',
    });
    const [message] = await messages();
    expect(message).toContain('venue');
    expect(message).toContain('websiteUrl');
    expect(message).toContain('timezone');
  });

  it('rejects deadlines after the event ends', async () => {
    await data.writeEvent(
      'sociology/2027/test-conf-2027.yaml',
      makeEvent({ cfp: { abstractDeadline: '2027-07-01' } }),
    );
    expect(await messages()).toContainEqual(expect.stringContaining('on or before dates.end'));
  });

  it('reports invalid YAML instead of throwing', async () => {
    await data.writeEvent('sociology/2027/test-conf-2027.yaml', 'id: [unclosed');
    expect(await messages()).toContainEqual(expect.stringContaining('invalid YAML'));
  });

  it('loadDataset throws a DataValidationError listing every issue', async () => {
    await data.writeEvent('sociology/2027/bad-one.yaml', makeEvent());
    await data.writeEvent(
      'sociology/2027/bad-two.yaml',
      makeEvent({ id: 'bad-two', subfields: ['x'] }),
    );
    const error = await loadDataset(data.dir).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataValidationError);
    expect((error as DataValidationError).issues.length).toBeGreaterThanOrEqual(2);
  });
});
