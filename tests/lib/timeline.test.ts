import { describe, expect, it } from 'vitest';
import { keyDates } from '@/lib/time/timeline';

const utc = (iso: string) => Date.parse(iso);

const event = {
  dates: { start: '2027-05-25', end: '2027-06-03' },
  cfp: {
    abstractDeadline: '2027-01-22',
    paperDeadline: '2027-03-01',
    notification: '2027-02-15',
    timezone: 'America/New_York',
  },
};

const summary = (now: number) => keyDates(event, now).map((row) => `${row.kind}:${row.state}`);

describe('keyDates', () => {
  it('lists rows chronologically with the first upcoming one as next', () => {
    expect(summary(utc('2026-12-06T00:00:00Z'))).toEqual([
      'abstract:next',
      'notification:later',
      'paper:later',
      'event:later',
    ]);
  });

  it('keeps a deadline next until the end of its day in its own time zone', () => {
    expect(summary(utc('2027-01-23T04:59:00Z'))[0]).toBe('abstract:next');
    expect(summary(utc('2027-01-23T05:00:00Z')).slice(0, 2)).toEqual([
      'abstract:past',
      'notification:next',
    ]);
  });

  it('marks the event next while it is happening and past once it ends', () => {
    expect(summary(utc('2027-05-30T12:00:00Z')).at(-1)).toBe('event:next');
    expect(summary(utc('2027-06-04T00:00:00Z'))).toEqual([
      'abstract:past',
      'notification:past',
      'paper:past',
      'event:past',
    ]);
  });

  it('carries the deadline time zone and the event range', () => {
    const rows = keyDates(event, utc('2026-12-06T00:00:00Z'));
    expect(rows[0]).toMatchObject({
      timeZone: 'America/New_York',
      until: utc('2027-01-23T04:59:59.999Z'),
    });
    expect(rows.find((row) => row.kind === 'notification')?.timeZone).toBeUndefined();
    expect(rows.at(-1)).toMatchObject({ date: '2027-05-25', endDate: '2027-06-03' });
  });

  it('shows only the event row when there is no call for papers', () => {
    expect(keyDates({ dates: event.dates }, utc('2026-12-06T00:00:00Z'))).toHaveLength(1);
  });
});
