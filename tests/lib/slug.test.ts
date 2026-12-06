import { describe, expect, it } from 'vitest';
import { SlugSchema } from '@/lib/schema/common';
import { isSlug, MAX_SLUG_LENGTH } from '@/lib/slug';

describe('isSlug', () => {
  it('accepts lowercase kebab-case up to the length limit', () => {
    expect(isSlug('asa-2027')).toBe(true);
    expect(isSlug('a'.repeat(MAX_SLUG_LENGTH))).toBe(true);
    expect(isSlug('a'.repeat(MAX_SLUG_LENGTH + 1))).toBe(false);
  });

  it('rejects anything else', () => {
    for (const value of ['', 'ASA-2027', 'asa_2027', '-asa', 'asa-', 'asa--2027', 'a b', 'é']) {
      expect(isSlug(value)).toBe(false);
    }
  });

  it('matches the schema used for event files', () => {
    for (const value of ['asa-2027', 'Bad', 'a--b', 'x1-y2']) {
      expect(SlugSchema.safeParse(value).success).toBe(isSlug(value));
    }
  });
});
