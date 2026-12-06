import { describe, expect, it } from 'vitest';
import {
  addDays,
  cleanValue,
  escapeText,
  foldLine,
  formatDate,
  formatDateTime,
  serializeLines,
} from '@/lib/ics/format';
import { octets } from './helpers';

describe('escapeText', () => {
  it('escapes backslash, semicolon, comma, and newline', () => {
    expect(escapeText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
  });

  it('normalizes CRLF and lone CR to newlines before escaping', () => {
    expect(escapeText('one\r\ntwo\rthree')).toBe('one\\ntwo\\nthree');
  });

  it('strips control characters but keeps tabs', () => {
    expect(escapeText('a\u0000b\u0008c\u000Bd\u000Ce\u000Ef\u001Fg\u007Fh\ti')).toBe('abcdefgh\ti');
  });

  it('leaves colons, quotes, and non-ASCII text alone', () => {
    expect(escapeText('Theme: "Société" 🎓')).toBe('Theme: "Société" 🎓');
  });
});

describe('cleanValue', () => {
  it('keeps commas and semicolons in URIs unescaped and drops line breaks', () => {
    expect(cleanValue('https://example.org/a?x=1,2;y=3\r\nX-INJECTED:1')).toBe(
      'https://example.org/a?x=1,2;y=3X-INJECTED:1',
    );
  });
});

describe('foldLine', () => {
  const continuation = (parts: string[]) =>
    parts.map((part, i) => (i === 0 ? part : part.slice(1))).join('');

  it('leaves lines of up to 75 octets alone', () => {
    const line = 'x'.repeat(75);
    expect(foldLine(line)).toBe(line);
  });

  it('folds at 75 octets, then 74 content octets per continuation line', () => {
    const parts = foldLine('x'.repeat(200)).split('\r\n');
    expect(parts.map(octets)).toEqual([75, 75, 52]);
    expect(parts.slice(1).every((part) => part.startsWith(' '))).toBe(true);
    expect(continuation(parts)).toBe('x'.repeat(200));
  });

  it('counts UTF-8 octets, not UTF-16 code units', () => {
    expect(foldLine(`${'a'.repeat(74)}é`)).toBe(`${'a'.repeat(74)}\r\n é`);
    expect(foldLine(`${'a'.repeat(73)}é`)).toBe(`${'a'.repeat(73)}é`);
  });

  it('never splits a surrogate pair', () => {
    expect(foldLine(`${'a'.repeat(73)}😀`)).toBe(`${'a'.repeat(73)}\r\n 😀`);
    expect(foldLine(`${'a'.repeat(71)}😀`)).toBe(`${'a'.repeat(71)}😀`);
  });

  it('keeps every physical line within 75 octets for mixed accented, CJK, and emoji text', () => {
    const line = `DESCRIPTION:${'Sociología é 社会学 👩‍🔬🎓 '.repeat(12)}`;
    const parts = foldLine(line).split('\r\n');
    expect(parts.length).toBeGreaterThan(3);
    for (const part of parts) {
      expect(octets(part)).toBeLessThanOrEqual(75);
      expect(part.isWellFormed()).toBe(true);
    }
    expect(continuation(parts)).toBe(line);
  });
});

describe('serializeLines', () => {
  it('terminates every line, including the last, with CRLF', () => {
    expect(serializeLines(['BEGIN:VCALENDAR', 'END:VCALENDAR'])).toBe(
      'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n',
    );
  });
});

describe('date values', () => {
  it('formats DATE values', () => {
    expect(formatDate('2027-08-06')).toBe('20270806');
    expect(() => formatDate('2027-8-6')).toThrow('invalid ISO date');
  });

  it('formats UTC DATE-TIME values in whole seconds', () => {
    expect(formatDateTime(Date.parse('2027-02-26T05:00:00.000Z'))).toBe('20270226T050000Z');
    expect(formatDateTime(Date.parse('2026-12-06T10:15:42.987Z'))).toBe('20261206T101542Z');
  });

  it('adds days across month, year, and leap-day boundaries', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
  });
});
