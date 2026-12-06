import { DAY_MS } from '@/lib/time/deadline';

export const CRLF = '\r\n';
const MAX_LINE_OCTETS = 75;
const TEXT_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ALL_CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Escapes a TEXT value (RFC 5545 section 3.3.11): backslash, semicolon, comma, and newline.
 * Line breaks are normalized to `\n` and other control characters are dropped first.
 */
export function escapeText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(TEXT_CONTROL_CHARS, '')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\n/g, '\\n');
}

/** Non-TEXT values (URI, UID, durations) are never escaped, only kept on a single line. */
export function cleanValue(value: string): string {
  return value.replace(ALL_CONTROL_CHARS, '');
}

export const textProperty = (name: string, value: string) => `${name}:${escapeText(value)}`;
export const valueProperty = (name: string, value: string) => `${name}:${cleanValue(value)}`;

function utf8Octets(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
}

/**
 * Folds a content line at 75 UTF-8 octets (RFC 5545 section 3.1). Continuation lines start with
 * one space, so they carry at most 74 octets of content. Iterating by code point keeps multi-byte
 * characters and surrogate pairs whole.
 */
export function foldLine(line: string): string {
  let folded = '';
  let current = '';
  let octets = 0;
  let limit = MAX_LINE_OCTETS;
  for (const char of line) {
    const size = utf8Octets(char);
    if (octets + size > limit) {
      folded += `${current}${CRLF} `;
      current = '';
      octets = 0;
      limit = MAX_LINE_OCTETS - 1;
    }
    current += char;
    octets += size;
  }
  return folded + current;
}

/** Joins unfolded content lines into a file body: each line folded and terminated by CRLF. */
export function serializeLines(lines: readonly string[]): string {
  return lines.map((line) => `${foldLine(line)}${CRLF}`).join('');
}

function assertIsoDate(isoDate: string): void {
  if (!ISO_DATE.test(isoDate)) throw new Error(`invalid ISO date "${isoDate}"`);
}

/** "2027-08-06" to the DATE value "20270806". */
export function formatDate(isoDate: string): string {
  assertIsoDate(isoDate);
  return isoDate.replaceAll('-', '');
}

/** Epoch ms to the UTC DATE-TIME value "20270226T050000Z" (whole seconds). */
export function formatDateTime(at: number): string {
  return new Date(at)
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');
}

/** Adds whole days to an ISO date in UTC, so the result never depends on the local zone. */
export function addDays(isoDate: string, days: number): string {
  assertIsoDate(isoDate);
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
