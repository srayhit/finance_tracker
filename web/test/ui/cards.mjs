// Card statements, and reminders through a pretend Google Calendar.
// Statement on the 20th, payment due on the 5th.
import { open } from './browser.mjs';
import { fakeGoogle } from './google.mjs';
import { steps } from './steps.mjs';
const google = fakeGoogle();
const p = await open({ now: '2026-12-24T10:00:00', extra: (q, r) => google.handler(q, r) });
const { js, check, until } = p, s = steps(p), ID = '123-abc.apps.googleusercontent.com';
const st = () => js(`(s=>[s.from,s.due,s.fresh,s.next].join())(stmt(Object.keys(A)[1]))`), todo = (k = 'a:') => js(`(t=>t?[t.a,t.d,t.s].join('|'):'none')(todo().find(t=>t.key.startsWith('${k}')))`);
const is = async (name, f, want) => { const got = await f(); check(name, got === want, `got ${got}`); };
const on = async (day) => { await p.setNow(day + 'T10:00:00'); await p.load(); await s.unlock(); await js(google.use(p.origin)); };

await s.create('Priya', 'Dev'); await s.add('bank', { n: 'Savings account', bal: '50000' });
await s.add('card', { n: 'Regal card', lim: '100000', bal: '12000', due: '5' });
await is('without a statement day, all of it is due', todo, '12000|2027-01-05|Credit card payment');
await js(`go('accounts')`); await s.tap('[data-stmt]'); await s.send('#stf', { sd: '20' }); await s.saved();
await is('what was owed is on the statement', st, '2026-12-20,12000,0,2027-01-05');

// buying more afterwards
await s.entry('3000 groceries regal card'); await is('new spending is kept apart', st, '2026-12-20,12000,3000,2027-01-05');
await is('only the statement is due', todo, '12000|2027-01-05|Statement of 20 Dec');
await js(`go('accounts')`); await p.sleep(200); await p.shot('c-card'); check('card shows both', await s.has('#main', '₹15,000', 'owed in total', 'Due by 5 Jan', '₹12,000', 'New since 20 Dec', '₹3,000'));
await js(`go('plan')`); check('Schedule shows the statement amount', await s.has('#main', 'Statement of 20 Dec', '₹12,000'));
await js(`go('add');form('Card payment')`); check('full form fills in the statement', (await js(`document.querySelector('#ef [name=amt]').value`)) === '12,000');
await s.entry('500 refund groceries regal card'); await is('a refund now doesn’t shrink the statement', st, '2026-12-20,12000,2500,2027-01-05');

// paying part, undoing, paying all
const pay = async (a) => { await js(`go('plan');openPay('a:'+Object.keys(A)[1])`); if (a) await s.fill('#py', { a }); };
await pay(); check('Mark paid fills in the statement', (await js(`document.querySelector('#py').a.value`)) === '12,000' && (await s.has('#pyn', '₹2,500 bought since then goes on your next statement')) && !(await js(`!!document.querySelector('#py').clear`)), await s.text('#pyn')); await p.shot('c-pay');
await s.fill('#py', { a: '7000' }); check('says what is left', await s.has('#pyn', 'Leaves ₹5,000 of this statement to pay by 5 Jan'), await s.text('#pyn')); await js(`document.querySelector('#py').requestSubmit()`); await s.saved();
await is('part paid, still due', todo, '5000|2027-01-05|Statement of 20 Dec'); await pay(); await js(`document.querySelector('#py').requestSubmit()`); await s.saved();
await is('paid: only new spending, for next time', todo, '2500|2027-02-05|Next statement 20 Jan, so far'); check('two part payments aren’t “in twice”', (await js('twiceDue().length')) === 0);
await js(`go('plan');document.querySelector('[data-undo]').click()`); await s.saved(); await is('undo brings it back', todo, '5000|2027-01-05|Statement of 20 Dec'); await pay(); await js(`document.querySelector('#py').requestSubmit()`); await s.saved();
check('spending unaffected by paying', (await js(`spentC('all')`)) === 2500 && (await js(`A[Object.keys(A)[0]].b`)) === 38000);

// the next statement, and correcting it
await on('2027-01-21'); await is('next statement picks it up', st, '2027-01-20,2500,0,2027-02-05'); await s.entry('400 coffee regal card');
await js(`go('accounts')`); await s.tap('[data-stmt]'); await p.shot('c-stmt'); await s.send('#stf', { due: '2650' }); await s.saved(); await is('bank’s figure wins', st, '2027-01-20,2650,250,2027-02-05');
await pay(); check('and is filled in', (await js(`document.querySelector('#py').a.value`)) === '2,650'); await js(`document.querySelector('#py').requestSubmit()`); await s.saved(); await is('corrected statement is settled', st, '2027-01-20,0,250,2027-03-05');
await js(`go('accounts')`); await s.tap('[data-stmt]'); await js(`document.querySelector('#stf').requestSubmit()`); await s.saved(); await is('saving without changes changes nothing', st, '2027-01-20,0,250,2027-03-05');
await on('2027-02-21'); await is('a correction ends with its statement', st, '2027-02-20,250,0,2027-03-05'); await on('2027-03-08'); check('unpaid statement is late', (await todo()) === '250|2027-03-05|Statement of 20 Feb' && (await js(`go('plan'),0`)) === 0 && (await s.has('#main', 'Late', '3 days late')));
await js(`go('accounts')`); await s.tap('[data-stmt]'); await s.send('#stf', { sd: '' }); await s.saved(); check('can be turned off', (await js(`A[Object.keys(A)[1]].sd===undefined`)) && (await todo()).startsWith('250|'));
await s.add('card', { n: 'Travel card', lim: '50000', bal: '900', due: '5', sd: '31' }); check('a past due date isn’t called late', (await js(`(s=>s.due+s.from)(stmt(Object.keys(A)[2]))`)) === '02027-02-28', await js(`JSON.stringify(stmt(Object.keys(A)[2]))`));
await js(`go('accounts')`); check('each card has the button', (await js(`document.querySelectorAll('[data-stmt]').length`)) === 2);
await p.resize(390, 844); check('fits a phone', (await js(`document.documentElement.scrollWidth-innerWidth`)) <= 0); await js(`scrollTo(0,500)`); await p.sleep(200); await p.shot('c-phone'); await p.resize(1360);

