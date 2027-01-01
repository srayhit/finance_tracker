/** A few values in the browser's own database. The ledger is encrypted before it gets here. */
const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('ledgerlab', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kv');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
let db: Promise<IDBDatabase> | undefined;

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const tx = (await (db ??= open())).transaction('kv', mode);
  const request = work(tx.objectStore('kv'));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const load = <T>(key: string): Promise<T | undefined> => run<T>('readonly', (s) => s.get(key) as IDBRequest<T>);
/** All or nothing, so a crash can't leave half a change behind. */
export const save = (values: Record<string, unknown>): Promise<unknown> =>
  run('readwrite', (s) => {
    for (const [key, value] of Object.entries(values)) value === undefined ? s.delete(key) : s.put(value, key);
  });
export const wipe = (): Promise<unknown> => run('readwrite', (s) => s.clear());
