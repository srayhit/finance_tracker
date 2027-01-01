import { describe, expect, it } from 'vitest';
import { convert, effectiveRate, formatMoney, mulDiv, parseAmount, parseRate } from '../src/domain/money.ts';
import { addMonths, isDate, monthPeriod } from '../src/domain/dates.ts';
import { checkName, redact, REMOVED } from '../src/domain/privacy.ts';
import { balances, cardStatus, checkEntry, live, moneyLines, possibleDuplicates, reconcile, reverse, totalHome } from '../src/domain/ledger.ts';
import { checkTrades, holdings, homeGain } from '../src/domain/holdings.ts';
import { budgetPeriod, budgetStatus, type Budget } from '../src/domain/budgets.ts';
import { billsToShow, markPaid, type Bill } from '../src/domain/bills.ts';
import { netWorth } from '../src/domain/networth.ts';
import { CategoryBook } from '../src/domain/categories.ts';
import type { Asset, Entry, LiveEntry } from '../src/domain/types.ts';
import { account, at, expense, income, loanPayment, refund, rs, trade, transfer, undo } from './helpers.ts';

const book = new CategoryBook();
const RATE = 85_000_000;

describe('money', () => {
  it('reads what people type, and rejects what is not a number', () => {
    expect(parseAmount('₹1,02,500.50', 'INR')).toBe(10250050);
    expect(parseAmount('14', 'USD')).toBe(1400);
    expect(parseAmount('.5', 'INR')).toBe(50);
    expect(parseAmount('1.005', 'INR')).toBe(101);
    expect(parseAmount('500', 'JPY')).toBe(500);
    for (const bad of ['abc', '', '.', '1.2.3', '1e9', '99999999999999999999']) expect(parseAmount(bad, 'INR')).toBeNull();
    expect(parseRate('87.5')).toBe(87_500_000);
    expect(parseRate('0')).toBeNull();
  });
  it('groups digits for each currency', () => {
    expect(formatMoney(123456789, 'INR')).toBe('₹12,34,567.89');
    expect(formatMoney(123456789, 'USD')).toBe('$1,234,567.89');
    expect(formatMoney(-5, 'INR')).toBe('-₹0.05');
    expect(formatMoney(1234567, 'JPY')).toBe('¥1,234,567');
    expect(formatMoney(100, 'INR', { signed: true })).toBe('+₹1.00');
    expect(formatMoney(10000000, 'INR')).toBe('₹1,00,000.00');
  });
  it('rounds halves away from zero and stays exact with large numbers', () => {
    expect(mulDiv(5, 1, 2)).toBe(3);
    expect(mulDiv(-5, 1, 2)).toBe(-3);
    expect(mulDiv(9e15, 9e14, 9e14)).toBe(9e15);
    expect(Object.is(mulDiv(0, -1, 2), 0)).toBe(true);
    expect(() => mulDiv(1, 1, 0)).toThrow();
  });
  it('converts between currencies, including one without decimals', () => {
    expect(convert(1400, 'USD', 'INR', RATE)).toBe(rs(1190));
    expect(convert(1000, 'JPY', 'INR', 560_000)).toBe(rs(560));
    expect(effectiveRate(rs(87500), 'INR', 100000, 'USD')).toBe(87_500_000);
  });
});

describe('dates', () => {
  it('returns to the 31st after a short month', () => {
    const next = (d: string) => addMonths(d, 1, 31);
    expect([next('2026-01-31'), next('2026-02-28'), next('2026-03-31')]).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });
  it('supports a month that starts on payday', () => {
    expect(monthPeriod('2026-12-24', 25)).toEqual({ start: '2026-11-25', end: '2026-12-25' });
    expect(monthPeriod('2026-12-25', 25)).toEqual({ start: '2026-12-25', end: '2027-01-25' });
    expect(monthPeriod('2026-03-01', 31)).toEqual({ start: '2026-02-28', end: '2026-03-31' });
  });
  it('rejects impossible dates', () => {
    expect(isDate('2026-02-30')).toBe(false);
    expect(isDate('2026-02-28')).toBe(true);
  });
});

