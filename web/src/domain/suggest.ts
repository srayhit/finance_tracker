import { BUILT_IN, type CategoryBook } from './categories.ts';
import { INCOME_WORDS, MERCHANTS, WORDS } from './lexicon.ts';
import { similarity, words } from './text.ts';

export type Sureness = 'learned' | 'sure' | 'unsure' | 'none';

export interface Suggestion {
  categoryId: string;
  sureness: Sureness;
  merchant?: string;
  items: string[];
}

/** One remembered correction. The newest wins when two devices disagree. */
export interface Learned {
  key: string;
  categoryId: string;
  updatedAt: string;
}

interface Phrase {
  name: string;
  words: string[];
  categoryId: string;
  merchant?: string;
}
interface Hit {
  phrase: Phrase;
  at: number;
}

const split = (list: string) => list.split(', ').map((name) => ({ name, words: words(name) }));
const phrasesFrom = (map: Record<string, string>): Phrase[] =>
  Object.entries(map).flatMap(([categoryId, list]) => split(list).map((p) => ({ ...p, categoryId })));

const EXPENSE: Phrase[] = [
  ...phrasesFrom(WORDS),
  ...Object.entries(MERCHANTS).flatMap(([merchant, [categoryId, aliases]]) =>
    split(aliases).map((p) => ({ ...p, categoryId, merchant }))),
];
const INCOME = phrasesFrom(INCOME_WORDS);

const JOINING = new Set(['a', 'an', 'the', 'from', 'to', 'at', 'in', 'on', 'for', 'with', 'of', 'and', 'via', 'by', 'my', 'paid', 'bought']);

function find(text: readonly string[], phrases: readonly Phrase[]): Hit[] {
  const hits: Hit[] = [];
  for (const phrase of phrases) {
    const { words: w } = phrase;
    for (let at = 0; at + w.length <= text.length; at++) {
      if (w.every((word, i) => text[at + i] === word)) hits.push({ phrase, at });
    }
  }
  // Longest first, then drop anything inside a longer phrase ("gas" in "gas cylinder").
  hits.sort((a, b) => b.phrase.words.length - a.phrase.words.length || a.at - b.at);
  const used = new Set<number>();
  return hits.filter(({ phrase, at }) => {
    const places = phrase.words.map((_, i) => at + i);
    // A shop and an item may share a word; two items may not.
    if (places.some((p) => used.has(p))) return false;
    places.forEach((p) => used.add(p));
    return true;
  });
}

const PREPARED = new Set(['food.dining', 'food.coffee']);

function keysFor(text: readonly string[], merchant: string | undefined, items: readonly string[]) {
  const said = text.filter((w) => !JOINING.has(w)).join(' ');
  const key = merchant ? `shop:${merchant}${items.length ? `|${[...items].sort().join('+')}` : ''}` : '';
  return { exact: `text:${said}`, shop: key };
}

export function suggest(
  description: string, categories: CategoryBook, learned: readonly Learned[] = [], type: 'expense' | 'income' = 'expense',
): Suggestion {
  const text = words(description);
  const own: Phrase[] = categories.choices(type)
    .filter((c) => /^(?!needs$)[^.]+$/.test(c.id))
    .map((c) => ({ name: c.name, words: words(c.name), categoryId: c.id }));
  const hits = find(text, [...own, ...(type === 'income' ? INCOME : EXPENSE)]);
  // In "uber to hotel", the hotel is where the ride went, not what was paid for.
  const ride = hits.find((h) => h.phrase.categoryId === 'transport.cabs' &&
    text.some((word, i) => i > h.at && (word === 'to' || word === 'from')));
  const relevant = ride ? hits.filter((h) => h.phrase.categoryId === 'transport.cabs') : hits;
  const shops = relevant.filter((h) => h.phrase.merchant);
  const things = relevant.filter((h) => !h.phrase.merchant);
  const merchant = shops[0]?.phrase.merchant;
  const items = things.map((h) => h.phrase.name);
  const answer = (id: string, sureness: Sureness): Suggestion => ({
    categoryId: categories.resolve(id), sureness, items, ...(merchant ? { merchant } : {}),
  });

  const remembered = recall(text, merchant, items, learned, (id) => categories.find(id)?.type === type);
  if (remembered) return answer(remembered, 'learned');

  const best = things[0];
  if (best) {
    const id = best.phrase.categoryId;
    const shopCategory = shops[0]?.phrase.categoryId ?? '';
    // Pizza from a delivery app is food delivery.
    if (PREPARED.has(id) && shopCategory === 'food.delivery') return answer(shopCategory, 'sure');
    const rivals = things.filter((h) => h.phrase.words.length === best.phrase.words.length && h.phrase.categoryId !== id);
    return answer(id, rivals.length ? 'unsure' : 'sure');
  }
  if (shops[0]?.phrase.categoryId) return answer(shops[0].phrase.categoryId, 'sure');
  if (merchant) return answer(BUILT_IN.needs, 'none');

  if (type === 'expense') {
    const close = closeSpelling(text);
    if (close) {
      return {
        categoryId: categories.resolve(close.categoryId || BUILT_IN.needs), sureness: close.categoryId ? 'unsure' : 'none', items,
        ...(close.merchant ? { merchant: close.merchant } : {}),
      };
    }
  }
  return type === 'income' ? answer('income.other', 'unsure') : answer(BUILT_IN.needs, 'none');
}

function closeSpelling(text: readonly string[]): Phrase | undefined {
  let best: Phrase | undefined;
  let score = 85;
  for (const word of text) {
    if (word.length < 5) continue;
    for (const phrase of EXPENSE) {
      const known = phrase.words[0]!;
      if (phrase.words.length !== 1 || known.length < 5 || known[0] !== word[0]) continue;
      const s = similarity(word, known);
      if (s >= score && (s > score || !best)) [best, score] = [phrase, s];
    }
  }
  return best;
}

function recall(
  text: readonly string[], merchant: string | undefined, items: readonly string[],
  learned: readonly Learned[], usable: (categoryId: string) => boolean,
): string | undefined {
  const rules = new Map<string, Learned>();
  for (const rule of learned) {
    const old = rules.get(rule.key);
    if (usable(rule.categoryId) && (!old || rule.updatedAt > old.updatedAt)) rules.set(rule.key, rule);
  }
  if (!rules.size) return undefined;
  const { exact, shop } = keysFor(text, merchant, items);
  const direct = rules.get(exact) ?? (shop ? rules.get(shop) : undefined);
  if (direct) return direct.categoryId;
  // A phrase taught earlier may be part of a longer line, unless the
  // dictionary knows something at least as specific.
  const longestItem = Math.max(0, ...items.map((i) => i.split(' ').length));
  const line = ` ${exact.slice(5)} `;
  return [...rules.values()]
    .filter((r) => r.key.startsWith('text:') && r.key.length > 5 && line.includes(` ${r.key.slice(5)} `))
    .filter((r) => r.key.slice(5).split(' ').length > longestItem)
    .sort((a, b) => b.key.length - a.key.length || a.key.localeCompare(b.key))[0]?.categoryId;
}

/** Call with text that has already been through `redact`. */
export function learn(description: string, categoryId: string, categories: CategoryBook, updatedAt: string): Learned[] {
  const text = words(description);
  const { merchant, items } = suggest(description, categories);
  const { exact, shop } = keysFor(text, merchant, items);
  return [exact, shop].filter((key) => key && key !== 'text:').map((key) => ({ key, categoryId, updatedAt }));
}
