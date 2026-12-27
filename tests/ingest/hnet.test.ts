import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EventSchema } from '@/lib/schema';
import {
  findBodyDeadlines,
  findBodyEventDates,
  hnetAdapter,
  inferHNetFormat,
  isCandidatePost,
  listingUrl,
  MAX_PAGES,
  nodeIdFromUrl,
  nonConferenceCall,
  normalizeHNet,
  parseListing,
  parsePostPage,
  readLocation,
  readRelatedDates,
  type HNetPost,
  type HNetRaw,
} from '../../scripts/ingest/adapters/hnet';
import { BudgetExceededError, RateLimitedError } from '../../scripts/ingest/http';
import type { IngestContext } from '../../scripts/ingest/types';

const fixture = (name: string) =>
  readFileSync(path.join(import.meta.dirname, '../fixtures/hnet', name), 'utf8');

const TODAY = '2026-12-06';
const posts = parseListing(fixture('listing-page-0.html'));
const FETCHED = ['30000101', '30000103', '30000106', '30000107', '30000108', '30000109'];

function post(nodeId: string): HNetPost {
  const found = posts.find((p) => p.nodeId === nodeId);
  if (!found) throw new Error(`fixture listing has no post ${nodeId}`);
  return found;
}

const raw = (nodeId: string, html = fixture(`post-${nodeId}.html`)): HNetRaw => ({
  post: post(nodeId),
  html,
});

function imported(result: ReturnType<typeof normalizeHNet>) {
  if (!result.ok) throw new Error(`skipped: ${result.reason}`);
  return { event: EventSchema.parse(result.candidate.event), notes: result.candidate.notes };
}

describe('parseListing', () => {
  it('reads node ids, stable source URLs, and posted dates', () => {
    expect(posts).toHaveLength(12);
    expect(post('30000101')).toMatchObject({
      title: 'Call for Papers: Urban Futures and Social Inequality Conference 2027',
      url: 'https://networks.h-net.org/group/announcements/30000101/call-papers-urban-futures-and-social-inequality-conference-2027',
      sourceUrl: 'https://networks.h-net.org/node/30000101',
      posted: '2026-12-04',
    });
    expect(posts.map((p) => p.posted).at(-1)).toBe('2026-11-09');
  });

  it('reads the post type from .date-title or else the announcement type field', () => {
    expect(posts.map((p) => p.type)).toEqual([
      'Call for Papers',
      'Conference',
      'Conference',
      'Call for Papers',
      'Call for Papers',
      'Call for Papers',
      'Call for Papers',
      'Workshop',
      'Symposium',
      'Fellowship',
      'Conference',
      'Conference',
    ]);
    expect(post('30000107').relatedDates).toBeUndefined();
  });

  it('reads subject fields, related dates, and address lines', () => {
    expect(post('30000108').subjects).toEqual(['Sociology', "Women's & Gender History / Studies"]);
    expect(post('30000101').relatedDates).toEqual({ start: '2026-11-20', end: '2027-01-31' });
    expect(post('30000104').relatedDates).toEqual({ start: '2027-02-28', end: '2027-02-28' });
    expect(post('30000103').address).toEqual(['Iowa', 'United States']);
    expect(post('30000109').address).toEqual([]);
  });

  it('treats a page without posts as markup drift', () => {
    expect(() => parseListing('<div class="view-content"></div>')).toThrow(/markup may have/);
  });

  it('builds listing URLs without /more/ or /search/ paths', () => {
    expect(listingUrl(0)).toBe('https://networks.h-net.org/group/73374/all-content');
    expect(listingUrl(3)).toBe('https://networks.h-net.org/group/73374/all-content?page=3');
  });

  it('takes the node id from the post path', () => {
    expect(nodeIdFromUrl('https://networks.h-net.org/group/announcements/123/some-slug')).toBe(
      '123',
    );
    expect(nodeIdFromUrl('/node/456')).toBe('456');
    expect(nodeIdFromUrl('https://networks.h-net.org/h-announce')).toBeUndefined();
  });
});

