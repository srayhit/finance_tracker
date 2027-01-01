// Dates are plain YYYY-MM-DD text, so time zones can never shift an entry.

export type IsoDate = string;

const DAY = 86_400_000;
const toTime = (date: IsoDate): number => Date.parse(date + 'T00:00:00Z');
const fromTime = (time: number): IsoDate => new Date(time).toISOString().slice(0, 10);

export function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toTime(value)) && fromTime(toTime(value)) === value;
}

export const addDays = (date: IsoDate, days: number): IsoDate => fromTime(toTime(date) + days * DAY);
export const daysBetween = (from: IsoDate, to: IsoDate): number => Math.round((toTime(to) - toTime(from)) / DAY);
export const weekday = (date: IsoDate): number => new Date(toTime(date)).getUTCDay();
export const dayOf = (date: IsoDate): number => Number(date.slice(8, 10));

/** A day in a month, moved back to the last day when the month is too short. */
export function clampedDate(year: number, month: number, day: number): IsoDate {
  const y = year + Math.floor((month - 1) / 12);
  const m = ((month - 1) % 12 + 12) % 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fromTime(Date.UTC(y, m, Math.min(day, last)));
}

/** `day` is the day the person first chose, so 31 Jan → 28 Feb → 31 Mar. */
export function addMonths(date: IsoDate, months: number, day = dayOf(date)): IsoDate {
  return clampedDate(Number(date.slice(0, 4)), Number(date.slice(5, 7)) + months, day);
}

export interface Period {
  start: IsoDate;
  /** First day after the period. */
  end: IsoDate;
}

/** The budget month containing `date`, for people whose month starts on, say, payday. */
export function monthPeriod(date: IsoDate, startDay = 1): Period {
  const first = date.slice(0, 8) + '01';
  const start = addMonths(first, 0, startDay);
  return date >= start
    ? { start, end: addMonths(first, 1, startDay) }
    : { start: addMonths(first, -1, startDay), end: start };
}

export const inPeriod = (date: IsoDate, period: Period): boolean => date >= period.start && date < period.end;
