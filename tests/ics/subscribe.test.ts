import { describe, expect, it } from 'vitest';
import { subscriptionLinks } from '@/lib/ics';

describe('subscriptionLinks', () => {
  it('leads with the https URL and derives webcal and Google links from it', () => {
    const links = subscriptionLinks('https://atharvakej.github.io/agora/calendar/sociology.ics');
    expect(links).toEqual({
      https: 'https://atharvakej.github.io/agora/calendar/sociology.ics',
      webcal: 'webcal://atharvakej.github.io/agora/calendar/sociology.ics',
      google:
        'https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fatharvakej.github.io%2Fagora%2Fcalendar%2Fsociology.ics',
    });
    const cid = new URL(links.google).searchParams.get('cid');
    expect(cid).toBe(links.webcal);
  });
});
