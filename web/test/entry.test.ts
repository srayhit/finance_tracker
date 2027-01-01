import { describe, expect, it } from 'vitest';
import { CategoryBook } from '../src/domain/categories.ts';
import { INCOME_WORDS, MERCHANTS, WORDS } from '../src/domain/lexicon.ts';
import { learn, suggest } from '../src/domain/suggest.ts';
import { parseQuickEntry, type QuickContext } from '../src/domain/quickEntry.ts';
import { account, rs } from './helpers.ts';

const book = new CategoryBook();

// The 45 descriptions tried on the old app, where 10 came out clearly right.
const SAMPLES: [string, string][] = [
  ['apples from swiggy', 'Food › Groceries'], ['bought fruits from blinkit app', 'Food › Groceries'], ['2 kg chicken from local market', 'Food › Groceries'],
  ['dinner with friends', 'Food › Dining out'], ['swiggy', 'Food › Food delivery'], ['pizza from swiggy', 'Food › Food delivery'], ['milk from swiggy instamart', 'Food › Groceries'],
  ['uber to airport', 'Transport › Cabs'], ['ola cab', 'Transport › Cabs'], ['auto fare', 'Transport › Cabs'], ['metro card recharge', 'Transport › Public transit'],
  ['train ticket', 'Travel › Flights & trains'], ['electricity bill', 'Utilities › Electricity'], ['rent for december', 'Home › Rent'], ['jio recharge', 'Utilities › Mobile'],
  ['netflix subscription', 'Digital › Streaming'], ['medicine from apollo', 'Health › Medicine'], ['doctor visit', 'Health › Doctor'], ['school fees', 'Family › School'],
  ['gym membership', 'Health › Fitness'], ['haircut', 'Personal › Grooming'], ['movie tickets', 'Leisure › Movies & events'], ['myntra shirt', 'Personal › Clothing'],
  ['maid salary', 'Home › Household help'], ['insurance premium', 'Money › Insurance'], ['petrol', 'Transport › Fuel'], ['gas cylinder', 'Utilities › Cooking gas'],
  ['hotel booking', 'Travel › Hotels'], ['steam game', 'Digital › Games'], ['team lunch', 'Food › Dining out'], ['boiled eggs', 'Food › Groceries'],
  ['toilet paper', 'Food › Groceries'], ['saltwater taffy', 'Needs category'], ['price adjustment', 'Needs category'], ['amazon milk', 'Food › Groceries'],
  ['coffee beans from blinkit', 'Food › Groceries'], ['cab to phoenix mall', 'Transport › Cabs'], ['credit card annual fee', 'Money › Bank & card fees'],
  ['parking', 'Transport › Parking & tolls'], ['birthday gift', 'Personal › Gifts'], ['tel bill', 'Needs category'], ['checkup at hospital', 'Health › Doctor'],
  ['web hosting', 'Digital › Domains & hosting'], ['costco groceries', 'Food › Groceries'], ["trader joe's", 'Food › Groceries'],
];

