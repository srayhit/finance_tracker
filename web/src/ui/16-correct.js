/* ---------- correcting entries. Each kind of entry also puts right whatever it changed. ---------- */
let FIXING=null;const LOG=[];
const c2r=n=>Math.round(n*100)/100,put=(ac,v)=>{if(ac)A[ac].b=c2r(A[ac].b+v)},drop=f=>{for(let i=T.length;i--;)if(f(T[i]))T.splice(i,1)};
const eff=r=>r.t==='out'?-r.a:Math.abs(r.a),latest=r=>T.filter(x=>x.key===r.key).at(-1)?.rid===r.rid;
const sameCur=(c,s,cards)=>opts(Object.entries(A).filter(([,a])=>a.c===c&&(cards||!a.lim)).map(([i,a])=>[i,a.n]),s),acField=(l,o)=>`<label class="field">${l}<select name="ac">${o}</select></label>`,dec=(v,l='Date')=>dfield(l,'d',v,`max="${TODAYISO}" required`);
const prevOn=r=>{const p=REPS[r.rep];if(p.w)return addDays(r.next,-7*p.w);if(!p.m)return r.next;const[y,m]=addM(r.next.slice(0,8)+'01',-p.m).split('-').map(Number);return `${y}-${two(m)}-${two(Math.min(r.day,new Date(Date.UTC(y,m,0)).getUTCDate()))}`};
function fixPlain(r){
 const c=A[r.ac].c,inc=r.t==='in',cat=r.g+' › '+r.c,known=r.g!=='Needs category',lab=inc?'Received in':r.t==='refund'?'Refunded to':'Paid from',used=r.of?r.of.a-(r.of.back||0)+Math.abs(r.a):Infinity;
 return{n:r.n,v:money(Math.abs(r.a),c),f:`${mfield('Amount','a',Math.abs(r.a),c,'required')}${dec(isoOf(r))}${acField(lab,sameCur(c,r.ac,!inc))}<label class="field">Category<select name="cat">${catOpts(cat,inc)}</select></label><label class="field">Description<input name="n" value="${esc(r.n)}" maxlength="80" autocomplete="off" required></label>${forWho(r.w,inc)}<label class="field">Trip or tag<input name="tag" value="${esc(r.tag||'')}" maxlength="40" autocomplete="off"></label>`,
  save(v){const a=N(v.a),n=Core.redact(v.n.trim());if(!(a>0))return'Enter an amount above zero.';if(!n)return'Add a description.';if(a>used+.004)return`Only ${money(used,c)} of that purchase can be refunded.`;if(r.back&&a<r.back)return`${money(r.back,c)} of this was already refunded.`;if(!v.cat&&known)return'Choose a category.';
   if(r.of)r.of.back=c2r(r.of.back-Math.abs(r.a)+a);put(r.ac,-eff(r));const[g,k]=v.cat?v.cat.split(' › '):[r.g,r.c];
   if(v.cat&&v.cat!==cat&&!inc){const b=book(),id=b.categories.find(x=>b.label(x.id)===v.cat)?.id;if(id)learned=[...learned,...Core.learn(n,id,b,String(Date.now()))]}
   Object.assign(r,{n,g,c:k,w:v.w||r.w,ac:v.ac,...onDay(v.d),a:r.t==='refund'?-a:a,tag:Core.redact(v.tag.trim())||undefined});r.base=conv(r.a,A[r.ac].c);put(r.ac,eff(r));delete UNDO[r.rid];return{v:money(a,A[r.ac].c)}},
  remove(){if(r.back)return'This purchase has a refund. Remove the refund first.';if(r.of)r.of.back=c2r(r.of.back-Math.abs(r.a));
   if(canUndo(r)){const u=UNDO[r.rid];u.delta.forEach(([i,d])=>put(i,-d));u.back();delete UNDO[r.rid]}
   else{put(r.ac,-eff(r));const x=r.key&&[...REG,...INS].find(x=>/^[ri]:/.test(r.key)&&x.id===r.key.slice(2));if(x&&latest(r))x.next=prevOn(x);delete UNDO[r.rid]}
   drop(y=>y===r)},rm:/^[ri]:/.test(r.key||'')?'It will show as due again in Schedule.':''}}
