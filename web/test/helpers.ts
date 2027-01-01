import type { Account, Entry, Expense, Income, LiveEntry, LoanPayment, Refund, Trade, Transfer } from '../src/domain/types.ts';

let n = 0;
const base = (date: string) => {
  n++;
  return { id: `e${n}`, date, createdAt: `2026-01-01T00:00:${String(n).padStart(6, '0')}`, source: 'form' as const, description: '' };
};
export const rs = (rupees: number) => Math.round(rupees * 100);
export const account = (id: string, kind: Account['kind'], opening = 0, extra: Partial<Account> = {}): Account =>
  ({ id, name: id, kind, currency: 'INR', opening, openingDate: '2026-01-01', ...extra });

const DAY = '2026-12-05';
export const expense = (accountId: string, amount: number, categoryId = 'food.groceries', date = DAY, extra: Partial<Expense> = {}): Expense =>
  ({ ...base(date), kind: 'expense', accountId, amount, categoryId, ...extra });
export const income = (accountId: string, amount: number, categoryId = 'income.salary', date = DAY, extra: Partial<Income> = {}): Income =>
  ({ ...base(date), kind: 'income', accountId, amount, categoryId, ...extra });
export const refund = (accountId: string, amount: number, categoryId = 'food.groceries', date = DAY, extra: Partial<Refund> = {}): Refund =>
  ({ ...base(date), kind: 'refund', accountId, amount, categoryId, ...extra });
export const transfer = (accountId: string, toAccountId: string, amount: number, received = amount, date = DAY, extra: Partial<Transfer> = {}): Transfer =>
  ({ ...base(date), kind: 'transfer', accountId, toAccountId, amount, received, ...extra });
export const loanPayment = (accountId: string, loanId: string, principal: number, interest: number, date = DAY): LoanPayment =>
  ({ ...base(date), kind: 'loan_payment', accountId, loanId, principal, interest });
export const trade = (kind: 'buy' | 'sell', assetId: string, units: number, gross: number, fee = 0, date = DAY, accountId = 'broker', extra: Partial<Trade> = {}): Trade =>
  ({ ...base(date), kind, assetId, units: Math.round(units * 1e8), gross, fee, accountId, ...extra });
export const undo = (entry: LiveEntry, date = '2026-12-06'): Entry =>
  ({ ...base(date), kind: 'reversal', id: `rev_${entry.id}`, originalId: entry.id });
export const at = { date: '2026-12-06', createdAt: '2026-12-06T10:00:00Z' };
