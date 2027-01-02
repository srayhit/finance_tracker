/* ---------- moving money, fixed investments and the yearly summary ---------- */
let tab='market',xid=null,FX=null,MV=null,MYTAX=20;
const EVERY=[[1,'Month'],[3,'3 months'],[6,'6 months'],[12,'Year']],every=m=>({1:'month',3:'3 months',6:'6 months',12:'year'})[m];
const opts=(l,s)=>l.map(([v,t])=>`<option value="${v}" ${String(v)===String(s)?'selected':''}>${esc(t)}</option>`).join('');
const acOpts=(s,f=()=>1)=>opts(Object.entries(A).filter(([i,a])=>!a.lim&&f(a,i)).map(([i,a])=>[i,`${a.n}, ${m2(a.b,a.c)}`]),s);
const daysTill=d=>Math.round((new Date(d+'T00:00Z')-new Date(TODAYISO+'T00:00Z'))/864e5);
const sline=(k,v)=>`<div class="sum"><span>${k}</span><b>${v}</b></div>`;
const signed=n=>(n<0?'−':'+')+inr(Math.abs(Math.round(n)));
const keep=f=>{f();recalc()};
const dialog=(t,sub,id,body,save='Save',attr='')=>{$('#dlg').innerHTML=`<h1>${t}</h1><p class="sub" style="margin:4px 0 16px">${sub}</p><form id="${id}" ${attr}>${body}<p class="err" id="ae" role="alert" hidden></p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">${save}</button></div></form>`;if(!$('#dlg').open)$('#dlg').showModal()};
const oops=t=>{$('#ae').textContent=t;$('#ae').hidden=false};
const mfield=(l,n,v='',c='INR',x='')=>`<label class="field">${l} (${c==='USD'?'$':'₹'})<input name="${n}" ${MONEY} data-cur="${c}" value="${v===''?'':grp(v,c)}" ${x}></label>`;
const dfield=(l,n,v=TODAYISO,x=`max="${TODAYISO}"`)=>`<label class="field">${l}<input name="${n}" type="date" value="${v}" ${x}></label>`;

/* --- moving money between accounts --- */
function doMove(m){
 const f=A[m.from],t=A[m.to];f.b-=m.sent+m.fee+m.tcs;if(m.way)PEND.push({...m,m,id:uid('w')});else t.b+=m.got;
 MOV.push(m);
 post(m.d,m.label||'To '+t.n,'Transfer','Between accounts',m.sent,m.from,'move',{grp:m});post(m.d,'Transfer fee','Money','Bank & card fees',m.fee,m.from,'out',{grp:m});post(m.d,'Tax collected on transfer','Money','Taxes',m.tcs,m.from,'out',{grp:m})}
function openMove(to){if(!Object.keys(A).some(i=>i!==to&&!A[i].lim))return toast('Add the account the money comes from first');MV={jp:'',to,from:to===live('sal')?Object.keys(A).find(i=>i!==to&&!A[i].lim):live('sal'),sent:'',got:'',fee:'',tcs:'',way:'',d:TODAYISO};drawMove()}
const cross=()=>A[MV.from].c!==A[MV.to].c;
function moveLine(){
 const f=A[MV.from],t=A[MV.to],s=N(MV.sent),g=cross()?N(MV.got):s,o=cross()?N(MV.fee)+N(MV.tcs):0;if(!s)return 'Enter the amount to see both balances.';
 return `<b>${esc(f.n)}</b> ${m2(f.b,f.c)} → ${m2(f.b-s-o,f.c)}<br><b>${esc(t.n)}</b> ${m2(t.b,t.c)} → ${MV.way?m2(t.b,t.c)+', with '+m2(g,t.c)+' on the way':m2(t.b+g,t.c)}${cross()&&g&&f.c==='INR'?`<br><b>ƒ</b> ₹${((s+N(MV.fee))/g).toFixed(2)} per dollar with the fee`:''}`}
function drawMove(){
 const f=A[MV.from],t=A[MV.to],x=cross();
 dialog('Move money',moveSays(MV.from,MV.to,MV.jp),'mf',`<div class="form"><label class="field">From<select name="from">${acOpts(MV.from,(a,i)=>i!==MV.to)}</select></label><label class="field">To<select name="to">${acOpts(MV.to,(a,i)=>i!==MV.from)}</select></label>${mfield(x?'You sent':'Amount','sent',MV.sent,f.c)}${x?mfield('They received','got',MV.got,t.c)+mfield('Bank fee','fee',MV.fee,f.c)+mfield('Tax collected (TCS)','tcs',MV.tcs,f.c)+`<label class="field">Has it arrived?<select name="way">${opts([['','Yes'],['1','Still on the way']],MV.way)}</select></label>`:''}${dfield('Date','d',MV.d)}${forWhat(MV.from,MV.to,MV.jp)}</div><p class="fx mono" id="ml">${moveLine()}</p>${x?'<p class="sub" style="margin-top:8px">TCS is tax paid early, so it goes into your yearly tax summary.</p>':''}`,'Save transfer')}
function saveMove(){
 const x=cross(),s=N(MV.sent),g=x?N(MV.got):s;if(!(s>0))return oops('Enter the amount.');if(!(g>0))return oops('Enter the amount they received.');if(!MV.d||MV.d>TODAYISO)return oops('The date cannot be in the future.');
 doMove({from:MV.from,to:MV.to,sent:s,got:g,fee:x?N(MV.fee):0,tcs:x?N(MV.tcs):0,d:MV.d,way:x&&!!MV.way,jp:jpOf(MV.from,MV.to,MV.jp)});recalc();$('#dlg').close();go(page);toast(x&&MV.way?'Saved. Tap Arrived when it lands':'Transfer saved')}
/* the same thing, inside a purchase */
function tradeMove(a,need){
 if(!TR.top||TR.own||TR.mode==='sell'||a?.k!=='Brokerage')return null;const from=isOpen(TR.mfrom)&&TR.mfrom!==TR.ac?TR.mfrom:Object.keys(A).find(i=>i!==TR.ac&&!A[i].lim&&i===mine('sal'))||Object.keys(A).find(i=>i!==TR.ac&&!A[i].lim)||TR.ac,x=A[from].c!==a.c;
 return{from,to:TR.ac,x,got:x?N(TR.mgot)||need:N(TR.mamt)||need,sent:x?N(TR.mamt):N(TR.mamt)||need,fee:x?N(TR.mfee):0,tcs:x?N(TR.mtcs):0}}
