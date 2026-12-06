import { describe, expect, it } from 'vitest';
import { entriesForRange, type DeadlineEntry } from '@/lib/calendar/entries';
import {
  closingTime,
  entryKindLabel,
  entryLabel,
  entryName,
  monthSummary,
  moreLabel,
} from '@/lib/calendar/labels';
import { calendarEvent } from './helpers';

const NOW = Date.parse('2027-01-01T00:00:00Z');

const asa = calendarEvent('asa-2027', {
  start: '2027-08-06',
  end: '2027-08-10',
  abstract: '2027-01-15',
  paper: '2027-02-25',
  timezone: 'America/New_York',
  shortName: 'ASA 2027',
});
const workshop = calendarEvent('untitled', { start: '2027-05-13', eventType: 'workshop' });

const entries = (now = NOW) => entriesForRange([asa, workshop], '2027-01-01', '2027-12-31', now);
const find = (key: string, now?: number) => entries(now).find((entry) => entry.key === key)!;

describe('calendar labels', () => {
  it('names entries by short name, falling back to the title', () => {
    expect(entryName(find('asa-2027/paper'))).toBe('ASA 2027');
    expect(entryName(find('untitled/dates'))).toBe('Event untitled');
  });

  it('builds accessible names with the kind and date', () => {
    expect(entryLabel(find('asa-2027/paper'))).toBe('ASA 2027, papers due Feb 25, 2027');
    expect(entryLabel(find('asa-2027/abstract'))).toBe('ASA 2027, abstracts due Jan 15, 2027');
    expect(entryLabel(find('asa-2027/dates'))).toBe('ASA 2027, conference, Aug 6 - 10, 2027');
    expect(entryLabel(find('untitled/dates'))).toBe('Event untitled, workshop, May 13, 2027');
  });

  it('says when a deadline has closed', () => {
    const later = Date.parse('2027-03-01T00:00:00Z');
    expect(entryLabel(find('asa-2027/paper', later))).toBe(
      'ASA 2027, papers due Feb 25, 2027, closed',
    );
  });

  it('labels agenda rows by kind', () => {
    expect(entryKindLabel(find('asa-2027/paper'))).toBe('Papers due');
    expect(entryKindLabel(find('asa-2027/abstract'))).toBe('Abstracts due');
    expect(entryKindLabel(find('asa-2027/dates'))).toBe('Conference, Aug 6 - 10, 2027');
    expect(entryKindLabel(find('untitled/dates'))).toBe('Workshop, May 13, 2027');
  });

  it('shows the closing time in a given zone', () => {
    const paper = find('asa-2027/paper') as DeadlineEntry;
    expect(closingTime(paper, 'America/New_York')).toMatch(/^Closes Feb 25, 2027, 11:59\sPM EST$/);
    expect(closingTime(paper, 'Asia/Kolkata')).toMatch(
      /^Closes Feb 26, 2027, 10:29\sAM GMT\+5:30$/,
    );
    const closed = find('asa-2027/paper', Date.parse('2027-03-01T00:00:00Z')) as DeadlineEntry;
    expect(closingTime(closed, 'UTC')).toMatch(/^Closed Feb 26, 2027, 4:59\sAM UTC$/);
  });

  it('labels the overflow button and month announcements', () => {
    expect(moreLabel(3, '2027-02-25')).toBe('3 more items on Feb 25, 2027');
    expect(moreLabel(1, '2027-02-25')).toBe('1 more item on Feb 25, 2027');
    expect(monthSummary('2027-03', 0)).toBe('March 2027, nothing scheduled');
    expect(monthSummary('2027-03', 1)).toBe('March 2027, 1 item');
    expect(monthSummary('2027-02', 9)).toBe('February 2027, 9 items');
  });
});
