// Credit card reward rules. The app never asks an AI itself: it writes a prompt, and the person brings back the answer.
// The answer is only ever read as data, and every value is checked. Unknown is null, which is never the same as 0.
import { redact } from './privacy.ts';

export const REWARD_ON: Readonly<Record<string, string>> = {
  groceries: 'Groceries', dining: 'Dining', fuel: 'Fuel', travel: 'Travel', online: 'Online shopping', utilities: 'Utilities',
  rent: 'Rent', insurance: 'Insurance', wallet: 'Wallet top-up', education: 'Education', overseas: 'Overseas', other: 'Everything else',
};
export interface Reward {
  /** A key of REWARD_ON, or "brand: Name". */
  on: string;
  /** Points for every 100 rupees. */
  p: number;
  /** Most points in a month, or null for no limit. */
  cap: number | null;
}
export interface RewardRules {
  fee: number | null;
  /** The yearly fee is waived after spending this much. */
  waive: number | null;
  /** Overseas fee, in percent. */
  fx: number | null;
  /** Interest a month, in percent. */
  int: number | null;
  rewards: Reward[];
  /** What one point is worth, in rupees. */
  pv: { cash: number | null; travel: number | null };
  none: string[];
  src: string[];
}
export interface ReadCard {
  /** Position in the list of cards that was asked for. */
  i: number;
  rules: RewardRules;
  /** Things the person should check before saving. */
  notes: string[];
  /** The card the answer says it looked up, and whether that is the one asked for. */
  found: string;
  same: boolean;
}
export type RewardAnswer = { cards: ReadCard[]; missing: number[] } | { error: string };

export const rewardName = (on: string): string => (on.startsWith('brand:') ? on.slice(6).trim() : (REWARD_ON[on] ?? on));
export const noRewards = (): RewardRules => ({ fee: null, waive: null, fx: null, int: null, rewards: [], pv: { cash: null, travel: null }, none: [], src: [] });
const PROMPT_START = 'Find the current reward rules in India';

/** One fact a line, with no brackets: an AI often drops one from nested JSON, and that spoils the whole answer. */
export const rewardPrompt = (cards: readonly string[]): string => `${PROMPT_START} for ${cards.length === 1 ? 'this credit card' : 'these credit cards'}:
${cards.map((n, i) => `${i + 1}. ${n}`).join('\n')}

Use the bank's own website where possible. Don't guess.
Reply with one plain text code block and nothing else. Don't use JSON or a table. Repeat these lines for every card, one fact per line, and finish each card with "end":

card: 1
name: full card name
yearly fee: 500
fee waived at spend: 100000
overseas fee percent: 3.5
interest percent a month: 3.75
point value as cash: 0.25
point value for travel: unknown
reward: other | 1 | none
reward: dining | 5 | 1000
reward: brand Swiggy | 10 | 1500
no rewards on: fuel, rent
source: https://bank-website/page
end

Those values are only examples. Rules:
- Write "unknown" for anything you can't confirm.
- Numbers only: no units, no commas. Fees are in rupees without GST.
- A reward line is: category | points per 100 rupees | most points a month. Write "none" if there is no monthly limit.
- For cashback cards, 1 point = 1 rupee.
- Categories: ${Object.keys(REWARD_ON).join(', ')}. For a brand offer write "brand" and its name, at most 6 per card.
- Always include the "other" line. It is the normal rate.`;

/** A card as it was written, before anything is checked. */
interface Raw {
  card?: unknown;
  name?: unknown;
  yearly_fee?: unknown;
  fee_waived_at_spend?: unknown;
  forex_fee_percent?: unknown;
  interest_percent_month?: unknown;
  rewards?: unknown;
  point_value_inr?: { cash?: unknown; travel?: unknown };
  no_rewards_on?: unknown;
  sources?: unknown;
  fixed?: boolean;
  cut?: boolean;
}
interface RawReward { on?: unknown; points_per_100_rupees?: unknown; monthly_cap_points?: unknown }

