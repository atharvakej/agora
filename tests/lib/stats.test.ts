import { describe, expect, it } from 'vitest';
import { computeHeroStats, describeOpenCalls, describeUpcomingEvents } from '@/lib/data/stats';

const NOW = Date.parse('2026-12-06T12:00:00Z');

const event = (start: string, deadlines: { abstract?: string; paper?: string } = {}) => ({
  dates: { start, end: start },
  cfp:
    deadlines.abstract || deadlines.paper
      ? { abstractDeadline: deadlines.abstract, paperDeadline: deadlines.paper, timezone: 'AoE' }
      : undefined,
});

const events = [
  event('2027-05-25', { abstract: '2027-01-22' }),
  event('2027-08-05', { abstract: '2027-01-31' }),
  event('2027-08-06', { paper: '2027-02-25' }),
  event('2027-03-31', { abstract: '2026-09-11' }),
  event('2027-04-01'),
  event('2026-11-01', { abstract: '2026-06-01' }),
];

describe('computeHeroStats', () => {
  it('counts upcoming events and open calls and finds the next closing deadline', () => {
    const stats = computeHeroStats(events, NOW);
    expect(stats.upcomingEvents).toBe(5);
    expect(stats.openCalls).toBe(3);
    expect(stats.nextDeadline?.date).toBe('2027-01-22');
  });

  it('counts an event with two open deadlines once, by its earliest', () => {
    const stats = computeHeroStats(
      [event('2027-09-01', { abstract: '2027-03-01', paper: '2027-01-10' })],
      NOW,
    );
    expect(stats.openCalls).toBe(1);
    expect(stats.nextDeadline?.kind).toBe('paper');
  });

  it('handles an empty or fully closed dataset', () => {
    expect(computeHeroStats([], NOW)).toEqual({ upcomingEvents: 0, openCalls: 0 });
  });
});

describe('describeOpenCalls', () => {
  it('names the next closing date without the year when it is near', () => {
    expect(describeOpenCalls(computeHeroStats(events, NOW), NOW)).toBe(
      '3 calls for papers open, next one closes Jan 22',
    );
  });

  it('adds the year for distant deadlines', () => {
    const stats = computeHeroStats([event('2028-01-10', { abstract: '2027-11-30' })], NOW);
    expect(describeOpenCalls(stats, NOW)).toBe('1 call for papers open, closing Nov 30, 2027');
  });

  it('says when nothing is open', () => {
    expect(describeOpenCalls(computeHeroStats([event('2027-04-01')], NOW), NOW)).toBe(
      'No calls for papers open right now',
    );
  });
});

describe('describeUpcomingEvents', () => {
  it('pluralizes the count', () => {
    expect(describeUpcomingEvents({ upcomingEvents: 7, openCalls: 0 })).toBe('7 upcoming events');
    expect(describeUpcomingEvents({ upcomingEvents: 1, openCalls: 0 })).toBe('1 upcoming event');
    expect(describeUpcomingEvents({ upcomingEvents: 0, openCalls: 0 })).toBe(
      'No upcoming events listed',
    );
  });
});