function moveBox(){
 const s=sums(),a=A[TR.ac],m=s.mv,need=grp((s.short||s.total).toFixed(2),a.c),f=(l,k,c,ph)=>`<label class="field">${l} (${c==='USD'?'$':'₹'})<input ${MONEY} data-cur="${c}" data-tr="${k}" value="${esc(TR[k]||'')}" placeholder="${ph}"></label>`;
 return `<label class="check"><input type="checkbox" data-tr="top" ${TR.top?'checked':''}> <span>I moved money into ${esc(a.n)} for this purchase</span></label>${m?`<div class="form inset"><label class="field">From<select data-tr="mfrom">${acOpts(m.from,(x,i)=>i!==TR.ac)}</select></label>${m.x?f('You sent','mamt',A[m.from].c,'90,000')+f('They received','mgot',a.c,need)+f('Bank fee','mfee',A[m.from].c,'0')+f('Tax collected (TCS)','mtcs',A[m.from].c,'0'):f('Amount moved','mamt',a.c,need)}</div>`:''}`}
/* correcting a balance */
function openBal(id){const a=A[id];dialog('Update balance',`LedgerLab shows ${m2(a.b,a.c)} in ${esc(a.n)}.`,'bf',`${mfield('What does it show now?','v','',a.c,'required')}<div id="bw"></div>`,'Save',`data-id="${id}"`)}
function balWhy(f){
 const a=A[f.dataset.id],d=Math.round((N(f.v.value)-a.b)*100)/100,was=f.why?.value;if(!f.v.value||!d){$('#bw').innerHTML=f.v.value?'<p class="sub" style="margin-top:12px">That matches. Nothing to change.</p>':'';return}
 const l=d>0?[['move','I moved money in'],['Dividends','Dividend'],['Interest','Interest'],['fix','I’m not sure']]:[['move','I moved money out'],['fee','Charges or fees'],['fix','I’m not sure']],w=l.some(x=>x[0]===was)?was:'move';
 $('#bw').innerHTML=`<p style="margin:14px 0"><b>${m2(Math.abs(d),a.c)} ${d>0?'more':'less'}</b> than expected. What was it?</p><div class="form"><label class="field">Reason<select name="why">${opts(l,w)}</select></label>${w==='move'?`<label class="field">${d>0?'From':'To'}<select name="other">${acOpts('sal',(x,i)=>i!==f.dataset.id&&x.c===a.c)}</select></label>`:''}</div>${w==='fix'?'<p class="sub" style="margin-top:10px">Saved as a correction. It won’t count as income or spending.</p>':''}`}
function saveBal(f){
 const id=f.dataset.id,a=A[id],d=Math.round((N(f.v.value)-a.b)*100)/100,w=f.why?.value,o=f.other?.value;if(!d)return $('#dlg').close();
 if(w==='move'&&!A[o])return oops('There is no other account in this currency. Use Add money instead.');
 if(w==='move')doMove({from:d>0?o:id,to:d>0?id:o,sent:Math.abs(d),got:Math.abs(d),fee:0,tcs:0,d:TODAYISO});
 else keep(()=>{a.b+=d;if(w==='fee')post(TODAYISO,a.n+' charges','Money','Bank & card fees',-d,id,'out');else if(w==='fix')post(TODAYISO,a.n+' correction','Transfer','Balance correction',Math.abs(d),id,'move',{adj:d});else post(TODAYISO,`${w} in ${a.n}`,'Income',w,d,id,'in')});
 recalc();$('#dlg').close();go(page);toast('Balance updated')}
const cashRow=([i,a])=>`<div class="row"><span class="ico">${ic('hold')}</span><span class="g"><b>${esc(a.n)}</b><span class="sub block">${m2(a.b,a.c)} ready to invest</span></span><button class="btn small" data-addmoney="${i}">Add money</button></div>`;
const wayCards=()=>PEND.map(p=>card('s4','',`<p class="sub">On the way to ${esc(A[p.to].n)}</p><p class="val">${m2(p.got,A[p.to].c)}</p><p class="sub">Sent ${day(p.d)}. Already in your net worth.</p><button class="btn small pri" style="margin-top:12px" data-arrived="${p.id}">Arrived</button>`)).join('');

/* --- fixed investments --- */
const openDeps=()=>DEP.filter(x=>!x.closed),taxOf=x=>x.taxr??taxRate(own(x));
const payout=x=>cost(x)*rateAt(x,x.npay||TODAYISO)/100*x.pe/12;
/* What happens next, soonest first. */
function events(x){const e=[];if(x.out==='pay')e.push({d:x.npay,t:'Interest coming in',a:payout(x),k:'int',b:'Record'});if(x.inn==='reg')e.push({d:x.next,t:'Your next payment',a:x.amt,k:'in',b:'Record'});if(x.end)e.push({d:x.end,t:'Ends, money comes back',a:x.out==='open'?0:proj(x),k:'close',b:'Close'});return e.filter(v=>v.d&&(!x.end||v.d<=x.end)).map(v=>({...v,x}))}
const upcoming=()=>openDeps().flatMap(events).sort((a,b)=>a.d.localeCompare(b.d));

