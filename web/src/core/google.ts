/**
 * Google Drive and Sheets, straight from the browser. The only permission asked for is
 * drive.file: files this app made. No name or email is requested.
 */
export const api = {
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  drive: 'https://www.googleapis.com/drive/v3',
  upload: 'https://www.googleapis.com/upload/drive/v3',
  sheets: 'https://sheets.googleapis.com/v4/spreadsheets',
};
export const SCOPE = 'https://www.googleapis.com/auth/drive.file';

export class SignInNeeded extends Error {}
export class GoogleError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const isClientId = (s: string): boolean => /^[\w-]+\.apps\.googleusercontent\.com$/.test(s);
export const signInUrl = (clientId: string, redirect: string, state: string): string =>
  `${api.auth}?${new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'token', scope: SCOPE, state, include_granted_scopes: 'false' })}`;

export interface Token {
  token: string;
  until: number;
}
/** Reads what Google sent back. The state must match, so another site can't slip in its own account. */
export function readSignIn(hash: string, state: string, now: number): Token | { error: string } {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!state || p.get('state') !== state) return { error: 'That sign-in didn’t start here. Try again.' };
  const token = p.get('access_token');
  if (!token) return { error: p.get('error') === 'access_denied' ? 'Google access wasn’t allowed.' : 'Google sign-in didn’t finish. Try again.' };
  if (!(p.get('scope') ?? '').split(' ').includes(SCOPE)) return { error: 'Tick the Google Drive box when Google asks, then try again.' };
  return { token, until: now + (Number(p.get('expires_in')) - 60) * 1000 };
}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
  if (response.ok) return response;
  if (response.status === 401) throw new SignInNeeded();
  const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  throw new GoogleError(body?.error?.message ?? 'Google didn’t answer', response.status);
}
const asJson = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/* --- Drive --- */
export interface DriveFile {
  id: string;
  name: string;
  createdTime: string;
  md5Checksum?: string;
  appProperties?: Record<string, string>;
}
export async function listFiles(token: string): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let page = '';
  do {
    const query = new URLSearchParams({
      q: "appProperties has { key='app' and value='ledgerlab' } and trashed=false",
      fields: 'nextPageToken,files(id,name,createdTime,md5Checksum,appProperties)',
      pageSize: '1000',
      ...(page ? { pageToken: page } : {}),
    });
    const r = (await (await call(token, `${api.drive}/files?${query}`)).json()) as { files?: DriveFile[]; nextPageToken?: string };
    files.push(...(r.files ?? []));
    page = r.nextPageToken ?? '';
  } while (page);
  return files;
}
export const createFolder = async (token: string): Promise<string> =>
  (
    (await (
      await call(token, `${api.drive}/files?fields=id`, asJson('POST', { name: 'LedgerLab', mimeType: 'application/vnd.google-apps.folder', appProperties: { app: 'ledgerlab', kind: 'folder' } }))
    ).json()) as { id: string }
  ).id;
