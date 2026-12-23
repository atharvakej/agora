import { describe, expect, it } from 'vitest';
import { isUsState, regionForCountry } from '../../scripts/ingest/geo';
import {
  decodeEntities,
  eventSlug,
  findDates,
  inferEventType,
  inferFormat,
  parseHumanDate,
  parseHumanDateRange,
  slugify,
  stripCfpPhrases,
  stripTags,
} from '../../scripts/ingest/normalize';

describe('text helpers', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('Resort &amp; Spa &#8212; &#x41;&nbsp;B')).toBe(
      'Resort & Spa \u2014 A B',
    );
  });

  it('strips tags and collapses whitespace', () => {
    expect(stripTags('<td>\n  Aug 25, 2027 -\n Aug 30, 2027 </td>')).toBe(
      'Aug 25, 2027 - Aug 30, 2027',
    );
  });

  it('slugifies with accents removed and a length cap', () => {
    expect(slugify('Galați Sociology Days 2027!')).toBe('galati-sociology-days-2027');
    expect(slugify('a'.repeat(80), 10)).toBe('aaaaaaaaaa');
    expect(slugify('Global African Studies Association Annual Conference', 30)).toBe(
      'global-african-studies',
    );
    expect(slugify('exactly ten', 11)).toBe('exactly-ten');
    expect(slugify('Supercalifragilisticexpialidocious Conference', 10)).toBe(
      'supercalif',
    );
  });
});

describe('dates', () => {
  it('parses short and long month names', () => {
    expect(parseHumanDate('Aug 3, 2027')).toBe('2027-08-03');
    expect(parseHumanDate('June 12, 2027')).toBe('2027-06-12');
    expect(parseHumanDate('Sept 1, 2027')).toBe('2027-09-01');
  });

  it('rejects impossible or unparseable dates', () => {
    expect(parseHumanDate('Feb 30, 2027')).toBeUndefined();
    expect(parseHumanDate('TBD')).toBeUndefined();
  });

  it('parses ranges and single dates', () => {
    expect(parseHumanDateRange('Aug 25, 2027 - Aug 30, 2027')).toEqual({
      start: '2027-08-25',
      end: '2027-08-30',
    });
    expect(parseHumanDateRange('Nov 15, 2026')).toEqual({ start: '2026-11-15', end: '2026-11-15' });
    expect(parseHumanDateRange('Aug 30, 2027 - Aug 25, 2027')).toBeUndefined();
    expect(parseHumanDateRange('N/A')).toBeUndefined();
  });

  it('parses day-first dates, abbreviations with a period, and ordinals', () => {
    expect(parseHumanDate('6 May 2027')).toBe('2027-05-06');
    expect(parseHumanDate('20 February 2027')).toBe('2027-02-20');
    expect(parseHumanDate('Feb. 20, 2027')).toBe('2027-02-20');
    expect(parseHumanDate('February 20th, 2027')).toBe('2027-02-20');
    expect(parseHumanDate('15th of January 2027')).toBe('2027-01-15');
    expect(parseHumanDate('31 April 2027')).toBeUndefined();
  });

  it('parses ranges within a month, across months, and across years', () => {
    const range = (start: string, end: string) => ({ start, end });
    expect(parseHumanDateRange('6-7 May 2027')).toEqual(range('2027-05-06', '2027-05-07'));
    expect(parseHumanDateRange('May 6-7, 2027')).toEqual(range('2027-05-06', '2027-05-07'));
    expect(parseHumanDateRange('April 8th and 9th, 2027')).toEqual(
      range('2027-04-08', '2027-04-09'),
    );
    expect(parseHumanDateRange('May 30 - June 2, 2027')).toEqual(range('2027-05-30', '2027-06-02'));
    expect(parseHumanDateRange('30 May to 2 June 2027')).toEqual(range('2027-05-30', '2027-06-02'));
    expect(parseHumanDateRange('Dec 30, 2026 - Jan 2, 2027')).toEqual(
      range('2026-12-30', '2027-01-02'),
    );
    expect(parseHumanDateRange('December 30 - January 2, 2027')).toEqual(
      range('2026-12-30', '2027-01-02'),
    );
    expect(parseHumanDateRange('30 December 2026 - 2 January 2027')).toEqual(
      range('2026-12-30', '2027-01-02'),
    );
    expect(parseHumanDateRange('7-6 May 2027')).toBeUndefined();
  });

  it('treats en and em dashes in source text as hyphens', () => {
    expect(parseHumanDateRange('6\u20137 May 2027')).toEqual({
      start: '2027-05-06',
      end: '2027-05-07',
    });
    expect(parseHumanDateRange('May 30 \u2014 June 2, 2027')).toEqual({
      start: '2027-05-30',
      end: '2027-06-02',
    });
  });

  it('finds every date mention in free text, preferring the longest reading', () => {
    const text = 'Held 6\u20137 May 2027 in Leeds. Abstracts due Feb. 20, 2027 (not May 2027).';
    expect(findDates(text)).toEqual([
      { start: '2027-05-06', end: '2027-05-07', index: 5, length: '6-7 May 2027'.length },
      {
        start: '2027-02-20',
        end: '2027-02-20',
        index: text.indexOf('Feb.'),
        length: 'Feb. 20, 2027'.length,
      },
    ]);
    expect(findDates('In May 2027, on 2027-05-06, or 12/05/2027')).toEqual([]);
  });
});