function fixMove(m){
 const x=A[m.from],y=A[m.to],cross=x.c!==y.c,back=()=>{put(m.from,m.sent+m.fee+m.tcs);const i=PEND.findIndex(p=>p.m===m);if(i>=0)PEND.splice(i,1);else put(m.to,-m.got);drop(r=>r.grp===m);const j=MOV.indexOf(m);if(j>=0)MOV.splice(j,1);return i>=0};
 return{n:`${x.n} to ${y.n}`,v:money(m.sent,x.c),f:`${mfield(cross?'You sent':'Amount','a',m.sent,x.c,'required')}${cross?mfield('They received','g',m.got,y.c,'required'):''}${mfield('Fee','fee',m.fee||'',x.c)}${cross?mfield('Tax collected (TCS)','tcs',m.tcs||'',x.c):''}${dec(m.d)}${forWhat(m.from,m.to,jpVal(m.jp))}`,note:'Wrong account? Remove this and add it again.',
  save(v){const s=N(v.a),g=cross?N(v.g):s;if(!(s>0&&g>0))return'Enter the amounts.';const way=back();doMove({...m,sent:s,got:g,fee:N(v.fee),tcs:N(v.tcs),d:v.d,way,jp:jpOf(m.from,m.to,v.jp)});return{v:money(s,x.c)}},remove(){back()}}}
function fixCard(r){
 const x=A[r.key.slice(2)],c=x.c;return{n:'Payment to '+x.n,v:money(r.a,c),f:mfield('Amount','a',r.a,c,'required')+dec(isoOf(r))+acField('Paid from',sameCur(A[r.ac].c,r.ac))+forWhat(r.ac,r.key.slice(2),jpVal(r.jp)),
  save(v){const a=N(v.a);if(!(a>0))return'Enter an amount above zero.';put(r.ac,r.a);x.b=c2r(x.b-r.a+a);put(v.ac,-a);Object.assign(r,{a,jp:jpOf(v.ac,r.key.slice(2),v.jp),ac:v.ac,...onDay(v.d),base:conv(a,A[v.ac].c)});delete UNDO[r.rid];return{v:money(a,c)}},
  remove(){if(canUndo(r)){const u=UNDO[r.rid];u.delta.forEach(([i,d])=>put(i,-d));u.back()}else{put(r.ac,r.a);x.b=c2r(x.b-r.a);if(r.moved)x.next=prevOn({...x,rep:'Monthly'})}delete UNDO[r.rid];drop(y=>y===r)}}}
function fixEmi(r){
 const l=LOANS.find(l=>'l:'+l.id===r.key),rows=T.filter(y=>y.rid===r.rid),it=sum(rows.filter(y=>y.t==='out'),y=>y.a),pr=sum(rows.filter(y=>y.t==='move'),y=>y.a),tot=c2r(it+pr);
 if(!latest(r))return{n:l.n+' EMI',v:inr(tot),locked:'A later EMI was worked out from this one. Correct or remove the later one first.'};
 const back=()=>{put(r.ac,tot);l.left=c2r(l.left+pr);l.intPaid=Math.max(0,l.intPaid-it);l.paid=Math.max(0,l.paid-1);l.adv=(l.adv||0)-1;const R=sched(l.left,l.r,l.E)?.rows||[];l.emis=R.length;l.intLeft=sum(R,y=>y[0]);delete UNDO[r.rid];drop(y=>y.rid===r.rid)};
 return{n:l.n+' EMI',v:inr(tot),f:mfield('Amount paid','a',tot,'INR','required')+dec(isoOf(r))+acField('Paid from',sameCur('INR',r.ac)),note:'Interest and principal are worked out again.',
  save(v){const a=N(v.a),i=(l.left+pr)*l.r/1200;if(a<=i)return'The payment must be more than the interest, '+inr(i,2)+'.';back();record(r.key,{a,d:v.d,ac:v.ac});return{v:inr(a)}},remove(){back()},rm:'The EMI will show as due again in Schedule.'}}