export async function createFile(token: string, folder: string, name: string, appProperties: Record<string, string>, data: Uint8Array<ArrayBuffer>): Promise<DriveFile> {
  const edge = 'ledgerlab-part';
  const head = JSON.stringify({ name, parents: [folder], mimeType: 'application/octet-stream', appProperties: { app: 'ledgerlab', ...appProperties } });
  const body = new Blob([
    `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${head}\r\n--${edge}\r\nContent-Type: application/octet-stream\r\n\r\n`,
    data,
    `\r\n--${edge}--`,
  ]);
  const url = `${api.upload}/files?uploadType=multipart&fields=id,name,createdTime,md5Checksum,appProperties`;
  return (await (await call(token, url, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${edge}` }, body })).json()) as DriveFile;
}
export const replaceFile = async (token: string, id: string, data: Uint8Array<ArrayBuffer>): Promise<DriveFile> =>
  (await (
    await call(token, `${api.upload}/files/${id}?uploadType=media&fields=id,name,createdTime,md5Checksum,appProperties`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: new Blob([data]),
    })
  ).json()) as DriveFile;
export const readFile = async (token: string, id: string): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await (await call(token, `${api.drive}/files/${id}?alt=media`)).arrayBuffer());

/* --- Sheets --- */
export type Cell = string | number;
export interface Tab {
  title: string;
  hidden?: boolean;
  /** Rows to make room for. */
  size?: number;
  /** Columns from this one on are hidden. */
  hideFrom?: number;
  /** Columns kept as plain text, so a date or a name is never rewritten. */
  text?: number[];
  rows: Cell[][];
}
const quote = (title: string) => `'${title.replace(/'/g, "''")}'`;

/** Made through Sheets, then moved into the LedgerLab folder and labelled, so every device finds the same one. */
export async function createSheet(token: string, folder: string, title: string, tabs: readonly Tab[]): Promise<string> {
  const sheets = tabs.map((t, i) => ({
    properties: { sheetId: i, title: t.title, hidden: !!t.hidden, gridProperties: { rowCount: t.size ?? 1000, columnCount: 12, frozenRowCount: t.hidden ? 0 : 1 } },
  }));
  const made = (await (await call(token, api.sheets, asJson('POST', { properties: { title }, sheets }))).json()) as { spreadsheetId: string };
  const id = made.spreadsheetId;
  const requests = tabs.flatMap((t, sheetId): unknown[] => [
    ...(t.hidden ? [] : [{ repeatCell: { range: { sheetId, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } }]),
    ...(t.text ?? []).map((c) => ({
      repeatCell: { range: { sheetId, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } }, fields: 'userEnteredFormat.numberFormat' },
    })),
    ...(t.hideFrom === undefined ? [] : [{ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: t.hideFrom, endIndex: 12 }, properties: { hiddenByUser: true }, fields: 'hiddenByUser' } }]),
  ]);
  if (requests.length) await call(token, `${api.sheets}/${id}:batchUpdate`, asJson('POST', { requests }));
  await call(token, `${api.drive}/files/${id}?addParents=${folder}&fields=id`, asJson('PATCH', { appProperties: { app: 'ledgerlab', kind: 'sheet' } }));
  return id;
}
/** RAW means text stays text: a description that starts with "=" can't become a formula. */
export async function writeSheet(token: string, id: string, tabs: readonly Tab[]): Promise<void> {
  await call(token, `${api.sheets}/${id}/values:batchClear`, asJson('POST', { ranges: tabs.map((t) => quote(t.title)) }));
  await call(token, `${api.sheets}/${id}/values:batchUpdate`, asJson('POST', { valueInputOption: 'RAW', data: tabs.map((t) => ({ range: `${quote(t.title)}!A1`, values: t.rows })) }));
}
export async function readSheet(token: string, id: string, titles: readonly string[]): Promise<Cell[][][]> {
  const query = new URLSearchParams([...titles.map((t) => ['ranges', quote(t)]), ['valueRenderOption', 'UNFORMATTED_VALUE'], ['dateTimeRenderOption', 'FORMATTED_STRING']]);
  const r = (await (await call(token, `${api.sheets}/${id}/values:batchGet?${query}`)).json()) as { valueRanges: { values?: Cell[][] }[] };
  return titles.map((_, i) => r.valueRanges[i]?.values ?? []);
}
/** Google's own price formula, worked out inside the person's own Sheet. */
export async function askPrices(token: string, id: string, tickers: readonly string[], wait: () => Promise<void>): Promise<(number | null)[]> {
  const range = `${quote('Prices')}!A1`;
  const safe = tickers.map((t) => t.replace(/[^\w:.&-]/g, ''));
  await call(token, `${api.sheets}/${id}/values/${encodeURIComponent(quote('Prices'))}:clear`, asJson('POST', {}));
  await call(token, `${api.sheets}/${id}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, asJson('PUT', { values: safe.map((t) => [t, `=GOOGLEFINANCE("${t}","price")`]) }));
  let rows: Cell[][] = [];
  for (let i = 0; i < 4; i++) {
    await wait();
    rows = (await readSheet(token, id, ['Prices']))[0] ?? [];
    if (safe.every((_, j) => typeof rows[j]?.[1] === 'number' || String(rows[j]?.[1] ?? '').startsWith('#'))) break;
  }
  return safe.map((_, j) => (typeof rows[j]?.[1] === 'number' && (rows[j]?.[1] as number) > 0 ? (rows[j]?.[1] as number) : null));
}
