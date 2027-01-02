// Explore, forecast, goals, ideas, and cards and points.
// "numbers" uses the made-up household. "saving" starts an empty ledger and uses two devices and a pretend Google.
import { open } from './browser.mjs';
import { fakeGoogle } from './google.mjs';
import { steps } from './steps.mjs';
const PAGES = ['home', 'explore', 'forecast', 'goals', 'ideas', 'rewards', 'accounts', 'more'];
const tools = (p) => {
  const t = {
    json: async (e) => JSON.parse((await p.js(`JSON.stringify(${e})`)) ?? 'null'),
    type: (sel, v) => p.js(`(e=>{e.value=${JSON.stringify(v)};for(const n of['input','change'])e.dispatchEvent(new Event(n,{bubbles:true}))})(document.querySelector(${JSON.stringify(sel)}))`),
    paste: async (text) => { await p.js(`(e=>{e.value=${JSON.stringify(text)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('paste',{bubbles:true}))})(document.querySelector('#rma'))`); await p.sleep(120); },
    sound: async (w) => p.check('no broken numbers: ' + w, !(await p.js(`/NaN|undefined|Infinity|\\[object/.test(document.querySelector('#main').innerHTML)`))),
    full: async (name, w) => { await p.resize(w, 900); await p.sleep(80); await p.resize(w, await p.js('Math.min(4200,document.documentElement.scrollHeight)')); await p.sleep(80); await p.shot(name); await p.resize(w, 844); },
    look: async (tag) => {
      for (const w of [1360, 390]) for (const g of PAGES) {
        await p.resize(w, 844); await p.js(`go('${g}')`); await t.sound(`${tag} ${g} ${w}`);
        p.check(`fits: ${tag} ${g} ${w}`, await p.js('document.documentElement.scrollWidth<=innerWidth'));
        await t.full(`ex-${tag}-${g}-${w}`, w);
      }
      await p.resize(1360, 900);
    },
  };
  return t;
};
const answer = (names) => names.map((n, i) => `card: ${i + 1}\nname: ${n}\nyearly fee: 2500\nfee waived at spend: 400000\noverseas fee percent: 2\ninterest percent a month: 3.75\npoint value as cash: 0.2\npoint value for travel: 0.5\nreward: other | 2.5 | none\nreward: brand Swiggy | 10 | 1500\nno rewards on: fuel, rent\nsource: https://www.example.com/a\nend`).join('\n');

