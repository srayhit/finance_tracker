/**
 * Google Drive and Sheets, straight from the browser. The only permission asked for is
 * drive.file: files this app made. No name or email is requested.
 */
export const api = {
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  drive: 'https://www.googleapis.com/drive/v3',
  upload: 'https://www.googleapis.com/upload/drive/v3',
  sheets: 'https://sheets.googleapis.com/v4/spreadsheets',
  calendar: 'https://www.googleapis.com/calendar/v3',
};
export const SCOPE = 'https://www.googleapis.com/auth/drive.file';

/** Only asked for when reminders are on. It reaches calendars this app made, and no others. */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';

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
export const signInUrl = (clientId: string, redirect: string, state: string, calendar = false): string =>
  `${api.auth}?${new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'token', scope: calendar ? `${SCOPE} ${CALENDAR_SCOPE}` : SCOPE, state, include_granted_scopes: 'false' })}`;

export interface Token {
  token: string;
  until: number;
  /** Set when reminders were allowed too. */
  calendar?: true;
}
/** Reads what Google sent back. The state must match, so another site can't slip in its own account. */
export function readSignIn(hash: string, state: string, now: number): Token | { error: string } {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!state || p.get('state') !== state) return { error: 'That sign-in didn’t start here. Try again.' };
  const token = p.get('access_token');
  if (!token) return { error: p.get('error') === 'access_denied' ? 'Google access wasn’t allowed.' : 'Google sign-in didn’t finish. Try again.' };
  const scopes = (p.get('scope') ?? '').split(' ');
  if (!scopes.includes(SCOPE)) return { error: 'Tick the Google Drive box when Google asks, then try again.' };
  return { token, until: now + (Number(p.get('expires_in')) - 60) * 1000, ...(scopes.includes(CALENDAR_SCOPE) ? { calendar: true as const } : {}) };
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