describe('parsePostPage', () => {
  it('reads the full body with line breaks and the URL field', () => {
    const page = parsePostPage(fixture('post-30000106.html'));
    expect(page?.title).toBe('Balkan Sociological Forum 2027 - Call for Papers');
    expect(page?.link).toBe('https://forum.example.mk/2027');
    expect(page?.body.split('\n')).toEqual([
      'The Balkan Sociological Forum invites papers on migration, memory, and social change.',
      'IMPORTANT DATES',
      'Abstracts of up to 300 words are due by March 15, 2027.',
      'Notification of acceptance: April 15, 2027.',
    ]);
  });

  it('returns undefined when there is no announcement', () => {
    expect(parsePostPage('<html><body><p>Access denied</p></body></html>')).toBeUndefined();
  });
});

describe('selection', () => {
  it('keeps Sociology posts that are calls for papers, conferences, workshops, or symposia', () => {
    expect(posts.filter(isCandidatePost).map((p) => p.nodeId)).toEqual([
      '30000101',
      '30000103',
      '30000104',
      '30000105',
      '30000106',
      '30000107',
      '30000108',
      '30000109',
      '30000111',
    ]);
  });

  it('spots publication calls in titles', () => {
    expect(nonConferenceCall(post('30000104').title)).toBe('Special Issue');
    expect(nonConferenceCall(post('30000105').title)).toBe('Edited Collection');
    for (const title of [
      'Narratives of Care (Edited Volume)',
      'Journal of Invented Studies: Call for Papers',
      'Call for Book Chapters on Rural Life',
      'Chapter Proposals: Cities in Crisis',
      'New Monograph Series in Social Theory',
      'Special Section: Care Work',
      'Themed Sections on Urban Policy',
      'Call for Articles on Housing',
    ]) {
      expect(nonConferenceCall(title)).toBeDefined();
    }
    expect(nonConferenceCall('Prairie Sociology Conference 2027')).toBeUndefined();
  });
});

describe('readRelatedDates', () => {
  const cfp = 'Call for Papers';
  const range = (start: string, end: string) => ({ start, end });

  it('reads a long call range that starts before the posting as the submission window', () => {
    expect(readRelatedDates(cfp, range('2026-11-20', '2027-01-31'), '2026-12-04')).toEqual({
      kind: 'window',
      window: range('2026-11-20', '2027-01-31'),
      deadline: '2027-01-31',
    });
  });

  it('also reads a long call range starting within a week of the posting as a window', () => {
    expect(readRelatedDates(cfp, range('2026-12-11', '2027-02-01'), '2026-12-04').kind).toBe(
      'window',
    );
  });

  it('reads other call ranges as event dates', () => {
    const event = (start: string, end: string, posted: string) =>
      readRelatedDates(cfp, range(start, end), posted);
    expect(event('2027-09-14', '2027-09-16', '2026-12-02').kind).toBe('event');
    expect(event('2026-12-12', '2027-02-01', '2026-12-04').kind).toBe('event');
    expect(event('2026-12-04', '2026-12-18', '2026-12-04').kind).toBe('event');
    expect(event('2026-10-01', '2026-11-30', '2026-12-04').kind).toBe('event');
  });

  it('treats a single date equal to the posted date as a placeholder', () => {
    expect(readRelatedDates(cfp, range('2026-12-04', '2026-12-04'), '2026-12-04')).toEqual({
      kind: 'window',
      window: range('2026-12-04', '2026-12-04'),
    });
  });

  it('always reads event posts as event dates and handles a missing range', () => {
    expect(readRelatedDates('Conference', range('2026-11-20', '2027-01-31'), '2026-12-04')).toEqual(
      { kind: 'event', dates: range('2026-11-20', '2027-01-31') },
    );
    expect(readRelatedDates(cfp, undefined, '2026-12-04')).toEqual({ kind: 'none' });
  });
});

