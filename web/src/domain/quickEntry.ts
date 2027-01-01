// Reads one typed line into a draft. Everything happens on the device, and the
// person always reviews the draft before it is saved.
import type { Currency } from './money.ts';
import { convert, MICRO, mulDiv, parseAmount } from './money.ts';
import type { IsoDate } from './dates.ts';
import { addDays, clampedDate, isDate, weekday } from './dates.ts';
import type { Account, Method, Original } from './types.ts';
import { BUILT_IN, type CategoryBook } from './categories.ts';
import { redact } from './privacy.ts';
import { suggest, type Learned } from './suggest.ts';
import { words } from './text.ts';

export type DraftField = 'amount' | 'date' | 'account' | 'toAccount' | 'category' | 'received';

export interface QuickDraft {
  /** A loan payment is split into principal and interest from the loan's terms. */
  kind: 'expense' | 'income' | 'refund' | 'transfer' | 'loan_payment';
  /** In the account's currency. Null when the person must type it. */
  amount: number | null;
  /** Set when the line used a different currency from the account. */
  original?: Original;
  /** Every number that could be the amount, when there is more than one. */
  amountChoices: number[];
  date: IsoDate;
  accountId: string | null;
  toAccountId: string | null;
  method: Method | null;
  categoryId: string;
  merchant?: string;
  items: string[];
  quantity?: { amount: number; unit: string };
  description: string;
  /** The line names a bank or card that is not set up yet, so the screen can offer to add it. */
  newAccount?: { name: string; kind: 'credit_card' | 'bank' | null };
  /** Shown highlighted on the review screen. */
  uncertain: Set<DraftField>;
}

export interface QuickContext {
  today: IsoDate;
  accounts: readonly Account[];
  categories: CategoryBook;
  learned?: readonly Learned[];
  /** The account last used with each payment method. */
  usual?: Partial<Record<Method, string>>;
  /** Home currency per unit, in millionths. */
  rates?: ReadonlyMap<Currency, number>;
  home?: Currency;
}

const METHODS: readonly (readonly [Method, RegExp])[] = [
  ['upi', /\b(?:upi|gpay|google pay|phonepe|bhim|paytm)\b/i],
  ['netbanking', /\b(?:net ?banking|neft|imps|rtgs|bank transfer|wire|ach|zelle)\b/i],
  ['auto_debit', /\b(?:auto ?debit|autopay|standing instruction)\b/i],
  ['cheque', /\b(?:cheque|check)\b/i],
  ['cash', /\b(?:cash on delivery|cod|cash)\b/i],
  ['wallet', /\bwallet\b/i],
  ['card', /\b(?:credit card|debit card|swiped|(?<!\b(?:metro|gift|sim|sd|memory|graphics) )card)\b/i],
];