async function numbers() {
  const p = await open({ seed: true }), { js, check, sleep } = p, s = steps(p), t = tools(p);
  await js(`GOALS.push({id:'g1',k:'save',n:'March vacation',i:'plane',why:'A week off',target:100000,set:62000,by:NOWYM,use:'2027-03',o:'hh'},{id:'g2',k:'reward',n:'Save 2 lakh',i:'star',target:200000,set:60000,by:'2027-03',use:'2027-04',what:'Drone',price:45000,o:'p1'});IDEAS.push({id:'w1',n:'Camera lens',a:28000,i:'star',d:'2026-11-10'},{id:'w2',n:'Coffee machine',a:12000,i:'home',d:'2026-12-14'});recalc()`);
  await js(`S.saving.then(()=>commit())`);

  // the breakdown adds up at every level, for everyone, and to the net worth
  const sums = await t.json(`(()=>{const bad=[];let n=0;const walk=(x,w)=>{n++;if(x.kids?.length){const s=sum(x.kids,c=>c.v);if(Math.abs(s-x.v)>3)bad.push(w+' '+s+' vs '+x.v);x.kids.forEach(c=>walk(c,w+'>'+c.n))}};for(const v of['all','p1','p2','hh']){VIEW=v;for(const k in TREE)for(const per of['month','six']){EX.per=per;scoped(()=>walk(TREE[k](),v+' '+k))}}VIEW='all';EX.per='month';return{n,bad,net:TREE.save().v+things-TREE.debt().v,NET}})()`);
  check('every level adds up', !sums.bad.length && sums.n > 100, JSON.stringify(sums)); check('savings less debt is the net worth', Math.abs(sums.net - sums.NET) < 1, JSON.stringify(sums));
  check('overdrawn and overpaid accounts still add up', await js(`(()=>{const a=A.sal.b,b=A.reg.b;A.sal.b=-5000;A.reg.b=900;recalc();const ok=Math.abs(TREE.save().v+things-TREE.debt().v-NET)<1&&Math.abs(sum(Object.entries(worthNow()),([k,v])=>k[0]==='l'?-v:v)+things-NET)<2;A.sal.b=a;A.reg.b=b;recalc();return ok})()`));
  check('income and spending match Home', await js(`Math.abs(TREE.inc().v-earned())<1&&Math.abs(TREE.sp().v-spentC())<1`), await js(`[TREE.inc().v,earned(),TREE.sp().v,spentC()].join()`));
  await js(`go('home')`); await s.tap('.xtile[data-xk=sp]'); check('opens from Home', await js(`page==='explore'&&EX.k==='sp'`));
  await s.tap('.xmap button'); await s.tap('.xrow'); check('reaches the entries', await js(`EX.path.length===2&&!!document.querySelector('#main [data-entry]')`)); await s.tap('[data-xup="0"]'); check('and back', await js('EX.path.length===0'));
  await s.tap('[data-xk=save]'); const all = await js('TREE.save().v'); await js(`document.querySelector('[data-xprop]').click()`); check('property can be hidden', Math.round(all - (await js('TREE.save().v'))) === 4500000); await js(`document.querySelector('[data-xprop]').click()`);
  for (const v of ['p1', 'p2', 'hh']) { await js(`VIEW='${v}'`); for (const k of ['save', 'debt', 'use', 'inc', 'sp']) { await js(`EX.k='${k}';EX.path=[];go('explore')`); await t.sound(v + k); } } await js(`VIEW='all';EX.k='save'`);

  // the forecast
  const f = await t.json(`future({h:6}).map(x=>[x.ym,x.cash,x.debt,x.net])`); check('forecast starts from today', f[0][1] === (await js('cash')) && f[0][3] === (await js('NET')) && f.length === 8, JSON.stringify(f[0]));
  await js(`go('forecast')`); await t.type('[data-fc=buy]', '45,000'); await t.type('[data-fc=when]', '2027-04'); check('a what-if costs exactly that', await s.has('#fco', '₹45,000 less')); for (const m of ['net', 'debt', 'inc', 'sp', 'rate']) { await s.tap(`[data-fm=${m}]`); await t.sound('forecast ' + m); } await s.tap('[data-fcreset]');
  check('an overdue EMI is still owed', await js(`(()=>{const l=LOANS.find(l=>l.left>0),a=known(0)[NOWYM].pr;l.adv=(l.adv||0)-1;const ok=known(0)[NOWYM].pr>a;l.adv++;return ok})()`));

  // spare money
  const m = await t.json(`[1,2,3].map(i=>{const r=spareIn(shiftYM(NOWYM,i));return[r.inc-r.bill-r.emi-r.card-r.day-r.put-r.spare,sum(r.items.filter(i=>i.k==='bill'),i=>i.v)-r.bill]}).flat()`); check('spare money adds up', m.every((v) => Math.abs(v) < 1), JSON.stringify(m));
  check('card debt is paid once', await js(`Math.abs(sum(cardBills(known(4)),b=>b.v)-dues)<1`), await js(`sum(cardBills(known(4)),b=>b.v)+' vs '+dues`));
  await js(`A.reg.sd=3;recalc();go('ideas')`); const end = () => s.text('.wrow.end .wamt'), e0 = await end(); await t.type('[data-sp=a]', '10,000'); await t.type('[data-sp=id]', 'reg'); check('a card purchase lowers the month that pays it', (await end()) !== e0 && (await s.has('#spo', 'Included above')), `${e0} ${await end()} ${(await s.text('#spo')).slice(-200)}`); await js('SP.a=0');

  // goals
  check('free money is never negative', (await js('freeNow()')) >= 0); await js(`go('goals')`); await s.tap('[data-gput=g1]'); await s.send('#gp', { a: '99,00,000' }); check('can’t promise money twice', await s.has('#ae', 'Only')); await s.send('#gp', { a: '38,000' }); check('goal reached', await js(`GOALS[0].set===100000`) && await s.has('#toast', 'you did it'));
  const free = await js('freeNow()'); await js(`go('goals')`); await s.tap('[data-gdone=g1]'); check('using a goal frees its label', (await js('freeNow()')) === free + 100000 && await s.has('#main', 'Done', 'March vacation'));
  await s.tap('[data-gput=g2]'); await s.tap('[data-gdir="-1"]'); await s.send('#gp', { a: '70,000' }); check('can’t take back more than there is', await s.has('#ae', 'Only')); await s.send('#gp', { a: '10,000' }); check('takes money back', (await js('GOALS[1].set')) === 50000);
  await js(`go('ideas')`); await s.tap('[data-idrop=w2]'); check('a dropped idea counts as not spent', await s.has('#main .hero', '12,000')); await s.tap('[data-igoal=w1]'); await s.send('#gf'); check('an idea becomes a goal', await js(`GOALS.length===3&&IDEAS.length===1&&page==='goals'`), await s.text('#ae'));
  await js(`document.querySelector('[data-person=p1],[data-go=people]');removePerson({dataset:{id:'p2'},to:{value:'hh'}})`); check('removing a person keeps goals', await js(`GOALS.every(g=>g.o==='hh'||PEOPLE.some(p=>p.id===g.o))`));

  // cards and points
  await js(`go('rewards')`); await s.tap('[data-rules=""]'); await sleep(100); await t.type('[data-rmname]', 'HDFC Bank Regalia Gold'); const prompt = await js(`document.querySelector('#rmp').value`), names = await t.json('rmNames()');
  check('only rupee cards, by name', names.join() === 'HDFC Bank Regalia Gold' && prompt.includes('1. HDFC Bank Regalia Gold') && !/18,?400|200000/.test(prompt), names.join());
  await p.shot('ex-rules'); await t.paste(prompt); check('notices the prompt itself', await s.has('#dlg .err', 'not the answer')); await t.paste('I can’t help with that.'); check('notices there’s no answer', await s.has('#dlg .err', 'no result'));
  await t.paste(answer(names)); check('pasting opens the check', await s.has('#dlg', 'Check before saving', '₹2,500', 'example.com')); await p.shot('ex-check'); await p.resize(390, 844); await sleep(100); await p.shot('ex-check-phone'); await p.resize(1360, 900); await s.tap('[data-rmsave]');
  await js(`PAY.a=1000;PAY.s='Swiggy';HAB.cap=0;go('rewards')`); check('says which card', await s.has('.verdict', 'Regalia Gold', '₹20'), await s.text('.verdict')); await js(`PAY.s='';PAY.c='fuel';go('rewards')`); check('no points, no card', await s.has('.verdict', 'Bank or UPI')); await js(`PAY.c='dining';HAB.cap=1;go('rewards')`); check('keeps to your own limit', await s.has('.verdict', 'monthly card limit'));
  await js(`HAB.cap=0;A.reg.next='2026-12-10';delete A.reg.sd;go('rewards')`); check('unpaid bill stops card use', await s.has('.verdict', 'unpaid bill'));

  // the bill habit: 5,000 on the November statement, paid late, then in full and on time
  const paid = (d, got) => js(`(()=>{const a=A.reg,w=[a.b,a.sd,a.day,a.sq,T.length];a.sq=1;a.sd=20;a.day=5;a.b=-5000${got ? '+' + got : ''};const t=T.filter(x=>x.ac==='reg'),keep=[...T];for(let i=T.length;i--;)if(T[i].ac==='reg')T.splice(i,1);const mv=MOV.splice(0);${got ? `MOV.push({to:'reg',d:'${d}',got:${got}})` : ''};const r=paidInFull('reg','2026-12');T.splice(0,T.length,...keep);MOV.splice(0,MOV.length,...mv);[a.b,a.sd,a.day,a.sq]=w;if(a.sd===undefined)delete a.sd;return r})()`);
  check('paid in full and on time', (await paid('2026-12-04', 5000)) === true); check('paid late', (await paid('2026-12-08', 5000)) === false); check('paid in part', (await paid('2026-12-04', 4000)) === false); check('not paid', (await paid('', 0)) === false);
  await js(`recalc()`); await t.look('seed');
  await p.finish('explore numbers');
}

