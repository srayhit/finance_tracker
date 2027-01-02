// Builds dist/: plain files that any static host can serve. Run: npm run build
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// On Windows the same folder can arrive as "d:\" or "D:\", and the bundler treats them as two places.
const root = fileURLToPath(new URL('.', import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase());
const at = (p) => root + p;
const read = (p) => readFileSync(at(p), 'utf8');
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "manifest-src 'self'",
  "worker-src 'self'",
  "connect-src 'self' https://www.googleapis.com https://sheets.googleapis.com https://api.frankfurter.dev https://api.mfapi.in https://mf.captnemo.in",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

mkdirSync(at('dist/fonts'), { recursive: true });
await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: { outDir: 'dist', emptyOutDir: false, target: 'es2023', lib: { entry: at('src/core/index.ts'), formats: ['iife'], name: 'Core', fileName: () => 'core.js' } },
});
cpSync(at('public'), at('dist'), { recursive: true });
for (const f of ['flex', 'mono']) for (const s of ['latin', 'latin-ext']) cpSync(at(`node_modules/@fontsource-variable/roboto-${f}/files/roboto-${f}-${s}-wght-normal.woff2`), at(`dist/fonts/${f}-${s}.woff2`));
for (const f of ['signin.html', 'signin.js', 'style.css']) cpSync(at(`src/${f}`), at(`dist/${f}`));

// The screens share one scope, so the files are simply joined in order.
const ui = readdirSync(at('src/ui')).filter((f) => f.endsWith('.js')).sort();
const app = ui.map((f) => `/* ===== ${f} ===== */\n${read('src/ui/' + f)}`).join('\n');
const list = () => readdirSync(at('dist'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').split('/dist/')[1]).sort();
writeFileSync(at('dist/index.html'), read('src/index.html').replace('__CSP__', CSP));
const hash = createHash('sha256').update(app).update(read('src/sw.js'));
for (const f of list()) hash.update(f).update(readFileSync(at('dist/' + f)));
const version = `${JSON.parse(read('package.json')).version}-${hash.digest('hex').slice(0, 8)}`;
writeFileSync(at('dist/app.js'), `"use strict";\nconst VERSION=${JSON.stringify(version)};\n${app}`);
const files = ['./', ...list().filter((f) => !['config.json', 'index.html', 'signin.html'].includes(f))];
writeFileSync(at('dist/sw.js'), read('src/sw.js').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
writeFileSync(
  at('dist/_headers'),
  `/*
  Content-Security-Policy: ${CSP}; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000
/sw.js
  Cache-Control: no-cache
`,
);
console.log(`Built dist/ ${version}`);