const okUnits=l=>{let u=0;return[...l].sort(byWhen).every(t=>(u+=t.k==='buy'?t.q:-t.q)>=-1e-9)},tradeCash=t=>t.cash??(t.k==='buy'?t.q*t.p+t.fee:-(t.q*t.p-t.fee));
function fixTrade(h,t){
 const c=h.c,nm=(t.k==='buy'?'Bought ':'Sold ')+(h.sym||h.n);
 if(isProp(h)&&t.k==='buy'){const l=h.newLoan&&LOANS.find(l=>l.id===h.loan);return{n:nm,v:m2(t.p+t.fee,c),f:'',note:'To change the price or fees, remove it and add it again.',rmText:'Remove property',rm:l?'Its loan is removed too.':'',remove(){if(h.tr.length>1)return'It has been sold. Remove the sale first.';if(l&&T.some(r=>r.key==='l:'+l.id))return'Its loan already has payments. Remove those first.';keep(()=>{if(t.ac)put(t.ac,t.cash??t.p+t.fee);H.splice(H.indexOf(h),1);if(l)LOANS.splice(LOANS.indexOf(l),1);drop(r=>r.src===t)})}}}
 return{n:nm,v:m2(Math.abs(tradeCash(t)),c),f:`${isProp(h)?'':`<label class="field">${h.u==='g'?'Grams':'Units'}<input name="q" ${MONEY} value="${grp(t.q,c)}" required></label>`}${mfield(isProp(h)?'Price':'Price each','p',t.p,c,'required')}${mfield('Fees','fee',t.fee||'',c)}${dfield('Date','d',t.d)}${t.ac?acField(t.k==='buy'?'Paid from':'Received in',sameCur(c,t.ac)):''}`,
  save(v){const q=isProp(h)?1:N(v.q),p=N(v.p),fee=N(v.fee);if(!(q>0&&p>0))return'Enter the units and price.';if(whole(h)&&q%1)return'Indian stocks and ETFs trade in whole units.';if(!v.d||v.d>TODAYISO)return'The date cannot be in the future.';if(t.k==='sell'&&fee>q*p)return'The fees are more than the sale.';
   const n={...t,q,p,fee,d:v.d,ac:t.ac&&v.ac};if(!okUnits(h.tr.map(x=>x===t?n:x)))return'That would mean selling more than you held. Check the units and date.';
   keep(()=>{if(t.ac)put(t.ac,tradeCash(t));Object.assign(t,n);h.tr.sort(byWhen);drop(r=>r.src===t);if(t.ac){put(t.ac,-tradeCash(t));post(t.d,`${t.k==='buy'?'Bought':'Sold'} ${units(q,h)} ${h.sym||h.n}`,'Investment',t.k==='buy'?'Buy':'Sell',Math.abs(tradeCash(t)),t.ac,'move',{src:t,own:h})}});return{v:m2(Math.abs(tradeCash(t)),c)}},
  remove(){if(!okUnits(h.tr.filter(x=>x!==t)))return'You sold some of these units later. Remove that sale first.';keep(()=>{if(t.ac)put(t.ac,tradeCash(t));h.tr.splice(h.tr.indexOf(t),1);if(!h.tr.length)H.splice(H.indexOf(h),1);drop(r=>r.src===t)})}}}
function fixDep(x,t){
 const first=x.tr[0]===t,W={in:first?'Started ':'Paid into ',int:'Interest: ',close:'Closed '}[t.k],s=t.k==='in'?-1:1,last=[...x.tr].filter(y=>y.k===t.k).sort((a,b)=>a.d.localeCompare(b.d)).at(-1)===t,money3=t.k!=='in';
 const shut=x.closed&&t.k!=='close'?'This one is closed. Remove the closing entry first to change anything earlier.':'';
 return{n:W+x.n,v:inr(t.paid??t.a),locked:shut,f:`${t.paid!=null?mfield('You put in','paid',t.paid,'INR','required')+mfield('Balance then','a',t.a,'INR','required'):mfield(money3?'Amount received':'Amount','a',t.a,'INR','required')}${money3?mfield('Tax deducted','tax',t.tax||'')+mfield('Fees or penalty','fee',t.fee||''):''}${first?'':dfield('Date','d',t.d,`min="${x.start}" max="${TODAYISO}" required`)}${t.ac?acField(t.k==='in'?'Paid from':'Into',sameCur('INR',t.ac)):''}`,
  save(v){const a=N(v.a);if(!(a>0))return'Enter the amount.';if(v.d&&(v.d>TODAYISO||v.d<x.start))return'Check the date.';keep(()=>{if(t.ac)put(t.ac,-s*t.a);t.a=a;if(t.paid!=null)t.paid=N(v.paid);if(money3){t.tax=N(v.tax);t.fee=N(v.fee)}if(v.d)t.d=v.d;drop(r=>r.src===t);if(t.ac){t.ac=v.ac;put(t.ac,s*a);post(t.d,W+x.n,...(t.k==='int'?['Income','Interest']:['Investment','Fixed']),a,t.ac,t.k==='int'?'in':'move',{src:t,own:x,w:own(x)})}});return{v:inr(a)}},
  rmText:first?'Remove it all':0,rm:first?'This removes the whole investment.':'',
  remove(){if(first&&x.tr.length>1)return'It has later entries. Remove those first.';keep(()=>{if(t.ac)put(t.ac,-s*t.a);x.tr.splice(x.tr.indexOf(t),1);if(t.k==='close')delete x.closed;if(last&&t.k==='int'&&x.npay)x.npay=addM(x.npay,-x.pe);if(last&&t.k==='in'&&!first&&x.next)x.next=addM(x.next,-x.every);if(!x.tr.length)DEP.splice(DEP.indexOf(x),1);drop(r=>r.src===t)})}}}
