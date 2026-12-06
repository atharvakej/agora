import { describe, expect, it } from 'vitest';
import { normalizeUrl } from '@/lib/url';

describe('normalizeUrl', () => {
  it('ignores protocol, www, trailing slash, fragment, and tracking params', () => {
    expect(normalizeUrl('https://www.Example.org/Conf/?utm_source=x#top')).toBe('example.org/Conf');
    expect(normalizeUrl('http://example.org/Conf')).toBe('example.org/Conf');
  });

  it('keeps meaningful query params in a stable order', () => {
    expect(normalizeUrl('https://example.org/cfp?id=2&cat=soc')).toBe(
      'example.org/cfp?cat=soc&id=2',
    );
  });

  it('falls back to a trimmed lowercase string for non-URLs', () => {
    expect(normalizeUrl('  Not A URL ')).toBe('not a url');
  });
});
