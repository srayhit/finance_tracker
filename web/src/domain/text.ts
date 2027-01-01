/** Lower case, whole words only. Plurals become a shared form for matching, not for display. */
export function words(text: string): string[] {
  return text.toLowerCase().normalize('NFKC').replace(/['’]/g, '').replace(/&/g, ' and ')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(singular);
}

function singular(word: string): string {
  if (word.length <= 3) return word;
  // Both spellings meet in the middle: movie and movies, berry and berries, shoe and shoes.
  if (word.length > 4 && /ies?$/.test(word)) return word.replace(/ies?$/, 'y');
  if (/.oes?$/.test(word)) return word.replace(/es?$/, '');
  if (/(ch|sh|x|ss|us)es$/.test(word)) return word.slice(0, -2);
  if (/(ss|us|is)$/.test(word)) return word;
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

/** 0–100. The same measure as the old app: twice the shared letters over the total. */
export function similarity(a: string, b: string): number {
  if (!a.length && !b.length) return 100;
  let row = new Array<number>(b.length + 1).fill(0);
  for (const letter of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) {
      next[j] = letter === b[j - 1] ? row[j - 1]! + 1 : Math.max(row[j]!, next[j - 1]!);
    }
    row = next;
  }
  return (200 * row[b.length]!) / (a.length + b.length);
}