function fixCar(o,row){const l=o.newLoan&&LOANS.find(l=>l.id===o.loan);return{n:o.n,v:inr(o.paid),f:'',note:'To change the price or fees, remove it and add it again.',rmText:'Remove vehicle',rm:l?'Its loan is removed too.':'',remove(){if(!THINGS.includes(o))return'It was sold. Remove the sale first.';if(l&&T.some(r=>r.key==='l:'+l.id))return'Its loan already has payments. Remove those first.';if(row)put(row.ac,o.cash??o.paid);THINGS.splice(THINGS.indexOf(o),1);if(l)LOANS.splice(LOANS.indexOf(l),1);if(row)drop(r=>r===row)}}}
function describe(r){
 if(r.grp)return fixMove(r.grp);if(r.car)return fixCar(r.car,r);if(r.src)return r.own.tr.includes(r.src)?(r.own.rates?fixDep(r.own,r.src):fixTrade(r.own,r.src)):null;
 if(r.key?.startsWith('a:'))return fixCard(r);if(r.key?.startsWith('l:'))return fixEmi(r);
 const only=(note,remove)=>({n:r.n,v:money(r.a,A[r.ac].c),f:'',note,remove});
 if(r.sold)return only('To change it, remove the sale and record it again.',()=>keep(()=>{put(r.ac,-r.a);THINGS.push(r.sold);drop(y=>y===r)}));
 if(r.adj)return only('This is a balance correction. To change it, remove it and update the balance again.',()=>keep(()=>{put(r.ac,-r.adj);drop(y=>y===r)}));
 if(r.loan)return only('This is the money from a loan. Removing it removes the loan too.',()=>{const l=LOANS.find(l=>l.id===r.loan);if(l&&T.some(y=>y.key==='l:'+l.id))return'The loan already has payments. Remove those first.';put(r.ac,-r.a);if(l)LOANS.splice(LOANS.indexOf(l),1);drop(y=>y===r)});
 return fixPlain(r)}
function openEntry(D){
 FIXING=D;if(!D)return;const ed=D.f&&!D.locked;
 dialog(ed?'Correct entry':esc(D.n),ed?esc(D.n)+', '+D.v:D.v,'fe',`${ed?`<div class="form">${D.f}</div>`:''}${D.locked||D.note?`<p class="fx" style="font-size:14px">${D.locked||D.note}</p>`:''}<p id="rmn" class="sub" style="margin-top:12px" hidden></p>`,'Save');
 const bar=$('#fe > div:last-child');if(!ed)bar.querySelector('.pri').remove();if(!D.locked)bar.insertAdjacentHTML('afterbegin',`<button type="button" class="btn" style="margin-right:auto" data-rmv>${D.rmText||'Remove'}</button>`)}
