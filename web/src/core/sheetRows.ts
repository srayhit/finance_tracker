import type { Cell } from './google.ts';

/** Ledger tab columns. The last two are hidden: which entry a row is, and a check of what was written. */
export const COLUMNS = ['Date', 'Type', 'Description', 'Category', 'Account', 'For', 'Amount', 'Currency', 'id', 'check'] as const;
const SHOWN = 8;
const AMOUNT = 6;

export const toNumber = (cell: Cell | undefined): number =>
  typeof cell === 'number' ? cell : Number(String(cell ?? '').replace(/[,\s₹$]/g, '') || NaN);

const tidy = (row: readonly Cell[]) =>
  Array.from({ length: SHOWN }, (_, i) => {
    const n = i === AMOUNT ? toNumber(row[i]) : NaN;
    return Number.isNaN(n) ? String(row[i] ?? '').trim() : n.toFixed(2);
  });
/** A short fingerprint, to notice edits. It isn't there for security. */
export function checkOf(row: readonly Cell[]): string {
  let h = 0xcbf29ce484222325n;
  for (const ch of new TextEncoder().encode(JSON.stringify(tidy(row)))) h = BigInt.asUintN(64, (h ^ BigInt(ch)) * 0x100000001b3n);
  return h.toString(36);
}
export const withCheck = (row: readonly Cell[], id: string): Cell[] => [...row.slice(0, SHOWN), id, checkOf(row)];

export interface SheetEdits {
  changed: { id: string; row: Cell[] }[];
  added: Cell[][];
  deleted: string[];
}
/** What a person changed since the app last wrote. Sorting the rows is not a change. */
export function findEdits(rows: readonly Cell[][], written: readonly string[]): SheetEdits {
  const out: SheetEdits = { changed: [], added: [], deleted: [] };
  const seen = new Set<string>();
  const known = new Set(written);
  for (const row of rows.slice(1)) {
    if (!tidy(row).some(Boolean)) continue;
    const id = String(row[8] ?? '');
    if (!id || !known.has(id) || seen.has(id)) {
      out.added.push(row.slice(0, SHOWN));
      continue;
    }
    seen.add(id);
    if (checkOf(row) !== String(row[9] ?? '')) out.changed.push({ id, row: row.slice(0, SHOWN) });
  }
  out.deleted = written.filter((id) => !seen.has(id));
  return out;
}

/** Spreadsheet programs run text that starts like this as a formula, so an export puts a quote first. */
export const csv = (rows: readonly (readonly Cell[])[]): string =>
  '\uFEFF' +
  rows
    .map((row) =>
      row
        .map((c) => (typeof c === 'number' ? String(c) : /^[=+\-@\t\r]/.test(c) ? `'${c}` : c))
        .map((s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s))
        .join(','),
    )
    .join('\r\n');
