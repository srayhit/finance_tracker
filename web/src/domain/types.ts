import type { Currency } from './money.ts';
import type { IsoDate } from './dates.ts';

export type AccountKind = 'bank' | 'wallet' | 'cash' | 'brokerage' | 'credit_card' | 'loan';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  /** Fixed once the account has entries. */
  currency: Currency;
  /** Signed: money owed on a card or loan is negative. */
  opening: number;
  openingDate: IsoDate;
  creditLimit?: number;
  dueDay?: number;
  bank?: string;
  closed?: boolean;
}

export type Method = 'upi' | 'card' | 'cash' | 'netbanking' | 'auto_debit' | 'cheque' | 'wallet';
export type Source = 'quick' | 'form' | 'bill' | 'loan' | 'sheet' | 'migration';

interface Base {
  id: string;
  date: IsoDate;
  createdAt: string;
  source: Source;
  description: string;
  /** Left out of the Sheet and household summary. */
  private?: boolean;
  merchant?: string;
  items?: string[];
  quantity?: { amount: number; unit: string };
  trip?: string;
  tags?: string[];
  method?: Method;
}

interface Posted extends Base {
  accountId: string;
  /** Home currency per unit of the account's currency on this date, in millionths. */
  homeRate?: number;
}

/** What was charged in another currency, kept for reference. */
export interface Original {
  amount: number;
  currency: Currency;
}

export interface Expense extends Posted {
  kind: 'expense';
  amount: number;
  categoryId: string;
  /** Foreign-currency markup, charged on top of `amount`. */
  fee?: number;
  original?: Original;
}
export interface Income extends Posted {
  kind: 'income';
  amount: number;
  categoryId: string;
  /** For information; `amount` is what arrived. */
  taxWithheld?: number;
}
export interface Refund extends Posted {
  kind: 'refund';
  amount: number;
  categoryId: string;
  purchaseId?: string;
}
/** Also card payments, cash withdrawals and extra loan payments. */
export interface Transfer extends Posted {
  kind: 'transfer';
  toAccountId: string;
  amount: number;
  received: number;
  fee?: number;
}
export interface LoanPayment extends Posted {
  kind: 'loan_payment';
  loanId: string;
  principal: number;
  interest: number;
  fee?: number;
}
export interface Trade extends Posted {
  kind: 'buy' | 'sell';
  assetId: string;
  /** Hundred-millionths of a unit, so fractional shares stay exact. */
  units: number;
  /** Before fees. */
  gross: number;
  fee?: number;
}
export interface Adjustment extends Posted {
  kind: 'adjustment';
  /** Signed change. */
  amount: number;
}
export interface Reversal extends Base {
  kind: 'reversal';
  originalId: string;
}

export type LiveEntry = Expense | Income | Refund | Transfer | LoanPayment | Trade | Adjustment;
export type Entry = LiveEntry | Reversal;

export interface Asset {
  id: string;
  name: string;
  type: 'equity' | 'mutual_fund' | 'bond' | 'fd' | 'crypto' | 'real_estate' | 'gold' | 'vehicle' | 'other';
  currency: Currency;
  unit: string;
  symbol?: string;
}

export interface Price {
  assetId: string;
  date: IsoDate;
  /** Per whole unit. */
  price: number;
  createdAt: string;
}
