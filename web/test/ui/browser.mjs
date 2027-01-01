// Opens the built app in headless Chrome and drives it over the browser's debugging protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../../serve.mjs';

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
const SHOTS = process.env.SHOTS;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** options.now: the pretend date. options.extra: requests the test server answers itself. */
export async function open({ seed = false, now = '2026-12-20T12:00:00', extra, server, allow = [], size = [1360, 900] } = {}) {
  const own = server ?? (await serve(0, extra));
  const origin = `http://localhost:${own.address().port}`;
  const profile = mkdtempSync(join(tmpdir(), 'ledgerlab-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--disable-popup-blocking', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => chrome.kill());
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(100);
    try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {}
  }
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const wait = new Map(), errors = [], requests = new Set();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.description ?? a.value).join(' ').slice(0, 300));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && !/ERR_BLOCKED_BY_CLIENT|ERR_INTERNET_DISCONNECTED/.test(d.params.entry.text)) errors.push(`${d.params.entry.text} ${d.params.entry.url ?? ''}`);
    if (d.method === 'Network.requestWillBeSent' && !/^(blob|data):/.test(d.params.request.url)) requests.add(new URL(d.params.request.url).origin);
  };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (e) => {
    const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.error || r.result.exceptionDetails) errors.push(`${e.slice(0, 80)} -> ${r.error?.message ?? r.result.exceptionDetails.exception?.description}`);
    return r.result?.result?.value;
  };
  for (const d of ['Runtime', 'Log', 'Network', 'Page']) await send(d + '.enable');
  if (!allow.length) await send('Network.setBlockedURLs', { urls: ['https://*'] });
  const clock = (at) => `(()=>{const D=Date,shift=D.parse(${JSON.stringify(at)})-D.now();globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+shift)}static now(){return D.now()+shift}}})()`;
  let script = (await send('Page.addScriptToEvaluateOnNewDocument', { source: clock(now) })).result.identifier;
  const until = async (e, what = e, ms = 8000) => {
    for (let t = 0; t < ms; t += 50) { const r = await send('Runtime.evaluate', { expression: `!!(${e})`, returnByValue: true }); if (r.result?.result?.value) return true; await sleep(50); }
    console.log('STOPPED waiting for', what, '\n  ' + errors.join('\n  '), '\n  on screen:', (await js(`document.body.innerText.slice(0,300)`)));
    await shot('stopped');
    chrome.kill();
    process.exit(1);
  };
  const resize = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
  const load = async (path = '/') => { await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: origin + path }); await until("typeof V==='object'&&document.querySelector('#gate')?.innerHTML||document.querySelector('#main h1')", 'the app to open'); };
  let failed = 0, passed = 0;
  const check = (name, ok, extra = '') => { ok ? passed++ : failed++; if (!ok || process.env.VERBOSE) console.log(ok ? 'ok  ' : 'FAIL', name, extra); };
  const shot = async (n) => {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    writeFileSync(join(SHOTS, n + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
  };
  const close = async () => { ws.close(); chrome.kill(); if (!server) own.close(); };
  const finish = async (name) => {
    check('no script errors', !errors.length, '\n  ' + errors.join('\n  '));
    console.log(`${name}: ${passed} passed${failed ? `, ${failed} FAILED` : ''}`);
    await close();
    process.exit(failed ? 1 : 0);
  };
  await resize(...size);
  await load();
  const seedJs = seed && readFileSync(new URL('seed.js', import.meta.url), 'utf8');
  // The made-up household, saved and read back first, so every check also proves that storing it loses nothing.
  const fill = async (look) => { await js(seedJs); await js(`(async()=>{const v=await Core.createVault('design test pass');await takeOver(v.header,v.key,Core.emptyDoc());S.lock=0;S.open=true;seed();S.me='p1';await commit();unpack(Core.view(S.doc));S.look='${look}';globalThis.look('${look}');G.app()})()`); };
  const fresh = async (look = 'calm') => { await load(); await fill(look); };
  if (seed) await fill('calm');
  return { js, send, check, shot, sleep, errors, requests, until, load, fresh, resize, close, finish, origin, server: own, setNow: async (at) => { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script }); script = (await send('Page.addScriptToEvaluateOnNewDocument', { source: clock(at) })).result.identifier; } };
}