describe('privacy', () => {
  it.each([
    'pay ramesh@okhdfc', 'PAN ABCDE1234F', 'call 9876543210', 'call +91 98765 43210', 'call (415) 555-2671', 'a/c 1234567',
    'IFSC HDFC0001234', 'me@mail.com', 'flight PNR 1234567890', '4111 1111 1111 1111', '4111-1111-1111-1111', 'card ending 4321',
    'ssn 123-45-6789', 'GST 27ABCDE1234F1Z5', 'account no: 00123456', 'card xxxx1234', 'fullwidth ９８７６５４３２１０', 'hidden 98765\u200B43210',
  ])('removes the identifier from "%s"', (text) => {
    const clean = redact(text);
    expect(clean).toContain(REMOVED);
    expect(clean).not.toMatch(/\d{3}|@|ABCDE/i);
    expect(redact(clean)).toBe(clean);
  });
  it.each(['2 kg apples', 'iPhone 17 Pro', 'lunch at 12.30', 'card 500 uber', 'rent December 2026', 'laptop 1,05,000', 'flight 6E 204', 'headphones'])(
    'leaves "%s" alone', (text) => expect(redact(text)).toBe(text));
  it('refuses a name that holds a number', () => {
    expect(() => checkName('HDFC 50100123456789')).toThrow(/nickname/);
    expect(checkName('  Salary  account ')).toBe('Salary account');
  });
});

describe('the worked example from the manual test plan', () => {
  const accounts = [account('salary', 'bank', rs(100000)), account('everyday', 'wallet', rs(5000)), account('cash', 'cash', rs(2000)),
    account('broker', 'brokerage'), account('regalia', 'credit_card', 0, { creditLimit: rs(100000) })];
  const assets: Asset[] = [
    { id: 'nifty', name: 'NIFTYBEES', type: 'equity', currency: 'INR', unit: 'units' },
    { id: 'gold', name: 'Gold 24k', type: 'gold', currency: 'INR', unit: 'g' },
  ];
  const log: Entry[] = [];
  const show = () => [...balances(accounts, log).values()].map((v) => v / 100);
  const post = <T extends LiveEntry>(e: T): T => {
    expect(checkEntry(e, { accounts, entries: log, categories: book, today: '2026-12-31' }).errors).toEqual([]);
    log.push(e);
    return e;
  };

  it('matches every checkpoint, and undoing the gold sale restores its cost', () => {
    const groceries = post(expense('salary', rs(1234.56)));
    expect(show()).toEqual([98765.44, 5000, 2000, 0, 0]);
    post(expense('regalia', rs(5000), 'tech.accessories'));
    expect(cardStatus(accounts[4]!, balances(accounts, log).get('regalia')!)).toEqual({ owed: rs(5000), credit: 0, available: rs(95000), used: 0.05 });
    post(income('salary', rs(50000)));
    post(income('salary', rs(250), 'income.interest'));
    post(transfer('salary', 'everyday', rs(10000)));
    post(transfer('everyday', 'regalia', rs(3000)));
    expect(show()).toEqual([139015.44, 12000, 2000, 0, -2000]);
    post(reconcile(accounts[0]!, rs(139015.44), rs(138000), 'bank_charge',
      { id: 'r1', date: '2026-12-05', createdAt: '2026-01-02', source: 'form', description: 'Annual fee' }));
    post(transfer('salary', 'broker', rs(25000)));
    post(trade('buy', 'nifty', 10, rs(2000), rs(20)));
    expect(show()).toEqual([113000, 12000, 2000, 22980, -2000]);
    const price = [{ assetId: 'nifty', date: '2026-12-05', price: rs(220), createdAt: '2026-01-02' }];
    expect(holdings(assets, log, price).get('nifty')).toMatchObject({ cost: rs(2020), value: rs(2200) });
    post(trade('sell', 'nifty', 4, rs(1000), rs(10)));
    expect(holdings(assets, log, price).get('nifty')).toMatchObject({ units: 6e8, realized: rs(182), value: rs(1320) });
    post(trade('sell', 'nifty', 6, rs(1500)));
    expect(holdings(assets, log, price).get('nifty')).toMatchObject({ units: 0, cost: 0, realized: rs(470), value: 0 });
    post(trade('buy', 'gold', 10, rs(60000), rs(500), '2026-12-05', 'salary'));
    const goldPrice = [{ assetId: 'gold', date: '2026-12-05', price: rs(6500), createdAt: '2026-01-02' }];
    const before = holdings(assets, log, goldPrice).get('gold');
    const sale = post(trade('sell', 'gold', 4, rs(28000), rs(200), '2026-12-05', 'salary'));
    expect(holdings(assets, log, goldPrice).get('gold')).toMatchObject({ realized: rs(3600), value: rs(39000), cost: rs(36300) });
    expect(show()).toEqual([80300, 12000, 2000, 25470, -2000]);

    log.push(reverse(log, sale.id, 'test reversal', at));
    expect(holdings(assets, log, goldPrice).get('gold')).toEqual(before);
    expect(before).toMatchObject({ cost: rs(60500), realized: 0, value: rs(65000) });
    log.push(reverse(log, groceries.id, 'test reversal', at));
    expect(show()).toEqual([53734.56, 12000, 2000, 25470, -2000]);

    // Unlike the old app: gold is not spending, and the bank charge is.
    const lines = moneyLines(accounts, log);
    expect(totalHome(lines.spending).total).toBe(rs(6015.44));
    expect(totalHome(lines.income).total).toBe(rs(50250));
  });

  it('matches the quick smoke path', () => {
    const a = [account('salary', 'bank', rs(100000)), account('everyday', 'wallet', rs(5000)), account('card', 'credit_card')];
    const e = [expense('card', rs(1000)), income('salary', rs(5000)), transfer('salary', 'everyday', rs(2500)), transfer('everyday', 'card', rs(500)),
      expense('everyday', rs(500))];
    expect([...balances(a, e).values()]).toEqual([rs(102500), rs(6500), -rs(500)]);
  });
});