const UNITS: Record<string, string> = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g',
  l: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l', ml: 'ml', lb: 'lb', lbs: 'lb', oz: 'oz',
  gallon: 'gal', gallons: 'gal', dozen: 'dozen', pc: 'pcs', pcs: 'pcs', piece: 'pcs', pieces: 'pcs',
  pack: 'pack', packs: 'pack', packet: 'pack', packets: 'pack',
};
const UNIT_WORDS = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
const QUANTITY = new RegExp(`(?<![\\d.,₹$])(\\d+(?:\\.\\d+)?)\\s*(${UNIT_WORDS})\\b`, 'i');
/** Wraps a quantity so it is not mistaken for the amount. */
const FENCE = '\u0001';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseQuickEntry(line: string, context: QuickContext): QuickDraft {
  const { categories, home = 'INR' } = context;
  const uncertain = new Set<DraftField>();
  let text = ` ${line.slice(0, 300).normalize('NFKC').replace(/[\s\p{Cc}]+/gu, ' ')} `;

  // Dates come out before redaction, since a date beside an amount looks like a long number.
  const when = takeDate(text, context.today);
  if (when.unsure) uncertain.add('date');
  text = ` ${redact(when.text, 300)} `;

  let quantity: QuickDraft['quantity'];
  text = text.replace(QUANTITY, (whole, n: string, unit: string) => {
    // "5g plan" is a phone network, not five grams.
    if (/^[45]$/.test(n) && /^g$/i.test(unit)) return whole;
    quantity = { amount: Number(n), unit: UNITS[unit.toLowerCase()]! };
    return ` ${FENCE}${whole}${FENCE} `;
  });

  const found = takeAmounts(text);
  text = found.text.replaceAll(FENCE, '');
  const method = METHODS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;

  const open = context.accounts.filter((a) => !a.closed);
  const route = findTransfer(text, open);
  let kind: QuickDraft['kind'] = 'expense';
  let account: Account | null;
  let to: Account | null = null;
  let mention: Mention | null = null;
  if (route) {
    ({ kind, from: account, to } = route);
    if (!to) uncertain.add('toAccount');
    if (!account) {
      uncertain.add('account');
      account = open.find((a) => a.id === context.usual?.[method ?? 'netbanking'] && a.id !== to?.id && a.kind !== 'credit_card') ?? null;
    }
  } else {
    mention = findUnknownAccount(text, open);
    if (mention) {
      // Never fall back to a different card without saying so.
      text = mention.rest;
      account = null;
      uncertain.add('account');
    } else {
      const picked = pickAccount(text, open, method, found.currency, context.usual);
      account = picked.account;
      if (picked.unsure) uncertain.add('account');
    }
  }

  const moving = kind === 'transfer' || kind === 'loan_payment';
  let description = moving ? '' : describe(text, account);
  let suggestion = suggest(description, categories, context.learned);
  const sure = () => suggestion.sureness === 'learned' || suggestion.sureness === 'sure';
  if (kind === 'expense') {
    if (/\b(?:refund|refunded|returned)\b/i.test(text)) kind = 'refund';
    else if (readsAsIncome(text, sure())) {
      kind = 'income';
      suggestion = suggest(description, categories, context.learned, 'income');
      // An account called Salary can swallow the word that says what the money was.
      if (!sure()) {
        const whole = suggest(text, categories, context.learned, 'income');
        if (whole.sureness === 'sure') [suggestion, description] = [whole, redact(whole.items.join(' '))];
      }
    }
  }
  if (!moving && !sure()) uncertain.add('category');

  const currency = found.currency ?? account?.currency ?? home;
  const read = (value: { text: string }) => parseAmount(value.text, currency) || null;
  const amounts = found.values.map(read).filter((n) => n !== null);
  const marked = found.values.filter((v) => v.marked);
  const clear = marked.length === 1 ? read(marked[0]!) : amounts.length === 1 ? amounts[0]! : null;
  if (!clear) uncertain.add('amount');

  let amount = clear ?? (amounts.length ? Math.max(...amounts) : null);
  let original: Original | undefined;
  if (amount && account && account.currency !== currency) {
    if (kind === 'expense') original = { amount, currency };
    amount = estimate(amount, currency, account.currency, home, context.rates);
    uncertain.add('amount');
  }
  if (to && account && to.currency !== account.currency) uncertain.add('received');

  return {
    kind, amount, amountChoices: clear ? [] : [...new Set(amounts)], date: when.date,
    accountId: account?.id ?? null, toAccountId: to?.id ?? null, method,
    categoryId: moving ? BUILT_IN.needs : suggestion.categoryId,
    items: suggestion.items, description, uncertain,
    ...(suggestion.merchant ? { merchant: suggestion.merchant } : {}),
    ...(original ? { original } : {}),
    ...(mention ? { newAccount: { name: mention.name, kind: mention.kind } } : {}),
    ...(quantity ? { quantity } : {}),
  };
}

const only = <T>(list: readonly T[]): T | null => (list.length === 1 ? list[0]! : null);

/** "maid salary" and "income tax" are spending; "salary 85000" is not. */
function readsAsIncome(text: string, knownSpending: boolean): boolean {
  if (/\b(?:received|credited|earned|got paid|cashback|dividend)\b/i.test(text)) return true;
  return !knownSpending && /\b(?:income|salary|paycheck|payroll|bonus|stipend|interest|freelance|rsu|espp)\b/i.test(text);
}

function estimate(minor: number, from: Currency, to: Currency, home: Currency, rates?: ReadonlyMap<Currency, number>): number | null {
  const a = from === home ? MICRO : rates?.get(from);
  const b = to === home ? MICRO : rates?.get(to);
  return a && b ? convert(minor, from, to, mulDiv(a, MICRO, b)) : null;
}

interface Route {
  kind: 'transfer' | 'loan_payment';
  from: Account | null;
  to: Account | null;
}

