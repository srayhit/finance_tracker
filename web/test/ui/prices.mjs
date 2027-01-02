// Refreshing prices: funds from a pretend mfapi.in, shares through a pretend Google Sheet.
import { open } from './browser.mjs';
import { fakeGoogle } from './google.mjs';
import { steps } from './steps.mjs';
const google = fakeGoogle();
const p = await open({ size: [390, 844], extra: (q, r) => google.handler(q, r) });
const { js, check, until, shot } = p, s = steps(p), { tap, has, text } = s;
// Like the real one: an address it has seen before comes from its cache, and the browser may not read that.
const funds = `globalThis.seen??=new Set(['https://api.mfapi.in/mf/77/latest']);globalThis.down=0;globalThis.asked=0;globalThis.nemo='2026-12-19';globalThis.isins=0;{const real=fetch;globalThis.fetch=async(u,o)=>{u=String(u);if(u.startsWith('https://mf.captnemo.in/nav/')){isins++;if(!nemo)throw new TypeError('Failed to fetch');return new Response(JSON.stringify({ISIN:u.split('/').pop(),nav:nemo==='2026-12-19'?101.25:90,date:nemo}))}if(!u.startsWith('https://api.mfapi.in'))return real(u,o);asked++;if(down>0){down--;throw new TypeError('Failed to fetch')}if(seen.has(u))throw new TypeError('Failed to fetch');seen.add(u);const code=/mf\\/(\\d+)\\/latest/.exec(u)?.[1],body=/mf\\/search\\?/.test(u)?(new URL(u).searchParams.get('q')==='steady'?[{schemeCode:77,schemeName:'Steady Fund Direct Growth'}]:[]):{meta:{isin_growth:code==='77'?'INF000A00AA1':null},data:code==='77'?[{date:'18-12-2026',nav:'99.5'}]:[]};return new Response(JSON.stringify(body))}}`;
const near = async () => { await js(google.use(p.origin)); await js(funds); };
const px = (id) => js(`H.find(h=>h.id==='${id}').px`);
const refresh = async () => { await js(`if(document.querySelector('#dlg').open)document.querySelector('#dlg').close();document.querySelector('#toast').textContent='';tab='market';go('holdings')`); await tap('[data-refresh]'); await until('!pricing', 'the prices', 20000); };

await s.create('Priya'); await near();
await s.add('broker', { n: 'Zerodha', bal: '10000' });
await js(`(()=>{const ac=Object.keys(A)[0],h=(id,o)=>H.push({id,o:ME,sym:'',ex:'',c:'INR',u:'units',px:10,at:'1 Dec',tr:[{d:'2026-12-01',k:'buy',q:1,p:10,fee:0,ac:null}],...o});h('fund',{n:'Steady Fund',t:'Mutual fund',ex:'Mutual fund',code:'77'});recalc();return ac})()`);
await js('commit()'); await s.saved();

// funds only, before Google is set up
await js('down=2'); await refresh(); check('a fund updates with the newer of two prices, after two hang-ups', (await px('fund')) === 101.25 && (await js(`H.find(h=>h.id==='fund').at`)) === 'NAV, 19 Dec', `${await px('fund')} ${await text('#dlg')}`);
check('and says so', (await text('#toast')) === '1 price updated', await text('#toast'));
check('its public ID is kept', (await js(`pack().get('holding/fund').isin`)) === 'INF000A00AA1');
await js('asked=0;down=99'); await refresh(); check('then only the second list is needed', (await text('#toast')) === '1 price updated' && (await js('asked')) === 0, await text('#dlg'));
await js(`nemo='';down=0;H.find(h=>h.id==='fund').px=10`); await refresh(); check('the first list is the backup', (await px('fund')) === 99.5, await text('#dlg'));
await js(`nemo='2026-12-01';delete H.find(h=>h.id==='fund').isin`); await refresh(); check('an older price never wins', (await px('fund')) === 99.5);
await js(`nemo='';down=99`); await refresh(); check('no answer is explained', await has('#dlg', 'No prices updated', 'didn’t answer'), await text('#dlg')); check('the old price is kept', (await px('fund')) === 99.5);
await js(`nemo='2026-12-19';down=0`);
const search = async () => { await js(`document.querySelector('#dlg').close();goTrade('new');(()=>{const e=document.querySelector('#tfind');e.value='steady';e.dispatchEvent(new Event('input',{bubbles:true}))})()`); await until(`/Steady Fund Direct/.test(document.querySelector('#tres')?.textContent)`, 'the fund search'); };
await search(); await js(`CATALOG.splice(CATALOG.findIndex(x=>x.code==='77'),1);document.querySelector('#dlg').showModal()`); await search(); check('the same fund search works twice', true);