// What changed: four months of a household whose card total stays level while the cards inside it don't.
async function growth() {
  const p = await open({ seed: true, now: '2026-12-20T12:00:00' }), { js, check, sleep } = p, s = steps(p), t = tools(p), text = (q) => s.text(q);
  await js(`go('explore')`); check('no changes are claimed without a past', !(await js(`!!document.querySelector('#main .xrow .chg,#main .crow')`)));
  // three cards: one halves, two go up by a quarter, and the total is level
  await js(`(()=>{const mk=(id,n,b)=>A[id]={n,nm:n,bank:'HDFC',k:'Credit card',c:'INR',b:-b,lim:300000,next:'2027-01-05',day:5,o:'p1'};mk('c1','Card one',10000);mk('c2','Card two',12500);mk('c3','Card three',12500);recalc();
    const past=(m,f)=>SNAP[m]={net:NET,cum:0,us:0,rate:RATE,by:f({...worthNow()})};
    past('2026-09',b=>({...b,'a:sal':200000,'a:c1':-8000,'a:c2':-8000,'a:c3':-8000}));past('2026-10',b=>({...b,'a:sal':220000}));past('2026-11',b=>({...b,'a:sal':250000,'a:c1':-20000,'a:c2':-10000,'a:c3':-10000,'l:old':-0,'d:lost':5000}));
    SNAP['2026-11'].by['a:c2']=-10000;
    for(const[m,x,y,z]of[['2026-11',20000,10000,10000],['2026-12',10000,15000,15000]])for(const[id,v]of[['c1',x],['c2',y],['c3',z]])T.push({ym:m,d:3,n:'Shop',g:'Food',c:'Groceries',a:v,base:v,ac:id,t:'out',w:'hh'});sortT();recalc()})()`);
  await js(`Object.assign(EX,{k:'use',path:[],cmp:1});go('explore')`);
  const cards = await t.json(`(()=>{const o=thenOf('use'),n=TREE.use();return['c1','c2','c3'].map(i=>{const k='a:'+i;return[n.kids.find(c=>c.key===k).v,o.kids.find(c=>c.key===k).v]})})()`); check('each card then and now', JSON.stringify(cards) === '[[10000,20000],[15000,10000],[15000,10000]]', JSON.stringify(cards));
  const row = (n) => js(`[...document.querySelectorAll('#main .crow')].find(x=>x.textContent.includes('${n}'))?.textContent??''`);
  check('one halved, the others up by half', (await row('Card one')).includes('Down 50%') && (await row('Card two')).includes('Up 50%') && (await row('Card three')).includes('Up 50%'), [await row('Card one'), await row('Card two')].join('|')); await t.full('gr-use', 1360); await t.full('gr-use-phone', 390); await p.resize(1360, 900);
  check('only those three in the total', await js(`(()=>{const keep=[...T];for(let i=T.length;i--;)if(A[T[i].ac]?.lim&&!/^c[123]$/.test(T[i].ac))T.splice(i,1);go('explore');const x=document.querySelector('.csay').textContent;T.splice(0,T.length,...keep);window.SAID=x;return x.includes('hasn’t changed')&&x.includes('its parts have')})()`), await js('SAID'));
  // debt: at one glance from the top, then down to one card
  await js(`go('explore')`); await s.tap('.pills [data-xk=debt]'); check('what changed comes before the list', await js(`document.querySelector('.crow').getBoundingClientRect().top<document.querySelector('.xrow').getBoundingClientRect().top`)); check('no doubled full stops', !(await s.has('#main', '..'))); check('the cards show from the top', await s.has('#main .crow .cin', 'Card one', '50%', 'Card two', '25%'), await text('#main .crows')); await t.full('gr-debt', 1360);
  check('old pieces add up', await js(`['save','debt','use','inc','sp'].every(k=>[1,3].every(c=>{EX.cmp=c;const o=thenOf(k);EX.cmp=1;if(!o)return true;const w=x=>!x.kids?.length||Math.abs(sum(x.kids,y=>y.v)-x.v)<2&&x.kids.every(w);return w(o)&&Math.abs(sum(pairs(TREE[k](),o),x=>x.d)-(TREE[k]().v-o.v))<3}))`));
  check('something removed since is still counted', await js(`thenOf('save').kids.some(x=>x.n==='No longer listed'&&x.v===5000)`));
  await js(`EX.path=['Credit cards','HDFC','a:c1'];go('explore')`); check('one card has its own trend', await s.has('#main .xbig', '10,000', '50%') && await js(`!!document.querySelector('#main .plot')`), await text('#main .xbig')); await s.tap('[data-xcard]'); check('and its purchases', await js(`EX.k==='use'&&EX.path[0]==='a:c1'`) && await s.has('#main', 'Groceries'));
  // savings: one account, and the longer comparison
  await js(`Object.assign(EX,{k:'save',path:['Cash and bank']});go('explore')`); await js(`[...document.querySelectorAll('.xrow')].find(x=>x.textContent.includes('alary account')).click()`); check('an account opens its own trend', await js(`EX.path[1]==='a:sal'&&!!document.querySelector('#main .plot')`) && await s.has('#main', 'Open Accounts')); await t.full('gr-account', 1360);
  const then1 = await text('#main .xbig'); await s.tap('[data-xcmp="3"]'); check('three months ago is another comparison', (await text('#main .xbig')) !== then1 && await s.has('#main', 'the end of September'), then1);
  await s.tap('[data-xcmp="1"]'); await js(`EX.path=[];go('explore')`); await t.full('gr-save', 1360); await t.full('gr-save-phone', 390); await p.resize(1360, 900);
  check('income compares the same days', await js(`(()=>{const o=thenOf('inc');return Math.abs(o.v-sum(T.filter(t=>t.ym==='2026-11'&&t.t==='in'&&t.d<=20),t=>t.base))<1})()`)); check('words for it', (await js(`thenSays('inc')+'|'+thenSays('save')`)) === '1–20 November|the end of November');
  check('wording of a change', (await js(`[chg(110,100,'save'),chg(110,100,'debt'),chg(0,100,'debt'),chg(5,0,'sp'),chg(7,7,'inc'),chg(3000,100,'inc')].map(x=>x.replace(/<[^>]+>/g,'')+(/good/.test(x)?'+':/bad/.test(x)?'-':'')).join()`)) === '▲Up 10%+,▲Up 10%-,▼Down 100%+,Was ₹0-,No change,▲Up 30 times+', await js(`chg(110,100,'save')`));
  await js(`go('home')`); check('Home shows the changes', (await js(`document.querySelectorAll('.xtile .chg').length`)) === 4 && await s.has('#main', 'Compared with the end of November, and 1–20 November')); await t.full('gr-home', 1360); await p.resize(1360, 900);
  for (const v of ['p1', 'p2', 'hh']) for (const k of ['save', 'debt', 'use', 'inc', 'sp']) for (const c of [1, 3]) { await js(`VIEW='${v}';Object.assign(EX,{k:'${k}',path:[],cmp:${c}});go('explore')`); await t.sound(`${v} ${k} ${c}`); } await js(`VIEW='all';EX.cmp=1`);
  check('everyone’s savings then add up to the household’s', await js(`(()=>{const all=thenOf('save').v-5000;let s=0;for(const v of['p1','p2','hh']){VIEW=v;s+=scoped(()=>thenOf('save').v)}VIEW='all';return Math.abs(all-s)<3})()`));
  await js(`Object.assign(EX,{k:'sp',per:'six',path:[]});go('explore')`); await t.sound('six months'); check('six months makes no comparison', !(await js(`!!document.querySelector('#main .crow')`))); await js(`EX.per='month'`);
  // it is saved with the month, and read back
  const was = await js(`JSON.stringify(SNAP['2026-11'].by)`); await js(`commit()`); await js(`unpack(Core.view(S.doc))`); check('the record is kept', (await js(`JSON.stringify(SNAP['2026-11'].by)`)) === was && (await js(`SNAP[NOWYM].by['a:c1']`)) === -10000);
  for (const w of [390, 1360]) for (const k of ['save', 'debt', 'use', 'inc', 'sp']) { await p.resize(w, 844); await js(`Object.assign(EX,{k:'${k}',path:[]});go('explore')`); check(`fits ${k} ${w}`, await js('document.documentElement.scrollWidth<=innerWidth')); }
  await p.finish('explore growth');
}

