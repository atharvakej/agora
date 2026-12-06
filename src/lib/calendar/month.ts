import { TZDate } from '@date-fns/tz';

/** Months are `YYYY-MM` strings, which sort and compare chronologically as plain strings. */
export const FIRST_MONTH = '2000-01';
export const LAST_MONTH = '2100-12';

const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

const pad = (value: number) => String(value).padStart(2, '0');

/** A valid `YYYY-MM` between 2000-01 and 2100-12, or null. */
export function parseMonth(value: string | null | undefined): string | null {
  const match = value ? MONTH_PATTERN.exec(value) : null;
  if (!match) return null;
  const month = Number(match[2]);
  const key = `${match[1]}-${match[2]}`;
  return month >= 1 && month <= 12 && key >= FIRST_MONTH && key <= LAST_MONTH ? key : null;
}

const yearOf = (month: string) => Number(month.slice(0, 4));
const indexOf = (month: string) => Number(month.slice(5, 7)) - 1;

export function shiftMonth(month: string, delta: number): string {
  const total = yearOf(month) * 12 + indexOf(month) + delta;
  return `${Math.floor(total / 12)}-${pad((((total % 12) + 12) % 12) + 1)}`;
}

/** Keeps navigation inside the range the URL accepts. */
export function clampMonth(month: string): string {
  if (month < FIRST_MONTH) return FIRST_MONTH;
  return month > LAST_MONTH ? LAST_MONTH : month;
}

export const monthOf = (isoDate: string) => isoDate.slice(0, 7);
export const firstDayOf = (month: string) => `${month}-01`;

export function lastDayOf(month: string): string {
  const days = new Date(Date.UTC(yearOf(month), indexOf(month) + 1, 0)).getUTCDate();
  return `${month}-${pad(days)}`;
}

/** The calendar date at `now` in `timeZone`, or in the runtime's local zone when omitted. */
export function localDate(now: number, timeZone?: string): string {
  const date = timeZone ? new TZDate(now, timeZone) : new Date(now);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
