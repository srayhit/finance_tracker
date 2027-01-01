/* Keeps the app itself on the device, so it opens without internet. Your ledger is never kept here. */
const NAME = 'ledgerlab-__VERSION__';
const FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('ledgerlab-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())),
);
self.addEventListener('message', (e) => e.data === 'go' && self.skipWaiting());
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/(config\.json|signin(\.html)?)$/.test(url.pathname)) return;
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(NAME).then(async (c) => (await c.match(page ? './' : e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
