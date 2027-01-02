import { describe, expect, it } from 'vitest';
import { emptyDoc, merge, update, view } from '../src/core/crdt.ts';
import { readRewards, rewardPrompt, type ReadCard } from '../src/domain/rewards.ts';

const asked = [{ name: 'HDFC Bank Regalia Gold', use: 'cash' }, { name: 'Axis Bank Atlas', use: 'cash' }];
const read = (text: string, cards = asked): ReadCard[] => {
  const r = readRewards(text, cards);
  if ('error' in r) throw Error(r.error);
  return r.cards;
};
const LINES = asked.map((c, i) => `card: ${i + 1}
name: ${c.name}
yearly fee: 2500
fee waived at spend: 400000
overseas fee percent: 3.5
interest percent a month: 3.75
point value as cash: 0.2
point value for travel: 0.5
reward: other | 2.5 | none
reward: groceries | 2 | 1000
reward: brand Nykaa | 12.5 | 1500
no rewards on: fuel, rent
source: https://www.hdfcbank.com/a
end`).join('\n\n');
const WANT = { fee: 2500, waive: 400000, fx: 3.5, int: 3.75, pv: { cash: 0.2, travel: 0.5 }, none: ['fuel', 'rent'], src: ['https://www.hdfcbank.com/a'],
  rewards: [{ on: 'other', p: 2.5, cap: null }, { on: 'groceries', p: 2, cap: 1000 }, { on: 'brand: Nykaa', p: 12.5, cap: 1500 }] };
const rw = (on: string, p: number, cap: number | null = null) => ({ on, points_per_100_rupees: p, monthly_cap_points: cap });
const JSON_ANSWER = JSON.stringify({ v: 1, cards: asked.map((c, i) => ({ card: i + 1, name: c.name, yearly_fee: 2500, fee_waived_at_spend: 400000, forex_fee_percent: 3.5, interest_percent_month: 3.75, rewards: [rw('other', 2.5), rw('groceries', 2, 1000), rw('brand: Nykaa', 12.5, 1500)], point_value_inr: { cash: 0.2, travel: 0.5 }, no_rewards_on: ['fuel', 'rent'], sources: ['https://www.hdfcbank.com/a'] })) });

describe('reward rules', () => {
  it('asks only with the names of the cards', () => {
    const p = rewardPrompt(asked.map((c) => c.name));
    expect(p).toContain('1. HDFC Bank Regalia Gold\n2. Axis Bank Atlas');
    expect(rewardPrompt(['One'])).toContain('for this credit card:');
  });
  it('reads lines and JSON the same way', () => {
    for (const text of [LINES, '```text\n' + LINES + '\n```', JSON_ANSWER, 'Here you go:\n```json\n' + JSON_ANSWER + '\n```', LINES.replaceAll('\n', '\r\n')]) {
      const cards = read(text);
      expect(cards.map((c) => c.rules)).toEqual([WANT, WANT]);
      expect(cards.every((c) => c.same && !c.notes.length)).toBe(true);
    }
  });
  it('reads untidy lines', () => {
    const [c] = read('Sure!\n**card: 1**\n- yearly fee: Rs. 2,500 + GST\n* reward: Other | 2.5 points | no limit\n> reward: brand: Nykaa | 12.5% | unknown\npoint value as cash: 0.2 [cite: 4]\nend', asked.slice(0, 1));
    expect(c!.rules.fee).toBe(2500);
    expect(c!.rules.rewards).toEqual([{ on: 'other', p: 2.5, cap: null }, { on: 'brand: Nykaa', p: 12.5, cap: null }]);
    expect(c!.rules.pv.cash).toBe(0.2);
    expect(c!.notes.join()).toContain('monthly limit for Nykaa isn’t known');
  });
  it('gives the same rules with any one bracket or comma missing or doubled', () => {
    for (let i = 0; i < JSON_ANSWER.length; i++) {
      if (!'{}[],'.includes(JSON_ANSWER[i]!)) continue;
      for (const keep of ['', JSON_ANSWER[i]! + JSON_ANSWER[i]!]) expect(read(JSON_ANSWER.slice(0, i) + keep + JSON_ANSWER.slice(i + 1)).map((c) => c.rules)).toEqual([WANT, WANT]);
    }
  });
  it('never gives a wrong number when the answer is cut short', () => {
    for (const text of [LINES, JSON_ANSWER]) for (let i = 1; i < text.length; i++) {
      const r = readRewards(text.slice(0, i), asked);
      if ('error' in r) continue;
      for (const { rules } of r.cards) {
        for (const k of ['fee', 'waive', 'fx', 'int'] as const) expect([null, WANT[k]]).toContain(rules[k]);
        for (const k of ['cash', 'travel'] as const) expect([null, WANT.pv[k]]).toContain(rules.pv[k]);
        for (const x of rules.rewards) expect(WANT.rewards.some((y) => y.on === x.on && y.p === x.p && (x.cap === null || x.cap === y.cap)), `${i} ${JSON.stringify(x)}`).toBe(true);
      }
    }
  });
  it('leaves out impossible values and says so', () => {
    const [c] = read('card: 1\nyearly fee: -5\ninterest percent a month: 42\npoint value as cash: 1\nreward: other | 900 | none\nreward: groceries | 12 | none\nreward: jewellery | 2 | none\nend', asked.slice(0, 1));
    expect([c!.rules.fee, c!.rules.int]).toEqual([null, null]);
    expect(c!.rules.rewards).toEqual([{ on: 'groceries', p: 12, cap: null }]);
    for (const say of ['yearly fee looked wrong', 'interest rate looked wrong', 'Everything else looked wrong', '“jewellery” isn’t a category', 'unusually high', 'normal rate is missing', 'no source']) expect(c!.notes.join('|')).toContain(say);
  });
  it('notices another card, and a card that is missing', () => {
    const r = readRewards(LINES.replace('name: HDFC Bank Regalia Gold', 'name: HDFC Bank Regalia'), [...asked, { name: 'Third', use: 'cash' }]);
    expect('cards' in r && [r.cards.map((c) => c.same), r.missing]).toEqual([[false, true], [2]]);
  });
  it('explains an answer it can’t use', () => {
    const error = (t: string) => { const r = readRewards(t, asked); return 'error' in r ? r.error : 'read'; };
    expect(error(' ')).toContain('Paste');
    expect(error(rewardPrompt(['A']))).toContain('That’s the prompt');
    expect(error('I can’t browse the web.')).toContain('no result');
    expect(error('{"cards":[]}')).toContain('No cards');
    expect(error('{"cards":[{"card":1')).toContain('Too much');
    expect(error('card: 7\nreward: other | 1 | none\nend')).toContain('None of your cards');
  });
  it('treats the answer as text, never as code or private details', () => {
    const [c] = read('card: 1\nname: <img src=x onerror=alert(1)> 9876543210\nreward: brand <b>Shop</b> | 1 | none\nsource: javascript:alert(1)\nend', asked.slice(0, 1));
    expect(JSON.stringify(c)).not.toMatch(/[<>]|9876543210|javascript/);
  });
});

it('money set aside for a goal on two devices at once both counts', () => {
  const a = emptyDoc(), b = emptyDoc();
  const put = (doc: typeof a, set: number, device: string) => update(doc, new Map([['goal/g1', { n: 'Trip', set }]]), device, 1e12);
  put(a, 10000, 'one'); merge(b, a);
  put(a, 15000, 'one'); put(b, 12000, 'two');
  merge(a, b); merge(b, a);
  expect([view(a), view(b)].map((v) => v.get('goal/g1')!.set)).toEqual([17000, 17000]);
});