export const deleteFile = async (token: string, id: string): Promise<void> => {
  await call(token, `${api.drive}/files/${id}`, { method: 'DELETE' });
};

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
export async function createSheet(token: string, folder: string, title: string, tabs: readonly Tab[], kind = 'sheet'): Promise<string> {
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
  await call(token, `${api.drive}/files/${id}?addParents=${folder}&fields=id`, asJson('PATCH', { appProperties: { app: 'ledgerlab', kind } }));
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
/** Google's own price formula, worked out inside a Sheet that holds tickers and prices and nothing else. 'waiting': it hasn't finished. null: it has no price. */
export async function askPrices(token: string, id: string, tickers: readonly string[], wait: () => Promise<void>): Promise<(number | 'waiting' | null)[]> {
  const range = `${quote('Prices')}!A1`;
  const safe = tickers.map((t) => t.replace(/[^\w:.&-]/g, ''));
  await call(token, `${api.sheets}/${id}/values/${encodeURIComponent(quote('Prices'))}:clear`, asJson('POST', {}));
  await call(token, `${api.sheets}/${id}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, asJson('PUT', { values: [['Ticker', 'Price'], ...safe.map((t) => [t, `=GOOGLEFINANCE("${t}","price")`])] }));
  let rows: Cell[][] = [];
  for (let i = 0; i < 4; i++) {
    await wait();
    rows = ((await readSheet(token, id, ['Prices']))[0] ?? []).slice(1);
    if (safe.every((_, j) => typeof rows[j]?.[1] === 'number' || String(rows[j]?.[1] ?? '').startsWith('#'))) break;
  }
  return safe.map((_, j) => {
    const x = rows[j]?.[1];
    return typeof x === 'number' && x > 0 ? x : x === undefined || /^loading/i.test(String(x)) ? 'waiting' : null;
  });
}

/* --- Calendar --- */
export interface Reminder {
  /** What it is for, such as r:abc. One event each. */
  key: string;
  title: string;
  date: string;
  /** How it repeats, as a calendar rule. */
  rule?: string;
}
/**
 * A small file in Drive that says which calendar holds the reminders. Google doesn't let the app
 * look for calendars, so this is how one device finds the calendar another device made.
 * If two devices make one at the same moment, both agree that the oldest file wins.
 */
export interface CalendarMark {
  file: string;
  calendar: string;
}
export const calendarMarks = (files: readonly DriveFile[]): CalendarMark[] =>
  files
    .filter((f) => f.appProperties?.kind === 'calendar' && f.appProperties.cal)
    .sort((a, b) => a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id))
    .map((f) => ({ file: f.id, calendar: f.appProperties!.cal! }));
export const markCalendar = async (token: string, folder: string, calendar: string): Promise<CalendarMark> => ({
  file: (await createFile(token, folder, 'LedgerLab reminders', { kind: 'calendar', cal: calendar }, new TextEncoder().encode('{}'))).id,
  calendar,
});
/** The same reminder gets the same id on every device, so Google itself refuses a second copy. */
const eventId = async (w: Reminder): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([w.key, w.title, w.date, w.rule ?? '']))))].map((b) => b.toString(16).padStart(2, '0')).join('');

interface CalendarEvent {
  id: string;
  extendedProperties?: { private?: Record<string, string> };
}
export const createCalendar = async (token: string, timeZone: string): Promise<string> =>
  ((await (await call(token, `${api.calendar}/calendars`, asJson('POST', { summary: 'LedgerLab', timeZone }))).json()) as { id: string }).id;
export const deleteCalendar = async (token: string, id: string): Promise<void> => {
  await call(token, `${api.calendar}/calendars/${encodeURIComponent(id)}`, { method: 'DELETE' });
};
/**
 * Makes the calendar match the list: adds, moves and removes only what differs.
 * Events are at 9 in the morning, with one alert then and one a day before.
 */
export async function syncCalendar(token: string, id: string, want: readonly Reminder[], timeZone: string): Promise<number> {
  const base = `${api.calendar}/calendars/${encodeURIComponent(id)}/events`;
  const have: CalendarEvent[] = [];
  let page = '';
  do {
    const r = (await (await call(token, `${base}?${new URLSearchParams({ maxResults: '2500', ...(page ? { pageToken: page } : {}) })}`)).json()) as { items?: CalendarEvent[]; nextPageToken?: string };
    have.push(...(r.items ?? []));
    page = r.nextPageToken ?? '';
  } while (page);
  const left = new Map(want.map((w) => [w.key, w]));
  let changes = 0;
  const body = (w: Reminder) => ({
    status: 'confirmed',
    summary: w.title,
    description: 'From LedgerLab. Mark it paid there.',
    start: { dateTime: `${w.date}T09:00:00`, timeZone },
    end: { dateTime: `${w.date}T09:15:00`, timeZone },
    recurrence: w.rule ? [`RRULE:${w.rule}`] : [],
    transparency: 'transparent',
    visibility: 'private',
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }, { method: 'popup', minutes: 1440 }] },
    extendedProperties: { private: { key: w.key, is: JSON.stringify([w.title, w.date, w.rule ?? '']) } },
  });
  for (const event of have) {
    const mark = event.extendedProperties?.private;
    if (!mark?.key) continue; // not ours
    const w = left.get(mark.key);
    left.delete(mark.key);
    const url = `${base}/${encodeURIComponent(event.id)}`;
    if (!w) await call(token, url, { method: 'DELETE' });
    else if (mark.is !== JSON.stringify([w.title, w.date, w.rule ?? ''])) await call(token, url, asJson('PUT', body(w)));
    else continue;
    changes++;
  }
  for (const w of left.values()) {
    const own = await eventId(w);
    try {
      await call(token, base, asJson('POST', { ...body(w), id: own }));
    } catch (e) {
      if (!(e instanceof GoogleError && e.status === 409)) throw e;
      // Another device has just added it, or it was here before and was removed.
      await call(token, `${base}/${own}`, asJson('PUT', body(w)));
    }
    changes++;
  }
  return changes;
}
