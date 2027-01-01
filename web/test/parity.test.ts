import { describe, expect, it } from 'vitest';
import fixture from './parity/fixture.json' with { type: 'json' };
import { balances } from '../src/domain/ledger.ts';
import { holdings } from '../src/domain/holdings.ts';
import type { Asset, Entry } from '../src/domain/types.ts';
import { account } from './helpers.ts';

// Results saved from the old Python app by parity/make_fixture.py.
const trades = fixture.trades as Record<string, { asset: string; quantity: number; gross: number; fee: number }>;

const entries = fixture.ledger.map((row, i): Entry => {
  const base = { id: row.EntryID, date: row.Date, createdAt: String(i).padStart(6, '0'), source: 'migration' as const, description: '' };
  const posted = { ...base, accountId: row.AccountID, amount: row.Amount };
  switch (row.Type) {
    case 'expense': return { ...posted, kind: 'expense', categoryId: 'food.groceries' };
    case 'income': return { ...posted, kind: 'income', categoryId: 'income.salary' };
    case 'adjustment': return { ...posted, kind: 'adjustment' };
    case 'transfer': return { ...posted, kind: 'transfer', toAccountId: row.CounterAccountID, received: row.Amount };
    case 'reversal': return { ...base, kind: 'reversal', originalId: row.LinkedEntryID };
    case 'stock_buy':
    case 'stock_sell': {
      const t = trades[row.LinkedTradeID]!;
      return { ...base, kind: row.Type === 'stock_buy' ? 'buy' : 'sell', accountId: row.AccountID, assetId: t.asset, units: Math.round(t.quantity * 1e8), gross: t.gross, fee: t.fee };
    }
    default: throw new Error(row.Type);
  }
});

describe('the same entries in the old and new app', () => {
  it('cover every kind of entry', () => {
    expect(new Set(fixture.ledger.map((r) => r.Type)).size).toBe(7);
  });
  it('give identical balances', () => {
    const accounts = fixture.accounts.map((a) => account(a.id, a.kind === 'credit_card' ? 'credit_card' : 'bank', a.opening));
    expect(Object.fromEntries(balances(accounts, entries))).toEqual(fixture.expected.balances);
  });
  it('give the same holdings, within a paisa of rounding per sale', () => {
    const ids = Object.keys(fixture.expected.holdings);
    const now = holdings(ids.map((id): Asset => ({ id, name: id, type: 'equity', currency: 'INR', unit: 'units' })), entries, []);
    for (const [id, old] of Object.entries(fixture.expected.holdings)) {
      const h = now.get(id)!;
      const sales = entries.filter((e) => e.kind === 'sell' && e.assetId === id).length;
      expect(h.units).toBe(Math.round(old.quantity * 1e8));
      expect(h.proceeds).toBe(old.proceeds);
      expect(Math.abs(h.realized - old.realized)).toBeLessThanOrEqual(sales);
      if (h.units) expect(Math.abs((h.cost * 1e8) / h.units - old.avgCost)).toBeLessThanOrEqual(1);
    }
  });
});
