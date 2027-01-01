import type { Currency } from './money.ts';
import { convert } from './money.ts';
import type { IsoDate } from './dates.ts';
import { daysBetween, isDate } from './dates.ts';
import type { Account, Entry, LiveEntry, Reversal, Trade, Transfer } from './types.ts';
import { BUILT_IN, type CategoryBook } from './categories.ts';
import { checkTrades } from './holdings.ts';
import { redact } from './privacy.ts';
import { similarity } from './text.ts';

/**
 * Entries that count. A reversed entry and its reversal both drop out, so a
 * mistake disappears from every month's totals and balances alike. The history
 * keeps both. Order of arrival and repeated copies make no difference.
 */
export function live(entries: readonly Entry[]): LiveEntry[] {
  const reversed = new Set(entries.flatMap((e) => (e.kind === 'reversal' ? [e.originalId] : [])));
  const seen = new Set<string>();
  const result: LiveEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'reversal' || reversed.has(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    result.push(entry);
  }
  return result;
}

/** How one entry changes each account, in that account's own currency. */
export function effects(entry: LiveEntry): [accountId: string, change: number][] {
  switch (entry.kind) {
    case 'expense':
      return [[entry.accountId, -(entry.amount + (entry.fee ?? 0))]];
    case 'income':
    case 'refund':
    case 'adjustment':
      return [[entry.accountId, entry.amount]];
    case 'transfer':
      return [
        [entry.accountId, -(entry.amount + (entry.fee ?? 0))],
        [entry.toAccountId, entry.received],
      ];
    case 'loan_payment':
      return [
        [entry.accountId, -(entry.principal + entry.interest + (entry.fee ?? 0))],
        [entry.loanId, entry.principal],
      ];
    case 'buy':
      return [[entry.accountId, -(entry.gross + (entry.fee ?? 0))]];
    case 'sell':
      return [[entry.accountId, entry.gross - (entry.fee ?? 0)]];
  }
}

export function balances(accounts: readonly Account[], entries: readonly Entry[], asOf?: IsoDate): Map<string, number> {
  const result = new Map(accounts.map((a) => [a.id, a.opening]));
  for (const entry of live(entries)) {
    if (asOf && entry.date > asOf) continue;
    for (const [id, change] of effects(entry)) {
      const before = result.get(id);
      if (before !== undefined) result.set(id, before + change);
    }
  }
  return result;
}

/** An overpaid card has credit; it is not shown as zero. */
export function cardStatus(card: Account, balance: number) {
  const limit = card.creditLimit ?? 0;
  const owed = Math.max(0, -balance);
  return {
    owed,
    credit: Math.max(0, balance),
    available: Math.max(0, limit + balance),
    used: limit ? owed / limit : null,
  };
}

export interface MoneyLine {
  entryId: string;
  date: IsoDate;
  accountId: string;
  categoryId: string;
  currency: Currency;
  /** Refunds are negative spending. */
  amount: number;
  /** Null when the exchange rate is missing. It is never treated as 1. */
  home: number | null;
}

export interface MoneyLines {
  spending: MoneyLine[];
  income: MoneyLine[];
}

/** Buying assets, moving money, paying a card and repaying principal are not spending. */
export function moneyLines(accounts: readonly Account[], entries: readonly Entry[], home: Currency = 'INR'): MoneyLines {
  const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));
  const out: MoneyLines = { spending: [], income: [] };
  for (const e of live(entries)) {
    const currency = currencyOf.get(e.accountId);
    if (!currency) continue;
    const add = (list: MoneyLine[], categoryId: string, amount: number | undefined) => {
      if (!amount) return;
      const homeAmount = currency === home ? amount : e.homeRate ? convert(amount, currency, home, e.homeRate) : null;
      list.push({ entryId: e.id, date: e.date, accountId: e.accountId, categoryId, currency, amount, home: homeAmount });
    };
    if (e.kind === 'expense') {
      add(out.spending, e.categoryId, e.amount);
      add(out.spending, BUILT_IN.forex, e.fee);
    } else if (e.kind === 'refund') {
      add(out.spending, e.categoryId, -e.amount);
    } else if (e.kind === 'income') {
      add(out.income, e.categoryId, e.amount);
    } else if (e.kind === 'transfer') {
      const crossing = currencyOf.get(e.toAccountId) !== currency;
      add(out.spending, crossing ? BUILT_IN.forex : BUILT_IN.fees, e.fee);
    } else if (e.kind === 'loan_payment') {
      add(out.spending, BUILT_IN.loanInterest, e.interest);
      add(out.spending, BUILT_IN.fees, e.fee);
    }
  }
  return out;
}

