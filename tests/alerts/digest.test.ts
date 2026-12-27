import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDigest, buildSubject, renderDigest } from '@/lib/alerts';
import { EventSchema, type AgoraEvent, type AgoraEventInput } from '@/lib/schema';
import { SITE } from '@/lib/site';
import { makeEvent } from '../helpers/data-dir';

function parseEvent(overrides: Partial<AgoraEventInput>): AgoraEvent {
  return EventSchema.parse(makeEvent(overrides));
}

// Monday, Dec 14, 2026 08:00 UTC -> soonEnd = Dec 20, laterStart = Dec 21, laterEnd = Jan 13
const NOW = Date.parse('2026-12-14T08:00:00Z');

describe('SITE URL config', () => {
  it('matches site and base in astro.config.mjs', () => {
    const configText = readFileSync(path.resolve(process.cwd(), 'astro.config.mjs'), 'utf8');
    const siteMatch = /site:\s*['"]([^'"]+)['"]/.exec(configText)?.[1];
    const baseMatch = /base:\s*['"]([^'"]+)['"]/.exec(configText)?.[1];
    expect(SITE.origin).toBe(siteMatch);
    expect(SITE.base).toBe(baseMatch);
  });
});

describe('buildDigest selection and window edges', () => {
  it('splits soon (today..+6), later (+7..+30), and more (+31+)', () => {
    const events = [
      parseEvent({
        id: 'closed-earlier-today',
        title: 'Closed Earlier Today',
        dates: { start: '2027-03-01', end: '2027-03-02' },
        cfp: { paperDeadline: '2026-12-14', timezone: 'Pacific/Auckland' }, // UTC+13 -> closed Dec 14 10:59 UTC? Wait check below
      }),
      parseEvent({
        id: 'due-today-utc',
        title: 'Due Today',
        dates: { start: '2027-03-01', end: '2027-03-02' },
        cfp: { paperDeadline: '2026-12-14', timezone: 'UTC' },
      }),
      parseEvent({
        id: 'due-day-6',
        title: 'Due Day Six',
        dates: { start: '2027-03-01', end: '2027-03-02' },
        cfp: { paperDeadline: '2026-12-20', timezone: 'UTC' },
      }),
      parseEvent({
        id: 'due-day-7',
        title: 'Due Day Seven',
        dates: { start: '2027-03-01', end: '2027-03-02' },
        cfp: { paperDeadline: '2026-12-21', timezone: 'UTC' },
      }),
      parseEvent({
        id: 'due-day-30',
        title: 'Due Day Thirty',
        dates: { start: '2027-03-01', end: '2027-03-02' },
        cfp: { paperDeadline: '2027-01-13', timezone: 'UTC' },
      }),
      parseEvent({
        id: 'due-day-31',
        title: 'Due Day Thirty One',
        dates: { start: '2027-03-01', end: '2027-03-02' },
        cfp: { paperDeadline: '2027-01-14', timezone: 'UTC' },
      }),
    ];

    // Check at 12:00 UTC so Pacific/Auckland (Dec 14 23:59:59 UTC+13 = Dec 14 10:59:59 UTC) has closed earlier today.
    const noonNow = Date.parse('2026-12-14T12:00:00Z');
    const digest = buildDigest(events, noonNow);
    expect(digest).toBeDefined();
    expect(digest?.soon.map((e) => e.id)).toEqual(['due-today-utc', 'due-day-6']);
    expect(digest?.later.map((e) => e.id)).toEqual(['due-day-7', 'due-day-30']);
    expect(digest?.moreCount).toBe(1);
  });

  it('handles AoE, Europe/Istanbul, and America/New_York DST time zones accurately', () => {
    const events = [
      parseEvent({
        id: 'aoe-event',
        title: 'AoE Deadline Event',
        dates: { start: '2027-04-01', end: '2027-04-02' },
        cfp: { abstractDeadline: '2026-12-20', timezone: 'AoE' },
      }),
      parseEvent({
        id: 'istanbul-event',
        title: 'Istanbul Event',
        dates: { start: '2027-04-01', end: '2027-04-02' },
        cfp: { paperDeadline: '2026-12-20', timezone: 'Europe/Istanbul' },
      }),
      parseEvent({
        id: 'ny-event',
        title: 'New York Event',
        dates: { start: '2027-04-01', end: '2027-04-02' },
        cfp: { paperDeadline: '2026-12-20', timezone: 'America/New_York' },
      }),
    ];

    // Dec 21 06:00 UTC:
    // - Europe/Istanbul (UTC+3) closed Dec 20 20:59:59 UTC -> closed
    // - America/New_York (EST, UTC-5) closed Dec 21 04:59:59 UTC -> closed
    // - AoE (UTC-12) closes Dec 21 11:59:59 UTC -> still open, and in "soon" by date
    const morningDec21 = Date.parse('2026-12-21T06:00:00Z');
    const digest = buildDigest(events, morningDec21);
    expect(digest?.soon.map((e) => e.id)).toEqual(['aoe-event']);
    expect(digest?.soon[0]?.deadlines[0]?.zone).toBe('Anywhere on Earth (UTC-12)');

    // Also verify all three are open earlier and ordered chronologically by instant
    const earlier = buildDigest(events, NOW);
    expect(earlier?.soon.map((e) => e.id)).toEqual(['istanbul-event', 'ny-event', 'aoe-event']);
    expect(earlier?.soon[0]?.deadlines[0]?.zone).toBe('Europe/Istanbul');
    expect(earlier?.soon[1]?.deadlines[0]?.zone).toBe('America/New York');
  });

  it('lists a call with two open deadlines once under the earlier deadline', () => {
    const event = parseEvent({
      id: 'two-deadlines',
      shortName: 'TWO 2027',
      title: 'Two Deadline Conference',
      dates: { start: '2027-04-01', end: '2027-04-02' },
      cfp: {
        abstractDeadline: '2026-12-18',
        paperDeadline: '2027-01-10',
        timezone: 'AoE',
      },
    });
    const digest = buildDigest([event], NOW);
    expect(digest?.soon).toHaveLength(1);
    expect(digest?.later).toHaveLength(0);
    expect(digest?.soon[0]?.deadlines).toHaveLength(2);
    expect(digest?.soon[0]?.deadlines[0]).toMatchObject({
      kind: 'abstract',
      isPrimary: true,
      date: '2026-12-18',
    });
    expect(digest?.soon[0]?.deadlines[1]).toMatchObject({
      kind: 'paper',
      isPrimary: false,
      date: '2027-01-10',
    });
  });

  it('returns undefined when nothing is due within 30 days', () => {
    const event = parseEvent({
      id: 'far-future',
      dates: { start: '2028-06-01', end: '2028-06-02' },
      cfp: { paperDeadline: '2028-01-01', timezone: 'AoE' },
    });
    expect(buildDigest([event], NOW)).toBeUndefined();
  });
});