describe('category suggestions', () => {
  it.each([...SAMPLES, ['uber to hotel', 'Transport › Cabs'], ['cab from hospital', 'Transport › Cabs'], ['uber eats pizza', 'Food › Food delivery'],
    ['2 movies', 'Leisure › Movies & events'], ['running shoes', 'Personal › Clothing'], ['team lunches', 'Food › Dining out'], ['strawberry cookies', 'Food › Coffee & snacks']])(
    '"%s" → %s', (text, wanted) => expect(book.label(suggest(text, book).categoryId)).toBe(wanted));

  it('know at least one phrase for every starter category, with no gaps or typos', () => {
    const known = [...Object.keys(WORDS), ...Object.keys(INCOME_WORDS)];
    for (const c of book.categories) if (!['needs', 'income.other'].includes(c.id)) expect(known).toContain(c.id);
    for (const id of [...known, ...Object.values(MERCHANTS).map(([c]) => c)]) if (id) expect(book.find(id)?.id).toBe(id);
    const wrong = Object.entries(WORDS).flatMap(([id, list]) =>
      list.split(', ').filter((phrase) => suggest(phrase, book).categoryId !== id || suggest(phrase, book).sureness !== 'sure'));
    expect(wrong).toEqual([]);
  });
  it('contain no Hindi', () => {
    const all = JSON.stringify([WORDS, MERCHANTS, INCOME_WORDS]);
    expect(all).not.toMatch(/\p{Script=Devanagari}/u);
    expect(all).not.toMatch(/\b(tel|chai|doodh|aloo|sabzi|sabji|kela|seb|aam|namak|atta|bhindi|kirana|mandi|dahi|pyaz|palak|gajar)\b/i);
  });
  it('never match inside a word', () => {
    for (const text of ['steam', 'pricey thing', 'hoteling']) expect(suggest(text, book).items).not.toContain('tea');
    expect(suggest('pricey thing', book).items).toEqual([]);
  });
  it('mark a close spelling as unsure', () => {
    expect(suggest('swigy', book)).toMatchObject({ categoryId: 'food.delivery', sureness: 'unsure', merchant: 'Swiggy' });
    expect(suggest('kite festival', book).sureness).toBe('none');
    expect(suggest('amazon', book)).toMatchObject({ categoryId: 'needs', merchant: 'Amazon' });
  });
  it('trust a correction over the dictionary, and apply it to that shop again', () => {
    const fixed = learn('swiggy', 'food.groceries', book, '1');
    expect(suggest('swiggy order', book, fixed)).toMatchObject({ categoryId: 'food.groceries', sureness: 'learned' });
    const uber = learn('uber to office', 'work.office', book, '1');
    expect(suggest('uber to home', book, uber).categoryId).toBe('work.office');
    const cable = learn('amazon cable', 'tech.hobby', book, '1');
    expect(suggest('amazon cable', book, cable).categoryId).toBe('tech.hobby');
    expect(suggest('amazon milk', book, cable).categoryId).toBe('food.groceries');
    const kite = learn('kite festival', 'leisure.events', book, '1');
    expect(suggest('kite festival with kids', book, kite).categoryId).toBe('leisure.events');
    const newer = learn('swiggy', 'food.coffee', book, '2');
    expect(suggest('swiggy', book, [...fixed, ...newer]).categoryId).toBe('food.coffee');
    expect(suggest('swiggy', book, [...newer, ...fixed]).categoryId).toBe('food.coffee');
  });
  it('recognise categories people add themselves', () => {
    const more = book.addCategory('family', 'Aquarium', 'k3f9');
    expect(suggest('aquarium filter', more)).toMatchObject({ categoryId: 'k3f9', sureness: 'sure' });
  });
});

describe('categories', () => {
  it('never swap a new name for a similar one', () => {
    for (const name of ['Car', 'Ship', 'Fee', 'Enter', 'Trans']) {
      expect(book.addCategory('leisure', name, `id-${name}`).find(`id-${name}`)?.name).toBe(name);
    }
    expect(book.similar('grocery').map((c) => c.name)).toContain('Groceries');
    expect(() => book.addCategory('food', ' groceries ', 'x')).toThrow(/already exists/);
    expect(() => book.addCategory('food', 'call 9876543210', 'x')).toThrow(/nickname/);
  });
  it('keep history when renamed, moved or merged', () => {
    expect(book.rename('food.dining', 'Eating out').move('food.dining', 'leisure').label('food.dining')).toBe('Leisure › Eating out');
    const merged = book.merge('tech.hobby', 'leisure.hobbies').merge('leisure.hobbies', 'leisure.sports');
    expect(merged.label('tech.hobby')).toBe('Leisure › Sports');
    expect(merged.choices('expense').map((c) => c.id)).not.toContain('tech.hobby');
  });
  it('settle when two devices merge in opposite directions', () => {
    const into: Record<string, string> = { 'food.dining': 'food.coffee', 'food.coffee': 'food.dining' };
    const loop = new CategoryBook({ groups: book.groups, categories: book.categories.map((c) => (into[c.id] ? { ...c, mergedInto: into[c.id]! } : c)) });
    expect(loop.resolve('food.dining')).toBe(loop.resolve('food.coffee'));
    expect(loop.choices('expense').map((c) => c.id)).toContain(loop.resolve('food.dining'));
  });
  it('protect the ones the app posts to', () => {
    expect(() => book.setHidden('money.fees', true)).toThrow();
    expect(() => book.merge('money.loan_interest', 'money.fees')).toThrow();
    expect(() => book.merge('food.dining', 'income.gift')).toThrow(/separate/);
    expect(() => book.move('food.dining', 'income')).toThrow(/separate/);
  });
});