describe('findBodyDeadlines', () => {
  const POSTED = '2026-12-01';

  it('reads each date style after a deadline keyword', () => {
    expect(findBodyDeadlines('Abstracts are due Feb. 20, 2027.', POSTED)).toEqual({
      abstractDeadline: '2027-02-20',
    });
    expect(findBodyDeadlines('The deadline is February 20, 2027.', POSTED)).toEqual({
      paperDeadline: '2027-02-20',
    });
    expect(findBodyDeadlines('Send submissions by 20 February 2027, please.', POSTED)).toEqual({
      paperDeadline: '2027-02-20',
    });
    expect(findBodyDeadlines('Deadline: 15th of January 2027', POSTED)).toEqual({
      paperDeadline: '2027-01-15',
    });
    expect(findBodyDeadlines('Papers no later than May 6, 2027.', POSTED)).toEqual({
      paperDeadline: '2027-05-06',
    });
  });

  it('ignores sentences about registration, payment, or notification', () => {
    const body = [
      'Registration deadline: March 1, 2027.',
      'Payment due January 5, 2027.',
      'Notification deadline: 1 February 2027',
      'Paper proposals are due Feb. 20, 2027.',
    ].join('\n');
    expect(findBodyDeadlines(body, POSTED)).toEqual({ abstractDeadline: '2027-02-20' });
  });

  it('needs the date in the same sentence and within 80 characters of the keyword', () => {
    expect(
      findBodyDeadlines(
        'The deadline for sending your proposal, together with a short biography and a list of ' +
          'recent publications, is March 1, 2027.',
        POSTED,
      ),
    ).toEqual({});
    expect(findBodyDeadlines('The deadline is near. March 1, 2027 is the date.', POSTED)).toEqual(
      {},
    );
    expect(findBodyDeadlines('March 1, 2027 is the deadline.', POSTED)).toEqual({});
    expect(
      findBodyDeadlines('Due to renovations, the conference moves to May 6, 2027.', POSTED),
    ).toEqual({});
  });

  it('skips superseded dates before the posting and keeps abstract and paper deadlines apart', () => {
    expect(
      findBodyDeadlines(
        'The deadline of November 1, 2026 has been extended to January 31, 2027.',
        POSTED,
      ),
    ).toEqual({ paperDeadline: '2027-01-31' });
    expect(
      findBodyDeadlines(
        'Abstract deadline: January 10, 2027.\nFull papers due by March 1, 2027.',
        POSTED,
      ),
    ).toEqual({ abstractDeadline: '2027-01-10', paperDeadline: '2027-03-01' });
  });
});

describe('findBodyEventDates', () => {
  it('finds event dates in an event sentence, including two-day and en dash ranges', () => {
    expect(
      findBodyEventDates(
        'We invite graduate students to submit a paper to the Graduate Symposium, which will be ' +
          'held on April 8th and 9th, 2027.',
        '2026-12-04',
      ),
    ).toEqual({ start: '2027-04-08', end: '2027-04-09' });
    expect(
      findBodyEventDates('The conference takes place 6\u20137 May 2027 in Leeds.', '2026-12-01'),
    ).toEqual({ start: '2027-05-06', end: '2027-05-07' });
  });

  it('skips deadlines, dates before the cutoff, and sentences without an event cue', () => {
    expect(
      findBodyEventDates(
        'Conference proposals are due March 1, 2027.\nThe conference meets June 10, 2027.',
        '2026-12-01',
      ),
    ).toEqual({ start: '2027-06-10', end: '2027-06-10' });
    expect(
      findBodyEventDates('The workshop dates are January 10 - January 12, 2027.', '2027-01-31'),
    ).toBeUndefined();
    expect(findBodyEventDates('Applications open January 5, 2027.', '2026-12-01')).toBeUndefined();
  });
});

