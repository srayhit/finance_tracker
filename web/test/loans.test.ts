import { describe, expect, it } from 'vitest';
import { emiFor, monthInterest, nextPayment, planLoan, rateFor } from '../src/domain/loans.ts';
import { rs } from './helpers.ts';

const newLoan = { balance: rs(3000000), rate: 85_000, emi: rs(26035), nextDue: '2027-01-05' };
const existing = { balance: rs(1800000), rate: 85_000, emi: rs(26000), nextDue: '2027-01-05' };

describe('loans', () => {
  it('work out the EMI and split for ₹30,00,000 at 8.5% over 20 years', () => {
    expect(emiFor(rs(3000000), 85_000, 240)).toBe(rs(26035));
    expect(nextPayment(newLoan)).toEqual({ interest: rs(21250), principal: rs(4785) });
    const plan = planLoan(newLoan);
    expect(plan.months).toBe(240);
    expect(plan.payoff).toBe('2046-12-05');
    expect(plan.rows.findIndex((r) => r.principal > r.interest) + 1).toBe(143);
    expect(Math.abs(plan.totalInterest - rs(3248210))).toBeLessThan(rs(20));
  });
  it('work out the months left on an existing loan', () => {
    const plan = planLoan(existing);
    expect(plan.months).toBe(96);
    expect(Math.round(plan.totalInterest / 100)).toBe(683116);
  });
  it('work out the rate from the months left', () => {
    const rate = rateFor(rs(1800000), rs(26000), 96);
    expect(rate / 10_000).toBeCloseTo(8.6, 1);
    expect(planLoan({ ...existing, rate }).months).toBe(96);
    expect(rateFor(rs(1200), rs(100), 12)).toBe(0);
  });
  it('show what paying extra saves', () => {
    const base = planLoan(existing);
    const extra = planLoan(existing, [{ type: 'extra', date: '2026-12-20', amount: rs(100000), then: 'shorter' }]);
    expect(extra.months).toBe(89);
    expect(Math.abs(base.totalInterest - extra.totalInterest - rs(91850))).toBeLessThan(rs(10));
    const smaller = planLoan(existing, [{ type: 'extra', date: '2026-12-20', amount: rs(100000), then: 'smaller_emi' }]);
    expect(smaller.rows[0]!.payment).toBeLessThan(existing.emi);
    expect(smaller.months).toBe(96);
  });
  it('handle a rate change and a missed payment', () => {
    const base = planLoan(existing);
    const up = planLoan(existing, [{ type: 'rate', date: '2027-06-01', rate: 95_000, keep: 'emi' }]);
    expect(up.rows.slice(0, 5)).toEqual(base.rows.slice(0, 5));
    expect(up.months).toBeGreaterThan(96);
    const same = planLoan(existing, [{ type: 'rate', date: '2027-06-01', rate: 95_000, keep: 'months' }]);
    expect(same.months).toBe(96);
    expect(same.rows[5]!.payment).toBeGreaterThan(existing.emi);
    const missed = planLoan(existing, [{ type: 'missed', date: '2027-02-05' }]);
    expect(missed.rows[1]).toMatchObject({ payment: 0, missed: true, balance: missed.rows[0]!.balance + missed.rows[1]!.interest });
    expect(missed.totalInterest).toBeGreaterThan(base.totalInterest);
  });
  it('always end at zero with every rupee accounted for', () => {
    for (const [balance, rate, months] of [[5000000, 105_000, 60], [999, 0, 7], [123456789, 73_333, 311], [100, 999_999, 1]] as const) {
      const plan = planLoan({ balance, rate, emi: emiFor(balance, rate, months), nextDue: '2026-01-31' });
      expect(plan.rows.at(-1)!.balance).toBe(0);
      expect(plan.rows.reduce((s, r) => s + r.principal + r.extra, 0)).toBe(balance);
      for (const r of plan.rows) expect(r.payment).toBe(r.principal + r.interest);
    }
    expect(planLoan({ ...existing, nextDue: '2027-01-31' }).rows.slice(0, 3).map((r) => r.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
  it('explain figures that cannot work', () => {
    expect(monthInterest(rs(1800000), 85_000)).toBe(rs(12750));
    expect(() => planLoan({ ...existing, emi: rs(12750) })).toThrow(/does not cover/);
    expect(() => planLoan({ ...existing, emi: rs(12750) + 1 })).toThrow(/50 years/);
    expect(() => rateFor(rs(1800000), rs(1000), 96)).toThrow(/less than/);
    expect(() => emiFor(0, 85_000, 12)).toThrow();
  });
});
