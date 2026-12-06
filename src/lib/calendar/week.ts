/** First day of the week as date-fns numbers it: 0 for Sunday through 6 for Saturday. */
export type WeekStartsOn = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Older engines expose a `weekInfo` getter instead of `getWeekInfo()`; both number days 1 to 7. */
interface WeekInfoSource {
  getWeekInfo?: () => { firstDay: number };
  weekInfo?: { firstDay: number };
}

const MONDAY: WeekStartsOn = 1;

/**
 * The locale's first day of the week, defaulting to the runtime's locale. Intl numbers days 1
 * (Monday) to 7 (Sunday), so `firstDay % 7` maps Sunday to date-fns' 0. Falls back to Monday when
 * the locale is invalid or the engine has no week data.
 */
export function detectWeekStartsOn(locale?: string): WeekStartsOn {
  let firstDay: number | undefined;
  try {
    const source: WeekInfoSource = new Intl.Locale(
      locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
    );
    firstDay = (source.getWeekInfo?.() ?? source.weekInfo)?.firstDay;
  } catch {
    return MONDAY;
  }
  return firstDay !== undefined && Number.isInteger(firstDay) && firstDay >= 1 && firstDay <= 7
    ? ((firstDay % 7) as WeekStartsOn)
    : MONDAY;
}