describe('reversals', () => {
  const accounts = [account('bank', 'bank', rs(1000)), account('broker', 'brokerage')];
  it('remove the entry from past months as well as the balance', () => {
    const e = expense('bank', rs(500), 'food.groceries', '2026-11-10');
    const log = [e, reverse([e], e.id, 'wrong', at)];
    expect(balances(accounts, log, '2026-11-30').get('bank')).toBe(rs(1000));
    expect(moneyLines(accounts, log).spending).toEqual([]);
  });
  it('cannot happen twice, even from two devices or in the wrong order', () => {
    const e = expense('bank', rs(500));
    const r = reverse([e], e.id, 'wrong', at);
    expect(() => reverse([e, r], e.id, 'again', at)).toThrow(/already/);
    expect(() => reverse([e, r], r.id, 'undo', at)).toThrow(/cannot be reversed/);
    expect(live([r, e, r, e])).toEqual([]);
    expect(live([e, e])).toHaveLength(1);
  });
  it('need a reason, with private details removed', () => {
    const e = expense('bank', rs(500));
    expect(() => reverse([e], e.id, ' ', at)).toThrow(/why/);
    expect(reverse([e], e.id, 'sent to 9876543210', at).description).toBe(`sent to ${REMOVED}`);
  });
  it('of one purchase out of two leave no phantom gain', () => {
    const [one, two] = [trade('buy', 'x', 10, rs(1000)), trade('buy', 'x', 10, rs(2000))];
    const asset: Asset = { id: 'x', name: 'X', type: 'equity', currency: 'INR', unit: 'units' };
    expect(holdings([asset], [one, two, reverse([one, two], two.id, 'oops', at)], []).get('x'))
      .toMatchObject({ units: 10e8, cost: rs(1000), realized: 0, value: rs(1000) });
  });
  it('are blocked when a later sale depends on the purchase', () => {
    const [buy, sell] = [trade('buy', 'x', 10, rs(1000)), trade('sell', 'x', 5, rs(750))];
    expect(() => reverse([buy, sell], buy.id, 'oops', at)).toThrow(/Later sales/);
    const log = [buy, sell, reverse([buy, sell], sell.id, 'oops', at)];
    expect(() => reverse(log, buy.id, 'oops', at)).not.toThrow();
  });
});

