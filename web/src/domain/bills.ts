import type { IsoDate } from './dates.ts';
import { addDays, addMonths, daysBetween } from './dates.ts';

export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface Bill {
  id: string;
  name: string;
  amount: number;
  accountId: string;
  categoryId: string;
  frequency: Frequency;
  nextDue: IsoDate;
  /** The day of the month first chosen, so 31 stays 31 after February. */
  dueDay: number;
  remindDays: number;
  paused?: boolean;
  lastPaid?: IsoDate;
}

const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

export const followingDue = (bill: Pick<Bill, 'frequency' | 'nextDue' | 'dueDay'>): IsoDate =>
  bill.frequency === 'weekly' ? addDays(bill.nextDue, 7) : addMonths(bill.nextDue, MONTHS[bill.frequency], bill.dueDay);

/** Moves the bill on by one period. The screen then offers to record the expense. */
export const markPaid = (bill: Bill, paidOn: IsoDate): Bill => ({ ...bill, lastPaid: paidOn, nextDue: followingDue(bill) });

/** Overdue bills first, then those inside their reminder window. */
export function billsToShow(bills: readonly Bill[], today: IsoDate, withinDays?: number): { bill: Bill; days: number }[] {
  return bills
    .filter((bill) => !bill.paused)
    .map((bill) => ({ bill, days: daysBetween(today, bill.nextDue) }))
    .filter(({ bill, days }) => days <= (withinDays ?? bill.remindDays))
    .sort((a, b) => a.days - b.days);
}