/** Adds up lines in the home currency and reports how many had no rate. */
export function totalHome(lines: readonly MoneyLine[]): { total: number; missingRates: number } {
  let total = 0;
  let missingRates = 0;
  for (const line of lines) {
    if (line.home === null) missingRates++;
    else total += line.home;
  }
  return { total, missingRates };
}

export interface Check {
  errors: string[];
  /** Worth telling the person; does not stop them saving. */
  warnings: string[];
}

export interface Book {
  accounts: readonly Account[];
  entries: readonly Entry[];
  categories: CategoryBook;
  today: IsoDate;
  home?: Currency;
}

export function checkEntry(entry: LiveEntry, book: Book): Check {
  const errors: string[] = [];
  const warnings: string[] = [];
  const account = book.accounts.find((a) => a.id === entry.accountId);
  const need = (ok: boolean, message: string) => ok || errors.push(message);
  const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
  const zeroOrMore = (n: number | undefined) => n === undefined || (Number.isSafeInteger(n) && n >= 0);

  if (!isDate(entry.date)) errors.push('Choose a valid date.');
  else if (entry.date > book.today) errors.push('The date cannot be in the future.');
  if (book.entries.some((e) => e.id === entry.id)) errors.push('This entry is already saved.');
  if (!account) return { errors: [...errors, 'Choose one of your accounts.'], warnings };
  need(!account.closed, `${account.name} is closed.`);
  if (entry.date < account.openingDate) {
    warnings.push(`This is before ${account.name}’s opening date, so its opening balance may already include it.`);
  }
  if (account.currency !== (book.home ?? 'INR') && !entry.homeRate) {
    warnings.push('No exchange rate is saved, so combined totals will leave this out until you add one.');
  }
  if ('fee' in entry) need(zeroOrMore(entry.fee), 'The fee cannot be negative.');

  switch (entry.kind) {
    case 'expense':
    case 'income':
    case 'refund': {
      need(positive(entry.amount), 'Enter an amount above zero.');
      const wanted = entry.kind === 'income' ? 'income' : 'expense';
      need(book.categories.find(entry.categoryId)?.type === wanted, 'Choose a category.');
      if (entry.kind === 'expense' && entry.original) {
        need(positive(entry.original.amount), 'The original amount must be above zero.');
        need(entry.original.currency !== account.currency, 'The original amount is only for another currency.');
      }
      if (entry.kind === 'income') need(zeroOrMore(entry.taxWithheld), 'Tax withheld cannot be negative.');
      if (entry.kind === 'refund' && entry.purchaseId) {
        const purchase = live(book.entries).find((e) => e.id === entry.purchaseId);
        if (purchase?.kind !== 'expense') errors.push('The original purchase was not found.');
        else {
          const already = live(book.entries).reduce(
            (sum, e) => sum + (e.kind === 'refund' && e.purchaseId === purchase.id ? e.amount : 0), 0);
          const same = book.accounts.find((a) => a.id === purchase.accountId)?.currency === account.currency;
          if (same && already + entry.amount > purchase.amount) warnings.push('The refunds add up to more than the purchase.');
        }
      }
      break;
    }
    case 'transfer':
      checkTransfer(entry, account, book, need, positive);
      break;
    case 'loan_payment': {
      const loan = book.accounts.find((a) => a.id === entry.loanId);
      need(loan?.kind === 'loan', 'Choose a loan.');
      need(!loan || loan.currency === account.currency, 'The loan and account must use the same currency.');
      need(account.kind !== 'loan', 'Pay a loan from a bank, wallet or cash account.');
      need(zeroOrMore(entry.principal) && zeroOrMore(entry.interest) && entry.principal + entry.interest > 0, 'Enter an amount above zero.');
      if (loan && entry.principal > -(balances(book.accounts, book.entries).get(loan.id) ?? 0)) {
        errors.push('That is more than the amount left on the loan.');
      }
      break;
    }
    case 'buy':
    case 'sell':
      need(positive(entry.units), 'Enter a quantity above zero.');
      need(positive(entry.gross), 'Enter an amount above zero.');
      if (entry.kind === 'sell') need((entry.fee ?? 0) <= entry.gross, 'The fee is more than the sale.');
      if (!errors.length) errors.push(...checkTrades([...live(book.entries), entry], entry.assetId));
      break;
    case 'adjustment':
      need(Number.isSafeInteger(entry.amount) && entry.amount !== 0, 'The balance already matches.');
  }
  return { errors, warnings };
}