describe('holdings', () => {
  const x: Asset = { id: 'x', name: 'X', type: 'equity', currency: 'INR', unit: 'units' };
  it('keep the newest price when an old purchase is added later', () => {
    const log = [trade('buy', 'x', 10, rs(2000), 0, '2026-12-01'), trade('buy', 'x', 10, rs(1000), 0, '2026-01-02')];
    expect(holdings([x], log, []).get('x')).toMatchObject({ price: rs(200), priceDate: '2026-12-01' });
  });
  it('refuse to sell more than was held on that day', () => {
    const buy = trade('buy', 'x', 10, rs(1000), 0, '2026-12-05');
    expect(checkTrades([buy, trade('sell', 'x', 1, rs(100), 0, '2026-12-01')], 'x')).toHaveLength(1);
    expect(checkTrades([buy, trade('sell', 'x', 11, rs(100))], 'x')[0]).toBe('Only 10 held on 2026-12-05, so 11 cannot be sold.');
  });
  it('flag, but survive, two devices selling the same units', () => {
    const log = [trade('buy', 'x', 10, rs(1000)), trade('sell', 'x', 10, rs(1200)), trade('sell', 'x', 10, rs(1200))];
    expect(holdings([x], log, []).get('x')).toMatchObject({ units: 0, cost: 0, oversold: true });
  });
  it('keep fractional US shares exact and split gain from currency movement', () => {
    const us: Asset = { ...x, currency: 'USD' };
    const h = holdings([us], [trade('buy', 'x', 0.12345678, 10000, 0, '2026-12-01', 'us', { homeRate: 80_000_000 })],
      [{ assetId: 'x', date: '2026-12-05', price: 97200, createdAt: 'z' }]).get('x')!;
    expect(h.units).toBe(12345678);
    expect(h.value).toBe(12000);
    expect(homeGain(h, 'USD', 'INR', RATE)).toEqual({ total: rs(2200), investment: rs(1700), currency: rs(500) });
  });
  it('do not invent a rupee cost when a rate is missing', () => {
    const h = holdings([{ ...x, currency: 'USD' }], [trade('buy', 'x', 1, 10000)], []).get('x')!;
    expect(h.homeCost).toBeNull();
    expect(homeGain(h, 'USD', 'INR', RATE)).toBeNull();
  });
});

describe('two currencies', () => {
  const accounts = [account('inr', 'bank', rs(100000)), account('usd', 'bank', 100000, { currency: 'USD' }),
    account('uscard', 'credit_card', 0, { currency: 'USD', creditLimit: 500000 }), account('incard', 'credit_card')];
  it('store both sides of a transfer, with the fee as spending', () => {
    const t = transfer('inr', 'usd', rs(85000), 100000, '2026-12-05', { fee: rs(2500) });
    const b = balances(accounts, [t]);
    expect([b.get('inr'), b.get('usd')]).toEqual([rs(12500), 200000]);
    expect(effectiveRate(t.amount + t.fee!, 'INR', t.received, 'USD')).toBe(87_500_000);
    expect(moneyLines(accounts, [t]).spending).toMatchObject([{ categoryId: 'money.forex', home: rs(2500) }]);
  });
  it('pay a dollar card from rupees, and buy in dollars on a rupee card', () => {
    const buy = expense('uscard', 5000, 'digital.cloud', '2026-12-05', { homeRate: RATE });
    const foreign = expense('incard', rs(1190), 'digital.cloud', '2026-12-05', { original: { amount: 1400, currency: 'USD' }, fee: rs(41.65) });
    const pay = transfer('inr', 'uscard', rs(4250), 5000);
    const all = [buy, foreign, pay];
    const b = balances(accounts, all);
    expect([b.get('uscard'), b.get('incard'), b.get('inr')]).toEqual([0, -rs(1231.65), rs(95750)]);
    expect(totalHome(moneyLines(accounts, all).spending).total).toBe(rs(4250 + 1231.65));
    for (const e of all) expect(balances(accounts, [e, undo(e)])).toEqual(balances(accounts, []));
  });
  it('report a missing rate instead of treating it as 1', () => {
    expect(totalHome(moneyLines(accounts, [expense('uscard', 5000)]).spending)).toEqual({ total: 0, missingRates: 1 });
    const data = { accounts, entries: [], assets: [], prices: [] };
    expect(netWorth(data, new Map())).toMatchObject({ total: rs(100000), missingRates: ['USD'] });
    const known = netWorth(data, new Map([['USD', { rate: RATE, date: '2026-12-01' }]]));
    expect(known).toMatchObject({ total: rs(185000), ratesFrom: '2026-12-01', missingRates: [] });
  });
  it('work with a currency that has no decimals', () => {
    const jp = [account('yen', 'bank', 10000, { currency: 'JPY' })];
    const e = expense('yen', 1000, 'food.dining', '2026-12-05', { homeRate: 560_000 });
    expect(balances(jp, [e]).get('yen')).toBe(9000);
    expect(moneyLines(jp, [e]).spending[0]!.home).toBe(rs(560));
  });
});

