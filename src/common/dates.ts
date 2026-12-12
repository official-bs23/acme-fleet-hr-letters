/** A calendar date written as YYYY-MM-DD. */
export type IsoDate = string;

export const BUSINESS_TIME_ZONE = 'Asia/Dhaka';

/** Friday (5) and Saturday (6) are the weekend. */
const WEEKEND_DAYS = new Set([5, 6]);
const DAY_MS = 86_400_000;

const dhakaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar date in Dhaka at the given instant. */
export function toDhakaDate(instant: Date): IsoDate {
  return dhakaFormatter.format(instant);
}

function toUtcMidnight(date: IsoDate): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function fromUtcMidnight(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMidnight(toUtcMidnight(date) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMidnight(to) - toUtcMidnight(from)) / DAY_MS);
}

export function dayOfWeek(date: IsoDate): number {
  return new Date(toUtcMidnight(date)).getUTCDay();
}

export function isWorkingDay(date: IsoDate): boolean {
  return !WEEKEND_DAYS.has(dayOfWeek(date));
}

/** Working days d with from < d <= to. Zero when `to` is not after `from`. */
export function workingDaysBetween(from: IsoDate, to: IsoDate): number {
  let count = 0;
  for (let day = addDays(from, 1); day <= to; day = addDays(day, 1)) {
    if (isWorkingDay(day)) count += 1;
  }
  return count;
}

/** The date reached after counting `n` working days forward from `date`. */
export function addWorkingDays(date: IsoDate, n: number): IsoDate {
  let day = date;
  let remaining = n;
  while (remaining > 0) {
    day = addDays(day, 1);
    if (isWorkingDay(day)) remaining -= 1;
  }
  return day;
}

/** Working days counted back from (and including) `to` until `n` are covered. */
export function subtractWorkingDays(to: IsoDate, n: number): IsoDate {
  let day = to;
  let remaining = n;
  while (remaining > 0) {
    if (isWorkingDay(day)) remaining -= 1;
    if (remaining > 0) day = addDays(day, -1);
  }
  return day;
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toUtcMidnight(value);
  return !Number.isNaN(ms) && fromUtcMidnight(ms) === value;
}

/** The UTC instant at which a Dhaka calendar date begins (Dhaka has no daylight saving). */
export function dhakaStartOfDay(date: IsoDate): Date {
  return new Date(`${date}T00:00:00+06:00`);
}
