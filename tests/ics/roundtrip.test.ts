import ICAL from 'ical.js';
import { describe, expect, it } from 'vitest';
import { buildCalendar, eventToEntries, type CalendarEntry } from '@/lib/ics';
import { makeSource, NOW, parseCalendar, SITE_URL } from './helpers';

const tricky = makeSource({
  id: 'tricky-2027',
  title: 'Société, Théorie; et \\ Pratique: 社会学 🎓👩‍🔬',
  shortName: undefined,
  format: 'hybrid',
  location: { city: 'São Paulo', country: 'Brasil' },
  summary: `Line one,\r\nline two;\u0007 ${'Émigration et appartenance 🌍 '.repeat(5)}`,
  websiteUrl: 'https://example.org/conf?tags=a,b;c=d',
  verified: false,
});
const entries = [makeSource(), tricky].flatMap((source) =>
  eventToEntries(source, { siteUrl: SITE_URL }),
);
const feed = { name: 'Agora: Sociology, theory', description: 'Deadlines; dates, and more.' };
const calendar = parseCalendar(buildCalendar({ entries, now: NOW, feed }));
const vevents = calendar.getAllSubcomponents('vevent');

const parsed = (entry: CalendarEntry) => {
  const component = vevents.find((c) => c.getFirstPropertyValue('uid') === entry.uid);
  if (!component) throw new Error(`missing ${entry.uid}`);
  return { component, event: new ICAL.Event(component) };
};

describe('ical.js round trip', () => {
  it('parses the calendar properties and feed headers', () => {
    expect(calendar.name).toBe('vcalendar');
    expect(calendar.getFirstPropertyValue('version')).toBe('2.0');
    expect(calendar.getFirstPropertyValue('prodid')).toBe('-//Agora//Conference calendar//EN');
    expect(calendar.getFirstPropertyValue('method')).toBe('PUBLISH');
    expect(calendar.getFirstPropertyValue('description')).toBe(feed.description);
    // ical.js has no value type for NAME (RFC 7986) or X-WR-*, so it returns them still escaped.
    expect(calendar.getFirstPropertyValue('name')).toBe('Agora: Sociology\\, theory');
    expect(calendar.getFirstPropertyValue('x-wr-calname')).toBe('Agora: Sociology\\, theory');
    expect(calendar.getFirstPropertyValue('x-wr-caldesc')).toBe('Deadlines\\; dates\\, and more.');
    expect(String(calendar.getFirstPropertyValue('refresh-interval'))).toBe('P1D');
  });

  it('reads back every entry with its text intact', () => {
    expect(vevents).toHaveLength(entries.length);
    for (const entry of entries) {
      const { event } = parsed(entry);
      expect(event.summary).toBe(entry.summary.replace(/[\u0000-\u0008]/g, ''));
      expect(event.description).toBe(
        entry.description.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008]/g, ''),
      );
      expect(event.location ?? undefined).toBe(entry.location);
    }
  });

  it('keeps accented text, emoji, and escaped punctuation through folding', () => {
    const conference = entries.find((e) => e.uid === 'tricky-2027.event@atharvakej.github.io');
    if (!conference) throw new Error('missing tricky conference');
    const { event, component } = parsed(conference);
    expect(event.summary).toBe('[Unverified] Société, Théorie; et \\ Pratique: 社会学 🎓👩‍🔬');
    expect(event.location).toBe('São Paulo, Brasil (Hybrid)');
    expect(event.description).toContain('Line one,\nline two; Émigration et appartenance 🌍');
    expect(component.getFirstPropertyValue('url')).toBe('https://example.org/conf?tags=a,b;c=d');
  });

  it('reads all-day entries as dates with an exclusive end', () => {
    const conference = entries[0];
    if (!conference) throw new Error('missing conference');
    const { event, component } = parsed(conference);
    expect(event.startDate.isDate).toBe(true);
    expect(event.startDate.toString()).toBe('2027-06-01');
    expect(event.endDate.toString()).toBe('2027-06-04');
    expect(component.getFirstPropertyValue('categories')).toBe('sociology');
    expect(String(component.getFirstPropertyValue('last-modified'))).toBe('2026-12-06T00:00:00Z');
    expect(String(component.getFirstPropertyValue('dtstamp'))).toBe('2026-12-06T10:00:00Z');
  });

  it('reads deadlines as UTC instants with transparent time and two alarms', () => {
    const paper = entries.find((e) => e.uid === 'test-conf-2027.paper@atharvakej.github.io');
    if (!paper) throw new Error('missing paper deadline');
    const { event, component } = parsed(paper);
    expect(event.startDate.isDate).toBe(false);
    expect(event.startDate.zone?.tzid).toBe('UTC');
    expect(event.endDate.toJSDate().toISOString()).toBe('2027-03-16T12:00:00.000Z');
    expect(event.startDate.toJSDate().toISOString()).toBe('2027-03-16T11:30:00.000Z');
    expect(component.getFirstPropertyValue('transp')).toBe('TRANSPARENT');

    const alarms = component.getAllSubcomponents('valarm').map((alarm) => ({
      action: alarm.getFirstPropertyValue('action'),
      trigger: (alarm.getFirstPropertyValue('trigger') as ICAL.Duration).toSeconds(),
      description: alarm.getFirstPropertyValue('description'),
    }));
    expect(alarms).toEqual([
      { action: 'DISPLAY', trigger: -7 * 86400, description: 'Papers due in 7 days: TSC 2027' },
      { action: 'DISPLAY', trigger: -86400, description: 'Papers due tomorrow: TSC 2027' },
    ]);
  });

  it('parses an empty feed', () => {
    const empty = parseCalendar(buildCalendar({ entries: [], now: NOW, feed }));
    expect(empty.getAllSubcomponents('vevent')).toEqual([]);
    expect(empty.getFirstPropertyValue('description')).toBe(feed.description);
  });
});
