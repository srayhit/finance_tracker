import type { Currency } from './money.ts';
import { convert, mulDiv } from './money.ts';
import type { IsoDate } from './dates.ts';
import type { Asset, Entry, LiveEntry, Price, Trade } from './types.ts';
import { live } from './ledger.ts';

/** Quantities are whole numbers of hundred-millionths of a unit. */
export const UNIT = 100_000_000;

export interface Holding {
  assetId: string;
  units: number;
  /** What the units still held cost, fees included. */
  cost: number;
  /** The same cost at the exchange rates on the purchase dates; null if one is missing. */
  homeCost: number | null;
  /** Kept after everything is sold. */
  realized: number;
  proceeds: number;
  price: number | null;
  priceDate: IsoDate | null;
  value: number | null;
  /** More was sold than bought, for example after two devices sync. */
  oversold: boolean;
}

const tradesOf = (entries: readonly LiveEntry[], assetId?: string): Trade[] =>
  entries
    .filter((e): e is Trade => (e.kind === 'buy' || e.kind === 'sell') && (!assetId || e.assetId === assetId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

/**
 * Average-cost holdings, worked out from the trades every time. Reversed trades
 * are left out completely, so undoing a trade restores exactly what was there.
 */
export function holdings(
  assets: readonly Asset[], entries: readonly Entry[], prices: readonly Price[],
  options: { asOf?: IsoDate; home?: Currency } = {},
): Map<string, Holding> {
  const { asOf, home = 'INR' } = options;
  const byId = new Map(assets.map((a) => [a.id, a]));
  const result = new Map<string, Holding>();
  const priceStamp = new Map<string, string>();

  for (const t of tradesOf(live(entries))) {
    const asset = byId.get(t.assetId);
    if (!asset || (asOf && t.date > asOf)) continue;
    let h = result.get(t.assetId);
    if (!h) {
      h = { assetId: t.assetId, units: 0, cost: 0, homeCost: 0, realized: 0, proceeds: 0, price: null, priceDate: null, value: null, oversold: false };
      result.set(t.assetId, h);
    }
    const fee = t.fee ?? 0;
    if (t.kind === 'buy') {
      const cost = t.gross + fee;
      h.units += t.units;
      h.cost += cost;
      const homeCost = asset.currency === home ? cost : t.homeRate ? convert(cost, asset.currency, home, t.homeRate) : null;
      h.homeCost = h.homeCost === null || homeCost === null ? null : h.homeCost + homeCost;
    } else {
      const sold = Math.min(t.units, h.units);
      if (sold < t.units) h.oversold = true;
      const part = (total: number) => (sold === h.units ? total : mulDiv(total, sold, h.units));
      const cost = part(h.cost);
      const net = t.gross - fee;
      if (h.homeCost !== null) h.homeCost -= part(h.homeCost);
      h.realized += net - cost;
      h.proceeds += net;
      h.cost -= cost;
      h.units -= sold;
      if (h.units === 0) h.homeCost = 0;
    }
    // Trades arrive in date order, so a back-dated one never replaces a newer price.
    h.price = mulDiv(t.gross, UNIT, t.units);
    h.priceDate = t.date;
    priceStamp.set(t.assetId, t.date + t.createdAt);
  }

  for (const p of prices) {
    const h = result.get(p.assetId);
    if (!h || (asOf && p.date > asOf)) continue;
    if (p.date + p.createdAt < (priceStamp.get(p.assetId) ?? '')) continue;
    h.price = p.price;
    h.priceDate = p.date;
    priceStamp.set(p.assetId, p.date + p.createdAt);
  }
  for (const h of result.values()) h.value = h.price === null ? null : mulDiv(h.units, h.price, UNIT);
  return result;
}

/** Empty when at no point more is sold than was held. */
export function checkTrades(entries: readonly LiveEntry[], assetId: string): string[] {
  let units = 0;
  for (const t of tradesOf(entries, assetId)) {
    if (t.kind === 'sell' && t.units > units) {
      return [`Only ${units / UNIT} held on ${t.date}, so ${t.units / UNIT} cannot be sold.`];
    }
    units += t.kind === 'buy' ? t.units : -t.units;
  }
  return [];
}

/** Splits a gain into how the investment did and how the currency moved. */
export function homeGain(holding: Holding, currency: Currency, home: Currency, rate: number) {
  if (holding.value === null || holding.homeCost === null) return null;
  const now = convert(holding.value, currency, home, rate);
  const total = now - holding.homeCost;
  const investment = now - convert(holding.cost, currency, home, rate);
  return { total, investment, currency: total - investment };
}
