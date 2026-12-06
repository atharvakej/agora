import ICAL from 'ical.js';
import { describe, expect, it } from 'vitest';
import { loadDataset } from '@/lib/data/load';
import { toEventSummary } from '@/lib/data/summary';
import { MAX_SHARED_IDS, searchParamsToState } from '@/lib/filter/query';
import { buildSavedCalendar, MAX_SHARE_URL_LENGTH, shareListUrl } from '@/lib/watchlist/export';
import { contentLines, makeSource, NOW, parseCalendar, SITE_URL } from '../ics/helpers';

const FEED_PROPERTIES = [
  'NAME',
  'X-WR-CALNAME',
  'X-WR-CALDESC',
  'REFRESH-INTERVAL',
  'X-PUBLISHED-TTL',
];

describe('buildSavedCalendar', () => {
  const saved = [
    makeSource(),
    makeSource({
      id: 'past-conf-2025',
      shortName: 'PC 2025',
      cfp: undefined,
      dates: { start: '2025-05-01', end: '2025-05-02' },
    }),
  ];
  const ics = buildSavedCalendar(saved, { siteUrl: SITE_URL, now: NOW });

  it('is a valid one-off calendar without feed headers', () => {
    const calendar = parseCalendar(ics);
    expect(calendar.getFirstPropertyValue('version')).toBe('2.0');
    expect(calendar.getFirstPropertyValue('method')).toBe('PUBLISH');
    const names = contentLines(ics).map((line) => line.split(/[:;]/)[0]);
    for (const property of FEED_PROPERTIES) expect(names).not.toContain(property);
    expect(calendar.getFirstPropertyValue('description')).toBeNull();
  });

  it('includes every entry of every saved event, past ones too', () => {
    const vevents = parseCalendar(ics).getAllSubcomponents('vevent');
    const uids = vevents.map((component) => component.getFirstPropertyValue('uid'));
    expect(uids).toEqual([
      'test-conf-2027.event@atharvakej.github.io',
      'test-conf-2027.abstract@atharvakej.github.io',
      'test-conf-2027.paper@atharvakej.github.io',
      'test-conf-2027.notification@atharvakej.github.io',
      'past-conf-2025.event@atharvakej.github.io',
    ]);
    const component = vevents[4];
    if (!component) throw new Error('missing past event');
    const past = new ICAL.Event(component);
    expect(past.summary).toBe('PC 2025');
    expect(past.startDate.toString()).toBe('2025-05-01');
  });

  it('accepts the explorer event summaries as they are', async () => {
    const { events } = await loadDataset();
    const summaries = events.slice(0, 3).map(toEventSummary);
    const calendar = parseCalendar(buildSavedCalendar(summaries, { siteUrl: SITE_URL, now: NOW }));
    const vevents = calendar.getAllSubcomponents('vevent');
    const eventIds = new Set(
      vevents.map((component) => String(component.getFirstPropertyValue('uid')).split('.')[0]),
    );
    expect([...eventIds]).toEqual(summaries.map((summary) => summary.id));
  });

  it('is an empty but valid calendar for an empty list', () => {
    const calendar = parseCalendar(buildSavedCalendar([], { siteUrl: SITE_URL, now: NOW }));
    expect(calendar.getAllSubcomponents('vevent')).toEqual([]);
  });
});

describe('shareListUrl', () => {
  const page = 'https://atharvakej.github.io/agora/';

  it('lists the ids with plain commas and round-trips through the URL state', () => {
    const url = shareListUrl(page, ['asa-2027', 'bsa-2027']);
    expect(url).toBe('https://atharvakej.github.io/agora/?ids=asa-2027,bsa-2027');
    expect(searchParamsToState(new URL(url ?? '').searchParams).ids).toEqual([
      'asa-2027',
      'bsa-2027',
    ]);
  });

  it('refuses empty lists, lists over the ids cap, and links that are too long', () => {
    expect(shareListUrl(page, [])).toBeNull();
    const many = Array.from({ length: MAX_SHARED_IDS + 1 }, (_, i) => `e-${i}`);
    expect(shareListUrl(page, many)).toBeNull();
    expect(shareListUrl(page, many.slice(0, MAX_SHARED_IDS))).not.toBeNull();
    const long = Array.from({ length: 60 }, (_, i) => `a-very-long-conference-identifier-${i}`);
    expect(`${page}?ids=${long.join(',')}`.length).toBeGreaterThan(MAX_SHARE_URL_LENGTH);
    expect(shareListUrl(page, long)).toBeNull();
  });
});