async function saving() {
  const google = fakeGoogle(), ID = '123-abc.apps.googleusercontent.com', now = '2027-01-02T12:00:00', extra = (q, r) => google.handler(q, r);
  const a = await open({ now, extra }), { js, check } = a, s = steps(a), t = tools(a);
  await s.create('Priya', 'Dev');
  for (const g of ['explore', 'forecast', 'goals', 'ideas', 'rewards']) { await js(`go('${g}')`); check('empty ledger asks for an account: ' + g, await s.has('#main', 'account') && !(await js(`/NaN|undefined/.test(document.querySelector('#main').innerHTML)`))); }
  await s.add('bank', { n: 'Savings account', bal: '200000' }); await t.look('one-account'); await s.add('card', { n: 'Regal card', bank: 'HDFC Bank', lim: '100000', bal: '12000', due: '5' });
  // something added with an old date must not make empty months look like real ones
  await js(`post('2025-03-10','Old fridge','Home','Furniture & appliances',30000,Object.keys(A)[0],'out');recalc()`); await s.entry('900 groceries regal card');
  check('no full month yet', await js('pastSpend().length===0&&noUsual()')); await t.look('new');
  await js(`go('forecast')`); check('asks what you usually spend', await s.has('#main', 'What do you usually spend')); await t.type('[data-fc=every]', '25,000'); await js(`go('ideas')`); check('then stops asking', !(await s.has('#main', 'Everyday spending is missing')) && await s.has('#main', 'no regular income'));
  await s.tap('#main [data-new=bill]'); check('offers to add a salary', (await js(`document.querySelector('#af [name=type]').value`)) === 'Income', (await s.text('#dlg')).slice(0, 300)); await js(`document.querySelector('#dlg').close()`);
  check('scale labels differ', await js(`new Set(ticks([197000,198500,200000,202000])).size===4&&ticks([0,50000,100000]).join()==='0,50K,1L'`), await js(`ticks([197000,198500,200000,202000]).join()+ticks([0,50000,100000])`));

  // making everything by hand, then reopening
  await js(`go('goals')`); await s.tap('[data-gnew]'); await s.send('#gf', { n: 'March vacation', target: '1,00,000', by: '2027-02', use: '2027-01' }); check('can’t use it before saving for it', await s.has('#ae', 'before')); await s.send('#gf', { use: '2027-03' });
  await s.tap('[data-gnew]'); await s.tap('[data-gk=reward]'); await s.send('#gf', { n: 'Two lakh', target: '2,00,000', by: '2027-03', use: '2027-04', what: 'Drone', price: '2,45,000' }); check('a reward must cost less', await s.has('#ae', 'cost less')); await s.send('#gf', { price: '45,000' });
  await s.tap('[data-gnew]'); await s.send('#gf', { n: 'Emergency money', target: '3,00,000', by: '2028-01', use: '' }); check('a goal can just be kept', await js(`GOALS[2].use===''`));
  await js(`document.querySelector('[data-gput]').click()`); await s.send('#gp', { a: '20,000' });
  await s.tap('[data-hcap]'); await s.send('#hc', { a: '15,000' }); await s.tap('[data-haim]'); await s.send('#hm', { a: '30,000' });
  await js(`go('ideas')`); await s.tap('[data-inew]'); await s.send('#idf', { n: 'Camera lens', a: '28,000' });
  await js(`go('rewards')`); await s.tap('[data-rules=""]'); await t.paste(answer(['HDFC Bank Regal card'])); await s.tap('[data-rmsave]'); await s.tap('[data-as=travel]'); await s.saved();
  const state = `JSON.stringify([GOALS.map(({sq,...g})=>Object.entries(g).filter(x=>x[1]!=='').sort()),IDEAS.map(x=>[x.n,x.a,x.d]),HAB,FC.every,Object.values(CR).map(r=>[r.name,r.use,r.fee,r.rewards,r.pv,r.none,r.at])])`, was = await js(state);
  const plain = await s.stored(); check('nothing readable is stored', !/vacation|Drone|Camera|Regal/.test(plain)); await a.load(); await s.unlock(); check('all of it is saved', (await js(state)) === was && was.includes('Drone') && was.includes('travel'), `${was}\n${await js(state)}`);
  // correcting the card's bank
  await js(`go('accounts')`); await js(`document.querySelector('[data-ren="a:'+Object.keys(A)[1]+'"]').click()`); if (await js(`!!document.querySelector('#nf [name=bank]')`)) { await s.send('#nf', { bank: 'Axis Bank' }); check('a card’s bank can be changed', await js(`Object.values(A)[1].bank==='Axis Bank'`)); } else check('a card’s bank can be changed', false, await s.text('#dlg'));
  await s.saved();

  // two devices, both setting money aside while apart
  const b = await open({ now, server: a.server, size: [390, 844] }), B = steps(b), near = (p) => p.js(google.use(p.origin)), sync = async (p) => { await p.until('!syncing', 'the last sync'); await p.js('syncNow(true)'); await p.until('!syncing', 'sync'); };
  await near(a); await js(`go('drive')`); await s.send('#cidf', { c: ID }); await sync(a); await b.load('/#client=' + ID); await near(b); await B.tap('[data-gsign]'); await b.until(`document.querySelector('#gjoin')`); await B.send('#gjoin', { p: 'green tea at noon' }); await b.until(`document.querySelector('[data-gwho]')`); await B.tap('[data-gwho]'); await b.until('!document.body.dataset.locked&&!syncing');
  check('goals reach the other device', (await b.js(state)) === (await js(state)));
  const put = async (p, n) => { const S = steps(p); await p.js(`go('goals');document.querySelector('[data-gput]').click()`); await S.send('#gp', { a: n }); await S.saved(); };
  await put(a, '5,000'); await put(b, '7,000'); await sync(a); await sync(b); await sync(a); check('both amounts count', (await js('GOALS[0].set')) === 32000 && (await b.js('GOALS[0].set')) === 32000, `${await js('GOALS[0].set')} ${await b.js('GOALS[0].set')}`); check('screens agree', (await b.js(state)) === (await js(state)));
  await js(`go('goals')`); await js(`document.querySelectorAll('[data-gedit]')[2].click()`); await s.tap('[data-gdel]'); check('removing asks first', (await js('GOALS.length')) === 3); await s.tap('[data-gdel]'); await s.saved(); await sync(a); await sync(b); check('removed on both', (await b.js('GOALS.length')) === 2);
  // next month: a full January gives a real average, and savings can be compared
  await a.setNow('2027-02-03T10:00:00'); await a.load(); await s.unlock(); check('a month that began on the 2nd counts as full', await js(`pastSpend().length===1&&pastSpend()[0]===900`), await js('JSON.stringify(pastSpend())')); await js(`go('explore')`); check('savings over time begins', await js(`!!SNAP['2027-01'].by&&!!document.querySelector('#main .plot')`), await js('JSON.stringify(SNAP)')); await t.look('feb');
  check('no new services were contacted', [...a.requests].every((o) => o === a.origin || /googleapis\.com|google\.com|^https:\/\/api\.frankfurter\.dev$/.test(o)), [...a.requests].join());
  a.errors.push(...b.errors); await b.close(); await a.finish('explore saving');
}
await ({ saving, growth }[process.argv[2]] ?? numbers)();
