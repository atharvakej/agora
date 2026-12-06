import { afterEach, describe, expect, it } from 'vitest';
import { detectWeekStartsOn } from '@/lib/calendar/week';

const RealLocale = Intl.Locale;

function replaceLocale(implementation: unknown) {
  Object.defineProperty(Intl, 'Locale', { value: implementation, configurable: true });
}

afterEach(() => replaceLocale(RealLocale));

describe('detectWeekStartsOn', () => {
  it('maps Intl Sunday (7) to 0 for Sunday locales', () => {
    expect(detectWeekStartsOn('en-US')).toBe(0);
    expect(detectWeekStartsOn('en')).toBe(0);
  });

  it('returns 1 for Monday locales', () => {
    expect(detectWeekStartsOn('en-GB')).toBe(1);
    expect(detectWeekStartsOn('de-DE')).toBe(1);
  });

  it('returns 6 for Saturday locales', () => {
    expect(detectWeekStartsOn('ar-EG')).toBe(6);
  });

  it('falls back to Monday for an invalid language tag', () => {
    expect(detectWeekStartsOn('not a locale!!')).toBe(1);
    expect(detectWeekStartsOn('')).toBe(1);
  });

  it('defaults to the runtime locale', () => {
    const runtime = new Intl.DateTimeFormat().resolvedOptions().locale;
    expect(detectWeekStartsOn()).toBe(detectWeekStartsOn(runtime));
  });

  it('prefers getWeekInfo() and maps every Intl day', () => {
    const days: number[] = [];
    for (let firstDay = 1; firstDay <= 7; firstDay += 1) {
      replaceLocale(
        class {
          getWeekInfo = () => ({ firstDay });
          weekInfo = { firstDay: 3 };
        },
      );
      days.push(detectWeekStartsOn('xx'));
    }
    expect(days).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it('uses the older weekInfo getter when getWeekInfo is missing', () => {
    replaceLocale(
      class {
        weekInfo = { firstDay: 7 };
      },
    );
    expect(detectWeekStartsOn('xx')).toBe(0);
  });

  it('falls back to Monday without week data or with an out-of-range day', () => {
    replaceLocale(class {});
    expect(detectWeekStartsOn('xx')).toBe(1);
    for (const firstDay of [0, 8, 2.5, Number.NaN]) {
      replaceLocale(
        class {
          weekInfo = { firstDay };
        },
      );
      expect(detectWeekStartsOn('xx')).toBe(1);
    }
  });
});
