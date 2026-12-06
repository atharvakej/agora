import { laterDate } from './days';
import { compareEntries, type CalendarEntry } from './entries';
import { firstDayOf, lastDayOf } from './month';

export interface AgendaDay {
  date: string;
  today: boolean;
  entries: CalendarEntry[];
}

/**
 * The days of `month` that have entries, in order. Deadlines sit on their official date; each
 * conference appears once, on the later of its start date and the first day of the month.
 */
export function agendaDays(
  entries: readonly CalendarEntry[],
  month: string,
  today: string,
): AgendaDay[] {
  const first = firstDayOf(month);
  const last = lastDayOf(month);
  const days = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    if (entry.type === 'conference' && (entry.end < first || entry.start > last)) continue;
    const date = entry.type === 'deadline' ? entry.date : laterDate(entry.start, first);
    if (date < first || date > last) continue;
    days.set(date, [...(days.get(date) ?? []), entry]);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, today: date === today, entries: list.sort(compareEntries) }));
}
