// Using the real app from the first minute: setup, locking, saving, months passing, backup, offline.
// The pretend clock starts on 30 December 2026.
import { readFileSync } from 'node:fs';
import { open } from './browser.mjs';
import { steps } from './steps.mjs';
let newer = false;
const sw = (req, res) => newer && req.url === '/sw.js' && !!res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }).end(readFileSync(new URL('../../dist/sw.js', import.meta.url), 'utf8').replace("const NAME = 'ledgerlab-", "const NAME = 'ledgerlab-next-"));
const p = await open({ now: '2026-12-30T10:00:00', size: [390, 844], extra: sw });
const { js, check, until, shot } = p, s = steps(p), { tap, has, send, text } = s;
const records = `JSON.stringify([...pack()].map(([k,r])=>[k,Object.entries(r).sort()]))`;
const files = `globalThis.saved=[];const make=URL.createObjectURL;URL.createObjectURL=b=>{saved.push(b.text());return make(b)}`;
await js(files);
// Saving over and over, as fast as it can, must never touch a ledger that isn't open yet.
const hammer = `setInterval(commit,2)`;
await js(hammer);

// first use
check('starts with a choice', await has('#gate', 'Start a new ledger', 'Connect to my ledger in Google Drive', 'Restore a backup')); await shot('z-welcome');
check('nothing else shows', await js(`getComputedStyle(document.querySelector('.tabs')).display==='none'&&getComputedStyle(document.querySelector('.fab')).display==='none'`));
await tap('[data-g=create]'); await shot('z-create');
const bad = async (o, w) => { await send('#gnew', { me: 'Priya', other: '', p1: 'green tea at noon', p2: 'green tea at noon', ...o }); check('refused: ' + w, await has('#ge', w), await text('#ge')); };
await bad({ p1: 'short', p2: 'short' }, 'at least 10'); await bad({ p2: 'green tea at nine' }, 'don’t match'); await bad({ p1: 'aaaaaaaaaaaa', p2: 'aaaaaaaaaaaa' }, 'too easy');
await bad({ me: '98765 43210' }, 'first name'); await bad({ me: 'a@b.com' }, 'first name'); await bad({ other: 'priya' }, 'two different'); await bad({ other: 'Joint' }, 'something else');
await tap('[data-g=welcome]');
const recovery = await (async () => { await tap('[data-g=create]'); await send('#gnew', { me: 'Priya', other: 'Dev', p1: 'green tea at noon', p2: 'green tea at noon' }); await until(`document.querySelector('#rk')`); await shot('z-key'); check('must save the key first', await js(`document.querySelector('#rkgo').disabled`)); const k = await text('#rk'); await tap('[data-rkfile]'); check('key can be downloaded', (await js(`saved.at(-1)`)).includes(k)); await js(`document.querySelector('#rkok').click()`); await tap('#rkgo'); await until(`!document.body.dataset.locked`); return k; })();
check('recovery key looks right', recovery.replace(/\W/g, '').length === 32, recovery);

// an empty ledger
await shot('z-empty');
for (const w of [390, 820, 1360]) { await p.resize(w); for (const g of ['home', 'add', 'ledger', 'analyse', 'accounts', 'holdings', 'plan', 'budgets', 'people', 'loan', 'cats', 'drive', 'settings', 'more', 'trade', 'fixnew']) { const r = await js(`go('${g}');[document.documentElement.scrollWidth-innerWidth,/NaN|undefined|Infinity|null/.test(document.querySelector('#main').textContent),document.querySelector('#main').textContent.length]`); check(`empty ${g} at ${w}`, r && r[0] <= 0 && !r[1] && r[2] > 20, JSON.stringify(r)); } }
for (const x of ['Month', 'Quarter', 'Year']) { await js(`PER='${x}';go('analyse')`); check('empty analysis: ' + x, !/NaN|Infinity|undefined/.test(await js(`document.querySelector('#main').innerHTML`))); }
await p.resize(390, 844); await js(`PER='Month';go('home')`);
check('welcome explains what to do', await has('#main', 'Welcome', 'Where is your money now?'));

