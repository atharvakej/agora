import { addDays, weekdayOf } from './days';
import { firstDayOf, lastDayOf, monthOf } from './month';
import type { WeekStartsOn } from './week';

export interface GridDay {
  /** ISO date, `YYYY-MM-DD`. */
  date: string;
  /** False for the spillover days from the months before and after. */
  inMonth: boolean;
  /** Whether this is the visitor's local date. */
  today: boolean;
}

/**
 * The whole weeks covering `month` (four to six), starting on `weekStartsOn`. `today` is the
 * visitor's local date (see `localDate`).
 */
export function monthGrid(month: string, weekStartsOn: WeekStartsOn, today: string): GridDay[][] {
  const first = firstDayOf(month);
  const last = lastDayOf(month);
  const start = addDays(first, -((weekdayOf(first) - weekStartsOn + 7) % 7));
  const end = addDays(last, 6 - ((weekdayOf(last) - weekStartsOn + 7) % 7));

  const weeks: GridDay[][] = [];
  for (let date = start; date <= end;) {
    const week: GridDay[] = [];
    for (let column = 0; column < 7; column += 1) {
      week.push({ date, inMonth: monthOf(date) === month, today: date === today });
      date = addDays(date, 1);
    }
    weeks.push(week);
  }
  return weeks;
}
