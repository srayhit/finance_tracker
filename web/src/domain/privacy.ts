// Removes anything that identifies a person or account before text is stored.
// It cannot recognise a person's name, which is why stored data is also encrypted.

export const REMOVED = '[removed]';

const RULES: readonly (readonly [RegExp, string])[] = [
  // Email first, then UPI IDs, which look like an email with no dot after the @.
  [/[\w.+%-]+@[a-z\d-]+(?:\.[a-z\d-]+)+/gi, REMOVED],
  [/[\w.-]{2,}@[a-z][a-z\d]+/gi, REMOVED],
  // GSTIN contains a PAN, so it goes first.
  [/\b\d{2}[a-z]{5}\d{4}[a-z][a-z\d]z[a-z\d]\b/gi, REMOVED],
  [/\b[a-z]{5}\d{4}[a-z]\b/gi, REMOVED],
  [/\b[a-z]{4}0(?=[a-z\d]*\d)[a-z\d]{6}\b/gi, REMOVED],
  [/\b\d{3}-\d{2}-\d{4}\b/g, REMOVED],
  // Short numbers count only when a label says what they are.
  [/\b(a\/c|acct|account)(?:\s*(?:no\.?|number|num|ending|ends?(?: in| with)?|#))?\s*[:#-]?\s*[x*]*\d{3,}\b/gi, `$1 ${REMOVED}`],
  [/\b(card)\s*(?:no\.?|number|num|ending|ends?(?: in| with)?|#)(?:\s*in)?\s*[:#-]?\s*[x*]*\d{3,}\b/gi, `$1 ${REMOVED}`],
  [/[x*]{2,}[\s-]?\d{3,}\b/gi, REMOVED],
  // Phone, card and account numbers, with or without spaces and dashes.
  [/(?<![\d,.])\+?\(?\d(?:[\s().-]{0,2}\d){9,18}(?![\d,])/g, REMOVED],
  [/(?<![\d,.])\d{8,}(?![\d,])/g, REMOVED],
];

export function redact(value: string, maxLength = 120): string {
  let text = value
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  for (const [pattern, replacement] of RULES) text = text.replace(pattern, replacement);
  text = text.replace(/\s+/g, ' ').trim();
  return text.length <= maxLength ? text : text.slice(0, maxLength).replace(/\[[a-z]*$/, '').trim();
}

/** Account, category and bill names are refused, not silently changed. */
export function checkName(value: string, maxLength = 60): string {
  const plain = value.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (!plain) throw new Error('Enter a name.');
  if (redact(plain, 1000) !== plain) {
    throw new Error('That looks like an account number, phone number or ID. Use a nickname instead.');
  }
  if (plain.length > maxLength) throw new Error(`Use ${maxLength} characters or fewer.`);
  return plain;
}