function checkTransfer(
  entry: Transfer, from: Account, book: Book,
  need: (ok: boolean, message: string) => unknown, positive: (n: number) => boolean,
): void {
  const to = book.accounts.find((a) => a.id === entry.toAccountId);
  need(positive(entry.amount) && positive(entry.received), 'Enter an amount above zero.');
  if (!to) return void need(false, 'Choose where the money goes.');
  need(to.id !== from.id, 'Choose two different accounts.');
  need(!to.closed, `${to.name} is closed.`);
  need(from.kind !== 'loan', 'Money cannot be sent from a loan.');
  need(to.kind !== 'credit_card' || from.kind !== 'credit_card', 'Pay a card from a bank, wallet or cash account.');
  need(to.currency !== from.currency || entry.received === entry.amount, 'The amount received must match. Put any charge in the fee.');
}

/** The ID comes from the original, so two devices cannot reverse it twice. */
export function reverse(entries: readonly Entry[], id: string, reason: string, at: { date: IsoDate; createdAt: string }): Reversal {
  const original = entries.find((e) => e.id === id);
  if (!original) throw new Error('Entry not found.');
  if (original.kind === 'reversal') throw new Error('A reversal cannot be reversed.');
  if (entries.some((e) => e.kind === 'reversal' && e.originalId === id)) throw new Error('This entry has already been reversed.');
  const why = redact(reason);
  if (!why) throw new Error('Say why you are reversing this.');
  if (original.kind === 'buy') {
    const rest = live(entries).filter((e) => e.id !== id);
    if (checkTrades(rest, original.assetId).length) {
      throw new Error('Later sales depend on this purchase. Reverse those first.');
    }
  }
  return {
    kind: 'reversal', id: `rev_${id}`, originalId: id, description: why, source: 'form',
    ...at, ...(original.private ? { private: true } : {}),
  };
}

/** Possible repeats. They are shown to the person and never block saving. */
export function possibleDuplicates(entry: LiveEntry, entries: readonly Entry[], sameAsset: (assetId: string) => boolean = () => false): LiveEntry[] {
  const near = (a: number, b: number, percent: number) => Math.abs(a - b) * 100 <= percent * Math.max(Math.abs(a), Math.abs(b));
  return live(entries).filter((old) => {
    if (old.id === entry.id || old.kind !== entry.kind) return false;
    const days = Math.abs(daysBetween(old.date, entry.date));
    switch (entry.kind) {
      case 'expense':
      case 'income':
      case 'refund': {
        const other = old as typeof entry;
        const [a, b] = [other.description.toLowerCase(), entry.description.toLowerCase()];
        return other.accountId === entry.accountId && days <= 2 && near(other.amount, entry.amount, 2) &&
          (!a || !b || similarity(a, b) >= 85);
      }
      case 'transfer': {
        const other = old as Transfer;
        return other.accountId === entry.accountId && other.toAccountId === entry.toAccountId && days <= 1 && other.amount === entry.amount;
      }
      case 'loan_payment':
        return (old as typeof entry).loanId === entry.loanId && days <= 20;
      case 'buy':
      case 'sell': {
        const other = old as Trade;
        return (other.assetId === entry.assetId || sameAsset(other.assetId)) && days <= 1 &&
          near(other.units, entry.units, 1) && near(other.gross / other.units, entry.gross / entry.units, 1);
      }
      case 'adjustment':
        return false;
    }
  }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
}

export type ReconcileReason = 'bank_charge' | 'interest_earned' | 'other';

/**
 * Explains a gap between the app and the real balance. A charge becomes
 * spending and interest becomes income, so both reach the reports.
 */
export function reconcile(
  account: Account, current: number, actual: number, reason: ReconcileReason,
  base: Pick<LiveEntry, 'id' | 'date' | 'createdAt' | 'source' | 'description'> & { homeRate?: number },
): LiveEntry {
  const gap = actual - current;
  if (!gap) throw new Error('The balance already matches.');
  const common = { ...base, accountId: account.id };
  if (reason === 'bank_charge') {
    if (gap > 0) throw new Error('A charge lowers the balance, but the real balance is higher.');
    return { ...common, kind: 'expense', amount: -gap, categoryId: BUILT_IN.fees };
  }
  if (reason === 'interest_earned') {
    if (gap < 0) throw new Error('Interest raises the balance, but the real balance is lower.');
    return { ...common, kind: 'income', amount: gap, categoryId: BUILT_IN.interestIncome };
  }
  return { ...common, kind: 'adjustment', amount: gap };
}
