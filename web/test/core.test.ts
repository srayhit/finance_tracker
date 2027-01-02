import { afterEach, describe, expect, it, vi } from 'vitest';
import * as C from '../src/core/index.ts';

type State = Map<string, C.Plain>;
const clone = (d: C.Doc): C.Doc => structuredClone(d);
const plain = (d: C.Doc) => Object.fromEntries([...C.view(d)].sort(([a], [b]) => (a < b ? -1 : 1)));

describe('merging devices', () => {
  const start = () => {
    const doc = C.emptyDoc();
    C.update(doc, new Map([['account/a', { nm: 'Savings', b: 1000 }], ['entry/1', { n: 'Rent', a: 50 }]]), 'd1', 1000);
    return doc;
  };
  const edit = (doc: C.Doc, dev: string, now: number, f: (s: State) => void) => {
    const s = C.view(doc);
    f(s);
    return C.update(doc, s, dev, now);
  };
  it('keeps what was saved and notices when nothing changed', () => {
    const doc = start();
    expect(plain(doc)).toEqual({ 'account/a': { nm: 'Savings', b: 1000 }, 'entry/1': { n: 'Rent', a: 50 } });
    expect(C.update(doc, C.view(doc), 'd1', 2000)).toBe(false);
  });
  it('adds up balances changed on two devices at once', () => {
    const a = start();
    const b = clone(a);
    edit(a, 'd1', 2000, (s) => (s.get('account/a')!.b = 750));
    edit(b, 'd2', 2000, (s) => (s.get('account/a')!.b = 900));
    C.merge(a, b);
    C.merge(b, a);
    expect(C.view(a).get('account/a')!.b).toBe(650);
    expect(plain(b)).toEqual(plain(a));
  });
  it('merges different fields, and the later edit wins for the same one', () => {
    const a = start();
    const b = clone(a);
    edit(a, 'd1', 2000, (s) => Object.assign(s.get('entry/1')!, { n: 'House rent' }));
    edit(b, 'd2', 3000, (s) => Object.assign(s.get('entry/1')!, { a: 60, tag: 'x' }));
    C.merge(a, b);
    expect(C.view(a).get('entry/1')).toEqual({ n: 'House rent', a: 60, tag: 'x' });
    edit(a, 'd1', 4000, (s) => void delete s.get('entry/1')!.tag);
    C.merge(b, a);
    expect(C.view(b).get('entry/1')).toEqual({ n: 'House rent', a: 60 });
  });
  it('can remove something and bring it back', () => {
    const a = start();
    edit(a, 'd1', 2000, (s) => void s.delete('entry/1'));
    expect(C.view(a).has('entry/1')).toBe(false);
    edit(a, 'd1', 3000, (s) => void s.set('entry/1', { n: 'Rent', a: 50 }));
    expect(C.view(a).get('entry/1')).toEqual({ n: 'Rent', a: 50 });
  });
  it('still orders edits correctly when a clock is wrong', () => {
    const a = start();
    edit(a, 'd1', 9_000_000, (s) => Object.assign(s.get('entry/1')!, { n: 'First' }));
    const b = clone(a);
    edit(b, 'd2', 5, (s) => Object.assign(s.get('entry/1')!, { n: 'Second' }));
    C.merge(a, b);
    expect(C.view(a).get('entry/1')!.n).toBe('Second');
  });
  it('ends the same on every device, whatever order files arrive in', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 40; round++) {
      const first = start();
      const docs = [first, clone(first), clone(first)];
      let total = 1000;
      let now = 2000;
      for (let step = 0; step < 30; step++) {
        const i = rnd(3);
        const doc = docs[i]!;
        now += rnd(3);
        edit(doc, 'd' + i, now, (s) => {
          const key = 'entry/' + rnd(6);
          const change = rnd(500) - 250;
          s.get('account/a')!.b = Math.round(((s.get('account/a')!.b as number) + change / 100) * 1e6) / 1e6;
          total += change / 100;
          if (rnd(4) === 0) s.delete(key);
          else s.set(key, { n: 'x' + rnd(9), a: rnd(99) });
        });
        if (rnd(4) === 0) C.merge(doc, clone(docs[rnd(3)]!));
      }
      const orders = [[0, 1, 2], [2, 0, 1], [1, 2, 0]].map((o) => {
        const out = C.emptyDoc();
        for (const i of [...o, ...o]) C.merge(out, clone(docs[i]!));
        return out;
      });
      expect(plain(orders[1]!)).toEqual(plain(orders[0]!));
      expect(plain(orders[2]!)).toEqual(plain(orders[0]!));
      expect(C.view(orders[0]!).get('account/a')!.b).toBeCloseTo(total, 4);
    }
  });
});

