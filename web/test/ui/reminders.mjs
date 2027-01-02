// Reminders with two devices: there must only ever be one calendar, with each payment in it once.
import { open } from './browser.mjs';
import { fakeGoogle } from './google.mjs';
import { steps } from './steps.mjs';
const google = fakeGoogle(), ID = '123-abc.apps.googleusercontent.com', now = '2026-12-20T12:00:00';
const a = await open({ now, extra: (q, r) => google.handler(q, r) }), b = await open({ now, server: a.server, size: [390, 844] });
const A = steps(a), B = steps(b), { check } = a;
const sync = async (p) => { await p.until('!syncing', 'the last sync'); await p.js('syncNow(true)'); await p.until('!syncing', 'sync'); };
const marks = () => [...google.files.values()].filter((f) => f.appProperties.kind === 'calendar');
const events = () => [...google.calendars.values()].flatMap((c) => [...c.values()].map((e) => e.summary)).sort().join();
const one = async (name) => {
  for (const p of [a, b, a, b]) await sync(p);
  const ids = [await a.js('CALID'), await b.js('CALID')];
  check(name, google.calendars.size === 1 && marks().length === 1 && ids[0] === ids[1] && google.calendars.has(ids[0]) && events() === 'Netflix due,Rent due', `${google.calendars.size} calendars, ${marks().length} marks, ${ids}, ${events()} ${await a.js('calErr')} ${await b.js('calErr')}`);
};
const none = async (name) => { for (const p of [a, b, a]) await sync(p); check(name, google.calendars.size === 0 && !marks().length && (await a.js('CALID')) === '' && (await b.js('CALID')) === ''); };

await a.js(google.use(a.origin)); await A.create('Priya', 'Dev'); await A.add('bank', { n: 'Savings account', bal: '50000' });
const bill = { bal: '649', cat: 'Digital › Streaming', type: 'Subscription', rep: 'Monthly', date: '2026-12-28' };
await A.add('bill', { ...bill, n: 'Netflix' }); await A.add('bill', { ...bill, n: 'Rent', cat: 'Home › Rent', type: 'Bill', date: '2027-01-01' });
await a.js(`S.client='${ID}'`); await sync(a);
await b.load('/#client=' + ID); await b.js(google.use(b.origin)); await B.tap('[data-gsign]'); await b.until(`document.querySelector('#gjoin')`); await B.send('#gjoin', { p: 'green tea at noon' }); await b.until(`document.querySelector('[data-gwho]')`); await B.tap('[data-gwho]'); await b.until('!document.body.dataset.locked&&!syncing');

// the reported bug: turned on from the computer, then from the phone
await a.js('calTurn(true)'); await b.js('calTurn(true)'); check('the phone uses the computer’s calendar', google.calendars.size === 1 && (await b.js('CALID')) === (await a.js('CALID'))); await one('on from both, one after the other');
await b.js('calTurn(false)'); await none('off on one is off on both');
// both at the same moment
for (let i = 0; i < 3; i++) { await Promise.all([a.js('calTurn(true)'), b.js('calTurn(true)')]); await one('on from both at once, try ' + (i + 1)); await (i % 2 ? a : b).js('calTurn(false)'); await none('and off again ' + (i + 1)); }

// left over from the version with the bug: two calendars, no note in Drive, each device knowing its own
const old = async (p) => p.js(`(async()=>{CALID=await Core.createCalendar(S.token.token,'Asia/Kolkata');await Core.syncCalendar(S.token.token,CALID,calWant(),'Asia/Kolkata');calMarks=[];calSent='';await commit()})()`);
await old(a); await old(b); check('two calendars to begin with', google.calendars.size === 2 && !marks().length); await one('the extra one is cleaned up');
// the same reminder twice in one calendar
const cal = [...google.calendars.values()][0]; cal.set('event999', { ...[...cal.values()][0], id: 'event999' }); await a.js('calSent=""'); await one('a doubled event is cleaned up');
// both devices adding at once
await a.js('calSent=""'); await b.js('calSent=""'); cal.clear(); await Promise.all([sync(a), sync(b)]); await one('both adding at once');
// removed and put back, which Google treats as the same event
await a.js(`globalThis.testItem=REG.splice(REG.findIndex(r=>r.n==='Netflix'),1)[0];recalc();commit()`); await A.saved(); await sync(a); check('removed', events() === 'Rent due'); await a.js('REG.push(testItem);recalc();commit()'); await A.saved(); await one('and put back');

// deleted by hand in Google, then turned on again
google.calendars.clear(); await a.js('calSent=""'); await sync(a); check('noticed', (await a.js('CALID')) === '' && (await a.js('calErr')).includes('deleted in Google') && !marks().length); await none('off everywhere'); await b.js('calTurn(true)'); await one('on again from the phone');
google.calendars.clear(); await a.js('CALID="";commit()'); await a.js('calTurn(true)'); await one('a stale note doesn’t get in the way');
await b.js(`go('drive')`); check('both show On', (await B.has('#main', 'On ✓')) && (await a.js(`go('drive'),1`)) && (await A.has('#main', 'On ✓')));

const ok = (e) => !/status of (404|409)/.test(e);
check('no script errors on the phone', !b.errors.filter(ok).length, b.errors.filter(ok).join('\n  ')); await b.close();
a.errors.splice(0, a.errors.length, ...a.errors.filter(ok)); await a.finish('reminders');