// reminders
const regs = { n: 'Netflix', bal: '649', cat: 'Digital › Streaming', type: 'Subscription', rep: 'Monthly', date: '2027-03-31' };
await s.add('bill', regs); await s.add('bill', { ...regs, n: 'Salary', type: 'Income', cat: 'Income › Salary', date: '2027-03-10' }).catch(() => {});
await js(google.use(p.origin)); await js(`S.client='${ID}';go('drive')`); check('reminders wait for the first sync', await js(`document.querySelector('[data-calon]').disabled`)); await js('syncNow(true)'); await until('!syncing&&S.last');
check('calendar isn’t asked for at first', (await js('S.token.calendar')) === undefined && google.calendars.size === 0); await js(`go('drive')`); await p.sleep(200); await p.shot('c-off');
google.calendarOn = false; await js('calTurn(true)'); check('explains what to switch on', await s.has('#main', 'Enable the Google Calendar API') && (await js('CALID')) === ''); google.calendarOn = true;
await js('calTurn(true)'); check('turned on', await s.has('#main', 'On ✓', 'the day before and on the day'), await js('calErr')); await p.sleep(200); await p.shot('c-on');
const events = () => [...([...google.calendars.values()][0]?.values() ?? [])], ev = (n) => events().find((x) => x.summary.includes(n));
const net = ev('Netflix'); check('reminder a day before and on the day', net?.start.dateTime === '2027-03-31T09:00:00' && JSON.stringify(net.reminders) === '{"useDefault":false,"overrides":[{"method":"popup","minutes":0},{"method":"popup","minutes":1440}]}', JSON.stringify(net));
check('the 31st becomes the last day', net?.recurrence[0] === 'RRULE:FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=28,29,30,31;BYSETPOS=-1', net?.recurrence[0]); check('cards too, money coming in not', !!ev('Regal card') && !ev('Salary') && ev('Regal card').recurrence[0].includes('BYMONTHDAY=5'), events().map((x) => x.summary).join());
// Random ids may hold any digits, so they are taken out first.
const sent = events().map((x) => { const key = x.extendedProperties.private.key; return JSON.stringify({ ...x, id: '' }).replaceAll(key, ''); }).join();
check('no amounts are sent', sent.includes('Netflix') && !/649|250|900|₹/.test(sent), sent);
let writes = google.calendarWrites; await js('syncNow(true)'); await until('!syncing'); check('nothing is rewritten for no reason', google.calendarWrites === writes);
await js(`openPay(todo().find(t=>t.n.includes('Netflix')).key);document.querySelector('#py').requestSubmit()`); await s.saved(); await js('syncNow(true)'); await until('!syncing'); check('paying moves it on', ev('Netflix').start.dateTime.startsWith('2027-04-30'), ev('Netflix').start.dateTime); const count = events().length;
await js(`REG.splice(REG.findIndex(r=>r.n==='Netflix'),1);recalc();commit()`); await s.saved(); await js('syncNow(true)'); await until('!syncing'); check('stopping removes it', !ev('Netflix') && events().length === count - 1);
await on('2027-03-08'); check('still on after reopening', (await js('!!CALID')) === true); await js('calSent=""'); writes = google.calendarWrites; await js('syncNow(true)'); await until('!syncing'); check('no duplicates', events().length === count - 1 && google.calendarWrites === writes);
google.calendarOn = false; await s.entry('10 tea savings account'); await js('calSent="";syncNow(true)'); await until('!syncing'); check('calendar trouble doesn’t stop the ledger', (await js('syncErr')) === '' && (await js('S.seen.sent===S.version')) && (await js('calErr')).includes('Enable')); google.calendarOn = true;
await js('calTurn(false)'); check('turning off deletes its calendar', google.calendars.size === 0 && (await js('CALID')) === '' && (await s.has('#main', 'Turn on reminders')));
await js('calTurn(true)'); google.calendars.clear(); await js('calSent="";syncNow(true)'); await until('!syncing'); check('noticed if deleted in Google', (await js('CALID')) === '' && (await js('calErr')).includes('deleted in Google'), await js('calErr'));
p.errors.splice(0, p.errors.length, ...p.errors.filter((e) => !/status of (403|404|409)/.test(e)));
await p.finish('cards');
