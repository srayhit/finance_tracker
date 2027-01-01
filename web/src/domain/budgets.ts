import type { Currency } from './money.ts';
import type { IsoDate, Period } from './dates.ts';
import { inPeriod, monthPeriod } from './dates.ts';
import type { MoneyLine } from './ledger.ts';
import type { CategoryBook } from './categories.ts';

export interface Budget {
  id: string;
  scope: { type: 'overall' } | { type: 'group' | 'category' | 'account'; id: string };
  /** A home-currency budget counts all spending. Any other counts only accounts in that currency. */
  currency: Currency;
  amount: number;
  /** Every month, or one month written YYYY-MM. */
  month: 'every' | string;
  warnAt: number;
}

export interface BudgetStatus {
  spent: number;
  left: number;
  used: number;
  state: 'ok' | 'close' | 'over';
  /** Entries that could not be counted because no exchange rate was saved. */
  missingRates: number;
}

export function budgetPeriod(budget: Budget, today: IsoDate, monthStart = 1): Period {
  if (budget.month === 'every') return monthPeriod(today, monthStart);
  // The period that starts in the named month.
  const late = monthPeriod(`${budget.month}-28`, monthStart);
  return late.start.startsWith(budget.month) ? late : monthPeriod(late.end, monthStart);
}

export function budgetStatus(
  budget: Budget, spending: readonly MoneyLine[], categories: CategoryBook,
  options: { today: IsoDate; monthStart?: number; home?: Currency },
): BudgetStatus {
  const { today, monthStart = 1, home = 'INR' } = options;
  const period = budgetPeriod(budget, today, monthStart);
  const { scope } = budget;
  let spent = 0;
  let missingRates = 0;
  for (const line of spending) {
    if (!inPeriod(line.date, period)) continue;
    if (scope.type === 'account' && line.accountId !== scope.id) continue;
    if (scope.type === 'category' && categories.resolve(line.categoryId) !== categories.resolve(scope.id)) continue;
    if (scope.type === 'group' && categories.find(line.categoryId)?.groupId !== scope.id) continue;
    if (budget.currency !== home) {
      if (line.currency === budget.currency) spent += line.amount;
    } else if (line.home === null) missingRates++;
    else spent += line.home;
  }
  const used = spent / budget.amount;
  const state = spent > budget.amount ? 'over' : used * 100 >= budget.warnAt ? 'close' : 'ok';
  return { spent, left: budget.amount - spent, used, state, missingRates };
}
