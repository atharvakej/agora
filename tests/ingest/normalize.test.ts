import { describe, expect, it } from 'vitest';
import { regionForCountry } from '../../scripts/ingest/geo';
import {
  decodeEntities,
  inferEventType,
  inferFormat,
  parseHumanDate,
  parseHumanDateRange,
  slugify,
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
    expect(regionForCountry('Atlantis')).toBeUndefined();
  });
});