const what=x=>({pay:`Pays interest every ${every(x.pe)}`,comp:'Interest added, paid at the end',simple:'Simple interest at the end',open:'Value typed by you'})[x.out];
const fixProfit=x=>{const c=x.tr.find(t=>t.k==='close');return sum(x.tr.filter(t=>t.k==='int'),t=>t.a)+(c?c.a:fixVal(x))-cost(x)};
/* Interest before any tax or fee was taken, so tax is never counted twice. */
const fixGross=x=>Math.max(0,fixProfit(x)+sum(x.tr,t=>(t.tax||0)+(t.fee||0)));
const fixRow=x=>{const c=x.tr.find(t=>t.k==='close');return `<button class="hrow" data-xid="${x.id}"><span class="nm"><b>${esc(x.n)}</b><span class="sub trunc">${esc(x.type)}${ownTag(x)}</span></span><span class="hx"><span class="sub">${c?'Closed on':'Rate'}</span>${c?day(c.d):x.out==='open'?'Not fixed':rateAt(x,TODAYISO)+'%'}</span><span class="hx"><span class="sub">You put in</span>${inr(cost(x))}</span><span><span class="sub hl">${c?'Received':'Value today'}</span><b>${inr(Math.round(c?c.a:fixVal(x)))}</b></span><span><span class="sub hl">${c?'Final profit':x.end?'Ends':'Next'}</span>${c?gain(fixProfit(x),'INR',cost(x)):x.end?day(x.end):day(x.next)}</span></button>`};
/* The Indian tax year runs from April to March. */
const taxYear=()=>+NOWYM.slice(0,4)-(NOWYM.slice(5)<'04'?1:0);
function yearRows(){
 const R={},add=(n,o)=>{const r=R[n]??={n,int:0,net:0,gain:0,tax:0,fee:0};for(const k in o)r[k]+=o[k]},y0=taxYear(),inY=d=>d>=y0+'-04-01'&&d<=y0+1+'-03-31';
 DEP.forEach(x=>x.tr.filter(t=>inY(t.d)).forEach(t=>{if(t.k==='int')add(x.n,{int:t.a+t.tax+t.fee,net:(t.a+t.tax+t.fee)*(1-taxOf(x)/100),tax:t.tax,fee:t.fee});if(t.k==='close'){const g=t.a+t.tax+t.fee-cost(x);add(x.n,{[x.out==='open'?'gain':'int']:g,net:x.out==='open'?0:g*(1-taxOf(x)/100),tax:t.tax,fee:t.fee})}}));
 H.filter(h=>!isProp(h)||h.tr.some(t=>t.k==='sell')).forEach(h=>{pos(h);h.tr.filter(t=>inY(t.d)).forEach(t=>{const o={fee:conv(t.fee,h.c)};if(t.k==='sell')o.gain=conv(t.g+t.fee,h.c);if(o.fee||o.gain)add(h.sym||h.n,o)})});
 MOV.filter(m=>inY(m.d)&&(m.fee||m.tcs)).forEach(m=>add('Transfers to '+A[m.to].n,{tax:conv(m.tcs,A[m.from].c),fee:conv(m.fee,A[m.from].c)}));
 return Object.values(R)}
function yearView(){
 const R=yearRows(),s=k=>sum(R,r=>r[k]),z=n=>n?inr(Math.round(n)):'–';
 return `<div class="grid">${card('',`April ${taxYear()} to March ${taxYear()+1}, so far`,`<span class="facts wide" style="border:0;margin:0;padding:0">${fact('Interest received',inr(Math.round(s('int'))),`about ${inr(Math.round(s('net')))} after tax`)}${fact('Profit from selling',(s('gain')<0?'−':'')+inr(Math.abs(Math.round(s('gain')))))}${fact('Tax already deducted',inr(Math.round(s('tax'))))}${fact('Fees paid',inr(Math.round(s('fee'))))}</span>`)}
 ${card('s8','Where it came from',R.length?`<div class="scroll"><table><tr><th>Item</th><th class="n">Interest</th><th class="n">Profit</th><th class="n">Tax deducted</th><th class="n">Fees</th></tr>${R.map(r=>`<tr><td>${esc(r.n)}</td><td class="n">${z(r.int)}</td><td class="n">${z(r.gain)}</td><td class="n">${z(r.tax)}</td><td class="n">${z(r.fee)}</td></tr>`).join('')}</table></div>`:'<p>Nothing recorded yet.</p>')}
 ${taxCard()}</div>`}