describe('readLocation', () => {
  it('takes the country from the last line and the city from the rest', () => {
    expect(readLocation(['Lisbon', 'Portugal'])?.location).toEqual({
      city: 'Lisbon',
      country: 'Portugal',
      region: 'europe',
    });
    expect(readLocation(['Skopje', 'Republic of North Macedonia'])?.location.region).toBe('europe');
    expect(readLocation(['Kowloon', 'Hong Kong SAR'])?.location.region).toBe('asia');
  });

  it('drops a US state instead of storing it as the city', () => {
    expect(readLocation(['Iowa', 'United States'])?.location).toEqual({
      country: 'United States',
      region: 'north-america',
    });
    expect(readLocation(['Chambersburg', 'Pennsylvania', 'United States'])?.location.city).toBe(
      'Chambersburg',
    );
    expect(
      readLocation(['Washington', 'District of Columbia', 'United States'])?.location.city,
    ).toBe('Washington');
    expect(readLocation(['Montana'])?.location).toEqual({
      country: 'United States',
      region: 'north-america',
    });
    expect(readLocation(['Tbilisi', 'Georgia'])?.location).toEqual({
      city: 'Tbilisi',
      country: 'Georgia',
      region: 'europe',
    });
  });

  it('maps known city-only locations ignoring case and accents', () => {
    const result = readLocation(['İstanbul']);
    expect(result?.location).toEqual({
      city: 'İstanbul',
      country: 'Turkey',
      region: 'middle-east',
    });
    expect(result?.notes).toEqual([]);
  });

  it('flags unmapped places and returns nothing without an address', () => {
    const result = readLocation(['Atlantis City', 'Atlantis']);
    expect(result?.location.region).toBe('global');
    expect(result?.notes[0]).toMatch(/Could not map "Atlantis City, Atlantis"/);
    expect(readLocation(['Sanya'])?.location.region).toBe('global');
    expect(readLocation([])).toBeUndefined();
  });
});

describe('inferHNetFormat', () => {
  it('needs an address plus "hybrid", "and online", or "or online" for hybrid', () => {
    expect(inferHNetFormat(true, 'Held in Des Moines and online.')).toBe('hybrid');
    expect(inferHNetFormat(true, 'A hybrid meeting.')).toBe('hybrid');
    expect(inferHNetFormat(true, 'Attend in person or online.')).toBe('hybrid');
    expect(inferHNetFormat(true, 'Please register online by March 1.')).toBe('in-person');
    expect(inferHNetFormat(true, 'The symposium will be held online.')).toBe('in-person');
  });

  it('allows online only without a physical address', () => {
    expect(inferHNetFormat(false, 'The symposium will be held online via Zoom.')).toBe('online');
    expect(inferHNetFormat(false, 'A virtual conference for early-career scholars.')).toBe(
      'online',
    );
    expect(inferHNetFormat(false, 'Please register online.')).toBe('in-person');
  });
});

