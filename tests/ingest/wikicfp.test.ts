import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canonicalEventUrl,
  feedUrl,
  normalizeWikiCfp,
  parseEventPage,
  parseRss,
  parseRssDescription,
  parseWhere,
  wikicfpAdapter,
  type WikiCfpRaw,
} from '../../scripts/ingest/adapters/wikicfp';
import { RateLimitedError } from '../../scripts/ingest/http';
import type { IngestContext } from '../../scripts/ingest/types';
import { EventSchema } from '@/lib/schema';

const fixture = (name: string) =>
  readFileSync(path.join(import.meta.dirname, '../fixtures/wikicfp', name), 'utf8');

const items = parseRss(fixture('rss-sociology.xml'));
const TODAY = '2026-12-06';

function raw(eventId: string): WikiCfpRaw {
  const item = items.find((i) => i.link.includes(`eventid=${eventId}`));
  if (!item) throw new Error(`fixture feed has no item ${eventId}`);
  return {
    category: 'sociology',
    discipline: 'sociology',
    item,
    html: fixture(`event-${eventId}.html`),
  };
}

describe('parseRss', () => {
  it('reads every item with decoded fields', () => {
    expect(items).toHaveLength(20);
    expect(items[0]?.title).toMatch(/^Bridging Minds and Societies 2027 : /);
    expect(items[0]?.link).toContain('&copyownerid=');
  });

  it('extracts location and dates from descriptions', () => {
    expect(
      parseRssDescription(
        'Full name [Albena Resort &amp; Spa, Bulgaria] [Aug 25, 2027 - Aug 30, 2027]',
      ),
    ).toEqual({
      where: 'Albena Resort &amp; Spa, Bulgaria',
      when: 'Aug 25, 2027 - Aug 30, 2027',
    });
    expect(parseRssDescription('no brackets')).toEqual({});
  });

  it('canonicalizes listing URLs to the event id', () => {
    expect(
      canonicalEventUrl(
        'http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=203720&copyownerid=20833',
      ),
    ).toBe('http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=203720');
  });
});

describe('parseEventPage', () => {
  it('reads dates, location, link, and categories', () => {
    expect(parseEventPage(fixture('event-203720.html'))).toEqual({
      when: 'Aug 25, 2027 - Aug 30, 2027',
      where: 'Albena Resort & Spa, Bulgaria',
      submissionDeadline: '2027-08-03',
      officialUrl: 'https://www.sgemsocial.org/',
      categories: ['social sciences', 'economics', 'education', 'sociology'],
    });
  });

  it('reads notification dates and ignores final-version dates', () => {
    const page = parseEventPage(fixture('event-204084.html'));
    expect(page.where).toBe('Fully Online');
    expect(page.submissionDeadline).toBe('2026-12-20');
    expect(page.notification).toBe('2026-12-23');
  });

  it('treats a TBD deadline as missing', () => {
    expect(parseEventPage(fixture('event-204623.html')).submissionDeadline).toBeUndefined();
  });
});

describe('parseWhere', () => {
  it('splits city and country and maps the region', () => {
    expect(parseWhere('Albena Resort & Spa, Bulgaria').location).toEqual({
      city: 'Albena Resort & Spa',
      country: 'Bulgaria',
      region: 'europe',
    });
  });

  it('handles online, hybrid, country-only, and missing locations', () => {
    expect(parseWhere('Fully Online')).toMatchObject({
      format: 'online',
      location: { region: 'global' },
    });
    expect(parseWhere('Lisbon, Portugal (Hybrid)')).toMatchObject({
      format: 'hybrid',
      location: { city: 'Lisbon', country: 'Portugal', region: 'europe' },
    });
    expect(parseWhere('Japan').location).toEqual({ country: 'Japan', region: 'asia' });
    expect(parseWhere('N/A').notes[0]).toMatch(/not listed/);
  });

  it('maps known city-only locations ignoring case and accents', () => {
    const istanbul = parseWhere('İstanbul');
    expect(istanbul.location).toEqual({
      city: 'İstanbul',
      country: 'Turkey',
      region: 'middle-east',
    });
    expect(istanbul.notes).toEqual([]);

    const london = parseWhere('london');
    expect(london.location).toEqual({
      city: 'london',
      country: 'United Kingdom',
      region: 'europe',
    });
    expect(london.notes).toEqual([]);
  });

  it('flags locations it cannot map', () => {
    const result = parseWhere('Sanya');
    expect(result.location).toEqual({ city: 'Sanya', region: 'global' });
    expect(result.notes[0]).toMatch(/Could not map/);
  });
});

describe('normalizeWikiCfp', () => {
  it('builds a schema-valid auto-discovered event', () => {
    const result = normalizeWikiCfp(raw('203720'), TODAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const event = EventSchema.parse(result.candidate.event);
    expect(event).toMatchObject({
      id: 'iscss-2027',
      shortName: 'ISCSS 2027',
      organizer: 'sgemsocial.org',
      format: 'in-person',
      location: { country: 'Bulgaria', region: 'europe' },
      dates: { start: '2027-08-25', end: '2027-08-30' },
      cfp: { paperDeadline: '2027-08-03', timezone: 'AoE' },
      websiteUrl: 'https://www.sgemsocial.org/',
      tags: ['social-sciences', 'economics', 'education'],
      provenance: {
        status: 'auto-discovered',
        source: 'wikicfp',
        sourceUrl: 'http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=203720',
      },
    });
    expect(result.candidate.notes.join(' ')).toMatch(/placeholder/);
  });

  it('imports online events with a notification date', () => {
    const result = normalizeWikiCfp(raw('204084'), TODAY);
    expect(result.ok && EventSchema.parse(result.candidate.event)).toMatchObject({
      format: 'online',
      location: { region: 'global' },
      cfp: { paperDeadline: '2026-12-20', notification: '2026-12-23' },
    });
  });

  it('imports events without a listed deadline and says so', () => {
    const result = normalizeWikiCfp(raw('204623'), TODAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.candidate.event.cfp).toBeUndefined();
    expect(result.candidate.notes).toContain('No submission deadline listed on WikiCFP.');
  });

  it('stops at a rate limit and returns what it already fetched', async () => {
    const requested: string[] = [];
    const ctx: IngestContext = {
      today: TODAY,
      maxItems: 25,
      maxRequests: 40,
      fetchText: async (url) => {
        requested.push(url);
        if (url === feedUrl('sociology')) return fixture('rss-sociology.xml');
        if (requested.length === 2) return fixture('event-203720.html');
        throw new RateLimitedError(url);
      },
      isKnownSource: () => false,
      log: () => {},
    };
    const result = await wikicfpAdapter.fetchRaw(ctx);
    expect(result.items).toHaveLength(1);
    expect(result.stopped).toMatch(/rate limited \(HTTP 429\)/);
    expect(requested).toHaveLength(3);
  });

  it('skips closed calls and finished events', () => {
    expect(normalizeWikiCfp(raw('204084'), '2026-12-21')).toMatchObject({
      ok: false,
      reason: 'call for papers already closed',
    });
    expect(normalizeWikiCfp(raw('204084'), '2027-01-01')).toMatchObject({
      ok: false,
      reason: 'event has already ended',
    });
  });
});