describe('renderDigest formatting, escaping, and links', () => {
  it('builds both subject shapes accurately', () => {
    const soonEvent = parseEvent({
      id: 'soon-1',
      dates: { start: '2027-03-01', end: '2027-03-02' },
      cfp: { paperDeadline: '2026-12-18', timezone: 'UTC' },
    });
    const laterEvent = parseEvent({
      id: 'later-1',
      dates: { start: '2027-03-01', end: '2027-03-02' },
      cfp: { paperDeadline: '2027-01-05', timezone: 'UTC' },
    });

    const both = buildDigest([soonEvent, laterEvent], NOW)!;
    expect(buildSubject(both)).toBe('Agora: 1 call close by Dec 20, 1 more by Jan 13');

    const laterOnly = buildDigest([laterEvent], NOW)!;
    expect(buildSubject(laterOnly)).toBe('Agora: 1 call close by Jan 13');

    const soonOnly = buildDigest([soonEvent], NOW)!;
    expect(buildSubject(soonOnly)).toBe('Agora: 1 call close by Dec 20');
  });

  it('deduplicates links in order, escapes HTML, uses /agora/ base path, and marks unverified events', () => {
    const event = parseEvent({
      id: 'madras-test-2027',
      title: 'AI & "Society" <2027> \'Forum\'',
      organizer: 'Dept. of Sociology & Politics',
      dates: { start: '2027-02-18', end: '2027-02-19' },
      cfp: {
        abstractDeadline: '2026-12-20',
        url: 'https://example.org/cfp.pdf',
        timezone: 'AoE',
      },
      websiteUrl: 'https://www.example.org/cfp.pdf/',
      provenance: {
        status: 'auto-discovered',
        source: 'wikicfp',
        sourceUrl: 'http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=12345',
        lastVerifiedAt: '2026-12-10',
      },
    });

    const digest = buildDigest([event], NOW)!;
    expect(digest.soon[0]?.links.map((l) => l.label)).toEqual([
      'Agora page',
      'Call for papers',
      'WikiCFP listing',
    ]);
    expect(digest.soon[0]?.agoraUrl).toBe(
      'https://atharvakej.github.io/agora/events/madras-test-2027/',
    );
    expect(digest.soon[0]?.unverified).toBe(true);

    const rendered = renderDigest(digest, 'alerts@googlegroups.com');
    expect(rendered.html).toContain('AI &amp; &quot;Society&quot; &lt;2027&gt; &#39;Forum&#39;');
    expect(rendered.html).toContain('[Unverified]');
    expect(rendered.html).toContain('https://atharvakej.github.io/agora/subscribe/');
    expect(rendered.html).toContain('mailto:alerts+unsubscribe@googlegroups.com');
    expect(rendered.text).toContain('[Unverified] AI & "Society" <2027> \'Forum\'');
    expect(rendered.text).toContain('mailto:alerts+unsubscribe@googlegroups.com');
    expect(rendered.html).not.toContain('<2027>');
  });
});
