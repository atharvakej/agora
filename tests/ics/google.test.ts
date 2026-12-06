import { describe, expect, it } from 'vitest';
import { eventToEntries, googleCalendarUrl, type CalendarEntry } from '@/lib/ics';
import { makeSource, SITE_URL } from './helpers';

const [conference, abstract] = eventToEntries(makeSource(), { siteUrl: SITE_URL }) as [
  CalendarEntry,
  CalendarEntry,
];
const params = (entry: CalendarEntry) => new URL(googleCalendarUrl(entry)).searchParams;

describe('googleCalendarUrl', () => {
  it('targets the Google Calendar event template', () => {
    expect(googleCalendarUrl(conference)).toMatch(
      /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=TSC\+2027&dates=/,
    );
  });

  it('uses DATE values with an exclusive end for all-day entries', () => {
    expect(params(conference).get('dates')).toBe('20270601/20270604');
    expect(params(conference).get('location')).toBe('Lisbon, Portugal');
  });

  it('uses UTC DATE-TIME values for timed entries and omits an empty location', () => {
    const query = params(abstract);
    expect(query.get('text')).toBe('Abstracts due: TSC 2027');
    expect(query.get('dates')).toBe('20270202T113000Z/20270202T120000Z');
    expect(query.has('location')).toBe(false);
  });

  it('passes plain, unescaped text with real newlines', () => {
    const details = params(abstract).get('details');
    expect(details).toBe(abstract.description);
    expect(details).toContain('end of Feb 1, 2027, Anywhere on Earth (UTC-12), which is');
    expect(details).toContain('\n');
    expect(details).not.toContain('\\');
  });

  it('caps details at 1500 characters without splitting emoji', () => {
    const long = { ...conference, description: '🎓'.repeat(2000) };
    const details = params(long).get('details') ?? '';
    expect(Array.from(details)).toHaveLength(1500);
    expect(details.endsWith('🎓...')).toBe(true);
    expect(details.isWellFormed()).toBe(true);
  });
});