describe('encryption', () => {
  it('opens with the passphrase or the recovery key, and nothing else', async () => {
    const { header, recovery, key } = await C.createVault('correct horse battery');
    const sealed = await C.seal(key, header.id, { secret: 'Salary 145000' });
    expect(new TextDecoder('latin1').decode(sealed)).not.toContain('Salary');
    expect(JSON.stringify(header)).not.toContain('correct');
    expect(await C.unseal(await C.openVault(header, 'correct horse battery'), header.id, sealed)).toEqual({ secret: 'Salary 145000' });
    expect(await C.unseal(await C.openWithRecovery(header, recovery.toLowerCase().replace(/-/g, ' ')), header.id, sealed)).toEqual({ secret: 'Salary 145000' });
    await expect(C.openVault(header, 'correct horse batterY')).rejects.toBeInstanceOf(C.WrongKey);
    await expect(C.unseal(key, 'another-ledger', sealed)).rejects.toBeInstanceOf(C.WrongKey);
    sealed[40]! ^= 1;
    await expect(C.unseal(key, header.id, sealed)).rejects.toBeInstanceOf(C.WrongKey);
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();
  });
  it('changes the passphrase without touching the data', async () => {
    const { header, recovery, key } = await C.createVault('first passphrase');
    const sealed = await C.seal(key, header.id, [1]);
    const next = await C.changePassphrase(header, { recovery }, 'second passphrase');
    await expect(C.openVault(next, 'first passphrase')).rejects.toBeInstanceOf(C.WrongKey);
    expect(await C.unseal(await C.openVault(next, 'second passphrase'), header.id, sealed)).toEqual([1]);
    expect(next.at).toBeGreaterThan(header.at);
  });
  it('opens with the secret from a passkey, and only that one', async () => {
    const { header, recovery, key } = await C.createVault('a long passphrase');
    const sealed = await C.seal(key, header.id, [1]);
    const random = () => crypto.getRandomValues(new Uint8Array(32));
    const secret = random().buffer;
    const lock = await C.lockWithPasskey(await C.openVault(header, 'a long passphrase', true), header.id, secret, random());
    const opened = await C.openWithPasskey(header, lock, secret);
    expect(await C.unseal(opened, header.id, sealed)).toEqual([1]);
    await expect(crypto.subtle.exportKey('raw', opened)).rejects.toThrow();
    await expect(C.openWithPasskey(header, lock, random().buffer)).rejects.toBeInstanceOf(C.WrongKey);
    await expect(C.openWithPasskey(header, lock, new ArrayBuffer(0))).rejects.toBeInstanceOf(C.WrongKey);
    await expect(C.openWithPasskey({ ...header, id: 'another-ledger' }, lock, secret)).rejects.toBeInstanceOf(C.WrongKey);
    /* A key that can't be copied out, as the open app holds, can't be used to set this up. */
    await expect(C.lockWithPasskey(key, header.id, secret, random())).rejects.toThrow();
    const next = await C.changePassphrase(header, { recovery }, 'second passphrase');
    expect(await C.unseal(await C.openWithPasskey(next, lock, secret), header.id, sealed)).toEqual([1]);
  });
  it('makes backups it can read, and refuses weakened or unrelated files', async () => {
    const { header, key } = await C.createVault('a long passphrase');
    const text = C.packBackup(header, await C.seal(key, header.id, C.emptyDoc()));
    const back = C.readBackup(text)!;
    expect(C.isDoc(await C.unseal(key, back.header.id, back.data))).toBe(true);
    expect(C.readBackup('{"a":1}')).toBeNull();
    expect(C.readBackup(text.replace('600000', '1000'))).toBeNull();
  });
});