Object.assign(V,{
holdings(){
 const isP=h=>isProp(h)||h.t==='Gold',act=active(),old=closed(),mk=act.filter(h=>!isP(h)),pg=act.filter(isP),fx=openDeps(),hv=l=>sum(l,h=>conv(pos(h).v,h.c)),fv=sum(fx,fixVal);
 const val=hold,paid=sum(act,h=>conv(pos(h).c,h.c))+sum(fx,cost),taken=sum(H,h=>conv(pos(h).re,h.c))+sum(DEP,x=>sum(x.tr.filter(t=>t.k==='int'),t=>t.a))+sum(DEP.filter(x=>x.closed),x=>x.tr.find(t=>t.k==='close').a-cost(x));
 const row=h=>{const p=pos(h);return `<button class="hrow" data-hid="${h.id}"><span class="nm"><b>${esc(h.sym||h.n)}</b><span class="sub trunc">${h.sym?esc(h.n):h.t}${ownTag(h)}</span></span>${p.u?`<span class="hx"><span class="sub">Units</span>${units(p.u,h)||'1'}</span><span class="hx"><span class="sub">Price, ${h.at}</span>${m2(h.px,h.c)}</span><span><span class="sub hl">Value</span><b>${money(Math.round(p.v*(h.c==='USD'?100:1))/(h.c==='USD'?100:1),h.c)}</b></span><span><span class="sub hl">Gain</span>${gain(p.g,h.c,p.c)}</span>`:`<span class="hx"><span class="sub">Sold on</span>${day(h.tr.at(-1).d)}</span><span class="hx"><span class="sub">Trades</span>${h.tr.length}</span><span><span class="sub hl">Received</span>${money(Math.round(p.pr),h.c)}</span><span><span class="sub hl">Final profit</span>${gain(p.re,h.c)}</span>`}</button>`};
 const L={market:[mk,old.filter(h=>!isP(h)),row],fixed:[fx,DEP.filter(x=>x.closed),fixRow],prop:[pg,old.filter(isP),row]}[tab],list=L&&L[ht==='active'?0:1];
 const add={market:'data-inv=""',fixed:'data-fixnew=""',prop:'data-asset="property"',year:'data-inv=""'}[tab],tb=(k,i,t,s)=>choice(`data-tab="${k}"`,tab===k,i,t,s);
 const ev=upcoming();
 return head('Investments','Everything you own that can grow.',`<div class="pills">${tab==='market'?'<button class="btn" data-refresh>Refresh prices</button>':''}<button class="btn pri" ${add}>New entry</button></div>`)+`<div class="grid">${card('hero','',`<p class="sub">Current value</p><p class="big">${inr(Math.round(val))}</p><span class="facts wide">${fact('You put in',inr(Math.round(paid)))}${fact('Gain so far',signed(val-paid),paid?pct((val-paid)/paid):'')}${fact('Profit already taken',signed(taken))}${fact('Dollar rate',RATE?inr(RATE,2):'–',RATE?short(RATEAT):'')}</span>`)}</div>
 <div class="choices tabs4" role="group" aria-label="Kind of investment">${tb('market','hold','Market',inr(Math.round(hv(mk))))}${tb('fixed','bank','Fixed',inr(Math.round(fv)))}${tb('prop','home','Property and gold',inr(Math.round(hv(pg))))}${tb('year','ledger','Yearly summary','Interest, tax and fees')}</div>
 ${tab==='year'?yearView():`<div class="pills" style="margin:0 0 12px" role="group" aria-label="Which holdings"><button class="pill" data-ht="active" aria-pressed="${ht==='active'}">Active (${L[0].length})</button><button class="pill" data-ht="closed" aria-pressed="${ht==='closed'}">Closed (${L[1].length})</button></div>
 <div class="grid">${card('',ht==='closed'?'Closed':{market:'Stocks, ETFs and funds',fixed:'Deposits, schemes, bonds and savings policies',prop:'Property and gold'}[tab],list.length?list.map(L[2]).join(''):'<p>Nothing here yet.</p>')}
 ${tab==='fixed'&&ht==='active'&&ev.length?card('','Coming up',ev.slice(0,6).map(e=>`<div class="row"><span class="g"><b>${esc(e.x.n)}</b><span class="sub block">${e.t} · ${day(e.d)}${e.a?' · about '+inr(Math.round(e.a)):''}</span></span><span class="chip ${daysTill(e.d)<31?'warn':''}">${daysTill(e.d)<0?'Overdue':daysTill(e.d)+' days'}</span><button class="btn small" data-fix="${e.k}" data-x="${e.x.id}">${e.b}</button></div>`).join('')):''}
 ${tab==='market'&&ht==='active'?card('','Cash in your brokerages',Object.entries(A).filter(([,a])=>a.k==='Brokerage').map(cashRow).join('')||'<p>No brokerage added yet.</p>','<button class="btn small" data-new="broker">Add brokerage</button>'):''}</div>`}`},
fixed(){
 const x=DEP.find(d=>d.id===xid);if(!x)return V.holdings();const c=x.tr.find(t=>t.k==='close'),v=fixVal(x),int=sum(x.tr.filter(t=>t.k==='int'),t=>t.a),pr=fixProfit(x),b=(k,t,p)=>`<button class="btn ${p?'pri':''}" data-fix="${k}" data-x="${x.id}">${t}</button>`;
 return head(esc(x.n),`${esc(x.type)} · ${what(x)}`,`<div class="pills">${b('name','Rename')}<button class="btn" data-go="holdings">← All investments</button></div>`)+`<div class="grid">${card('hero','',c?`<p class="sub">Closed. Final profit</p><p class="big">${signed(pr)}</p><p class="sub" style="margin-top:6px">${c.how} on ${day(c.d)}. You received ${inr(c.a)}.</p>`:`<p class="sub">${x.out==='open'?'What you would get if you stopped today':'Value today'}</p><p class="big">${inr(Math.round(v))}</p>${x.out==='open'?`<p class="sub" style="margin-top:6px">${x.valAt?'Typed on '+x.valAt:'Not entered yet, so it adds ₹0 to your net worth'}</p>`:''}<span class="facts wide">${fact('You put in',inr(cost(x)))}${x.out==='open'?fact('Cover',x.cover?inr(x.cover):'Not set'):fact('Interest so far',inr(Math.round(fixGross(x))),`about ${inr(Math.round(fixGross(x)*(1-taxOf(x)/100)))} after ${taxOf(x)}% tax`)}${fact(x.inn==='reg'?'Next payment':x.out==='pay'?'Next interest':'Rate',x.inn==='reg'?day(x.next):x.out==='pay'?day(x.npay):rateAt(x,TODAYISO)+'%',x.inn==='reg'?inr(x.amt):x.out==='pay'?inr(Math.round(payout(x))):'')}${fact('Ends',x.end?day(x.end):'No end date',x.end&&x.out!=='open'?'about '+inr(Math.round(proj(x))):'')}</span>`)}
 ${c?'':`<div class="card" style="padding:14px 20px"><div class="pills">${x.out==='pay'?b('int','Record interest',1):''}${x.inn==='reg'?b('in','Add money',1):''}${x.out==='open'?b('val','Update value'):b('rate','Change rate')}${b('close','Close')}</div></div>`}
 ${card('','Ledger',`<div class="scroll"><table><tr><th>Date</th><th>Type</th><th class="n">Amount</th><th class="n">Tax deducted</th><th class="n">Fees</th><th>Account</th><th></th></tr>${[...x.tr].sort((a,b)=>b.d.localeCompare(a.d)).map(t=>`<tr><td>${day(t.d)}</td><td><span class="chip ${t.k==='in'?'ok':'warn'}">${t.k==='in'?'Paid in':t.k==='int'?'Interest':t.how}</span></td><td class="n">${inr(t.paid??t.a)}</td><td class="n">${inr(t.tax||0)}</td><td class="n">${inr(t.fee||0)}</td><td>${esc(A[t.ac]?.n||'Already owned')}</td>${fixBtn('f',x.id,x.tr.indexOf(t))}</tr>`).join('')}</table></div>`)}
 ${x.rates.length>1?card('','Rate history',x.rates.map((r,i)=>sline(i?'From '+day(r.d):'At the start',r.r+'%')).join('')):''}</div>`},
fixnew(){
 if(!FX)newFix();const o=FX.mode==='old',reg=FX.inn==='reg',op=FX.out==='open',f=(l,k,ph='',x=MONEY)=>`<label class="field">${l}<input ${x} data-fx="${k}" value="${esc(FX[k])}" placeholder="${ph}"></label>`,s=(l,k,list)=>`<label class="field">${l}<select data-fx="${k}">${opts(list,FX[k])}</select></label>`,dt=(l,k,x='')=>f(l,k,'',`type="date" ${x}`);
 return head('New fixed investment','Deposits, schemes, bonds and savings policies.','<button class="btn" data-go="holdings">← All investments</button>')+`<div class="duo"><div>
 ${step(1,'What is it?',`<div class="pills">${SCHEMES.map((x,i)=>`<button type="button" class="pill" data-scheme="${i}" aria-pressed="${FX.type===x.n}">${esc(x.n)}</button>`).join('')}<button type="button" class="pill" data-scheme="other" aria-pressed="${FX.type==='Other'}">Something else</button></div><div class="form" style="margin-top:14px">${f('Your name for it','n',FX.type==='Other'?'New scheme':FX.type,'autocomplete="off"')}${belongs(FX.o,'data-fx="o"')}</div><div class="choices" style="margin-top:14px">${choice('data-fxm="new"',!o,'cash','I’m starting it now','Money leaves my account')}${choice('data-fxm="old"',o,'ledger','I already have it','No money is taken')}</div>`)}
 ${step(2,'How does it work?',`<p style="margin-bottom:8px"><b>You put money in</b></p><div class="choices">${choice('data-fxi="once"',!reg,'bank','Once','One amount at the start')}${choice('data-fxi="reg"',reg,'swap','Regularly','A payment every month or year')}</div><p style="margin:16px 0 8px"><b>You get money back</b></p><div class="choices">${choice('data-fxo="pay"',FX.out==='pay','cash','Interest paid out','Then your money back at the end')}${choice('data-fxo="comp"',FX.out==='comp','hold','All at the end','Interest earns more interest')}${choice('data-fxo="simple"',FX.out==='simple','chart','All at the end, simple','Interest on your money only')}${choice('data-fxo="open"',op,'ledger','Not fixed','I’ll type its value')}</div>`)}
 ${step(3,'Amount and dates',`<div class="form">${f(reg?'Each payment (₹)':'Amount (₹)','amt','1,00,000')}${reg?s('Paid every','every',EVERY):''}${o&&reg?f('Paid in so far (₹)','paid','2,00,000'):''}${op||(o&&reg)?f(op?'Value if you stopped today (₹)':'Balance today (₹)','val',op?'Leave empty if unknown':'2,40,000'):''}${op?f('Cover amount (₹, optional)','cover','5,00,000'):f('Rate (% a year)','rate','7.1')}${FX.out==='pay'?s('Interest paid every','pe',EVERY):''}${FX.out==='comp'?s('Interest added every','m',[[12,'Month'],[4,'3 months'],[2,'6 months'],[1,'Year']]):''}${dt('Start date','start',`max="${TODAYISO}"`)}${durBox(op)}${dt(op?'Or the end date (optional)':'Or the end date','end')}${reg&&o?dt('Next payment','next',`min="${TODAYISO}"`):''}${f('Tax on gains (%)','taxr',String(taxRate(FX.o)))}</div><p class="sub" style="margin-top:12px">Copy the rate from your certificate or bank.</p>`)}
 ${step(4,o?'Save it for next time':'Which account?',`${o?'':`<div class="choices">${payFrom('INR').filter(([,a])=>a.k!=='Brokerage').map(([i,a])=>choice(`data-fxa="${i}"`,FX.ac===i,a.k==='Wallet'||a.k==='Cash'?'cash':'bank',esc(a.n),inr(a.b))).join('')}</div>`}<label class="check"><input type="checkbox" data-fx="keep" ${FX.keep?'checked':''}> <span>Save this setup as a scheme type, so I can pick it next time</span></label>${FX.keep?f('Scheme type name','kn','Village savings scheme','autocomplete="off"'):''}`)}
 </div><aside class="card hero stick" id="fsum" aria-live="polite">${fixSummary()}</aside></div>`}
});
const durBox=op=>`<div class="field dur" role="group" aria-label="How long">How long?${op?' (optional)':''}<div>${[['dy','years'],['dm','months'],['dd','days']].map(([k,l])=>`<label><input ${MONEY} data-fx="${k}" value="${esc(FX[k])}" placeholder="0">${l}</label>`).join('')}</div></div>`;
/* The length fills in the end date. Months keep the same day, as banks do. */
function endFromLength(){const[y,m,d]=['dy','dm','dd'].map(k=>Math.min(36500,Math.round(N(FX[k]))));if(!FX.start||!(y+m+d)||y>100||m>1200)return '';const e=new Date(addM(FX.start,y*12+m)+'T00:00Z');e.setUTCDate(e.getUTCDate()+d);return e.toISOString().slice(0,10)}
function syncEnd(k){if(k==='end'){FX.dy=FX.dm=FX.dd='';$$('.dur input').forEach(i=>i.value='');return}if(['dy','dm','dd'].includes(k)||(k==='start'&&(FX.dy||FX.dm||FX.dd))){FX.end=endFromLength();const e=$('[data-fx=end]');if(e)e.value=FX.end}}
function newFix(i=0,more={}){const x=SCHEMES[i]||{n:'Other',inn:'once',out:'comp',m:4,pe:3,every:12};FX={type:x.n,inn:x.inn,out:x.out,m:x.m||4,pe:x.pe||3,every:x.every||12,taxr:x.taxr??'',n:'',mode:'new',amt:'',paid:'',val:'',cover:'',rate:'',start:TODAYISO,end:'',dy:'',dm:'',dd:'',next:'',o:ME,ac:mine('sal'),keep:false,kn:'',...more}}
function fixSums(){
 const o=FX.mode==='old',reg=FX.inn==='reg',op=FX.out==='open',amt=N(FX.amt),n=clean(FX.n)||(FX.type==='Other'?'':FX.type),rate=N(FX.rate),step=+FX.every;let err='';
 const all=[...H,...DEP,...THINGS,...Object.values(A)];
 if(!n)err='Give it a name.';else if(all.some(x=>own(x)===(FX.o||ME)&&baseN(x).toLowerCase()===n.toLowerCase()))err=esc(takenMsg(n,FX.o||ME));else if(/\d(?:[\s-]?\d){7,}/.test(n))err='Use a simple name, not a policy or account number.';
 else if(!(amt>0))err='Enter the amount.';else if(o&&reg&&!(N(FX.paid)>0))err='Enter what you have paid in so far.';else if(o&&reg&&!op&&!(N(FX.val)>0))err='Enter the balance today.';else if(!op&&!(rate>0&&rate<=30))err='Enter the yearly rate.';else if(!FX.start||FX.start>TODAYISO)err='The start date cannot be in the future.';else if(!op&&!FX.end)err='Enter how long it runs, or the end date.';else if(FX.end&&FX.end<=TODAYISO)err='The end date should be after today.';else if(FX.keep&&!clean(FX.kn))err='Name the scheme type.';
 const tr=o&&reg?[{d:op?FX.start:TODAYISO,k:'in',a:op?N(FX.paid):N(FX.val),paid:N(FX.paid),ac:null}]:[{d:FX.start||TODAYISO,k:'in',a:amt,ac:o?null:FX.ac}];
 const x={id:uid('d'),o:FX.o,n,type:FX.type==='Other'&&FX.keep?clean(FX.kn):FX.type,inn:FX.inn,out:FX.out,m:+FX.m,pe:+FX.pe,every:step,amt,rates:[{d:FX.start,r:rate}],start:FX.start,end:FX.end,tr};
 if(FX.taxr!=='')x.taxr=N(FX.taxr);if(op){x.val=N(FX.val);x.valAt=x.val?day(TODAYISO):'';x.cover=N(FX.cover)}
 if(x.out==='pay')x.npay=after1(x.start||TODAYISO,x.pe);if(reg)x.next=o&&FX.next>=TODAYISO?FX.next:after1(x.start||TODAYISO,step);
 return{x,err,o,reg,op,amt,rate}}
