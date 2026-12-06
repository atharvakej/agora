/** Lowercase kebab-case, the format of event, discipline, and subfield ids. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Longest id accepted from URLs and browser storage. */
export const MAX_SLUG_LENGTH = 128;

export function isSlug(value: string): boolean {
  return value.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(value);
}