const LINE: Record<string, 'name' | 'yearly_fee' | 'fee_waived_at_spend' | 'forex_fee_percent' | 'interest_percent_month'> = {
  name: 'name', 'yearly fee': 'yearly_fee', 'fee waived at spend': 'fee_waived_at_spend', 'overseas fee percent': 'forex_fee_percent', 'interest percent a month': 'interest_percent_month',
};
/** A damaged line costs that one fact, never the whole answer. */
function readLines(text: string): Raw[] {
  const out: Raw[] = [];
  let card: (Raw & { rewards: RawReward[]; sources: string[]; point_value_inr: { cash?: string; travel?: string } }) | null = null;
  let ended = true;
  let takeBack = () => {};
  // If the text stops in the middle, the last line may hold half a number, so it is taken back.
  const close = () => {
    if (!card || ended) return;
    card.cut = true;
    takeBack();
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[*`]/g, '').replace(/^\s*[-•>]\s*/, '').trim();
    if (/^end\b/i.test(line)) { ended = true; continue; }
    const m = /^([a-z _]+?)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase().replace(/_/g, ' '), value = m[2]!.trim();
    if (key === 'card') {
      close();
      card = { card: parseInt(value, 10), rewards: [], sources: [], no_rewards_on: [], point_value_inr: {} };
      out.push(card);
      ended = false;
      takeBack = () => {};
      continue;
    }
    if (!card || ended) continue;
    const c = card;
    if (key === 'reward') {
      const [on = '', points, cap = ''] = value.split('|').map((x) => x.trim());
      c.rewards.push({ on: on.replace(/^brand:?\s+/i, 'brand: '), points_per_100_rupees: points, monthly_cap_points: /^(none|no limit|no cap|unlimited)$/i.test(cap) ? 'none' : cap || 'unknown' });
      takeBack = () => c.rewards.pop();
    } else if (key === 'no rewards on') {
      c.no_rewards_on = /^(none|unknown)$/i.test(value) ? [] : value.split(',').map((x) => x.trim()).filter(Boolean);
      takeBack = () => {};
    } else if (key === 'source') {
      c.sources.push(value);
      takeBack = () => c.sources.pop();
    } else if (key === 'point value as cash' || key === 'point value for travel') {
      const use = key.endsWith('cash') ? 'cash' : 'travel';
      c.point_value_inr[use] = value;
      takeBack = () => { delete c.point_value_inr[use]; };
    } else if (Object.hasOwn(LINE, key)) {
      const field = LINE[key]!;
      c[field] = value;
      takeBack = () => { delete c[field]; };
    }
  }
  close();
  return out;
}
/** JSON with a bracket or comma wrong: each value is found by its own name, so the shape doesn't matter. */
function salvage(text: string): Raw[] {
  const one = (t: string, key: string): string | number | null => {
    const found = new RegExp(`"${key}"\\s*:\\s*("[^"]*"|null|-?\\d[\\d.]*)(?=\\s*[,}\\]"])`).exec(t)?.[1];
    return !found || found === 'null' ? null : found.startsWith('"') ? found.slice(1, -1) : Number(found);
  };
  const starts = [...text.matchAll(/"card"\s*:\s*"?(\d+)/g)];
  return starts.map((m, i) => {
    const t = text.slice(m.index, starts[i + 1]?.index), on = [...t.matchAll(/"on"\s*:\s*"([^"]*)"/g)], after = t.search(/"point_value_inr"|"no_rewards_on"|"sources"/);
    const none = /"no_rewards_on"\s*:\s*\[*((?:[\s,]*"[^"]*"(?!\s*:))*)/.exec(t)?.[1] ?? '';
    return {
      card: Number(m[1]), fixed: true, cut: !t.includes('"sources"'),
      name: one(t, 'name'), yearly_fee: one(t, 'yearly_fee'), fee_waived_at_spend: one(t, 'fee_waived_at_spend'), forex_fee_percent: one(t, 'forex_fee_percent'), interest_percent_month: one(t, 'interest_percent_month'),
      point_value_inr: { cash: one(t, 'cash'), travel: one(t, 'travel') },
      rewards: on.map((r, j) => {
        const part = t.slice(r.index, on[j + 1]?.index ?? (after > r.index ? after : undefined));
        return { on: r[1], points_per_100_rupees: one(part, 'points_per_100_rupees'), monthly_cap_points: one(part, 'monthly_cap_points') };
      }),
      no_rewards_on: [...none.matchAll(/"([^"]*)"/g)].map((x) => x[1]),
      sources: t.match(/https:\/\/[^\s)\]"<>]+/g) ?? [],
    };
  });
}

const NOTHING = 'There’s no result in that text. Copy Gemini’s whole answer, including the code block.';
const BROKEN = 'Too much of the answer is missing to use. Ask Gemini to “send the whole answer again”.';
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x.slice(0, 40) : []);
function readRaw(text: string): Raw[] | string {
  const s = text.replace(/[“”]/g, '"').replace(/[\u00a0\u200b]/g, ' ').replace(/\[cite[^\]]*\]/g, ''), lines = readLines(s), some = (l: Raw[]) => l.some((c) => list(c.rewards).length);
  if (lines.length) return some(lines) ? lines : BROKEN;
  const from = s.indexOf('{');
  if (from < 0) return NOTHING;
  try {
    const cards: unknown = (JSON.parse(s.slice(from, s.lastIndexOf('}') + 1)) as { cards?: unknown }).cards;
    return Array.isArray(cards) && cards.length ? cards.filter((c): c is Raw => !!c && typeof c === 'object') : 'No cards were found in the answer. Copy the prompt again and retry.';
  } catch {
    const saved = salvage(s);
    return some(saved) ? saved : BROKEN;
  }
}

/** null: not given. undefined: given, but impossible. */
function readNumber(value: unknown, max: number): number | null | undefined {
  let v = value;
  if (typeof v === 'string') {
    const t = v.replace(/[₹,%]/g, '').replace(/^\s*(rs\.?|inr)\s*/i, '').trim();
    if (!t || /^(unknown|null|none|n\/?a|not known|not confirmed)$/i.test(t)) return null;
    v = /^(free|nil|zero)$/i.test(t) ? 0 : /^-?\d+(\.\d+)?(\s*(points?|percent|rupees|\+ ?gst))?$/i.test(t) ? parseFloat(t) : NaN;
  }
  if (v === null || v === undefined) return null;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined;
}
const readText = (v: unknown, max: number): string => redact(typeof v === 'string' ? v : '', max).replace(/[<>&"]/g, '').trim();
function readOn(v: unknown): string | null {
  const t = typeof v === 'string' ? v.trim() : '', low = t.toLowerCase();
  if (Object.hasOwn(REWARD_ON, low)) return low;
  const brand = /^brand:\s*\S/i.test(t) ? readText(t.slice(6), 30) : '';
  return brand ? `brand: ${brand}` : null;
}
const words = (t: string) => new Set((t.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !['bank', 'credit', 'card', 'the'].includes(w)));
/** What a point is worth to this person: for the use they chose, or else whichever is known. */
export const pointWorth = (pv: RewardRules['pv'], use: string): number | null => (use === 'travel' ? pv.travel ?? pv.cash : pv.cash ?? pv.travel);

function readCard(c: Raw, i: number, asked: { name: string; use: string }): ReadCard {
  const notes: string[] = [], rules = noRewards();
  const get = (v: unknown, max: number, what: string) => {
    const n = readNumber(v, max);
    if (n === undefined) notes.push(`${what} looked wrong, so it was left out.`);
    return n ?? null;
  };
  if (c.fixed) notes.push('The answer was slightly damaged and has been repaired, so check the values.');
  if (c.cut) notes.push('The answer stops early, so some rules for this card may be missing.');
  rules.fee = get(c.yearly_fee, 200_000, 'The yearly fee');
  rules.waive = get(c.fee_waived_at_spend, 1e8, 'The fee waiver');
  rules.fx = get(c.forex_fee_percent, 10, 'The overseas fee');
  rules.int = get(c.interest_percent_month, 6, 'The interest rate');
  rules.pv = { cash: get(c.point_value_inr?.cash, 20, 'The value of a point as cash'), travel: get(c.point_value_inr?.travel, 20, 'The value of a point for travel') };
  for (const x of list(c.rewards) as RawReward[]) {
    const on = readOn(x?.on), p = readNumber(x?.points_per_100_rupees, 100), cap = readNumber(x?.monthly_cap_points, 1e7);
    if (!on) notes.push(`“${readText(x?.on, 30) || 'A reward'}” isn’t a category LedgerLab knows, so it was skipped.`);
    else if (p === undefined) notes.push(`The rate for ${rewardName(on)} looked wrong, so it was left out.`);
    else if (p === null) notes.push(`The rate for ${rewardName(on)} isn’t known.`);
    else if (!rules.rewards.some((y) => y.on === on)) {
      rules.rewards.push({ on, p, cap: cap ?? null });
      if (cap === undefined || (typeof x.monthly_cap_points === 'string' && /^unknown$/i.test(x.monthly_cap_points))) notes.push(`The monthly limit for ${rewardName(on)} isn’t known.`);
    }
  }
  rules.none = [...new Set(list(c.no_rewards_on).map(readOn).filter((x) => x !== null))];
  rules.src = list(c.sources).map((x) => /https:\/\/[^\s)\]"<>]+/.exec(String(x))?.[0] ?? '').filter((x) => x && URL.canParse(x)).slice(0, 5);
  const worth = pointWorth(rules.pv, asked.use);
  if (worth === null) notes.push('What a point is worth isn’t known, so this card can’t be compared yet.');
  else for (const r of rules.rewards) if (r.p * worth > 10) notes.push(`${rewardName(r.on)} gives back ${+(r.p * worth).toFixed(2)}%. That’s unusually high, so check it.`);
  if (!rules.rewards.some((r) => r.on === 'other')) notes.push('The normal rate is missing.');
  if (!rules.src.length) notes.push('Gemini gave no source, so be careful with these.');
  const found = readText(c.name, 80), theirs = words(found);
  return { i, rules, notes, found, same: !found || [...words(asked.name)].every((w) => theirs.has(w)) };
}
/** Reads what came back for the cards that were asked about, in the same order. */
export function readRewards(text: string, asked: readonly { name: string; use: string }[]): RewardAnswer {
  if (!text.trim()) return { error: 'Paste Gemini’s answer first.' };
  if (text.trim().startsWith(PROMPT_START)) return { error: 'That’s the prompt, not the answer. Paste it into Gemini, then copy what Gemini replies.' };
  const raw = readRaw(text);
  if (typeof raw === 'string') return { error: raw };
  const cards: ReadCard[] = [], missing: number[] = [];
  asked.forEach((a, i) => {
    const c = raw.find((x) => Number(x.card) === i + 1) ?? (asked.length === 1 && raw.length === 1 ? raw[0] : undefined);
    if (c) cards.push(readCard(c, i, a));
    else missing.push(i);
  });
  return cards.length ? { cards, missing } : { error: 'None of your cards were in the answer.' };
}