function fixSummary(){
 const{x,err,o,reg,op,amt,rate}=fixSums(),a=A[FX.ac],ready=amt>0&&!op&&rate>0&&x.end>x.start,total=ready?proj(x):0,put=ready?cost(x)+(reg?x.amt*futures(x).length:0):0,earn=ready?(x.out==='pay'?payout(x)*12/x.pe*yrs(x.start,x.end):total-put):0;
 return `<p class="sub">${o?'You already have':'You are starting'}</p><p class="big" style="font-size:30px">${amt?inr(amt):'—'}</p><p><b>${esc(x.n||'New scheme')}</b>${reg?' · every '+every(+FX.every):''}</p>
 <div class="sums">${ready?sline('You put in, in total',inr(put))+(x.out==='pay'?sline(`Interest every ${every(x.pe)}`,`<span class="em">${inr(Math.round(payout(x)))}</span>`)+sline('Your money back',day(x.end)):sline('At the end, about',`<span class="em">${inr(Math.round(total))}</span>`)+sline('Ends',day(x.end)))+sline('Total interest',inr(Math.round(earn)))+sline(`After ${taxOf(x)}% tax, about`,inr(Math.round(earn*(1-taxOf(x)/100)))):op?sline('Counts in net worth',inr(x.val||0))+(x.cover?sline('Cover',inr(x.cover)):''):'<p class="sub">Add the amount, rate and end date to see what you’ll get.</p>'}</div>
 <div class="sums">${o?sline('Accounts','No money is taken'):sline(esc(a.n),`${inr(a.b)} → ${inr(a.b-amt)}`)}${reg?sline('Next payment',day(x.next)):''}</div>
 ${op&&!x.val?'<p class="check" style="display:block">Until you enter a value, this adds ₹0 to your net worth. Early surrender values can be very low.</p>':''}${!o&&amt>a.b?`<p class="check" style="display:block">${esc(a.n)} doesn’t have enough. You can save, but check the balance.</p>`:''}
 <p class="sub" style="margin-top:12px">${o?'Added to your investments only.':'Added to your ledger as an investment, not spending.'}</p><button type="button" class="btn go" data-fxsave ${err?'disabled':''}>Save</button>${err?`<p class="sub" style="margin-top:8px" role="status">${err}</p>`:''}`}