describe('refunds, cards and loans', () => {
  const accounts = [account('bank', 'bank', rs(100000)), account('card', 'credit_card', 0, { creditLimit: rs(10000) }), account('loan', 'loan', -rs(1800000))];
  it('lower spending without counting as income', () => {
    const lines = moneyLines(accounts, [expense('card', rs(300)), refund('card', rs(300))]);
    expect(totalHome(lines.spending).total).toBe(0);
    expect(lines.income).toEqual([]);
  });
  it('show credit on an overpaid card', () => {
    expect(cardStatus(accounts[1]!, rs(2000))).toEqual({ owed: 0, credit: rs(2000), available: rs(12000), used: 0 });
  });
  it('count only loan interest as spending', () => {
    const p = loanPayment('bank', 'loan', rs(13250), rs(12750));
    const b = balances(accounts, [p]);
    expect([b.get('bank'), b.get('loan')]).toEqual([rs(74000), -rs(1786750)]);
    expect(moneyLines(accounts, [p]).spending).toMatchObject([{ categoryId: 'money.loan_interest', amount: rs(12750) }]);
    expect(netWorth({ accounts, entries: [p], assets: [], prices: [] }, new Map()).total).toBe(rs(100000 - 1800000 - 12750));
  });
});

describe('checks before saving', () => {
  const accounts = [account('bank', 'bank', rs(1000), { openingDate: '2026-06-01' }), account('card', 'credit_card'), account('card2', 'credit_card'),
    account('usd', 'bank', 0, { currency: 'USD' }), account('old', 'bank', 0, { closed: true }), account('broker', 'brokerage')];
  const check = (e: LiveEntry, entries: Entry[] = []) => checkEntry(e, { accounts, entries, categories: book, today: '2026-12-20' });
  it.each<[string, LiveEntry, RegExp]>([
    ['a future date', expense('bank', 100, 'food.dining', '2026-12-21'), /future/],
    ['no amount', expense('bank', 0), /above zero/],
    ['part of a paisa', expense('bank', 1.5), /above zero/],
    ['an unknown account', expense('nope', 100), /your accounts/],
    ['a closed account', expense('old', 100), /closed/],
    ['an income category on spending', expense('bank', 100, 'income.salary'), /category/],
    ['a transfer to itself', transfer('bank', 'bank', 100), /different/],
    ['paying a card with a card', transfer('card', 'card2', 100), /Pay a card/],
    ['a rupee transfer that loses money', transfer('bank', 'card', 100, 90), /must match/],
    ['a negative fee', expense('bank', 100, 'food.dining', '2026-12-05', { fee: -1 }), /fee/],
    ['selling what is not held', trade('sell', 'x', 1, 100), /cannot be sold/],
  ])('stop %s', (_name, entry, message) => expect(check(entry).errors.join()).toMatch(message));
  it('warn about dates before the opening balance, missing rates and large refunds', () => {
    const early = check(expense('bank', 100, 'food.dining', '2026-05-01'));
    expect(early.errors).toEqual([]);
    expect(early.warnings[0]).toMatch(/opening date/);
    expect(check(expense('usd', 100)).warnings[0]).toMatch(/exchange rate/);
    const bought = expense('bank', 100);
    expect(check(refund('bank', 150, 'food.groceries', '2026-12-06', { purchaseId: bought.id }), [bought]).warnings[0]).toMatch(/more than the purchase/);
  });
  it('point out likely duplicates', () => {
    const a = expense('bank', 25000, 'transport.cabs', '2026-12-05', { description: 'uber to office' });
    const again = expense('bank', 25000, 'transport.cabs', '2026-12-06', { description: 'uber to ofice' });
    const other = expense('bank', 25000, 'food.dining', '2026-12-06', { description: 'pizza' });
    expect(possibleDuplicates(again, [a])).toEqual([a]);
    expect(possibleDuplicates(again, [a, undo(a)])).toEqual([]);
    expect(possibleDuplicates(other, [a])).toEqual([]);
    const [b1, b2] = [trade('buy', 'x', 10, 1000), trade('buy', 'new', 10, 1000)];
    expect(possibleDuplicates(b2, [b1], (id) => id === 'x')).toEqual([b1]);
  });
  it('turn a balance gap into a fee, interest or a plain adjustment', () => {
    const b = { id: 'z', date: '2026-12-05', createdAt: '', source: 'form' as const, description: '' };
    expect(reconcile(accounts[0]!, 1000, 900, 'bank_charge', b)).toMatchObject({ kind: 'expense', amount: 100 });
    expect(reconcile(accounts[0]!, 1000, 1100, 'interest_earned', b)).toMatchObject({ kind: 'income', amount: 100 });
    expect(reconcile(accounts[0]!, 1000, 900, 'other', b)).toMatchObject({ kind: 'adjustment', amount: -100 });
    expect(() => reconcile(accounts[0]!, 1000, 1100, 'bank_charge', b)).toThrow();
    expect(() => reconcile(accounts[0]!, 1000, 1000, 'other', b)).toThrow(/already/);
  });
});