const done=(w,D,after)=>{LOG.unshift({id:uid('o'),at:TODAYISO,w,n:D.n,s:after?D.v+' → '+after:D.v});recalc();$('#dlg').close();go(page);toast(w==='Removed'?'Removed. Your balances are updated':'Corrected. Your balances are updated')};
function saveFixed(f){const v=Object.fromEntries(new FormData(f));if('d'in v&&(!v.d||v.d>TODAYISO))return oops('The date cannot be in the future.');const r=FIXING.save(v);if(typeof r==='string')return oops(r);sortT();done('Corrected',FIXING,r.v)}
const txE=x=>tx(x).replace('<div class="row">',`<button class="row txb" data-entry="${FULLT().indexOf(x.real||x)}" title="Correct or remove">`).replace(/<\/div>$/,'</button>');
const logCard=()=>LOG.length?'<div style="margin-top:16px">'+card('','Corrections',LOG.slice(0,10).map(l=>`<div class="row"><span class="chip ${l.w==='Removed'?'warn':'ok'}">${l.w}</span><span class="g"><b>${esc(l.n)}</b><span class="sub block">${esc(l.s)}${l.at?' · '+short(l.at):''}</span></span></div>`).join('')+'<p class="sub" style="margin-top:10px">Kept so nothing changes without a trace.</p>')+'</div>':'';
const fixBtn=(k,id,i)=>`<td><button class="pen" data-fixrow="${k},${id},${i}" aria-label="Correct this entry" title="Correct or remove">${ic('pen')}</button></td>`;

/* --- closing accounts, removing loans and vehicles, selling a vehicle --- */
function live(id){return Object.keys(A).includes(id)?id:usual(id!=='reg'&&!A[id]?.lim)||Object.keys(A)[0]}
/* The everyday account or card: rupees first, and not a brokerage. */
function usual(bank,f=()=>1){const s=i=>(A[i].c!=='INR')*2+(A[i].k==='Brokerage')*4;return Object.keys(A).filter(i=>!A[i].lim===bank&&f(A[i])).sort((a,b)=>s(a)-s(b))[0]}
const CLOSED=[];
function openSell(id){const t=THINGS.find(x=>x.id===id);dialog('Sell '+esc(t.n),'Enter what you received. Any loan on it stays until you pay it off.','sf',`<div class="form">${mfield('Amount received','a',t.value,'INR','required')}${dfield('Date','d')}${acField('Into',sameCur('INR',live('sal')))}</div>`,'Save sale',`data-id="${id}"`)}
function saveSell(f){const t=THINGS.find(x=>x.id===f.dataset.id),a=N(f.a.value);if(!(a>0))return oops('Enter the amount.');if(f.d.value>TODAYISO||f.d.value<t.d)return oops('Check the date.');keep(()=>{put(f.ac.value,a);THINGS.splice(THINGS.indexOf(t),1);post(f.d.value,'Sold '+t.n,'Transfer','Vehicle sold',a,f.ac.value,'move',{sold:t})});$('#dlg').close();go(page);toast(t.n+' sold')}
function renExtra(k,id){
 const bar=$('#nf > div:last-child'),b=t=>bar.insertAdjacentHTML('afterbegin',`<button type="button" class="btn" style="margin-right:auto" data-drop="${k}:${id}">${t}</button>`),a=A[id];
 if(k==='a'){b('Close account');if(a.lim)$('#nf .field').insertAdjacentHTML('afterend',`<div class="form" style="margin-top:12px">${mfield('Credit limit','lim',a.lim,a.c,'required')}<label class="field">Payment due day (1–31)<input name="day" type="number" min="1" max="31" value="${a.day}" required></label>${inp('Bank (optional)','bank',`value="${esc(a.bank||'')}" maxlength="40"`)}</div>`)}
 if(k==='l')b('Remove loan');if(k==='t')b('Remove');if(k==='i')b('Stop it')}
function dropItem(s){
 const[k,id]=[s[0],s.slice(2)];if(k==='a')return openClose(id);
 if(k==='i'){const i=INS.findIndex(x=>x.id===id),n=INS[i].n;INS.splice(i,1);recalc();$('#dlg').close();go(page);return toast(n+' stopped. Past entries stay')}
 if(k==='l'){const l=LOANS.find(x=>x.id===id);if(T.some(r=>r.key==='l:'+id))return oops('It has payments in your ledger, so it can’t be removed as a mistake. Correct those first.');const r=T.find(r=>r.loan===id);if(r)put(r.ac,-r.a);drop(r=>r.loan===id);LOANS.splice(LOANS.indexOf(l),1);LOG.unshift({id:uid('o'),at:TODAYISO,w:'Removed',n:l.n,s:inr(l.left)});recalc();$('#dlg').close();at=null;go(page);return toast(l.n+' removed')}
 const o=THINGS.find(x=>x.id===id),D=fixCar(o,T.find(r=>r.car===o)),e=D.remove();if(e)return oops(e);done('Removed',D)}

