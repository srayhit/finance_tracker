/**
 * Encryption. A random key protects the data. That key is itself locked twice: once with
 * the passphrase and once with the recovery key. Neither is ever stored or sent anywhere.
 */
const ITERATIONS = 600_000;
export const MIN_PASSPHRASE = 10;

interface Wrapped {
  salt: string;
  iv: string;
  key: string;
}
export interface Header {
  v: 1;
  id: string;
  iterations: number;
  pass: Wrapped;
  recovery: Wrapped;
  /** When the passphrase was last set. The newest one wins between devices. */
  at: number;
}
export class WrongKey extends Error {}

const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const toB64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = (s: string) => new TextEncoder().encode(s);

export const randomId = (length = 12): string =>
  Array.from(bytes(length), (b) => 'abcdefghijklmnopqrstuvwxyz012345'[b & 31]).join('');

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** 32 letters and digits, 160 random bits, without the easily confused I, L, O and U. */
export const newRecoveryKey = (): string =>
  (Array.from(bytes(32), (b) => ALPHABET[b & 31]).join('').match(/.{4}/g) ?? []).join('-');
export const cleanRecoveryKey = (s: string): string =>
  s.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
const cleanPass = (s: string) => s.normalize('NFKC');

async function wrapper(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', utf8(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [
    'wrapKey',
    'unwrapKey',
  ]);
}
async function wrap(key: CryptoKey, secret: string, id: string): Promise<Wrapped> {
  const salt = bytes(16);
  const iv = bytes(12);
  const out = await crypto.subtle.wrapKey('raw', key, await wrapper(secret, salt, ITERATIONS), {
    name: 'AES-GCM',
    iv,
    additionalData: utf8(id),
  });
  return { salt: toB64(salt), iv: toB64(iv), key: toB64(new Uint8Array(out)) };
}
async function unwrap(header: Header, wrapped: Wrapped, secret: string, extractable: boolean): Promise<CryptoKey> {
  const by = await wrapper(secret, fromB64(wrapped.salt), header.iterations);
  try {
    return await crypto.subtle.unwrapKey(
      'raw',
      fromB64(wrapped.key),
      by,
      { name: 'AES-GCM', iv: fromB64(wrapped.iv), additionalData: utf8(header.id) },
      'AES-GCM',
      extractable,
      ['encrypt', 'decrypt'],
    );
  } catch {
    throw new WrongKey();
  }
}

export async function createVault(passphrase: string, now = Date.now()) {
  const full = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const recovery = newRecoveryKey();
  const id = randomId(16);
  const header: Header = {
    v: 1,
    id,
    iterations: ITERATIONS,
    pass: await wrap(full, cleanPass(passphrase), id),
    recovery: await wrap(full, cleanRecoveryKey(recovery), id),
    at: now,
  };
  return { header, recovery, key: await openVault(header, passphrase) };
}

export const openVault = (header: Header, passphrase: string, extractable = false): Promise<CryptoKey> =>
  unwrap(header, header.pass, cleanPass(passphrase), extractable);
export const openWithRecovery = (header: Header, recovery: string, extractable = false): Promise<CryptoKey> =>
  unwrap(header, header.recovery, cleanRecoveryKey(recovery), extractable);

/** What one device keeps so that its passkey can open the ledger. It stays on that device. */
export interface PasskeyLock {
  id: string;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  key: Uint8Array<ArrayBuffer>;
}
async function passkeyWrapper(secret: ArrayBuffer, salt: Uint8Array<ArrayBuffer>, id: string) {
  if (secret.byteLength < 32) throw new WrongKey();
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  const how = { name: 'HKDF', hash: 'SHA-256', salt, info: utf8('ledgerlab passkey ' + id) };
  return crypto.subtle.deriveKey(how, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}
/** `full` is the ledger key from openVault(..., true), so turning this on always needs the passphrase. */
export async function lockWithPasskey(full: CryptoKey, id: string, secret: ArrayBuffer, salt: Uint8Array<ArrayBuffer>): Promise<PasskeyLock> {
  const iv = bytes(12);
  const how = { name: 'AES-GCM', iv, additionalData: utf8(id) };
  const out = await crypto.subtle.wrapKey('raw', full, await passkeyWrapper(secret, salt, id), how);
  return { id, salt, iv, key: new Uint8Array(out) };
}
export async function openWithPasskey(header: Header, lock: PasskeyLock, secret: ArrayBuffer): Promise<CryptoKey> {
  const by = await passkeyWrapper(secret, lock.salt, header.id);
  const how = { name: 'AES-GCM', iv: lock.iv, additionalData: utf8(header.id) };
  try {
    return await crypto.subtle.unwrapKey('raw', lock.key, by, how, 'AES-GCM', false, ['encrypt', 'decrypt']);
  } catch {
    throw new WrongKey();
  }
}

/** The data keeps the same key, so nothing has to be encrypted again and other devices keep working. */
export async function changePassphrase(header: Header, secret: { passphrase: string } | { recovery: string }, next: string, now = Date.now()) {
  const full = 'recovery' in secret ? await openWithRecovery(header, secret.recovery, true) : await openVault(header, secret.passphrase, true);
  return { ...header, pass: await wrap(full, cleanPass(next), header.id), at: Math.max(now, header.at + 1) };
}

/** A new recovery key, for when the old one was lost or seen by someone. */
export async function changeRecovery(header: Header, passphrase: string, now = Date.now()) {
  const recovery = newRecoveryKey();
  const full = await openVault(header, passphrase, true);
  const next: Header = { ...header, recovery: await wrap(full, cleanRecoveryKey(recovery), header.id), at: Math.max(now, header.at + 1) };
  return { header: next, recovery };
}

export function isHeader(x: unknown): x is Header {
  const h = x as Header;
  const ok = (w: Wrapped) => !!w && [w.salt, w.iv, w.key].every((s) => typeof s === 'string');
  /* A tampered file must not be able to make the passphrase easier to guess. */
  return !!h && h.v === 1 && typeof h.id === 'string' && h.iterations >= ITERATIONS && h.iterations <= 10_000_000 && ok(h.pass) && ok(h.recovery);
}

const through = async (data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

export async function seal(key: CryptoKey, id: string, data: unknown): Promise<Uint8Array<ArrayBuffer>> {
  const iv = bytes(12);
  const packed = await through(utf8(JSON.stringify(data)), new CompressionStream('gzip'));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(id) }, key, packed));
  const out = new Uint8Array(12 + body.length);
  out.set(iv);
  out.set(body, 12);
  return out;
}
export async function unseal(key: CryptoKey, id: string, data: Uint8Array<ArrayBuffer>): Promise<unknown> {
  let packed: ArrayBuffer;
  try {
    packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12), additionalData: utf8(id) }, key, data.slice(12));
  } catch {
    throw new WrongKey();
  }
  return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(packed), new DecompressionStream('gzip'))));
}

export interface Backup {
  ledgerlab: 'backup';
  header: Header;
  data: string;
}
export const packBackup = (header: Header, sealed: Uint8Array): string =>
  JSON.stringify({ ledgerlab: 'backup', header, data: toB64(sealed) } satisfies Backup);
export function readBackup(text: string): { header: Header; data: Uint8Array<ArrayBuffer> } | null {
  try {
    const x = JSON.parse(text) as Backup;
    return x.ledgerlab === 'backup' && isHeader(x.header) ? { header: x.header, data: fromB64(x.data) } : null;
  } catch {
    return null;
  }
}