function saveFix(){
 const{x,err,o,amt}=fixSums();if(err)return;
 if(FX.keep){const n=clean(FX.kn),s={n,mine:1,inn:x.inn,out:x.out,m:x.m,pe:x.pe,every:x.every,taxr:x.taxr},i=SCHEMES.findIndex(y=>y.n.toLowerCase()===n.toLowerCase());i<0?SCHEMES.push(s):SCHEMES[i]=s}
 if(o){keep(()=>DEP.push(x))}else keep(()=>{DEP.push(x);A[FX.ac].b-=amt;post(FX.start,'Started '+x.n,'Investment','Fixed',amt,FX.ac,'move',{src:x.tr[0],own:x})});
 xid=x.id;tab='fixed';ht='active';FX=null;go('fixed');scrollTo(0,0);toast(x.n+' added')}
function openFix(k,id){
 const x=DEP.find(d=>d.id===id),ac=(l,s='sal')=>`<label class="field">${l}<select name="ac">${acOpts(s,a=>a.c==='INR')}</select></label>`,at=`data-k="${k}" data-x="${id}"`,three=mfield('Tax deducted','tax',0)+mfield('Fees or penalty','fee',0);
 if(k==='name')return openRen('f:'+id);
 if(k==='int')dialog('Record interest',esc(x.n)+'. Copy the amounts from your bank.','xf',`<div class="form">${mfield('Amount received','a',Math.round(payout(x)))}${three}${dfield('Date','d')}${ac('Into')}</div>`,'Save',at);
 if(k==='in')dialog('Add money',esc(x.n),'xf',`<div class="form">${mfield('Amount','a',x.amt)}${dfield('Date','d')}${ac('From')}</div>`,'Save',at);
 if(k==='rate')dialog('Change rate',`${esc(x.n)} is at ${rateAt(x,TODAYISO)}%. Past interest stays as it was.`,'xf',`<div class="form"><label class="field">New rate (% a year)<input name="a" ${MONEY} required></label>${dfield('From','d',TODAYISO,'')}</div>`,'Save',at);
 if(k==='val')dialog('Update value','What you would get if you stopped today. Your insurer or fund can tell you.','xf',mfield('Value today','a',x.val||''),'Save',at);
 if(k==='close'){dialog('Close '+esc(x.n),'Enter what actually reached your account.','xf',`<div class="form"><label class="field">What happened?<select name="how">${opts([['Reached its end','Reached its end'],['Closed early','Closed early'],['Renewed','Renewed into a new one']],x.end&&x.end>TODAYISO?'Closed early':'Reached its end')}</select></label>${mfield('Amount received','a',Math.round(fixVal(x))||'')}${three}${dfield('Date','d')}${ac('Into')}</div><p class="fx mono" id="cl"></p>`,'Close it',at);closeLine($('#xf'))}}