/** A pretend Google Drive that behaves like the real one for the calls the app makes. */
class FakeDrive {
  files = new Map<string, { name: string; createdTime: string; appProperties: Record<string, string>; data: Uint8Array; md5Checksum: string }>();
  n = 0;
  uploads = 0;
  down = 0;
  fail = 0;
  handler = async (input: unknown, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    if (this.fail) return new Response('{"error":{"message":"no"}}', { status: this.fail });
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    const out = (id: string) => ({ id, ...this.files.get(id), data: undefined });
    const id = url.pathname.split('/files/')[1];
    const json = (x: unknown) => new Response(JSON.stringify(x));
    const put = (key: string, meta: object, data: Uint8Array) => {
      const old = this.files.get(key);
      this.files.set(key, { name: '', createdTime: String(++this.n).padStart(4, '0'), appProperties: {}, ...old, ...meta, data, md5Checksum: 'm' + ++this.n });
      return json(out(key));
    };
    if (url.pathname.startsWith('/upload')) {
      this.uploads++;
      const raw = new Uint8Array(await (init.body as Blob).arrayBuffer());
      if (init.method === 'PATCH') return put(id!, {}, raw);
      const text = Buffer.from(raw).toString('latin1');
      const [, head, body] = text.split('--ledgerlab-part');
      const after = (s: string) => s.slice(s.indexOf('\r\n\r\n') + 4, -2);
      return put('f' + ++this.n, JSON.parse(after(head!)) as object, Uint8Array.from(after(body!), (c) => c.charCodeAt(0)));
    }
    if (init.method === 'POST') return put('f' + ++this.n, JSON.parse(String(init.body)) as object, new Uint8Array());
    if (id) {
      this.down++;
      return new Response(new Uint8Array(this.files.get(id)!.data));
    }
    return json({ files: [...this.files.keys()].map(out) });
  };
}