describe('budgets', () => {
  const accounts = [account('bank', 'bank'), account('uscard', 'credit_card', 0, { currency: 'USD' })];
  const lines = moneyLines(accounts, [expense('bank', rs(1000)), refund('bank', rs(200)),
    expense('uscard', 1000, 'digital.ai', '2026-12-05', { homeRate: RATE }), expense('bank', rs(700), 'food.dining', '2026-11-28')]).spending;
  const budget = (b: Partial<Budget>): Budget => ({ id: 'b', scope: { type: 'overall' }, currency: 'INR', amount: rs(2000), month: 'every', warnAt: 80, ...b });
  const status = (b: Partial<Budget>, monthStart = 1) => budgetStatus(budget(b), lines, book, { today: '2026-12-20', monthStart });
  it('count refunds, groups and dollar spending', () => {
    expect(status({})).toMatchObject({ spent: rs(1650), left: rs(350), state: 'close' });
    expect(status({ currency: 'USD', amount: 900 })).toMatchObject({ spent: 1000, state: 'over' });
    expect(status({ scope: { type: 'group', id: 'food' } })).toMatchObject({ spent: rs(800), state: 'ok' });
    expect(status({ scope: { type: 'account', id: 'uscard' } })).toMatchObject({ spent: rs(850) });
    expect(status({ month: '2026-11' })).toMatchObject({ spent: rs(700) });
  });
  it('follow the month start day', () => {
    expect(status({}, 25)).toMatchObject({ spent: rs(2350), state: 'over' });
    for (const day of [1, 5, 25, 28, 31]) expect(budgetPeriod(budget({ month: '2026-11' }), '2026-12-20', day).start.slice(0, 7)).toBe('2026-11');
  });
  it('follow a merged category', () => {
    const merged = book.merge('food.groceries', 'food.dining');
    expect(budgetStatus(budget({ scope: { type: 'category', id: 'food.dining' } }), lines, merged, { today: '2026-12-20' }).spent).toBe(rs(800));
  });
});

describe('bills', () => {
  const bill: Bill = { id: 'b', name: 'Rent', amount: 1, accountId: 'bank', categoryId: 'home.rent', frequency: 'monthly', nextDue: '2026-01-31', dueDay: 31, remindDays: 7 };
  it('remember the day first chosen', () => {
    let b = bill;
    const seen = [1, 2, 3].map(() => (b = markPaid(b, '2026-02-01')).nextDue);
    expect(seen).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
    expect(markPaid({ ...bill, frequency: 'weekly' }, '').nextDue).toBe('2026-02-07');
    expect(markPaid({ ...bill, frequency: 'quarterly' }, '').nextDue).toBe('2026-04-30');
    expect(markPaid({ ...bill, frequency: 'yearly', nextDue: '2028-02-29', dueDay: 29 }, '').nextDue).toBe('2029-02-28');
  });
  it('show overdue ones first and hide paused ones', () => {
    const list = [{ ...bill, id: 'later', nextDue: '2026-02-20' }, { ...bill, id: 'soon', nextDue: '2026-02-05' }, { ...bill, id: 'late' }, { ...bill, id: 'off', paused: true }];
    expect(billsToShow(list, '2026-02-01').map((x) => [x.bill.id, x.days])).toEqual([['late', -1], ['soon', 4]]);
  });
});
