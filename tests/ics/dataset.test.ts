import ICAL from 'ical.js';
import { describe, expect, it } from 'vitest';
import { loadDataset } from '@/lib/data/load';
import { buildCalendar, eventToEntries, feedEntries, toCalendarSource } from '@/lib/ics';
import { eventBlocks, NOW, octets, parseCalendar, physicalLines, SITE_URL } from './helpers';

const { events } = await loadDataset();
const calendarFor = (id: string) => {
  const event = events.find((e) => e.id === id);
  if (!event) throw new Error(`no event "${id}" in the dataset`);
  const entries = eventToEntries(toCalendarSource(event), { siteUrl: SITE_URL });
  return { entries, ics: buildCalendar({ entries, now: NOW }) };
};

describe('asa-2027 calendar file', () => {
  const { ics } = calendarFor('asa-2027');
  const [conference, paper] = eventBlocks(ics);

  it('holds the conference span and the paper deadline only', () => {
    expect(eventBlocks(ics)).toHaveLength(2);
    expect(ics).not.toContain('X-WR-CALNAME');
  });

  it('spans Aug 6 to 10, 2027 as an all-day entry in Chicago', () => {
    expect(conference).toEqual(
      expect.arrayContaining([
        'UID:asa-2027.event@atharvakej.github.io',
        'DTSTART;VALUE=DATE:20270806',
        'DTEND;VALUE=DATE:20270811',
        'SUMMARY:ASA 2027',
        'LOCATION:Chicago\\, United States',
        'URL:https://www.asanet.org/annual-meeting/2027-annual-meeting-overview/',
        'CATEGORIES:sociology',
        'LAST-MODIFIED:20261206T000000Z',
      ]),
    );
  });

  it('ends the paper deadline at midnight New York time (05:00 UTC in winter)', () => {
    expect(paper).toEqual(
      expect.arrayContaining([
        'UID:asa-2027.paper@atharvakej.github.io',
        'DTSTART:20270226T043000Z',
        'DTEND:20270226T050000Z',
        'SUMMARY:Papers due: ASA 2027',
        'TRANSP:TRANSPARENT',
        'TRIGGER:-P7D',
        'DESCRIPTION:Papers due in 7 days: ASA 2027',
        'TRIGGER:-P1D',
        'DESCRIPTION:Papers due tomorrow: ASA 2027',
      ]),
    );
  });

  it('round-trips through ical.js with the official deadline and links spelled out', () => {
    const [eventComponent, paperComponent] = parseCalendar(ics).getAllSubcomponents('vevent');
    if (!eventComponent || !paperComponent) throw new Error('missing VEVENTs');
    const event = new ICAL.Event(eventComponent);
    expect(event.description).toContain(
      'Theme: "Realizing the Promise of Sociology in Turbulent Times."',
    );
    expect(event.description).toContain(
      'Agora: https://atharvakej.github.io/agora/events/asa-2027/',
    );
    const deadline = new ICAL.Event(paperComponent);
    expect(deadline.endDate.toJSDate().toISOString()).toBe('2027-02-26T05:00:00.000Z');
    expect(deadline.description).toBe(
      'Official deadline: end of Feb 25, 2027, America/New York, which is 05:00 UTC on Feb 26, 2027.\n\n' +
        'Call for papers: https://www.asanet.org/annual-meeting/call-for-submissions-and-proposals/call-for-papers-extended-abstracts/\n' +
        'Agora: https://atharvakej.github.io/agora/events/asa-2027/',
    );
  });
});

describe('every event in the dataset', () => {
  it('builds a calendar file that keeps the line rules and parses', () => {
    for (const event of events) {
      const { entries, ics } = calendarFor(event.id);
      for (const line of physicalLines(ics)) expect(octets(line)).toBeLessThanOrEqual(75);
      expect(parseCalendar(ics).getAllSubcomponents('vevent')).toHaveLength(entries.length);
    }
  });

  it('feeds only entries still upcoming at build time', () => {
    const list = feedEntries(events.map(toCalendarSource), { siteUrl: SITE_URL, now: NOW });
    const uids = list.map((e) => e.uid);
    expect(uids).toContain('asa-2027.event@atharvakej.github.io');
    expect(uids).toContain('asa-2027.paper@atharvakej.github.io');
    for (const entry of list) {
      if (entry.allDay) expect(entry.end > '2026-12-06').toBe(true);
      else expect(entry.end).toBeGreaterThan(NOW);
    }
  });
});
