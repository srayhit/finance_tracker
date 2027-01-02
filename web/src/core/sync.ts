import { emptyDoc, isDoc, merge, type Doc } from './crdt.ts';
import { calendarMarks, createFile, createFolder, listFiles, readFile, replaceFile, type CalendarMark, type DriveFile } from './google.ts';
import { isHeader, seal, unseal, type Header } from './vault.ts';

const json = (x: unknown) => new TextEncoder().encode(JSON.stringify(x));
/** Files of one kind, oldest first, so every device picks the same one. */
export const kind = (files: readonly DriveFile[], k: string) =>
  files.filter((f) => f.appProperties?.kind === k).sort((a, b) => a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id));

/** The ledger already in this Drive, if there is one. */
export async function findLedger(token: string): Promise<{ header: Header; files: DriveFile[] } | null> {
  const files = await listFiles(token);
  const file = kind(files, 'key')[0];
  if (!file) return null;
  const header: unknown = JSON.parse(new TextDecoder().decode(await readFile(token, file.id)));
  if (!isHeader(header)) throw new Error('The key file in your Drive is damaged. Restore from a backup.');
  return { header, files };
}

/** What this device already has from Drive, so nothing is downloaded or uploaded twice. */
export interface Seen {
  /** File id to checksum, for other devices' files already merged. */
  files: Record<string, string>;
  /** The version of this device's ledger that Drive has. */
  sent: number;
  headerAt: number;
}
export const freshSeen = (): Seen => ({ files: {}, sent: -1, headerAt: 0 });

export interface SyncInput {
  token: string;
  header: Header;
  key: CryptoKey;
  doc: Doc;
  /** Goes up by one with every change on this device. */
  version: number;
  device: string;
  seen: Seen;
}
export type SyncResult =
  | { other: Header }
  | { header: Header; doc: Doc | null; seen: Seen; folder: string; sheet: string | null; calendars: CalendarMark[] };

/**
 * Every device writes only its own file and reads everyone else's, so no upload can
 * overwrite another device's changes. Everything is encrypted before it leaves.
 */
export async function sync({ token, header, key, doc, version, device, seen }: SyncInput): Promise<SyncResult> {
  const found = await findLedger(token);
  if (found && found.header.id !== header.id) return { other: found.header };
  const files = found?.files ?? (await listFiles(token));
  const folder = kind(files, 'folder')[0]?.id ?? (await createFolder(token));
  const next: Seen = { files: { ...seen.files }, sent: seen.sent, headerAt: seen.headerAt };
  const keyFile = kind(files, 'key')[0];
  if (!keyFile) await createFile(token, folder, 'LedgerLab key.json', { kind: 'key' }, json(header));
  else if (found && found.header.at < header.at) await replaceFile(token, keyFile.id, json(header));
  const current = found && found.header.at > header.at ? found.header : header;
  next.headerAt = current.at;

  const incoming = emptyDoc();
  let any = false;
  for (const file of kind(files, 'data')) {
    if (file.appProperties?.device === device || (file.md5Checksum && next.files[file.id] === file.md5Checksum)) continue;
    const other = await unseal(key, header.id, await readFile(token, file.id));
    if (!isDoc(other)) throw new Error('A file in your Drive is damaged.');
    any = merge(incoming, other) || any;
    next.files[file.id] = file.md5Checksum ?? '';
  }
  const mine = kind(files, 'data').find((f) => f.appProperties?.device === device);
  if (!mine || seen.sent !== version) {
    const data = await seal(key, header.id, doc);
    if (mine) await replaceFile(token, mine.id, data);
    else await createFile(token, folder, `LedgerLab data ${device}`, { kind: 'data', device }, data);
    next.sent = version;
  }
  return { header: current, doc: any ? incoming : null, seen: next, folder, sheet: kind(files, 'sheet')[0]?.id ?? null, calendars: calendarMarks(files) };
}

/** Join a ledger that another device started. */
export async function join(token: string, files: readonly DriveFile[], header: Header, key: CryptoKey): Promise<{ doc: Doc; seen: Seen }> {
  const doc = emptyDoc();
  const seen = freshSeen();
  seen.headerAt = header.at;
  for (const file of kind(files, 'data')) {
    const other = await unseal(key, header.id, await readFile(token, file.id));
    if (!isDoc(other)) throw new Error('A file in your Drive is damaged.');
    merge(doc, other);
    seen.files[file.id] = file.md5Checksum ?? '';
  }
  return { doc, seen };
}
