// Two devices and a Google Sheet, through a pretend Google on this computer.
import { open } from './browser.mjs';
import { fakeGoogle } from './google.mjs';
import { steps } from './steps.mjs';
const google = fakeGoogle(), ID = '123-abc.apps.googleusercontent.com', now = '2026-12-20T12:00:00', extra = (q, r) => google.handler(q, r);
const a = await open({ now, extra }), b = await open({ now, server: a.server, size: [390, 844] });
const A = steps(a), B = steps(b), { check } = a, near = async (p) => p.js(google.use(p.origin));
await near(a);
const sync = async (p) => { await p.until('!syncing', 'the last sync'); await p.js(`syncNow(true)`); await p.until('!syncing', 'sync'); };
const same = async (w) => { const f = `JSON.stringify([...Core.view(S.doc)].filter(([k])=>!k.startsWith('month/')).sort((x,y)=>x[0]<y[0]?-1:1).map(([k,r])=>[k,Object.entries(r).sort()]))`, x = await a.js(f), y = await b.js(f); check('same on both: ' + w, x === y && x.length > 100); check('screens agree: ' + w, (await a.js('NET.toFixed(2)')) === (await b.js('NET.toFixed(2)')), `${await a.js('NET')} ${await b.js('NET')}`); };

// first device
await A.create('Priya', 'Dev'); await A.add('bank', { n: 'Savings account', bal: '50000' }); await A.add('wallet', { n: 'Phone wallet', bal: '2000' }); await A.entry('250 uber savings account');
await a.js(`go('drive')`); check('asks for the client ID', await A.has('#main', 'Set up Google Drive')); await A.send('#cidf', { c: 'nonsense' }); check('wrong ID refused', await A.has('#cide', 'doesn’t look like')); await A.send('#cidf', { c: ID }); check('ready to connect', await A.has('#main', 'Sign in and sync', 'Add your phone')); await a.shot('y-ready');
google.deny = true; await sync(a); check('refusing access is explained', await A.has('#toast', 'wasn’t allowed') && google.files.size === 0); google.deny = false;
await sync(a); check('first sync', (await a.js('syncErr+S.seen.sent')) === '' + (await a.js('S.version')) && [...google.files.values()].map((f) => f.appProperties.kind).sort().join() === 'data,folder,key', await a.js('syncErr')); await a.sleep(200); await a.shot('y-synced');
const open_ = [...google.files.values()].map((f) => JSON.stringify({ ...f, data: 0 }) + (f.data ?? '').toString('latin1')).join(); check('Drive files are unreadable', !/Priya|Savings|uber|Dev\b/.test(open_));
check('no token left behind', (await a.js(`JSON.stringify({...localStorage})`)) === '{}');

// second device, by the link
await b.load('/#client=' + ID); await near(b); check('link opens the connect page', await B.has('#gate', 'Connect Google Drive', 'Sign in with Google') && (await b.js('location.hash')) === ''); await b.shot('y-join');
await B.tap('[data-gsign]'); await b.until(`document.querySelector('#gjoin')`); await B.send('#gjoin', { p: 'not the passphrase' }); await b.until(`!document.querySelector('#ge').hidden`); check('needs the passphrase', await B.has('#ge', 'isn’t right'));
await B.send('#gjoin', { p: 'green tea at noon' }); await b.until(`document.querySelector('[data-gwho]')`); await b.js(`[...document.querySelectorAll('[data-gwho]')].find(x=>x.textContent==='Dev').click()`); await b.until(`!document.body.dataset.locked&&!syncing`); check('ledger arrives', (await b.js(`T.length+':'+NET+PEOPLE.find(p=>p.id===ME).n`)) === '1:51750Dev'); await sync(b); await sync(a); await same('joined');