describe('quick entry', () => {
  const context: QuickContext = {
    today: '2026-12-20', categories: book,
    accounts: [account('sal', 'bank', 0, { name: 'Salary account', bank: 'HDFC' }), account('reg', 'credit_card', 0, { name: 'Regal card', bank: 'HDFC' }),
      account('wal', 'wallet', 0, { name: 'Everyday wallet' }), account('cash', 'cash', 0, { name: 'Cash' }),
      account('usb', 'bank', 0, { name: 'US checking', currency: 'USD' }), account('ust', 'credit_card', 0, { name: 'Travel card', currency: 'USD' }), account('loan', 'loan', 0, { name: 'Home loan' })],
    usual: { upi: 'sal', card: 'reg' }, rates: new Map([['USD', 85_000_000]]),
  };
  const read = (text: string) => parseQuickEntry(text, context);
  const doubts = (text: string) => [...read(text).uncertain].sort();

  it.each<[string, object, string[]]>([
    ['250 uber hdfc card yesterday', { kind: 'expense', amount: rs(250), accountId: 'reg', categoryId: 'transport.cabs', date: '2026-12-19', merchant: 'Uber', description: 'uber' }, []],
    ['2kg apples swiggy 180 upi', { amount: rs(180), accountId: 'sal', categoryId: 'food.groceries', quantity: { amount: 2, unit: 'kg' }, method: 'upi', description: '2kg apples swiggy' }, []],
    ['$14 aws usd card', { amount: 1400, accountId: 'ust', categoryId: 'digital.cloud', description: 'aws' }, []],
    ['1500 refund keyboard card', { kind: 'refund', amount: rs(1500), accountId: 'reg', categoryId: 'tech.accessories', description: 'keyboard' }, []],
    ['900 kite festival', { amount: rs(900), categoryId: 'needs', description: 'kite festival' }, ['account', 'category']],
    ['salary 1,45,000 salary account', { kind: 'income', amount: rs(145000), accountId: 'sal', categoryId: 'income.salary', description: 'salary' }, []],
    ['salary 145000', { kind: 'income', accountId: 'sal', categoryId: 'income.salary' }, []],
    ['maid salary 3000 cash', { kind: 'expense', amount: rs(3000), accountId: 'cash', categoryId: 'home.help', description: 'maid salary' }, []],
    ['maid salary 3000 hdfc card', { kind: 'expense', accountId: 'reg', categoryId: 'home.help' }, []],
    ['received 85000 salary in hdfc account', { kind: 'income', amount: rs(85000), accountId: 'sal', categoryId: 'income.salary', description: 'salary' }, []],
    ['i spent 450 on lunch with friends using my regal card', { kind: 'expense', accountId: 'reg', categoryId: 'food.dining', description: 'lunch with friends' }, []],
    ['income tax 5000 upi', { kind: 'expense', categoryId: 'money.taxes' }, []],
    ['rent 25k upi 1 dec', { amount: rs(25000), date: '2026-12-01', categoryId: 'home.rent' }, []],
    ['sofa 1.25 lakh hdfc card', { amount: rs(125000), accountId: 'reg', categoryId: 'home.furniture' }, []],
    ['Rs. 499.50 netflix card on 15/12', { amount: rs(499.5), date: '2026-12-15', categoryId: 'digital.streaming' }, []],
    ['12 dollars spotify travel card', { amount: 1200, accountId: 'ust', categoryId: 'digital.streaming' }, []],
    ['paid regal card bill 18400 from salary', { kind: 'transfer', amount: rs(18400), accountId: 'sal', toAccountId: 'reg' }, []],
    ['transfer 5000 from salary to everyday', { kind: 'transfer', amount: rs(5000), accountId: 'sal', toAccountId: 'wal' }, []],
    ['regal bill 12000 from salary', { kind: 'transfer', accountId: 'sal', toAccountId: 'reg' }, []],
    ['dinner bill 900 regal', { kind: 'expense', accountId: 'reg', categoryId: 'food.dining' }, []],
    ['home loan emi 26000 salary account', { kind: 'loan_payment', amount: rs(26000), accountId: 'sal', toAccountId: 'loan' }, []],
    ['sim card 200 upi', { kind: 'expense', method: 'upi', categoryId: 'utilities.mobile', description: 'sim card' }, []],
    ['rent 32000 upi 1st', { amount: rs(32000), date: '2026-12-01', description: 'rent' }, ['date']],
    ['withdrew 2000 atm hdfc', { kind: 'transfer', amount: rs(2000), accountId: 'sal', toAccountId: 'cash' }, []],
    ['interest received 320 salary account', { kind: 'income', amount: rs(320), categoryId: 'income.interest' }, []],
    ['credit card annual fee 999 hdfc', { kind: 'expense', amount: rs(999), categoryId: 'money.fees', accountId: 'reg' }, []],
    ['metro card recharge 500 upi', { kind: 'expense', amount: rs(500), categoryId: 'transport.transit', accountId: 'sal' }, []],
  ])('"%s"', (text, wanted, unsure) => {
    expect(read(text)).toMatchObject(wanted);
    expect(doubts(text)).toEqual(unsure);
  });

  it('ask when two numbers could be the amount', () => {
    expect(read('3 pizzas 900 card')).toMatchObject({ amount: rs(900), amountChoices: [rs(3), rs(900)] });
    expect(doubts('iphone 17 case 899 card')).toContain('amount');
    expect(read('iphone 17 case ₹899 card')).toMatchObject({ amount: rs(899), amountChoices: [] });
    expect(read('lunch card').amount).toBeNull();
    expect(doubts('lunch card')).toEqual(['amount']);
  });
  it('keep the dollar price when a rupee card pays', () => {
    const draft = read('$14 aws regal card');
    expect(draft).toMatchObject({ accountId: 'reg', amount: rs(1190), original: { amount: 1400, currency: 'USD' } });
    expect(draft.uncertain.has('amount')).toBe(true);
    expect(parseQuickEntry('$14 aws regal card', { ...context, rates: new Map() }).amount).toBeNull();
  });
  it('ask for the amount received when currencies differ', () => {
    expect(read('transfer 87500 from salary to us checking')).toMatchObject({ kind: 'transfer', accountId: 'sal', toAccountId: 'usb' });
    expect(doubts('transfer 87500 from salary to us checking')).toEqual(['received']);
  });
  it('recognise a card by name, and offer to add one that is missing', () => {
    const line = 'spent 20000 on ikea shopping with axis scapia';
    const scapia = account('sc', 'credit_card', 0, { name: 'Axis Scapia' });
    const ace = account('ace', 'credit_card', 0, { name: 'Ace card', bank: 'Axis' });
    const added = parseQuickEntry(line, { ...context, accounts: [...context.accounts, ace, scapia] });
    expect(added).toMatchObject({ amount: rs(20000), accountId: 'sc', categoryId: 'home.furniture', merchant: 'IKEA', description: 'ikea shopping' });
    expect([...added.uncertain]).toEqual([]);
    expect(added.newAccount).toBeUndefined();
    // A different card from the same bank is not a match.
    for (const accounts of [context.accounts, [...context.accounts, ace]]) {
      const missing = parseQuickEntry(line, { ...context, accounts });
      expect(missing).toMatchObject({ accountId: null, categoryId: 'home.furniture', description: 'ikea shopping', newAccount: { name: 'Axis Scapia', kind: 'credit_card' } });
      expect([...missing.uncertain]).toEqual(['account']);
    }
    expect(read('450 lunch using my icici debit card').newAccount).toEqual({ name: 'ICICI Debit Card', kind: 'bank' });
    expect(read('900 kotak dinner')).toMatchObject({ newAccount: { name: 'Kotak', kind: null }, categoryId: 'food.dining', description: 'dinner' });
    for (const text of ['250 uber hdfc card', '800 dinner with friends', '900 shoes on sale card']) expect(read(text).newAccount).toBeUndefined();
  });
  it('read dates', () => {
    const date = (t: string) => read(`tea 20 cash ${t}`).date;
    expect(['friday', 'sunday', '3 days ago', 'day before yesterday', 'dec 25', '2026-12-05'].map(date))
      .toEqual(['2026-12-18', '2026-12-13', '2026-12-17', '2026-12-18', '2025-12-25', '2026-12-05']);
    expect(doubts('tea 20 cash 5/11')).toEqual(['date']);
    expect(doubts('tea 20 cash 2027-01-05')).toEqual(['date']);
  });
  it('never keep a phone number or UPI ID', () => {
    const draft = read('250 sent to 98765 43210 upi');
    expect(draft).toMatchObject({ kind: 'expense', amount: rs(250) });
    expect(JSON.stringify(draft)).not.toMatch(/43210/);
    expect(read('250 lunch ramesh@okhdfc upi').description).toBe('lunch [removed]');
  });
  it('survive odd input', () => {
    for (const text of ['', '   ', '₹', '....', '1/1/1/1', '((((', '$$$ 5', '🙂 20', 'a'.repeat(5000), '9'.repeat(400)]) expect(() => read(text)).not.toThrow();
    expect(parseQuickEntry('250 tea', { ...context, accounts: [] }).accountId).toBeNull();
  });
});