// accounts and entries
await s.add('bank', { n: 'Savings account', bal: '50000' }); await s.add('card', { n: 'Regal card', lim: '100000', bal: '0', due: '5' });
check('accounts added', (await js(`Object.values(A).map(a=>a.nm+a.b).join()`)) === 'Savings account50000,Regal card0', await js(`Object.values(A).map(a=>a.nm+a.b).join()`));
await s.entry('250 uber savings account'); await s.entry('1200 groceries regal card yesterday');
check('entries saved', (await js(`T.length+':'+NET`)) === '2:48550', await js(`T.length+':'+NET`));
await js(`go('home')`); await p.sleep(200); await shot('z-home'); check('home shows them', await has('#main', '₹1,450'));
const raw = await s.stored(); check('stored data is unreadable', !/Priya|Savings|Regal|uber|Cabs|250/i.test(raw.replace(/[^\x20-\x7e]/g, ' ').replace(/"(salt|iv|wrapped|id|key|data)":"[^"]*"/g, '')) && raw.length > 500);

// closing and opening again
const before = await js(records);
await p.load(); check('asks for the passphrase', await has('#gate', 'Welcome back')); await shot('z-unlock');
await s.unlock('wrong passphrase'); check('wrong passphrase refused', await has('#ge', 'isn’t right') && (await js(`!S.doc&&!T.length`)));
await s.unlock(); check('everything is still there', (await js(records)) === before);
check('still Priya', (await js('pName(ME,true)')) === 'Priya' || (await js('PEOPLE.find(p=>p.id===ME).n')) === 'Priya');

// forgotten passphrase
await p.load(); await tap('[data-g=forgot]'); await send('#grec', { r: 'AAAA-BBBB', p1: 'blue sky morning', p2: 'blue sky morning' }); await until(`!document.querySelector('#ge').hidden`); check('wrong recovery key refused', await has('#ge', 'doesn’t match'));
await send('#grec', { r: recovery.toLowerCase().replace(/-/g, ' ') }); await until(`!document.body.dataset.locked`); check('recovery key opens it', (await js('T.length')) === 2);
await p.load(); await s.unlock('green tea at noon'); check('old passphrase stopped working', await has('#ge', 'isn’t right')); await s.unlock('blue sky morning'); check('new passphrase works', (await js('T.length')) === 2);

// changing the passphrase, a new recovery key, staying unlocked
await js(files); await js(`go('settings')`); await p.sleep(100); await shot('z-settings');
await tap('[data-chpass]'); await send('#cpf', { p0: 'nope nope nope', p1: 'green tea at noon', p2: 'green tea at noon' }); await p.sleep(900); check('needs the current one', await js(`document.querySelector('#dlg').open`));
await send('#cpf', { p0: 'blue sky morning' }); await until(`!document.querySelector('#dlg').open`);
await tap('[data-newrec]'); await send('#nrf', { p: 'green tea at noon' }); await until(`document.querySelector('#rk')`); const second = await text('#rk'); check('a different key', second !== recovery && second.length > 30); await js(`document.querySelector('#rkok').click()`); await tap('#rkgo');
await js(`{const e=document.querySelector('[data-set=stay]');e.click()}`); await s.saved(); await p.sleep(200); check('kept key can’t be copied out', (await s.stored()).includes('key false'));
await p.load(); await until(`!document.body.dataset.locked`); check('stays unlocked', (await js('T.length')) === 2);
await js(`go('settings');document.querySelector('[data-set=stay]').click()`); await p.sleep(300); await p.load(); check('locks again when turned off', await has('#gate', 'Welcome back')); await s.unlock();
await js(`go('home');globalThis.old=1;lastActive=Date.now()-16*6e4;idleCheck()`); await p.sleep(600); await until(`typeof old==='undefined'&&document.querySelector('#gate h1')`); check('locks when left alone', await has('#gate', 'Welcome back')); await s.unlock();

// backup and export
await js(files); await js(hammer); await js(`go('settings')`); await tap('[data-backup]'); await until('saved.length===1'); const backup = await js('saved[0]'); check('backup is unreadable', !/Priya|Savings|uber/i.test(backup) && backup.length > 400);
await tap('[data-export=ledger]'); const csv = await js('saved[1]'); check('ledger export', csv.split('\r\n').length === 3 && csv.includes('2026-12-29,Spent,') && csv.includes('1200'), csv);
await tap('[data-export=assets]'); check('accounts export', (await js('saved[2]')).toLowerCase().includes('savings account,savings,priya'), await js('saved[2]'));
await s.entry('99 coffee savings account'); check('changed after the backup', (await js('T.length')) === 3);
const giveFile = (t) => js(`{const d=new DataTransfer();d.items.add(new File([${JSON.stringify(t)}],'x.ledgerlab'));document.querySelector('#gfile [name=f]').files=d.files}`);
await js(`go('settings')`); await tap('[data-g=restore]'); await giveFile('{"not":"one"}'); await send('#gfile', { p: 'x' }).catch(() => {}); await until(`!document.querySelector('#ge').hidden`); check('other files refused', await has('#ge', 'isn’t a LedgerLab backup'));
await js(`G.restore()`); await giveFile(backup); await send('#gfile', { p: 'not this one' }); await until(`!document.querySelector('#ge').hidden`); check('backup needs its passphrase', await has('#ge', 'isn’t right') && (await js('T.length')) === 3);
await js(`document.querySelector('#gfile [name=p]').value='green tea at noon';document.querySelector('#gfile').requestSubmit()`); await until(`document.querySelector('[data-gwho]')||!document.body.dataset.locked`); check('asks who uses it', await has('#gate', 'Priya', 'Dev')); await tap('[data-gwho]'); await until(`!document.body.dataset.locked`); check('restored', (await js('T.length')) === 2);

// typed text stays text
await js(`go('add')`); await s.entry('77 <img src=x onerror=alert(1)> savings account'); await js(`go('ledger')`); check('typed HTML is harmless', await js(`!document.querySelector('#main img')`));
await js(`T.filter(t=>t.a===77||t.base===77).forEach(t=>{const D=describe(t);D.remove();recalc()});commit()`); await js(`go('home')`); await s.saved();

// the next month
await p.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Kolkata' });
await p.setNow('2027-01-03T00:30:00'); await p.load(); await s.unlock(); await js(`go('home')`);
check('half past midnight in India is already the 3rd', (await js('TODAYISO')) === '2027-01-03', await js('TODAYISO')); check('new month starts at zero', (await js(`NOWYM+spentC('all')`)) === '2027-010' && !/NaN|undefined/.test(await text())); check('December is kept', (await js(`inMonth('2026-12',()=>spentC('all'))`)) === 1450 && (await js(`SNAP['2026-12'].net`)) === 48550, await js(`JSON.stringify([inMonth('2026-12',()=>spentC('all')),SNAP,T.map(t=>[t.ym,t.n,t.a])])`));
await s.entry('500 groceries savings account'); await js(`go('home')`); await p.sleep(200); await shot('z-january'); check('compares with last month', await has('#main', 'since December'));
await js(`go('ledger')`); check('older months in the ledger', await js(`/December|2026/.test(document.querySelector('#main').textContent)`)); await shot('z-ledger'); for (const x of ['Month', 'Quarter', 'Year']) { await js(`PER='${x}';go('analyse')`); check('analysis over two months: ' + x, !/NaN|Infinity|undefined/.test(await js(`document.querySelector('#main').innerHTML`))); }
await js(`go('accounts')`); check('card due next', await has('#main', 'Regal card'));

// a new version
await js(`navigator.serviceWorker.ready.then(()=>1)`); await p.load(); await s.unlock(); await until('navigator.serviceWorker.controller'); newer = true; await js(`navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>1)`); await until(`!document.querySelector('#fresh').hidden`, 'the update notice'); check('says a new version is ready', await has('#fresh', 'Update now')); await js('globalThis.old=1'); await tap('[data-reloadnow]'); await until(`typeof old==='undefined'&&document.querySelector('#gopen')`, 'the new version'); check('old version cleared away', (await js('caches.keys().then(k=>k.join())')).startsWith('ledgerlab-next-')); await s.unlock(); check('nothing lost by updating', (await js('T.length')) === 3);

// without internet
await until(`navigator.serviceWorker.controller||1`); await js(`navigator.serviceWorker.ready.then(()=>1)`);
await p.load(); await p.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); p.server.closeAllConnections(); p.server.close();
await p.load(); check('opens with no internet', await has('#gate', 'Welcome back')); await s.unlock(); await s.entry('60 coffee savings account'); check('works with no internet', (await js('T.length')) === 4, await js('T.map(t=>t.n).join()'));
await p.load(); await s.unlock(); check('and keeps what was added', (await js('T.length')) === 4);
check('fonts and styles too', await js(`document.fonts.ready.then(()=>document.fonts.check('16px "Roboto Flex Variable"')&&getComputedStyle(document.querySelector('.fab')).position==='fixed')`));

// erasing
await js(`go('settings')`); await tap('[data-wipe]'); await send('#wf', { v: 'no' }); check('needs REMOVE typed', await js(`document.querySelector('#dlg').open`)); await send('#wf', { v: 'remove' }); await p.sleep(500); await until(`document.querySelector('[data-g=create]')`); check('removed from the device', await js(`Core.load('data').then(d=>d===undefined)`));
const man = JSON.parse(readFileSync(new URL('../../dist/manifest.webmanifest', import.meta.url), 'utf8')); check('can be installed', man.display === 'standalone' && man.icons.some((i) => i.sizes === '512x512') && man.icons.some((i) => i.purpose === 'maskable'));
// With no server, the sign-in settings file and prices can't load. Those are the only complaints allowed.
p.errors.splice(0, p.errors.length, ...p.errors.filter((e) => !/Failed to load resource|WrongKey/.test(e)));
await p.finish('life');
