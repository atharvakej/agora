import { describe, expect, it } from 'vitest';
import { createDedupeIndex, jaccard, titleTokens } from '../../scripts/ingest/dedupe';

const asa = {
  id: 'asa-2027',
  title: '122nd ASA Annual Meeting: Realizing the Promise of Sociology',
  shortName: 'ASA 2027',
  websiteUrl: 'https://www.asanet.org/annual-meeting/',
  dates: { start: '2027-08-06' },
  provenance: { sourceUrl: 'http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=1' },
};

const candidate = (overrides: Partial<typeof asa>) => ({
  ...asa,
  id: 'candidate',
  shortName: undefined,
  provenance: undefined,
  websiteUrl: 'https://example.org/other',
  title: 'Completely Different Gathering',
  ...overrides,
});

describe('titleTokens', () => {
  it('drops years, ordinals, numerals, and boilerplate but keeps real words', () => {
    expect([
      ...titleTokens('XIII International Conference on Civil Society 2027, 3rd edition'),
    ]).toEqual(['civil', 'society', 'edition']);
  });

  it('ignores leading and trailing CFP phrases', () => {
    expect([...titleTokens('Call for Papers: Urban Lives Conference 2027')]).toEqual([
      'urban',
      'lives',
    ]);
    expect([...titleTokens('Urban Lives Conference 2027 - Call for Papers')]).toEqual([
      'urban',
      'lives',
    ]);
  });

  it('computes Jaccard similarity', () => {
    expect(jaccard(new Set(['a', 'b']), new Set(['a', 'b']))).toBe(1);
    expect(jaccard(new Set(['a', 'b']), new Set(['b', 'c']))).toBeCloseTo(1 / 3);
    expect(jaccard(new Set(), new Set(['a']))).toBe(0);
  });
});

describe('createDedupeIndex', () => {
  const index = createDedupeIndex([asa], ['https://predatory.example.com/']);

  it('accepts genuinely new events', () => {
    expect(index.findDuplicate(candidate({}))).toBeNull();
  });

  it('matches on source URL, website + year, short name + year, and similar titles', () => {
    expect(index.findDuplicate(candidate({}), asa.provenance.sourceUrl)).toMatch(
      /already imported/,
    );
    expect(
      index.findDuplicate(candidate({ websiteUrl: 'http://asanet.org/annual-meeting' })),
    ).toMatch(/same website/);
    expect(index.findDuplicate(candidate({ shortName: 'asa  2027' }))).toMatch(/same short name/);
    expect(
      index.findDuplicate(
        candidate({ title: 'ASA Annual Meeting: Realizing the Promise of Sociology' }),
      ),
    ).toMatch(/closely matches asa-2027/);
  });

  it('matches the same conference from WikiCFP and H-Net with different CFP prefixes', () => {
    const fromWikiCfp = {
      id: 'urban-lives-2027',
      title: 'CFP: Global Forum on Urban Lives and Inequality',
      websiteUrl: 'https://urbanlives.example.org/2027',
      dates: { start: '2027-06-10' },
      provenance: { sourceUrl: 'http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=2' },
    };
    const fromHNet = {
      id: 'global-forum-on-urban-lives-and-inequality-2027',
      title: 'Global Forum on Urban Lives and Inequality - Call for Papers',
      websiteUrl: 'https://networks.h-net.org/node/30000001',
      dates: { start: '2027-06-10' },
    };
    const index = createDedupeIndex([fromWikiCfp]);
    expect(index.findDuplicate(fromHNet, 'https://networks.h-net.org/node/30000001')).toBe(
      'title closely matches urban-lives-2027',
    );
  });

  it('allows the same series in a different year', () => {
    expect(
      index.findDuplicate(candidate({ shortName: 'ASA 2028', dates: { start: '2028-08-05' } })),
    ).toBeNull();
  });

  it('honors the ignore list and reports known sources', () => {
    expect(index.findDuplicate(candidate({ websiteUrl: 'https://predatory.example.com' }))).toMatch(
      /ignore list/,
    );
    expect(index.isKnownSource('http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=1')).toBe(
      true,
    );
    expect(index.isKnownSource('https://predatory.example.com/')).toBe(true);
    expect(index.isKnownSource('https://unknown.example.com/')).toBe(false);
  });
});