// shares
await js(`H.push(...[['infy','INFY','NSE','INR'],['voo','VOO','US','USD'],['odd','NOSUCH','NSE','INR']].map(([id,sym,ex,c])=>({id,o:ME,n:sym,sym,ex,t:'Stock',c,u:'units',px:10,at:'1 Dec',tr:[{d:'2026-12-01',k:'buy',q:1,p:10,fee:0,ac:null}]})),{id:'nocode',o:ME,n:'Old fund',sym:'',ex:'',t:'Mutual fund',c:'INR',u:'units',px:10,at:'1 Dec',tr:[{d:'2026-12-01',k:'buy',q:1,p:10,fee:0,ac:null}]});RATE=90;recalc();commit()`); await s.saved();
await refresh(); check('without Google it says what to set up', await has('#dlg', '1 of 5 prices updated', 'Set up Google Drive on the Sync page', 'no code to look up'), await text('#dlg'));
await js(`document.querySelector('#dlg').close();S.client='123-abc.apps.googleusercontent.com';syncNow(true)`); await until('!syncing&&S.last', 'the first sync');
await refresh(); const made = () => [...google.files.entries()].filter(([, f]) => f.appProperties.kind === 'prices'), book = () => google.sheets.get(made()[0][0]);
check('the first refresh makes its own Sheet', made().length === 1 && made()[0][1].name === 'LedgerLab prices'); check('a share updates from it', (await px('infy')) === 1700.5 && (await px('fund')) === 101.25, await text('#dlg'));
check('the rest say why', await has('#dlg', '2 of 5 prices updated', 'VOO', 'still working it out', 'NOSUCH', 'no price for this ticker') && !(await has('#dlg', 'INFY')), await text('#dlg')); await shot('px-why');
check('the Sheet holds only tickers and prices', JSON.stringify(book()) === JSON.stringify({ Prices: { size: 1000, rows: [['Ticker', 'Price'], ['NSE:INFY', 1700.5], ['VOO', 'Loading...'], ['NSE:NOSUCH', '#N/A']] } }), JSON.stringify(book()));
check('the ledger Sheet is still not made', await js('!sheetId') && google.sheets.size === 1);
await refresh(); check('the same one is used again', made().length === 1);

// an hour later, in a newly opened app: signed out, and the Sheet not looked for yet
await js(`H.find(h=>h.id==='infy').px=10;sessionStorage.removeItem('ll-token');commit()`); await s.saved(); await p.load(); await s.unlock(); await near();
check('signed out', await js('!haveToken()&&!sheetId')); const before = google.signins;
await refresh(); check('still one Sheet', made().length === 1); check('refresh signs in and still finds the Sheet', (await px('infy')) === 1700.5 && google.signins === before + 1, `${await px('infy')} ${await text('#dlg')}`);

// both Sheets, and either one deleted in Drive
await js(`document.querySelector('#dlg').close();syncNow(true)`); await until('!syncing'); await js('makeSheet()'); await until('sheetId'); await refresh();
check('the ledger Sheet stays separate', google.sheets.size === 2 && ![...google.sheets.values()].some((x) => x.Prices && x.Ledger) && (await px('infy')) === 1700.5);
const ledger = [...google.files.entries()].find(([, f]) => f.appProperties.kind === 'sheet')[0]; google.files.delete(ledger); google.sheets.delete(ledger);
const entries = await js('T.length'); await js(`document.querySelector('#dlg').close();syncNow(true)`); await until('!syncing'); check('deleting the ledger Sheet loses nothing', (await js('!sheetId&&!syncErr&&!CHANGES.length')) && (await js('T.length')) === entries, await js('syncErr'));
book()['Sheet1'] = book().Prices; delete book().Prices; await refresh(); check('a changed prices Sheet is explained', await has('#dlg', 'was changed. Delete it in Google Drive'), await text('#dlg'));
{ const [id] = made()[0]; google.files.delete(id); google.sheets.delete(id); } await js(`H.find(h=>h.id==='infy').px=10`); await refresh(); check('a deleted prices Sheet is made again', made().length === 1 && (await px('infy')) === 1700.5, await text('#dlg'));
await js(`document.querySelector('#dlg').close();go('drive');document.querySelector('[data-mksheet]').scrollIntoView({block:'center'})`); await p.sleep(200); await shot('px-sync');

await js(`H.find(h=>h.id==='infy').px=10;H.find(h=>h.id==='fund').px=10;S.token=null`); google.deny = true; await refresh();
check('refusing to sign in still updates funds', (await px('fund')) === 101.25 && (await px('infy')) === 10 && await has('#dlg', 'INFY', 'wasn’t allowed'), await text('#dlg'));

p.errors.splice(0, p.errors.length, ...p.errors.filter((e) => !/Failed to load resource|WrongKey|parse range|was changed|wasn’t allowed/.test(e)));
await p.finish('prices');
