import ICAL from 'ical.js';
import { expect } from 'vitest';
import type { CalendarSourceEvent } from '@/lib/ics';

export const SITE_URL = 'https://atharvakej.github.io/agora/';
export const NOW = Date.parse('2026-12-06T10:00:00Z');

export function makeSource(overrides: Partial<CalendarSourceEvent> = {}): CalendarSourceEvent {
  return {
    id: 'test-conf-2027',
    title: 'Test Sociology Conference',
    shortName: 'TSC 2027',
    discipline: 'sociology',
    format: 'in-person',
    location: { city: 'Lisbon', country: 'Portugal' },
    dates: { start: '2027-06-01', end: '2027-06-03' },
    cfp: {
      abstractDeadline: '2027-02-01',
      paperDeadline: '2027-03-15',
      notification: '2027-04-10',
      timezone: 'AoE',
      url: 'https://example.org/conf-2027/cfp',
    },
    websiteUrl: 'https://example.org/conf-2027',
    summary: 'A test conference.',
    verified: true,
    lastVerifiedAt: '2026-12-06',
    ...overrides,
  };
}

export const octets = (line: string) => new TextEncoder().encode(line).length;

/** The physical lines of a file body; asserts the body ends with CRLF. */
export function physicalLines(ics: string): string[] {
  expect(ics.endsWith('\r\n')).toBe(true);
  return ics.slice(0, -2).split('\r\n');
}

/** Content lines with folding undone. */
export function contentLines(ics: string): string[] {
  return physicalLines(ics.replace(/\r\n /g, ''));
}

/** The content lines of each VEVENT, in order. */
export function eventBlocks(ics: string): string[][] {
  const blocks: string[][] = [];
  let current: string[] | undefined;
  for (const line of contentLines(ics)) {
    if (line === 'BEGIN:VEVENT') current = [];
    else if (line === 'END:VEVENT' && current) {
      blocks.push(current);
      current = undefined;
    } else current?.push(line);
  }
  return blocks;
}

export function parseCalendar(ics: string): ICAL.Component {
  return new ICAL.Component(ICAL.parse(ics));
}