// both change things while apart
await A.entry('1000 groceries savings account'); await B.entry('300 coffee savings account'); await b.js(`post(TODAYISO,'Bonus','Income','Salary',5000,Object.keys(A)[0],'in');put(Object.keys(A)[0],5000);recalc()`); await B.saved();
await sync(a); await sync(b); await sync(a); await sync(b); await same('edits apart'); check('no change lost', (await a.js(`T.length+':'+NET`)) === '4:55450', await a.js(`T.length+':'+NET`));
// a change waits while a form is open
await B.entry('40 tea savings account'); await sync(b); await a.js(`go('add');document.querySelector('#qi').value='half typed'`); await sync(a); check('typing isn’t interrupted', (await a.js(`document.querySelector('#qi')?.value+T.length`)) === 'half typed4'); await a.js(`document.activeElement?.blur();go('home')`); await a.until('T.length===5', 'the waiting change'); await a.until('!syncing'); await sync(b); await same('after waiting');
// removing, renaming, a new month of both
await a.js(`(()=>{const t=T.find(t=>t.n.toLowerCase().includes('coffee')||t.a===300);describe(t).remove();recalc()})()`); await A.saved(); await b.js(`A[Object.keys(A)[1]].nm='Day wallet';shownNames()`); await b.js('commit()'); await sync(a); await sync(b); await sync(a); await sync(b); await same('removed and renamed'); check('both applied', (await a.js(`T.length+Object.values(A)[1].nm`)) === '4Day wallet', await a.js(`T.length+Object.values(A)[1].nm`));
// investments and a loan travel too
await a.js(`goAsset('vehicle')`); await a.js(`go('home')`); await A.add('broker', { n: 'Zerodha', bal: '10000' }); await sync(a); await sync(b); await same('a brokerage');
// passphrase change reaches the other device
await a.js(`go('settings')`); await A.tap('[data-chpass]'); await A.send('#cpf', { p0: 'green tea at noon', p1: 'quiet blue river', p2: 'quiet blue river' }); await a.until(`!document.querySelector('#dlg').open`); await sync(a); await sync(b); await b.load(); await near(b); await B.unlock('green tea at noon'); check('old passphrase stops on the other device', await B.has('#ge', 'isn’t right')); await B.unlock('quiet blue river'); check('new one works there', (await b.js('T.length')) === 4);
// trouble
await near(b); google.fail = 500; await sync(b); check('Google trouble is shown', await B.has('#toast', 'busy') || (await b.js('syncErr')).includes('busy')); await B.entry('10 tea savings account'); check('still saves here', (await b.js('T.length')) === 5); google.fail = 401; await b.js('syncErr=""'); await b.js(`syncNow()`); await b.until('!syncing'); check('expired sign-in is calm', (await b.js('haveToken()+syncErr+syncWord()')) === 'falseTap to sync', await b.js('haveToken()+syncErr+syncWord()')); google.fail = 0; await sync(b); await sync(a); await same('after trouble');

