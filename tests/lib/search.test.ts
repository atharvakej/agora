import { describe, expect, it } from 'vitest';
import { createSearch } from '@/lib/search';

const search = createSearch([
  {
    id: 'asa-2027',
    title: '122nd ASA Annual Meeting',
    shortName: 'ASA 2027',
    organizer: 'American Sociological Association',
    tags: ['annual-meeting'],
    location: { city: 'Chicago', country: 'United States' },
  },
  {
    id: 'bsa-2027',
    title: 'BSA Annual Conference 2027',
    shortName: 'BSA 2027',
    organizer: 'British Sociological Association',
    tags: ['annual-meeting'],
    location: { city: 'Manchester', country: 'United Kingdom' },
  },
]);

describe('createSearch', () => {
  it('returns null for an empty query', () => {
    expect(search('   ')).toBeNull();
  });

  it('matches acronyms, organizers, and cities', () => {
    expect(search('ASA')).toContain('asa-2027');
    expect([...(search('British') ?? [])]).toEqual(['bsa-2027']);
    expect([...(search('manchester') ?? [])]).toEqual(['bsa-2027']);
  });

  it('tolerates small typos', () => {
    expect(search('Sociologcal')?.size).toBe(2);
  });
});