describe('Drive sync', () => {
  afterEach(() => vi.unstubAllGlobals());
  const device = async (name: string, vault?: { header: C.Header; key: CryptoKey }) => {
    const v = vault ?? (await C.createVault('a long passphrase'));
    return { ...v, doc: C.emptyDoc(), version: 0, device: name, seen: C.freshSeen(), token: 'tok' };
  };
  const go = async (d: Awaited<ReturnType<typeof device>>) => {
    const r = await C.sync(d);
    if ('other' in r) return r;
    if (r.doc && C.merge(d.doc, r.doc)) d.version++;
    d.seen = r.seen;
    d.header = r.header;
    return r;
  };
  const set = (d: Awaited<ReturnType<typeof device>>, key: string, x: C.Plain) => {
    C.update(d.doc, C.view(d.doc).set(key, x), d.device, 1000 + d.version);
    d.version++;
  };
  it('brings two devices together and sends nothing readable', async () => {
    const drive = new FakeDrive();
    vi.stubGlobal('fetch', drive.handler);
    const a = await device('aaa');
    set(a, 'account/s', { nm: 'Secret savings', b: 100 });
    await go(a);
    const found = (await C.findLedger('tok'))!;
    const key = await C.openVault(found.header, 'a long passphrase');
    const joined = await C.join('tok', found.files, found.header, key);
    const b = { ...(await device('bbb', { header: found.header, key })), doc: joined.doc, seen: joined.seen };
    expect(plain(b.doc)).toEqual(plain(a.doc));
    set(a, 'account/s', { nm: 'Secret savings', b: 70 });
    set(b, 'account/s', { nm: 'Secret savings', b: 150 });
    await go(a);
    await go(b);
    await go(a);
    await go(b);
    expect(C.view(a.doc).get('account/s')!.b).toBe(120);
    expect(plain(b.doc)).toEqual(plain(a.doc));
    for (const f of drive.files.values()) expect(new TextDecoder('latin1').decode(f.data)).not.toContain('Secret');
    await go(a);
    const before = [drive.uploads, drive.down];
    await go(a);
    expect([drive.uploads, drive.down]).toEqual([before[0], before[1]! + 1]); // only the small key file is read again
  });
  it('never mixes two different ledgers, and passes on a new passphrase', async () => {
    const drive = new FakeDrive();
    vi.stubGlobal('fetch', drive.handler);
    const a = await device('aaa');
    await go(a);
    const other = await device('zzz');
    const count = drive.files.size;
    expect(await go(other)).toEqual({ other: a.header });
    expect(drive.files.size).toBe(count);
    const b = await device('bbb', a);
    await go(b);
    a.header = await C.changePassphrase(a.header, { passphrase: 'a long passphrase' }, 'a newer passphrase');
    await go(a);
    await go(b);
    await expect(C.openVault(b.header, 'a newer passphrase')).resolves.toBeTruthy();
  });
  it('asks to sign in again when Google says so, and says what went wrong otherwise', async () => {
    const drive = new FakeDrive();
    vi.stubGlobal('fetch', drive.handler);
    const a = await device('aaa');
    drive.fail = 401;
    await expect(go(a)).rejects.toBeInstanceOf(C.SignInNeeded);
    drive.fail = 403;
    await expect(go(a)).rejects.toMatchObject({ status: 403, message: 'no' });
  });
  it('accepts only a sign-in that this device started', () => {
    const back = (o: object) => '#' + new URLSearchParams({ state: 's1', access_token: 't', expires_in: '3600', scope: C.SCOPE, ...o });
    expect(C.readSignIn(back({}), 's1', 0)).toEqual({ token: 't', until: 3_540_000 });
    for (const [hash, state] of [[back({}), 's2'], [back({ state: '' }), ''], [back({ scope: 'openid' }), 's1'], ['#state=s1&error=access_denied', 's1']])
      expect(C.readSignIn(hash!, state!, 0)).toHaveProperty('error');
    const url = new URL(C.signInUrl('1-a.apps.googleusercontent.com', 'https://x.pages.dev/signin.html', 's'));
    expect(url.searchParams.get('scope')).toBe(C.SCOPE);
  });
});

describe('the Sheet', () => {
  const row = (d: string, n: string, a: number): C.Cell[] => [d, 'Spent', n, 'Food › Groceries', 'Wallet', 'Household', a, 'INR'];
  const head = [...C.COLUMNS];
  const rows = [C.withCheck(row('2027-01-01', 'Milk', 60), 'a'), C.withCheck(row('2027-01-02', 'Bread', 45.5), 'b'), C.withCheck(row('2027-01-03', 'Eggs', 90), 'c')];
  it('sees no edits after sorting, or when Google returns numbers as text', () => {
    const sorted = [head, rows[2]!, rows[0]!, rows[1]!.map((c, i) => (i === 6 ? '45.50' : c))];
    expect(C.findEdits(sorted, ['a', 'b', 'c'])).toEqual({ changed: [], added: [], deleted: [] });
  });
  it('finds changed, new, copied and deleted rows, and skips blank ones', () => {
    const changed = rows[0]!.map((c, i) => (i === 6 ? 65 : c));
    const r = C.findEdits([head, changed, rows[1]!, rows[1]!, ['', '', ''], row('2027-01-04', 'Tea', 20)], ['a', 'b', 'c']);
    expect(r.changed.map((x) => [x.id, x.row[6]])).toEqual([['a', 65]]);
    expect(r.added.map((x) => x[2])).toEqual(['Bread', 'Tea']);
    expect(r.deleted).toEqual(['c']);
  });
  it('exports text that cannot run as a formula', () => {
    expect(C.csv([['=1+1', 'a,b', 'say "hi"', -5]])).toBe('\uFEFF\'=1+1,"a,b","say ""hi""",-5');
  });
});