// the Sheet
await a.js(`go('drive')`); check('offers a Sheet', await A.has('#main', 'Create my Sheet')); await A.tap('[data-mksheet]'); await a.until('sheetId', 'the Sheet'); await a.sleep(200); await a.shot('y-sheet');
const sheet = () => [...google.sheets.values()][0], rows = () => sheet().Ledger.rows, row = (x) => rows().find((r) => r.some((c) => String(c).toLowerCase().includes(x)));
check('Sheet is filled', Object.keys(sheet()).join() === 'Ledger,Summary,Accounts,Holdings,_ids,Prices' && rows().length === 6 && sheet().Accounts.rows.some((r) => r[3] === 10000), JSON.stringify(rows()));
check('Sheet has no stray values', !/null|NaN|undefined/.test(JSON.stringify(sheet())));
await sync(b); check('other device finds it', !!(await b.js('sheetId'))); await A.entry('15 tea savings account'); await sync(a); check('Sheet follows new entries', rows().length === 7);
// another device's changes arrive while typing; syncing straight afterwards must still fill the Sheet
await B.entry('21 tea savings account'); await sync(b); await a.js(`go('add')`); await sync(a); check('changes wait while typing', await a.js('!!later2')); await a.js(`(async()=>{go('home');await syncNow(true)})()`); check('then the Sheet has them at once', rows().some((r) => r[6] === 21) && (await a.js('!later2')), `${rows().length} rows, waiting ${await a.js('!!later2')}`);
// a device that is behind must not put an older copy over a newer Sheet, or over what was typed in it
await A.entry('22 tea savings account'); await a.until('!syncing'); await a.js('(async()=>{await commit();await sheetSync()})()'); const typedIn = rows().find((r) => r[6] === 22); typedIn[6] = 23; await b.js('(async()=>{clearTimeout(syncAt);await sheetSync()})()'); check('a device that is behind leaves the Sheet alone', rows().some((r) => r[6] === 23), JSON.stringify(rows().map((r) => r[6]))); { const r = rows().find((r) => r[6] === 23); if (r) r[6] = 22; }
await sync(a); await sync(b); await sync(a); for (const n of [21, 22]) await a.js(`(()=>{const t=T.find(t=>t.a===${n});describe(t).remove();recalc()})()`); await A.saved(); await sync(a); await sync(b); check('back to seven rows', rows().length === 7, String(rows().length));
// edits by hand: change, add, add a bad one, delete, sort
const uber = row('uber') ?? row('cabs'), net0 = await a.js('NET'); uber[6] = 400; rows().push(['2026-12-18', 'Spent', 'Milk', 'Food › Groceries', uber[4], 'Household', '1,120']); rows().push(['2026-12-18', 'Spent', 'Mystery', 'Nowhere › Nothing', uber[4], '', 50]);
const gone = rows().findIndex((r) => r[6] === 15); rows().splice(gone, 1); sheet().Ledger.rows = [rows()[0], ...rows().slice(1).reverse()]; const typed = JSON.stringify(rows());
await sync(a); check('edits found', (await a.js(`CHANGES.map(c=>c.k).sort().join()`)) === 'Changed,Deleted,New,New', await a.js('JSON.stringify(CHANGES)')); check('nothing changed yet, here or there', (await a.js('NET')) === net0 && JSON.stringify(rows()) === typed); await a.js(`go('drive')`); await a.sleep(150); await a.js(`document.querySelector('.change').scrollIntoView()`); await a.sleep(150); await a.shot('y-changes');
check('must decide each one', await a.js(`document.querySelector('[data-apply]').disabled`)); await A.tap('[data-chall="1"]'); await A.tap('[data-apply]'); await a.until(`document.querySelector('#dlg').open`, 'the list of problems');
check('bad row explained', await A.has('#dlg', 'no category called “Nowhere › Nothing”')); await a.shot('y-bad'); await a.js(`document.querySelector('#dlg').close()`); check('good ones applied', Math.abs((await a.js('NET')) - (net0 - 150 - 1120 + 15)) < 0.01, `${net0} ${await a.js('NET')}`); check('Sheet rewritten', rows().length === 7 && !row('mystery') && !!row('milk'), JSON.stringify(rows()));
await sync(a); check('nothing left over', (await a.js('CHANGES.length')) === 0); uberBack: { const u = row('uber') ?? row('cabs'); u[6] = 999; await sync(a); await a.js(`go('drive')`); await A.tap('[data-chall="0"], [data-ch="0,0"]'); await A.tap('[data-apply]'); await a.until('!CHANGES.length'); await a.sleep(300); check('rejecting puts it back', (row('uber') ?? row('cabs'))[6] === 400); }
await sync(b); await sync(a); await same('after Sheet edits'); check('other device doesn’t see false edits', (await b.js('CHANGES.length')) === 0);
await b.until('!syncing'); await b.js('clearTimeout(syncAt)'); google.sheets.clear(); [...google.files].forEach(([k, f]) => f.appProperties.kind === 'sheet' && google.files.delete(k)); await sync(a); check('deleted Sheet can be made again', (await a.js('syncErr')) === '' && (await a.js(`go('drive');document.querySelector('[data-mksheet]')!==null`)), await a.js('syncErr'));

// a different ledger on another device, same Drive
const c = await open({ now, server: a.server }), C = steps(c); await near(c); await C.create('Sam'); await c.js(`S.client='${ID}'`); await sync(c); check('never mixes two ledgers', await C.has('#dlg', 'already has a ledger') && google.files.size === 4, String(google.files.size)); check('never synced says so', (await c.js('syncWord()')) === 'Tap to sync'); await c.shot('y-other'); await C.send('#gother', { p: 'quiet blue river' }); await c.until(`document.querySelector('[data-gwho]')`); await C.tap('[data-gwho]'); await c.until(`!document.body.dataset.locked`); check('can switch to the one in Drive', (await c.js('NET')) === (await a.js('NET')));
// one tab at a time
await c.js(`navigator.locks.request('ledgerlab',{steal:true},()=>new Promise(()=>{}));0`); await c.until(`document.querySelector('[data-gtake]')`); check('second tab takes over safely', await C.has('#gate', 'open in another tab') && (await c.js('S.key===null'))); await C.tap('[data-gtake]'); await c.until(`document.querySelector('#gopen')`);

const ok = (e) => !/status of (500|401)|WrongKey|pretend problem|'steal' option/.test(e);
for (const [n, p] of [['b', b], ['c', c]]) { check('no script errors on ' + n, !p.errors.filter(ok).length, p.errors.filter(ok).join('\n  ')); await p.close(); }
for (const p of [a, b, c]) check('only Google is contacted', [...p.requests].every((u) => u === a.origin || u === 'https://api.frankfurter.dev'), [...p.requests].join());
a.errors.splice(0, a.errors.length, ...a.errors.filter(ok)); await a.finish('sync');