describe('titles and ids', () => {
  it('strips anchored CFP phrases at either end of a title', () => {
    expect(stripCfpPhrases('Call for Papers: Bilkent History Graduate Symposium')).toBe(
      'Bilkent History Graduate Symposium',
    );
    expect(stripCfpPhrases('CFP - Drawing as Documentation')).toBe('Drawing as Documentation');
    expect(stripCfpPhrases('CFP: Sociology of Food')).toBe('Sociology of Food');
    expect(stripCfpPhrases('*Call Extended* Mythology and the Environment')).toBe(
      'Mythology and the Environment',
    );
    expect(stripCfpPhrases('Urban Lives Conference - Call for Papers')).toBe(
      'Urban Lives Conference',
    );
    expect(stripCfpPhrases('Call for Abstracts \u2013 Urban Lives (CFP)')).toBe('Urban Lives');
    expect(stripCfpPhrases('Call for Papers for the Midwest Sociology Meeting')).toBe(
      'Midwest Sociology Meeting',
    );
  });

  it('leaves CFP words inside a title, unrelated words, and bare phrases alone', () => {
    expect(stripCfpPhrases('Rethinking the Call for Papers in Sociology')).toBe(
      'Rethinking the Call for Papers in Sociology',
    );
    expect(stripCfpPhrases('CFPA Annual Meeting')).toBe('CFPA Annual Meeting');
    expect(stripCfpPhrases('Call for Papers')).toBe('Call for Papers');
  });

  it('builds ids from a name and the start year', () => {
    expect(eventSlug('Urban Lives Conference', '2027')).toBe('urban-lives-conference-2027');
    expect(eventSlug('ISCSS 2027', '2027')).toBe('iscss-2027');
    expect(eventSlug('2027 Midwest Sociology Meeting', '2027')).toBe(
      'midwest-sociology-meeting-2027',
    );
    expect(eventSlug('Urban Futures and Social Inequality Conference 2027', '2027')).toBe(
      'urban-futures-and-social-inequality-conference-2027',
    );
    expect(eventSlug('2027', '2027')).toBe('event-2027');
  });
});

describe('inference', () => {
  it('infers event type from the title', () => {
    expect(inferEventType('Workshop on Urban Futures')).toBe('workshop');
    expect(inferEventType('Spring Symposium')).toBe('symposium');
    expect(inferEventType('Doctoral Colloquium')).toBe('colloquium');
    expect(inferEventType('Congress of Sociology')).toBe('conference');
  });

  it('infers format from the location text', () => {
    expect(inferFormat('Fully Online')).toBe('online');
    expect(inferFormat('Lisbon, Portugal (Hybrid)')).toBe('hybrid');
    expect(inferFormat('Lisbon, Portugal')).toBeUndefined();
  });

  it('maps countries to regions', () => {
    expect(regionForCountry('Bulgaria')).toBe('europe');
    expect(regionForCountry('U.S.A.')).toBe('north-america');
    expect(regionForCountry('Türkiye')).toBe('middle-east');
    expect(regionForCountry('Republic of North Macedonia')).toBe('europe');
    expect(regionForCountry('Hong Kong SAR')).toBe('asia');
    expect(regionForCountry('Hong Kong S.A.R.')).toBe('asia');
    expect(regionForCountry('Atlantis')).toBeUndefined();
  });

  it('recognizes US state names without treating them as countries', () => {
    expect(isUsState('Pennsylvania')).toBe(true);
    expect(isUsState('new york')).toBe(true);
    expect(isUsState('Ontario')).toBe(false);
    expect(regionForCountry('Iowa')).toBeUndefined();
  });
});
