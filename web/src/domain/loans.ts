// Reducing-balance loans with monthly interest. Lenders that charge daily
// interest differ slightly; a balance from their statement re-aligns the plan.
import { mulDiv } from './money.ts';
import type { IsoDate } from './dates.ts';
import { addMonths, dayOf } from './dates.ts';

/** Yearly rate in millionths: 8.5% is 85,000. */
export type YearlyRate = number;

const MAX_MONTHS = 600;

export class LoanError extends Error {}

export const monthInterest = (balance: number, rate: YearlyRate): number => mulDiv(balance, rate, 12_000_000);

/** The exact payment, before rounding. */
function annuity(balance: number, rate: YearlyRate, months: number): number {
  const r = rate / 12_000_000;
  return r === 0 ? balance / months : (balance * r) / (1 - (1 + r) ** -months);
}

/** Rounded up to a whole rupee, as lenders do, so the last payment is the smaller one. */
export function emiFor(balance: number, rate: YearlyRate, months: number): number {
  if (!(balance > 0)) throw new LoanError('Enter the loan amount.');
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) throw new LoanError('The loan must last between 1 month and 50 years.');
  if (!(rate >= 0 && rate <= 1_000_000)) throw new LoanError('Enter a yearly rate between 0% and 100%.');
  return Math.ceil(annuity(balance, rate, months) / 100 - 1e-7) * 100;
}

/** Works out the yearly rate from the months left. */
export function rateFor(balance: number, emi: number, months: number): YearlyRate {
  if (emi * months < balance) {
    throw new LoanError('These payments add up to less than the amount left. Check the EMI and the months left.');
  }
  let low = 0;
  let high = 1_000_000;
  if (annuity(balance, high, months) < emi) throw new LoanError('That works out to more than 100% a year. Check the figures.');
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (annuity(balance, middle, months) > emi) high = middle;
    else low = middle;
  }
  return low;
}

export type LoanEvent =
  /** Paid on top of the EMI. */
  | { type: 'extra'; date: IsoDate; amount: number; then: 'shorter' | 'smaller_emi' }
  | { type: 'rate'; date: IsoDate; rate: YearlyRate; keep: 'emi' | 'months' }
  /** The month's interest is added to the loan. */
  | { type: 'missed'; date: IsoDate };

export interface LoanTerms {
  balance: number;
  rate: YearlyRate;
  emi: number;
  nextDue: IsoDate;
  /** The day first chosen, when `nextDue` fell in a shorter month. */
  dueDay?: number;
}

export interface Instalment {
  date: IsoDate;
  payment: number;
  interest: number;
  principal: number;
  extra: number;
  /** Left on the loan afterwards. */
  balance: number;
  missed: boolean;
}

export interface LoanPlan {
  rows: Instalment[];
  totalInterest: number;
  months: number;
  payoff: IsoDate;
}

function requirePayable(balance: number, rate: YearlyRate, emi: number): void {
  if (emi <= monthInterest(balance, rate)) {
    throw new LoanError('This EMI does not cover the monthly interest, so the loan would never be paid off. Check the amount, rate and EMI.');
  }
}

function monthsLeft(balance: number, rate: YearlyRate, emi: number): number {
  requirePayable(balance, rate, emi);
  let months = 0;
  for (let left = balance; left > 0; months++) {
    if (months >= MAX_MONTHS) throw new LoanError('At this EMI the loan would take more than 50 years.');
    left -= Math.min(left, emi - monthInterest(left, rate));
  }
  return months;
}

export function planLoan(terms: LoanTerms, events: readonly LoanEvent[] = []): LoanPlan {
  let { balance, rate, emi } = terms;
  if (!(balance > 0)) throw new LoanError('Enter the amount left on the loan.');
  if (!(emi > 0)) throw new LoanError('Enter the monthly EMI.');
  requirePayable(balance, rate, emi);
  const waiting = events.filter((e) => e.type !== 'missed').sort((a, b) => a.date.localeCompare(b.date));
  const missed = new Set(events.flatMap((e) => (e.type === 'missed' ? [e.date.slice(0, 7)] : [])));
  const rows: Instalment[] = [];
  let totalInterest = 0;

  while (balance > 0) {
    if (rows.length >= MAX_MONTHS) throw new LoanError('At this EMI the loan would take more than 50 years.');
    const date = addMonths(terms.nextDue, rows.length, terms.dueDay ?? dayOf(terms.nextDue));
    let extra = 0;
    while (waiting[0] && waiting[0].date < date) {
      const event = waiting.shift()!;
      if (event.type === 'extra') {
        const paid = Math.min(event.amount, balance);
        const months = event.then === 'smaller_emi' ? monthsLeft(balance, rate, emi) : 0;
        balance -= paid;
        extra += paid;
        if (months && balance > 0) emi = emiFor(balance, rate, months);
      } else if (event.type === 'rate') {
        const months = event.keep === 'months' ? monthsLeft(balance, rate, emi) : 0;
        rate = event.rate;
        if (months) emi = emiFor(balance, rate, months);
        requirePayable(balance, rate, emi);
      }
    }
    const interest = monthInterest(balance, rate);
    const skip = missed.has(date.slice(0, 7));
    if (!skip && balance > 0) requirePayable(balance, rate, emi);
    const payment = skip ? 0 : Math.min(emi, balance + interest);
    balance += interest - payment;
    totalInterest += interest;
    rows.push({ date, payment, interest, principal: Math.max(0, payment - interest), extra, balance, missed: skip });
  }
  return { rows, totalInterest, months: rows.length, payoff: rows.at(-1)!.date };
}

/** The next payment, already split. The person confirms it; nothing posts by itself. */
export function nextPayment(terms: LoanTerms): { principal: number; interest: number } {
  requirePayable(terms.balance, terms.rate, terms.emi);
  const interest = monthInterest(terms.balance, terms.rate);
  return { interest, principal: Math.min(terms.emi - interest, terms.balance) };
}
