/**
 * The ledger as it is stored and synced.
 *
 * Every record (an account, an entry, a trade...) keeps a time stamp per field, so two
 * devices can change things while offline and still agree once they have seen each
 * other's file. Merging gives the same result in any order, and merging twice changes nothing.
 *
 * Running totals such as a balance are kept as one sum per device. Two devices that each
 * add an entry offline therefore both count; neither overwrites the other.
 */
export type Value = string | number | boolean | Value[] | { [key: string]: Value };
export type Plain = Record<string, Value>;
type Stamped = [value: Value | null, stamp: string];
type Total = [sum: number, version: number];
export interface Rec {
  f: Record<string, Stamped>;
  c?: Record<string, Record<string, Total>>;
}
export interface Doc {
  v: 1;
  recs: Record<string, Rec>;
}

/** Fields that are running totals, by the kind of record (the part of the key before "/"). */
export const TOTALS: Record<string, readonly string[]> = { account: ['b'], loan: ['left', 'paid', 'adv', 'intPaid'], goal: ['set'] };

const ALIVE = '_';
const round = (n: number) => Math.round(n * 1e6) / 1e6;
const kindOf = (key: string) => key.slice(0, key.indexOf('/'));

export const emptyDoc = (): Doc => ({ v: 1, recs: {} });

const totalOf = (rec: Rec | undefined, field: string) =>
  round(Object.values(rec?.c?.[field] ?? {}).reduce((sum, [n]) => sum + n, 0));

/** The records that exist now, without any of the bookkeeping. */
export function view(doc: Doc): Map<string, Plain> {
  const out = new Map<string, Plain>();
  for (const [key, rec] of Object.entries(doc.recs)) {
    if (rec.f[ALIVE]?.[0] !== 1) continue;
    const plain: Plain = {};
    for (const [name, [value]] of Object.entries(rec.f)) if (name !== ALIVE && value !== null) plain[name] = value;
    for (const name of Object.keys(rec.c ?? {})) plain[name] = totalOf(rec, name);
    out.set(key, plain);
  }
  return out;
}

const timeOf = (stamp: string) => parseInt(stamp.slice(0, 9), 36);

/** Stamps sort by time. A device whose clock is behind still writes after everything it has seen. */
export function nextStamp(doc: Doc, device: string, now: number): string {
  let last = 0;
  for (const rec of Object.values(doc.recs)) for (const [, stamp] of Object.values(rec.f)) last = Math.max(last, timeOf(stamp));
  return `${Math.max(now, last + 1).toString(36).padStart(9, '0')}-${device}`;
}

/** Make the document match the given records. Returns whether anything was different. */
export function update(doc: Doc, state: ReadonlyMap<string, Plain>, device: string, now: number): boolean {
  let stamp = '';
  const at = () => (stamp ||= nextStamp(doc, device, now));
  for (const [key, plain] of state) {
    const totals = TOTALS[kindOf(key)] ?? [];
    let rec = doc.recs[key];
    if (!rec) rec = doc.recs[key] = { f: {} };
    if (rec.f[ALIVE]?.[0] !== 1) rec.f[ALIVE] = [1, at()];
    for (const [name, value] of Object.entries(plain)) {
      if (totals.includes(name)) {
        const change = round(Number(value) - totalOf(rec, name));
        if (!change && rec.c?.[name]) continue;
        const sums = ((rec.c ??= {})[name] ??= {});
        const [sum, version] = sums[device] ?? [0, 0];
        sums[device] = [round(sum + change), version + 1];
        at();
      } else if (JSON.stringify(rec.f[name]?.[0]) !== JSON.stringify(value)) rec.f[name] = [value, at()];
    }
    for (const [name, [value]] of Object.entries(rec.f)) {
      if (name !== ALIVE && value !== null && !(name in plain)) rec.f[name] = [null, at()];
    }
  }
  for (const [key, rec] of Object.entries(doc.recs)) {
    if (rec.f[ALIVE]?.[0] === 1 && !state.has(key)) rec.f[ALIVE] = [0, at()];
  }
  return stamp !== '';
}

const newer = (a: Stamped | undefined, b: Stamped) =>
  !a || b[1] > a[1] || (b[1] === a[1] && JSON.stringify(b[0]) > JSON.stringify(a[0]));

/** Bring another device's changes into this document. Returns whether anything was new. */
export function merge(doc: Doc, other: Doc): boolean {
  let changed = false;
  for (const [key, from] of Object.entries(other.recs)) {
    const rec = (doc.recs[key] ??= { f: {} });
    for (const [name, field] of Object.entries(from.f)) {
      if (newer(rec.f[name], field)) {
        if (JSON.stringify(rec.f[name]) !== JSON.stringify(field)) changed = true;
        rec.f[name] = field;
      }
    }
    for (const [name, sums] of Object.entries(from.c ?? {})) {
      const mine = ((rec.c ??= {})[name] ??= {});
      for (const [device, total] of Object.entries(sums)) {
        if (total[1] > (mine[device]?.[1] ?? 0)) {
          mine[device] = total;
          changed = true;
        }
      }
    }
  }
  return changed;
}

/** Checks that decrypted or imported data really is a ledger before it is used. */
export function isDoc(x: unknown): x is Doc {
  const doc = x as Doc;
  return !!doc && doc.v === 1 && typeof doc.recs === 'object' && Object.values(doc.recs).every((r) => r && typeof r.f === 'object');
}