/** Money moving between the person's own accounts, which must never count as spending. */
function findTransfer(text: string, open: readonly Account[]): Route | null {
  const has = (pattern: RegExp) => pattern.test(text);
  const cards = open.filter((a) => a.kind === 'credit_card');
  const sources = open.filter((a) => a.kind !== 'credit_card' && a.kind !== 'loan');
  const before = text.replace(/\bfrom\b.*$/i, '');
  const afterFrom = /\bfrom\b(.*?)(?:\bto\b|$)/i.exec(text)?.[1] ?? '';
  const afterTo = /\bto\b(.*?)(?:\bfrom\b|$)/i.exec(text)?.[1] ?? '';

  const loans = open.filter((a) => a.kind === 'loan');
  if (loans.length && has(/\b(?:emi|loan (?:payment|instal?lment))\b/i)) {
    return { kind: 'loan_payment', from: only(named(afterFrom || text, sources)), to: only(named(text, loans)) ?? (has(/\bloan\b/i) ? only(loans) : null) };
  }
  // "amex bill" pays the card; "dinner bill amex" is dinner.
  const line = words(text);
  const cardBill = line.some((word, i) => /^(?:bill|payment|due)$/.test(word) &&
    (line[i - 1] === 'card' || cards.some((c) => nameWords(c).includes(line[i - 1] ?? ''))));
  if (cardBill) {
    return { kind: 'transfer', from: only(named(afterFrom, sources)), to: only(named(before, cards)) ?? only(cards) };
  }
  if (has(/\b(?:withdrew|withdrawn|withdrawal|atm)\b/i) && !has(/\b(?:fee|charge)s?\b/i)) {
    const banks = sources.filter((a) => a.kind === 'bank');
    return { kind: 'transfer', from: only(named(text, banks)) ?? only(banks), to: only(open.filter((a) => a.kind === 'cash')) };
  }
  // "sent 500 to a friend" names no account, so it is spending.
  if (has(/\b(?:transfer|transferred|moved?|sent)\b/i) && named(afterTo, open).length) {
    const to = only(named(afterTo, open));
    const from = only(named(afterFrom || text.replace(/\bto\b.*$/i, ''), sources.filter((a) => a !== to)));
    return { kind: 'transfer', from, to };
  }
  return null;
}