function closeLine(f){const x=DEP.find(d=>d.id===f.dataset.x),p=sum(x.tr.filter(t=>t.k==='int'),t=>t.a),g=N(f.a.value)+p-cost(x);$('#cl').innerHTML=`<b>ƒ</b> received ${inr(N(f.a.value))}${p?` + interest ${inr(p)}`:''} − paid in ${inr(cost(x))}<br><b>Real profit ${signed(g)}</b>`}
/* --- renaming. Everything is linked by id, so only the shown names change. --- */
const named=()=>[...Object.values(A),...H,...DEP,...THINGS,...LOANS],nameTaken=(n,self,o)=>named().some(y=>y!==self&&own(y)===o&&baseN(y).toLowerCase()===n.toLowerCase());

function renItem(key){
 const i=key.indexOf(':'),k=key.slice(0,i),id=key.slice(i+1),by=l=>l.find(x=>x.id===id);
 if(k==='c'){const[g,c]=id.split('›');return{k,g,x:c,n:c}}
 const x={a:()=>A[id],h:()=>by(H),f:()=>by(DEP),t:()=>by(THINGS),l:()=>by(LOANS),i:()=>by(INS)}[k]();return{k,x,n:baseN(x)}}
function openRen(key){
 const o=renItem(key),s=o.k==='c'?'Past entries and bills in this category follow.':o.k==='h'&&o.x.sym?`The ticker stays ${esc(o.x.sym)}, because prices are looked up with it.`:'Its history, dates and amounts stay the same.';
 dialog('alt'.includes(o.k)?'Edit '+esc(o.n):'Rename',s,'nf',`<label class="field">Name<input name="n" value="${esc(o.n)}" maxlength="40" autocomplete="off" required></label>${o.k==='c'||(o.k==='h'&&A[brokerOf(o.x)]?.k==='Brokerage')?'':`<div style="margin-top:12px">${belongs(own(o.x))}</div>`}`,'Save',`data-key="${esc(key)}"`);renExtra(o.k,key.slice(2));$('#nf').n.select()}
/* Ledger lines the app wrote itself follow the new name. Descriptions you typed are left alone. */
function followName(old,n){
 const r=new RegExp('^(To |Started |Paid into |Closed |Interest: |Bought |(?:Bought|Sold) [\\d.,]+ ?\\S* |(?:Dividends|Interest) in )?'+old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'( interest| principal| charges| correction)?$');
 T.forEach(t=>{const m=r.exec(t.n);if(m&&(m[1]||m[2]||t.big))t.n=(m[1]||'')+n+(m[2]||'')})}
