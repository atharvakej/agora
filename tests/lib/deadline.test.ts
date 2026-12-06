import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  HOUR_MS,
  endOfDayInstant,
  formatCountdown,
  getEventTiming,
  urgencyOf,
} from '@/lib/time/deadline';

const utc = (iso: string) => Date.parse(iso);

describe('endOfDayInstant', () => {
  it('treats AoE as the end of the day at UTC-12', () => {
    expect(endOfDayInstant('2027-02-25', 'AoE')).toBe(utc('2027-02-26T11:59:59.999Z'));
  });

  it('uses standard time in winter for IANA zones', () => {
    expect(endOfDayInstant('2027-02-25', 'America/New_York')).toBe(utc('2027-02-26T04:59:59.999Z'));
  });

  it('uses daylight saving time in summer for IANA zones', () => {
    expect(endOfDayInstant('2027-07-01', 'America/New_York')).toBe(utc('2027-07-02T03:59:59.999Z'));
  });

  it('handles half-hour offsets', () => {
    expect(endOfDayInstant('2026-10-31', 'Asia/Kolkata')).toBe(utc('2026-10-31T18:29:59.999Z'));
  });
});

describe('getEventTiming', () => {
  const event = {
    dates: { start: '2027-08-06', end: '2027-08-10' },
    cfp: { abstractDeadline: '2027-01-31', paperDeadline: '2027-03-15', timezone: 'AoE' },
  };

  it('points at the abstract deadline first', () => {
    const timing = getEventTiming(event, utc('2027-01-01T00:00:00Z'));
    expect(timing.cfpStatus).toBe('open');
    expect(timing.nextDeadline?.kind).toBe('abstract');
    expect(timing.phase).toBe('upcoming');
  });

  it('keeps an AoE deadline open until the date ends at UTC-12', () => {
    const timing = getEventTiming(event, utc('2027-02-01T11:00:00Z'));
    expect(timing.nextDeadline?.kind).toBe('abstract');
  });

  it('moves on to the paper deadline once the abstract deadline passes', () => {
    const timing = getEventTiming(event, utc('2027-02-10T00:00:00Z'));
    expect(timing.nextDeadline?.kind).toBe('paper');
  });

  it('reports a closed CFP after every deadline has passed', () => {
    const timing = getEventTiming(event, utc('2027-04-01T00:00:00Z'));
    expect(timing.cfpStatus).toBe('closed');
    expect(timing.nextDeadline).toBeUndefined();
    expect(timing.deadlines).toHaveLength(2);
  });

  it('reports "none" for events without a CFP', () => {
    const timing = getEventTiming({ dates: event.dates }, utc('2027-01-01T00:00:00Z'));
    expect(timing.cfpStatus).toBe('none');
  });

  it('derives the event phase from its dates', () => {
    expect(getEventTiming(event, utc('2027-08-08T12:00:00Z')).phase).toBe('ongoing');
    expect(getEventTiming(event, utc('2027-08-10T23:00:00Z')).phase).toBe('ongoing');
    expect(getEventTiming(event, utc('2027-08-11T00:00:00Z')).phase).toBe('past');
  });
});

describe('countdown and urgency', () => {
  const now = utc('2027-01-01T00:00:00Z');

  it('formats the remaining time', () => {
    expect(formatCountdown(now - 1, now)).toBe('Closed');
    expect(formatCountdown(now + 30 * 60 * 1000, now)).toBe('Closes within the hour');
    expect(formatCountdown(now + HOUR_MS, now)).toBe('1 hour left');
    expect(formatCountdown(now + 5 * HOUR_MS, now)).toBe('5 hours left');
    expect(formatCountdown(now + DAY_MS, now)).toBe('1 day left');
    expect(formatCountdown(now + 9.5 * DAY_MS, now)).toBe('9 days left');
  });

  it('classifies urgency', () => {
    expect(urgencyOf(now - 1, now)).toBe('closed');
    expect(urgencyOf(now + 7 * DAY_MS, now)).toBe('urgent');
    expect(urgencyOf(now + 8 * DAY_MS, now)).toBe('soon');
    expect(urgencyOf(now + 31 * DAY_MS, now)).toBe('later');
  });
});