function takeDate(text: string, today: IsoDate): { date: IsoDate; text: string; unsure: boolean } {
  const thisYear = Number(today.slice(0, 4));
  /** Without a year, the most recent such day that has already happened. */
  const recent = (month: number, day: number, year?: string): IsoDate | null => {
    const make = (y: number) => {
      const date = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return isDate(date) ? date : null;
    };
    if (year) return make(year.length === 2 ? 2000 + Number(year) : Number(year));
    const date = make(thisYear);
    return date && date <= today ? date : make(thisYear - 1);
  };
  const monthOf = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  const tries: [RegExp, (m: RegExpExecArray) => IsoDate | null, ((m: RegExpExecArray) => boolean)?][] = [
    [/\b(?:on )?(\d{4}-\d{2}-\d{2})\b/, (m) => (isDate(m[1]!) ? m[1]! : null)],
    [/\bday before yesterday\b/i, () => addDays(today, -2)],
    [/\byesterday\b/i, () => addDays(today, -1)],
    [/\btoday\b/i, () => today],
    [/\b(\d{1,3}) days? ago\b/i, (m) => addDays(today, -Number(m[1]))],
    [/\blast month\b/i, () => clampedDate(thisYear, Number(today.slice(5, 7)) - 1, Number(today.slice(8))), () => true],
    [new RegExp(`\\b(?:on )?(\\d{1,2})(?:st|nd|rd|th)? ${MONTH}\\b(?:,? (20\\d{2})\\b)?`, 'i'), (m) => recent(monthOf(m[2]!), Number(m[1]), m[3])],
    [new RegExp(`\\b(?:on )?${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (20\\d{2})\\b)?`, 'i'), (m) => recent(monthOf(m[1]!), Number(m[2]), m[3])],
    // "rent 1st" could mean something else, so it is flagged.
    [/\b(?:on )?(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/i, (m) => {
      const month = Number(today.slice(5, 7));
      const inMonth = clampedDate(thisYear, month, Number(m[1]));
      return Number(m[1]) < 1 || Number(m[1]) > 31 ? null : inMonth <= today ? inMonth : clampedDate(thisYear, month - 1, Number(m[1]));
    }, () => true],
    // Day first, as in India. Flagged when it could also be read month first.
    [/(?<![\d/])(?:on )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/, (m) => recent(Number(m[2]), Number(m[1]), m[3]),
      (m) => Number(m[1]) <= 12 && Number(m[1]) !== Number(m[2])],
    [new RegExp(`\\b(?:on |last )?(${DAYS.join('|')})\\b`, 'i'),
      (m) => addDays(today, -(((weekday(today) - DAYS.indexOf(m[1]!.toLowerCase()) + 6) % 7) + 1))],
  ];
  for (const [pattern, read, doubtful] of tries) {
    const match = pattern.exec(text);
    const date = match && read(match);
    if (!match || !date) continue;
    const future = date > today;
    return {
      date: future ? today : date,
      text: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`,
      unsure: future || (doubtful?.(match) ?? false),
    };
  }
  return { date: today, text, unsure: false };
}

/** How many places each word moves the decimal point. */
const PLACES: Record<string, number> = { k: 3, lakh: 5, lakhs: 5, lac: 5, crore: 7, crores: 7, cr: 7 };
const NUMBER = /(?<![\p{L}\d.,-])(₹ ?|rs\.? ?|inr ?|us\$ ?|\$ ?|usd ?)?(\d[\d,]*(?:\.\d+)?)(?: ?(k|lakhs?|lac|crores?|cr)\b)?(?:\/-)?(?: ?(rupees?|rs|inr|dollars?|usd|bucks)\b)?(?![\p{L}\d])/giu;

function takeAmounts(text: string): { values: { text: string; marked: boolean }[]; currency: Currency | null; text: string } {
  const values: { text: string; marked: boolean }[] = [];
  const spoken: Currency[] = [];
  const parts = text.split(FENCE).map((part, i) => {
    if (i % 2) return part;
    return part.replace(NUMBER, (_whole, before?: string, digits = '', scale?: string, after?: string) => {
      const mark = (before ?? after ?? '').trim();
      if (mark) spoken.push(/^(?:\$|us|dollar|buck)/i.test(mark) ? 'USD' : 'INR');
      const plain = digits.replaceAll(',', '');
      values.push({ text: scale ? movePoint(plain, PLACES[scale.toLowerCase()]!) : plain, marked: !!mark });
      return ' ';
    });
  });
  const rest = parts.join(FENCE);
  if (/\b(?:usd|dollars?)\b/i.test(rest)) spoken.push('USD');
  if (/\b(?:inr|rupees?)\b/i.test(rest)) spoken.push('INR');
  return { values, currency: spoken[0] ?? null, text: rest.replace(/\b(?:usd|dollars?|inr|rupees?)\b/gi, ' ') };
}

/** 1.25 lakh → 125000, done on the text so nothing is lost to rounding. */
function movePoint(digits: string, places: number): string {
  const [whole = '', fraction = ''] = digits.split('.');
  const padded = fraction.padEnd(places, '0');
  return `${whole}${padded.slice(0, places)}.${padded.slice(places)}`;
}

/** Words that describe a kind of account rather than naming one. */
const KIND_WORDS = new Set(['card', 'credit', 'debit', 'account', 'bank', 'wallet', 'cash', 'saving', 'the', 'my', 'usd', 'inr']);
const nameWords = (account: Account) => [...words(account.name), ...words(account.bank ?? '')].filter((w) => !KIND_WORDS.has(w));

const BANKS = new Set([
  'hdfc', 'icici', 'sbi', 'axis', 'kotak', 'idfc', 'indusind', 'rbl', 'pnb', 'canara', 'hsbc', 'dbs', 'federal', 'citi', 'citibank',
  'chase', 'amex', 'barclays', 'wells', 'schwab', 'sofi',
]);
const CARD_NAMES = new Set(['amex', 'scapia', 'onecard', 'regalia', 'millennia', 'infinia', 'magnus', 'platinum', 'sapphire']);
const INITIALS = new Set(['hdfc', 'icici', 'sbi', 'idfc', 'rbl', 'pnb', 'hsbc', 'dbs']);

interface Mention {
  name: string;
  kind: 'credit_card' | 'bank' | null;
  /** The line without the account in it. */
  rest: string;
}

/** "with axis scapia" when no account by that name exists. */
function findUnknownAccount(text: string, open: readonly Account[]): Mention | null {
  const tokens = text.split(' ').filter(Boolean);
  const plain = tokens.map((t) => words(t)[0] ?? '');
  const known = (word: string) => BANKS.has(word) || CARD_NAMES.has(word);
  const first = plain.findIndex(known);
  if (first < 0) return null;
  const stop = (i: number) => i < 0 || i >= tokens.length || JOINING.test(tokens[i]!);
  let start = first;
  while (!stop(start - 1) && first - start < 3) start--;
  // After "with", "using" and so on, everything up to the next joining word is the account's name.
  const introduced = start > 0 && /^(?:with|using|via|from|by|on)$/i.test(tokens[start - 1]!);
  if (!introduced) start = first;
  let end = first + 1;
  while (!stop(end) && end - start < 5 && (introduced || known(plain[end]!) || KIND_WORDS.has(plain[end]!))) end++;

  const said = plain.slice(start, end).filter((w) => !KIND_WORDS.has(w));
  if (open.some((a) => said.every((w) => nameWords(a).includes(w)))) return null;
  const shown = tokens.slice(start, end).filter((t) => !/^(?:my|the)$/i.test(t));
  const kindWords = plain.slice(start, end);
  const kind = kindWords.includes('debit') || kindWords.includes('bank') || kindWords.includes('account') ? 'bank'
    : kindWords.includes('card') || said.some((w) => CARD_NAMES.has(w)) ? 'credit_card' : null;
  return {
    kind,
    name: shown.map((t) => (INITIALS.has(t.toLowerCase()) ? t.toUpperCase() : t[0]!.toUpperCase() + t.slice(1))).join(' '),
    rest: [...tokens.slice(0, introduced ? start - 1 : start), ...tokens.slice(end)].join(' '),
  };
}

/** The best-matching accounts; more than one when it is a tie. */
function named(text: string, accounts: readonly Account[]): Account[] {
  const said = new Set(words(text));
  const scores = accounts.map((account) => {
    const special = nameWords(account);
    if (!special.length) return words(account.name).every((w) => said.has(w)) ? 1 : 0;
    return new Set(special.filter((w) => said.has(w))).size;
  });
  const best = Math.max(0, ...scores);
  return best ? accounts.filter((_, i) => scores[i] === best) : [];
}

function pickAccount(
  text: string, open: readonly Account[], method: Method | null, currency: Currency | null, usual: QuickContext['usual'],
): { account: Account | null; unsure: boolean } {
  const spendable = open.filter((a) => a.kind !== 'loan' && a.kind !== 'brokerage');
  const kinds: Partial<Record<Method, Account['kind']>> = { card: 'credit_card', cash: 'cash', wallet: 'wallet' };
  const kind = /\bdebit card\b/i.test(text) ? 'bank' : method ? (kinds[method] ?? 'bank') : null;
  // "hdfc card" means the card, not the savings account at the same bank.
  const ofKind = spendable.filter((a) => a.kind === kind);
  const narrowed = method && kinds[method] && ofKind.length ? ofKind : spendable;

  const matches = named(text, narrowed);
  const exact = only(matches) ?? only(matches.filter((a) => a.currency === currency));
  if (exact) return { account: exact, unsure: false };

  const inCurrency = narrowed.filter((a) => a.currency === currency);
  const pool = matches.length ? matches : inCurrency.length ? inCurrency : narrowed;
  const likely = pool.find((a) => method && a.id === usual?.[method])
    ?? only(kind ? pool.filter((a) => a.kind === kind) : pool);
  if (likely) return { account: likely, unsure: false };
  return { account: pool.find((a) => a.kind === (kind ?? 'bank')) ?? pool[0] ?? null, unsure: true };
}

const JOINING = /^(?:from|on|via|with|using|by|to|at|for|in|paid|spent|bought|purchased|got|back|as|i|my|a|an|the|and|of|[-,:])$/i;

/** What is left once the account, payment words and loose joining words are gone. */
function describe(text: string, account: Account | null): string {
  let kept = text.split(' ').filter(Boolean);
  const plain = (word: string) => words(word)[0] ?? '';
  const dropLast = (phrase: readonly string[]): boolean => {
    for (let at = kept.length - phrase.length; phrase.length && at >= 0; at--) {
      if (phrase.every((word, i) => plain(kept[at + i]!) === word)) {
        kept.splice(at, phrase.length);
        return true;
      }
    }
    return false;
  };
  // Only the last mention goes, so "salary into salary account" keeps its first word.
  if (account) {
    const whole = dropLast(words(account.name));
    for (const word of new Set(whole ? words(account.bank ?? '') : nameWords(account))) dropLast([word]);
  }
  let rest = kept.join(' ');
  for (const [, pattern] of METHODS) {
    // "credit card annual fee" needs its first words.
    rest = rest.replace(new RegExp(`${pattern.source}(?! (?:annual|joining|late|fee))`, 'gi'), ' ');
  }
  kept = rest.replace(/\brefund(?:ed)?\b/gi, ' ').split(' ').filter(Boolean);
  while (kept.length && JOINING.test(kept.at(-1)!)) kept.pop();
  while (kept.length && JOINING.test(kept[0]!)) kept.shift();
  // "salary 85000" may match an account called Salary; keep the word if nothing else is left.
  return redact(kept.join(' ') || text);
}
