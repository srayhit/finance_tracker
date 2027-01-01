import type { Currency } from './money.ts';
import { convert } from './money.ts';
import type { IsoDate } from './dates.ts';
import type { Account, Asset, Entry, Price } from './types.ts';
import { balances } from './ledger.ts';
import { holdings } from './holdings.ts';

export interface Rate {
  /** Home currency per unit, in millionths. */
  rate: number;
  date: IsoDate;
}

export interface NetWorth {
  total: number;
  /** Money, wallets, cash and brokerage cash. */
  cash: number;
  owed: number;
  holdings: number;
  byCurrency: Map<Currency, number>;
  /** Currencies left out because no rate is known. */
  missingRates: Currency[];
  /** Date of the oldest rate used. */
  ratesFrom: IsoDate | null;
}

export function netWorth(
  data: { accounts: readonly Account[]; entries: readonly Entry[]; assets: readonly Asset[]; prices: readonly Price[] },
  rates: ReadonlyMap<Currency, Rate>, options: { home?: Currency; asOf?: IsoDate } = {},
): NetWorth {
  const { home = 'INR', asOf } = options;
  const out: NetWorth = { total: 0, cash: 0, owed: 0, holdings: 0, byCurrency: new Map(), missingRates: [], ratesFrom: null };
  const add = (minor: number, currency: Currency, part: 'cash' | 'owed' | 'holdings') => {
    if (!minor) return;
    let value = minor;
    if (currency !== home) {
      const rate = rates.get(currency);
      if (!rate) {
        if (!out.missingRates.includes(currency)) out.missingRates.push(currency);
        return;
      }
      value = convert(minor, currency, home, rate.rate);
      if (!out.ratesFrom || rate.date < out.ratesFrom) out.ratesFrom = rate.date;
    }
    out[part] += part === 'owed' ? -value : value;
    out.total += value;
    out.byCurrency.set(currency, (out.byCurrency.get(currency) ?? 0) + value);
  };

  const now = balances(data.accounts, data.entries, asOf);
  for (const account of data.accounts) {
    const balance = now.get(account.id)!;
    add(balance, account.currency, balance < 0 ? 'owed' : 'cash');
  }
  const held = holdings(data.assets, data.entries, data.prices, { home, ...(asOf ? { asOf } : {}) });
  for (const asset of data.assets) add(held.get(asset.id)?.value ?? 0, asset.currency, 'holdings');
  return out;
}
