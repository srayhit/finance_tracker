// Serves dist/ on this computer with the same headers the real host sends. Run: npm start
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dist = fileURLToPath(new URL('dist', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
export function serve(port, extra = () => false) {
  const headers = Object.fromEntries(readFileSync(join(dist, '_headers'), 'utf8').split('/sw.js')[0].split('\n').slice(1).filter((l) => l.includes(': ') && !l.includes('Strict-Transport')).map((l) => [l.trim().split(': ')[0], l.trim().split(': ').slice(1).join(': ')]));
  const server = createServer((req, res) => {
    if (extra(req, res)) return;
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // The real host drops ".html" from addresses this way.
    if (path.endsWith('.html')) return res.writeHead(308, { Location: path.replace(/(index)?\.html$/, '') }).end();
    let file = normalize(join(dist, path === '/' ? 'index.html' : path));
    if (!extname(file) && existsSync(file + '.html')) file += '.html';
    if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end('Not found');
    res.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await serve(5173);
  console.log('LedgerLab is at http://localhost:5173');
}