describe('normalizeHNet', () => {
  const sourceUrl = (nodeId: string) => `https://networks.h-net.org/node/${nodeId}`;

  it('reads a call whose range is a submission window that opened before the posting', () => {
    const { event, notes } = imported(normalizeHNet(raw('30000101'), TODAY));
    expect(event).toEqual({
      id: 'urban-futures-and-social-inequality-conference-2027',
      title: 'Urban Futures and Social Inequality Conference 2027',
      organizer: 'urbanfutures.example.org',
      discipline: 'sociology',
      subfields: [],
      eventType: 'conference',
      format: 'in-person',
      location: { city: 'Lisbon', country: 'Portugal', region: 'europe' },
      dates: { start: '2027-06-10', end: '2027-06-12' },
      cfp: { paperDeadline: '2027-01-31', timezone: 'AoE', url: sourceUrl('30000101') },
      websiteUrl: 'https://urbanfutures.example.org/2027',
      tags: ['urban-history-studies'],
      provenance: {
        status: 'auto-discovered',
        source: 'hnet',
        sourceUrl: sourceUrl('30000101'),
        lastVerifiedAt: TODAY,
      },
    });
    expect(notes).toEqual([
      'H-Net dates on calls are ambiguous; check the event dates and deadline.',
      'Read the H-Net date range (2026-11-20 to 2027-01-31) as the submission window.',
      'Event dates come from the post text.',
      'Organizer is a placeholder taken from the website domain.',
    ]);
  });

  it('lets a deadline in the post override the window end', () => {
    const html = fixture('post-30000101.html').replace(
      '<p>Submissions are reviewed',
      '<p>Abstracts are due no later than 15th of January 2027.</p><p>Submissions are reviewed',
    );
    expect(imported(normalizeHNet(raw('30000101', html), TODAY)).event.cfp).toEqual({
      abstractDeadline: '2027-01-15',
      timezone: 'AoE',
      url: sourceUrl('30000101'),
    });
  });

  it('skips a window whose post gives no event dates', () => {
    const html = fixture('post-30000101.html').replace(
      /<p>The conference will take place[^<]*<\/p>/,
      '',
    );
    expect(normalizeHNet(raw('30000101', html), TODAY)).toEqual({
      ok: false,
      sourceUrl: sourceUrl('30000101'),
      reason: 'H-Net dates are a submission window and the post gives no event dates',
    });
  });

  it('does not use a same-day placeholder date as a deadline', () => {
    const html = fixture('post-30000101.html').replace(
      /2026-11-20T12:00:00Z|2027-01-31T12:00:00Z/g,
      '2026-12-04T12:00:00Z',
    );
    const { event, notes } = imported(normalizeHNet(raw('30000101', html), TODAY));
    expect(event.dates).toEqual({ start: '2027-06-10', end: '2027-06-12' });
    expect(event.cfp).toBeUndefined();
    expect(notes).toContain(
      'The H-Net date equals the posting date, so it was treated as a placeholder.',
    );
    expect(notes).toContain('No submission deadline found in the H-Net post.');
  });

  it('checks exclusions on the title only, not the body', () => {
    const html = fixture('post-30000101.html').replace(
      '<p>Submissions are reviewed',
      '<p>Selected papers will appear in a special issue of an invented journal.</p><p>Submissions are reviewed',
    );
    expect(normalizeHNet(raw('30000101', html), TODAY).ok).toBe(true);
  });

  it('reads a hybrid conference in a US state with a proposal deadline', () => {
    const { event, notes } = imported(normalizeHNet(raw('30000103'), TODAY));
    expect(event).toMatchObject({
      id: 'prairie-sociology-conference-2027',
      title: 'Prairie Sociology Conference 2027',
      organizer: 'Unknown organizer',
      eventType: 'conference',
      format: 'hybrid',
      location: { country: 'United States', region: 'north-america' },
      dates: { start: '2027-04-09', end: '2027-04-10' },
      cfp: { abstractDeadline: '2027-02-20' },
      websiteUrl: sourceUrl('30000103'),
      tags: ['agricultural-history-studies'],
    });
    expect(event.location.city).toBeUndefined();
    expect(event.cfp?.paperDeadline).toBeUndefined();
    expect(notes).toEqual([
      'Format set to hybrid from the post text.',
      'No website on H-Net; websiteUrl points at the H-Net post.',
    ]);
  });

  it('reads a call whose range is the event dates', () => {
    const { event, notes } = imported(normalizeHNet(raw('30000106'), TODAY));
    expect(event).toMatchObject({
      id: 'balkan-sociological-forum-2027',
      title: 'Balkan Sociological Forum 2027',
      organizer: 'forum.example.mk',
      location: { city: 'Skopje', country: 'Republic of North Macedonia', region: 'europe' },
      dates: { start: '2027-09-14', end: '2027-09-16' },
      cfp: { abstractDeadline: '2027-03-15' },
    });
    expect(notes).toContain(
      'H-Net dates on calls are ambiguous; check the event dates and deadline.',
    );
    expect(notes.join(' ')).not.toMatch(/submission window|post text/);
  });

  it('reads a call typed only by the announcement type field, dated from the post', () => {
    const { event, notes } = imported(normalizeHNet(raw('30000107'), TODAY));
    expect(event).toMatchObject({
      id: 'sociology-of-food-and-everyday-life-conference-2027',
      title: 'Sociology of Food and Everyday Life Conference',
      location: { city: 'Leeds', country: 'United Kingdom', region: 'europe' },
      dates: { start: '2027-05-06', end: '2027-05-07' },
      cfp: { abstractDeadline: '2027-02-20' },
      websiteUrl: 'https://foodsociology.example.ac.uk/',
    });
    expect(notes).toContain('Event dates come from the post text.');
  });

  it('flags URL shorteners and keeps the workshop type', () => {
    const { event, notes } = imported(normalizeHNet(raw('30000108'), TODAY));
    expect(event).toMatchObject({
      eventType: 'workshop',
      organizer: 'Unknown organizer',
      websiteUrl: 'https://lnkd.in/p/synthetic01',
      dates: { start: '2027-03-18', end: '2027-03-19' },
      cfp: { abstractDeadline: '2027-01-15' },
    });
    expect(notes).toContain('Website is a lnkd.in short link; replace it with the official URL.');
  });

  it('reads an online symposium without an address', () => {
    const { event, notes } = imported(normalizeHNet(raw('30000109'), TODAY));
    expect(event).toMatchObject({
      eventType: 'symposium',
      format: 'online',
      location: { region: 'global' },
      cfp: { paperDeadline: '2027-04-01' },
    });
    expect(notes).toContain('Format set to online from the post text.');
  });

  it('explains why posts are skipped', () => {
    const skipped = (result: ReturnType<typeof normalizeHNet>) => !result.ok && result.reason;
    expect(skipped(normalizeHNet({ post: post('30000104') }, TODAY))).toBe(
      'title mentions a non-conference call ("Special Issue")',
    );
    expect(skipped(normalizeHNet({ post: post('30000105') }, TODAY))).toBe(
      'title mentions a non-conference call ("Edited Collection")',
    );
    expect(skipped(normalizeHNet({ post: post('30000102') }, TODAY))).toBe(
      'not a Sociology event or call for papers',
    );
    expect(skipped(normalizeHNet(raw('30000106'), '2027-10-01'))).toBe('event has already ended');
    expect(skipped(normalizeHNet(raw('30000106'), '2027-04-01'))).toBe(
      'call for papers already closed',
    );
    expect(skipped(normalizeHNet(raw('30000106', '<html></html>'), TODAY))).toBe(
      'no announcement found on the H-Net post page',
    );
  });

  it('skips body-only publication calls when the title has no event word', () => {
    const syntheticPost: HNetPost = {
      ...post('30000101'),
      title: 'Studying Care Work in Urban Regions',
      type: 'Call for Papers',
    };
    const html = `
      <article class="node--type-announcement">
        <div class="content-item__header-title">Studying Care Work in Urban Regions</div>
        <div class="field--name-body">
          <p>We invite submissions for a special section on care work and labor.</p>
          <p>Proposals are due February 1, 2027.</p>
        </div>
      </article>
    `;
    const result = normalizeHNet({ post: syntheticPost, html }, TODAY);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('body mentions a non-conference call ("special section")');
    }
  });

  it('keeps conference posts whose body mentions a journal', () => {
    const html = fixture('post-30000101.html').replace(
      '</div>',
      '<p>Selected papers may be invited to a related journal.</p></div>',
    );
    const result = normalizeHNet(raw('30000101', html), TODAY);
    expect(result.ok).toBe(true);
  });
});