/* --- budgets have their own page --- */
V.budgets=()=>{
 const a=BUD.find(b=>b.k==='all'&&(FULL||!b.w)),s=a&&budSpent(a),due=a&&budDue(a),left=a&&a.lim-s,bad=BUD.filter(b=>budLvl(b)).length;
 return head('Budgets','Monthly limits. They warn you, and never block an entry.','<button class="btn pri" data-new="budget">Add budget</button>')+`<div class="grid">${a?card('hero','',`<p class="sub">${left<0?'Over budget by':'Left to spend in '+monthName(NOWYM)}</p><p class="big">${inr(Math.round(Math.abs(left)))}</p><span class="facts wide">${fact('Spent so far',inr(s),'of '+inr(a.lim))}${fact('Still due this month',inr(Math.round(due)),'from Schedule')}${fact('Safe to spend a day',inr(Math.max(0,Math.floor((left-due)/bleft()))),`for ${bleft()} day${bleft()===1?'':'s'}`)}${fact('Need attention',bad,bad===1?'budget':'budgets')}</span>`):''}${budCard()}</div>`};

/* --- Analyse: longer periods --- */
let PER='Month';const perBtns=()=>`<div class="pills" role="group" aria-label="Period">${['Month','Quarter','Year'].map(p=>`<button class="pill" data-per="${p}" aria-pressed="${PER===p}">${p}</button>`).join('')}</div>`;
V.analyse=(month=>()=>{
 if(PER==='Month')return month();const k=Math.max(1,lastMonths(PER==='Quarter'?3:12).filter(m=>m>=(T[0]?.ym||NOWYM)).length),yms=lastMonths(k),ms=yms.map(m=>MON[m.slice(5)-1]),i=hist('i',k),o=hist('o',k),I=sum(i,x=>x),O=sum(o,x=>x),best=i.map((x,j)=>x-o[j]),bi=best.indexOf(Math.max(...best));
 return head('Analyse',`${yms[0].slice(0,4)===NOWYM.slice(0,4)?monthName(yms[0]):monthFull(yms[0])} to ${monthFull(NOWYM)}`,perBtns())+`<div class="grid">${card('hero','',`<p class="sub">You kept</p><p class="big">${inr(Math.round(I-O))}</p><span class="facts wide">${fact('Money in',inr(Math.round(I)))}${fact('Money out',inr(Math.round(O)))}${fact('Savings rate',I>0?pct(1-O/I):'–')}${fact('Best month',ms[bi],'kept '+inr(Math.round(best[bi])))}</span>`)}${card('s7','Cash flow, last 6 months',cashflow())}${card('s5','Month by month',table(['Month','In','Out','Kept'],ms.map((m,j)=>[m+(j===k-1?' so far':''),inr(Math.round(i[j])),inr(Math.round(o[j])),inr(Math.round(best[j]))]))+`<p class="sub" style="margin-top:10px">Average spending: ${inr(Math.round(O/Math.max(1,yms.filter(m=>m>=(T[0]?.ym||NOWYM)).length)))} a month.</p>`)}</div>`})(V.analyse);

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.entry)openEntry(lockShut(T[d.entry],describe(T[d.entry])));
 else if(d.fixrow){const[k,id,i]=d.fixrow.split(','),x=(k==='h'?H:DEP).find(y=>y.id===id);openEntry(lockShut(x.tr[i],k==='h'?fixTrade(x,x.tr[i]):fixDep(x,x.tr[i])))}
 else if('rmv'in d){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Tap again to remove';$('#rmn').textContent=['This puts your balances back as if it never happened.',FIXING.rm].filter(Boolean).join(' ');$('#rmn').hidden=false;return}const r=FIXING.remove();if(typeof r==='string')return oops(r);done('Removed',FIXING)}
 else if(d.drop)dropItem(d.drop);
 else if(d.reopen){const a=A[d.reopen];if(nameTaken(a.nm,a,own(a)))return toast(`There is already another ${a.n}. Rename that one first`);Object.defineProperty(A,d.reopen,{value:a,enumerable:true,configurable:true,writable:true});CLOSED.splice(CLOSED.indexOf(d.reopen),1);recalc();go(page);toast(a.n+' is open again')}
 else if(d.sellcar)openSell(d.sellcar);
 else if(d.per){PER=d.per;go('analyse')}});
document.addEventListener('submit',e=>{if(e.target.id==='fe')saveFixed(e.target);if(e.target.id==='sf')saveSell(e.target)});