function saveRen(f){
 const o=renItem(f.dataset.key),n=f.n.value.replace(/[<>"›]/g,'').replace(/\s+/g,' ').trim(),old=o.n,same=(x)=>x.toLowerCase()===n.toLowerCase(),to=f.o?.value||(o.x&&typeof o.x==='object'?own(o.x):'hh'),used=()=>oops(o.k==='c'?`You already have “${n}”. Choose another name.`:takenMsg(n,to));
 if(!n)return oops('Give it a name.');if(/\d(?:[\s-]?\d){7,}/.test(n))return oops('Use a simple name, not an account, card or policy number.');
 if(o.k==='c'){
  const l=CATS[o.g];if(l.some(x=>x!==old&&same(x)))return used();
  l[l.indexOf(old)]=n;const was=Object.keys(RN).find(k=>k.startsWith(o.g+'›')&&RN[k]===old);RN[was||o.g+'›'+old]=n;
  T.forEach(t=>{if(t.g===o.g&&t.c===old)t.c=n;const j=t.jp||t.grp?.jp;if(j&&j.g===o.g&&j.c===old)j.c=n});REG.forEach(r=>{if(r.g===o.g&&r.c===old)r.c=n});BUD.forEach(b=>{if(b.g===o.g&&b.c===old)b.c=n});if(FIXED.includes(old))FIXED[FIXED.indexOf(old)]=n}

 else if(o.k==='i'){if(regTaken(n,o.x,to))return used();T.forEach(t=>{if(t.key==='i:'+o.x.id&&t.n===old)t.n=n});o.x.n=n}
 else{
  if(nameTaken(n,o.x,to))return used();if(f.lim){const day=+f.day.value,lim=N(f.lim.value);if(!(lim>0))return oops('Enter the credit limit.');if(!(day>=1&&day<=31))return oops('Enter a day from 1 to 31.');if(day!==o.x.day){const m=new Date(Date.UTC(+o.x.next.slice(0,4),+o.x.next.slice(5,7),0)).getUTCDate();o.x.next=o.x.next.slice(0,8)+two(Math.min(day,m));o.x.day=day;if(o.x.next<TODAYISO)goNext({...o.x,rep:'Monthly'},o.x)}o.x.lim=lim;o.x.bank=Core.redact(clean(f.bank.value),40)}o.x.n=n;followName(old,n)}
 if(f.o&&f.o.value!==own(o.x)){const was=own(o.x),now=f.o.value;o.x.o=now;
  /* An account given to another person by correction: entries that were labelled for the old owner follow. */
  if(o.k==='a'&&was!=='hh'&&now!=='hh'){const id=f.dataset.key.slice(2);[...T,...REG].forEach(t=>{if(t.ac===id&&t.w===was)t.w=now})}
  if(o.k==='a'&&o.x.k==='Brokerage')H.forEach(h=>{if(brokerOf(h)===f.dataset.key.slice(2))h.o=now});
  recalc()}
 $('#dlg').close();go(page);toast(f.lim||old===n?'Saved':'Renamed to '+n)}
function saveFixForm(f){
 const k=f.dataset.k,x=DEP.find(d=>d.id===f.dataset.x),a=N(f.a.value),d=f.d?.value||TODAYISO,ac=f.ac?.value,tax=N(f.tax?.value),fee=N(f.fee?.value);
 if(!(a>0)&&!(k==='close'||k==='val'))return oops('Enter the amount.');if(k!=='rate'&&d>TODAYISO)return oops('The date cannot be in the future.');if(d<x.start)return oops('That is before it started.');
 if(k==='rate'){if(a>30)return oops('Enter a yearly rate up to 30%.');keep(()=>{x.rates=[...x.rates.filter(r=>r.d!==d),{d,r:a}].sort((p,q)=>p.d.localeCompare(q.d))})}
 if(k==='val')keep(()=>{x.val=a;x.valAt=day(TODAYISO)});
 if(k==='int')keep(()=>{x.tr.push({d,k,a,tax,fee,ac});A[ac].b+=a;x.npay=addM(x.npay,x.pe);post(d,'Interest: '+x.n,'Income','Interest',a,ac,'in',{src:x.tr.at(-1),own:x,w:own(x)})});
 if(k==='in')keep(()=>{x.tr.push({d,k,a,ac});A[ac].b-=a;x.next=addM(x.next,x.every);post(d,'Paid into '+x.n,'Investment','Fixed',a,ac,'move',{src:x.tr.at(-1),own:x})});
 const how=f.how?.value;if(k==='close')keep(()=>{x.tr.push({d,k,a,tax,fee,ac,how});x.closed=1;A[ac].b+=a;post(d,'Closed '+x.n,'Investment','Fixed',a,ac,'move',{src:x.tr.at(-1),own:x})});
 $('#dlg').close();
 if(how==='Renewed'){const i=SCHEMES.findIndex(s=>s.n===x.type);newFix(i,{o:x.o,inn:x.inn,out:x.out,m:x.m,pe:x.pe,every:x.every,taxr:x.taxr??'',n:x.n+' (renewed)',amt:grp(a),ac,start:d});go('fixnew');scrollTo(0,0);return toast('Closed. Now check the new one')}
 xid=x.id;go(['holdings','plan','home'].includes(page)?page:'fixed');toast({rate:'Rate changed',val:'Value updated',int:'Interest recorded',in:'Payment recorded',close:x.n+' moved to Closed'}[k])}
const insCard=()=>card('','Insurance',INS.map(i=>`<div class="row"><span class="g"><b>${esc(i.n)}</b><span class="sub block">${esc(i.k)} · renews ${day(i.next)}${ownTag(i)}</span></span>${penBtn('i',i.id,i.n)}<span style="text-align:right"><b>${i.cover?inr(i.cover)+' cover':'Cover not set'}</b><span class="sub block">${inr(i.prem)} premium</span></span></div>`).join('')+'<p class="sub" style="margin-top:12px">Protection only: the premium is spending. A policy that pays you back, such as an LIC savings plan, belongs in Investments › Fixed.</p>','<button class="btn small" data-new="ins">Add</button>');

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.tab){tab=d.tab;ht='active';go('holdings')}
 else if(d.addmoney)openMove(d.addmoney);
 else if(d.upbal)openBal(d.upbal);
 else if(d.ren)openRen(d.ren);
 else if(d.arrived){const i=PEND.findIndex(p=>p.id===d.arrived),p=PEND[i];PEND.splice(i,1);A[p.to].b+=p.got;recalc();go(page);toast('Added to '+A[p.to].n)}
 else if('topup'in d){TR.top=true;go('trade')}
 else if('fixnew'in d){if($('#dlg').open)$('#dlg').close();newFix(d.fixnew?SCHEMES.findIndex(s=>s.n===d.fixnew):0);go('fixnew');scrollTo(0,0)}
 else if(d.xid){xid=d.xid;go('fixed');scrollTo(0,0)}
 else if(d.fix)openFix(d.fix,d.x);
 else if(d.scheme){const{n,o,mode,amt,rate,start,end,dy,dm,dd,ac}=FX;newFix(d.scheme==='other'?-1:+d.scheme,{n,o,mode,amt,rate,start,end,dy,dm,dd,ac});go('fixnew')}
 else if(d.fxm){FX.mode=d.fxm;go('fixnew')}
 else if(d.fxi){FX.inn=d.fxi;go('fixnew')}
 else if(d.fxo){FX.out=d.fxo;go('fixnew')}
 else if(d.fxa){FX.ac=d.fxa;go('fixnew')}
 else if('fxsave'in d)saveFix()});
document.addEventListener('input',e=>{const t=e.target,d=t.dataset,f=t.form?.id;
 if(d.fx&&t.type!=='checkbox'){FX[d.fx]=t.value;syncEnd(d.fx);$('#fsum').innerHTML=fixSummary()}
 if(f==='mf'){MV[t.name]=t.value;$('#ml').innerHTML=moveLine()}
 if(f==='bf'&&t.name==='v')balWhy(t.form);
 if(f==='xf'&&t.form.dataset.k==='close')closeLine(t.form);});
document.addEventListener('change',e=>{const t=e.target,d=t.dataset,f=t.form?.id;
 if(d.fx==='keep'){FX.keep=t.checked;go('fixnew')}
 if(d.tr==='mfrom')go('trade');
 if(f==='mf'&&t.tagName==='SELECT')drawMove();
 if(f==='bf'&&t.name==='why')balWhy(t.form);});
document.addEventListener('submit',e=>{const i=e.target.id;if(i==='mf')saveMove();if(i==='bf')saveBal(e.target);if(i==='xf')saveFixForm(e.target);if(i==='nf')follow(()=>saveRen(e.target))});