describe('hnetAdapter.fetchRaw', () => {
  function context(
    options: {
      maxItems?: number;
      known?: string[];
      fail?: (url: string) => Error | undefined;
    } = {},
  ) {
    const pages = new Map<string, string>([
      [listingUrl(0), fixture('listing-page-0.html')],
      [listingUrl(1), fixture('listing-page-1.html')],
      ...FETCHED.map((id) => [post(id).url, fixture(`post-${id}.html`)] as const),
    ]);
    const requested: string[] = [];
    const ctx: IngestContext = {
      today: TODAY,
      maxItems: options.maxItems ?? 25,
      maxRequests: 40,
      fetchText: async (url) => {
        requested.push(url);
        const error = options.fail?.(url);
        if (error) throw error;
        const html = pages.get(url);
        if (html === undefined) throw new Error(`unexpected request for ${url}`);
        return html;
      },
      isKnownSource: (url) => options.known?.includes(url) ?? false,
      log: () => {},
    };
    return { ctx, requested };
  }

  const summary = (items: HNetRaw[]) =>
    items.map((item) => `${item.post.nodeId}${item.html === undefined ? ' (listing only)' : ''}`);

  it('fetches selected posts until a whole listing page is older than 14 days', async () => {
    const { ctx, requested } = context();
    const result = await hnetAdapter.fetchRaw(ctx);
    expect(result.stopped).toBeUndefined();
    expect(summary(result.items)).toEqual([
      '30000101',
      '30000103',
      '30000104 (listing only)',
      '30000105 (listing only)',
      '30000106',
      '30000107',
      '30000108',
      '30000109',
    ]);
    expect(requested).toEqual([listingUrl(0), ...FETCHED.map((id) => post(id).url), listingUrl(1)]);
  });

  it('stops at maxItems and skips known sources', async () => {
    const { ctx, requested } = context({
      maxItems: 2,
      known: ['https://networks.h-net.org/node/30000101'],
    });
    const result = await hnetAdapter.fetchRaw(ctx);
    expect(summary(result.items)).toEqual([
      '30000103',
      '30000104 (listing only)',
      '30000105 (listing only)',
      '30000106',
    ]);
    expect(requested).toEqual([listingUrl(0), post('30000103').url, post('30000106').url]);
  });

  it('returns partial results when rate limited or out of budget', async () => {
    const limited = context({
      fail: (url) => (url === post('30000106').url ? new RateLimitedError(url) : undefined),
    });
    const result = await hnetAdapter.fetchRaw(limited.ctx);
    expect(summary(result.items)).toEqual([
      '30000101',
      '30000103',
      '30000104 (listing only)',
      '30000105 (listing only)',
    ]);
    expect(result.stopped).toMatch(/rate limited \(HTTP 429\)/);
    expect(limited.requested.at(-1)).toBe(post('30000106').url);

    const broke = context({
      fail: (url) => (url === listingUrl(1) ? new BudgetExceededError(40) : undefined),
    });
    const partial = await hnetAdapter.fetchRaw(broke.ctx);
    expect(partial.items).toHaveLength(8);
    expect(partial.stopped).toBe('request budget of 40 exhausted');
  });

  it('logs and continues past other post failures', async () => {
    const { ctx } = context({
      fail: (url) => (url === post('30000106').url ? new Error('HTTP 500') : undefined),
    });
    const result = await hnetAdapter.fetchRaw(ctx);
    expect(result.stopped).toBeUndefined();
    expect(summary(result.items)).not.toContain('30000106');
    expect(summary(result.items)).toContain('30000107');
  });

  it(`reads at most ${MAX_PAGES} listing pages`, async () => {
    const requested: string[] = [];
    const ctx: IngestContext = {
      ...context().ctx,
      fetchText: async (url) => {
        requested.push(url);
        return fixture('listing-page-0.html');
      },
      isKnownSource: () => true,
    };
    await hnetAdapter.fetchRaw(ctx);
    expect(requested).toEqual(Array.from({ length: MAX_PAGES }, (_, page) => listingUrl(page)));
  });
});
