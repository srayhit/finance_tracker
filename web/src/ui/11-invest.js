/* ---------- investments, property and vehicles ---------- */
const MONEY='type="text" inputmode="decimal" data-money',day=iso=>{if(!iso)return '–';const[y,m,d]=iso.split('-');return `${+d} ${MON[m-1]} ${y}`};
const clean=s=>String(s).replace(/[<>&"]/g,'').trim();
const units=(n,h)=>n.toLocaleString(h.c==='USD'?'en-US':'en-IN',{maximumFractionDigits:4})+(h.u?' '+h.u:'');
const m2=(n,c)=>c==='USD'?usd(n):inr(n,Number.isInteger(Math.round(n*100)/100)?0:2);
const gain=(g,c,base)=>`<span class="${g<0?'neg':'pos'}">${g<0?'−':'+'}${money(Math.round(Math.abs(g)),c)}${base?` (${g<0?'−':'+'}${pct(Math.abs(g/base))})`:''}</span>`;
const active=()=>H.filter(h=>pos(h).u>0),closed=()=>H.filter(h=>!pos(h).u);
const isProp=h=>h.t==='Property';
let hid=null,ht='active',TR=null,AS=null,after=null;
const goTrade=(mode,id)=>{TR={mode:mode||null,id:null,pick:null,man:false,mn:'',mt:'Gold',mc:'INR',find:'',by:'units',units:'',money:'',p:'',fee:'',date:TODAYISO,time:'',ac:null,own:false,top:false};if(id)chooseHolding(id);go('trade');scrollTo(0,0)};
const goAsset=kind=>{AS={kind,o:ME,n:'',sub:kind==='property'?'Flat':'Car',price:'',val:'',date:TODAYISO,own:false,pay:'cash',ac:mine('sal'),lamt:'',lr:'',ly:'',lday:'5',lfrom:'',lold:LOANS[0]?.id||'',fees:(kind==='property'?['Broker','Lawyer','Registrar']:['Registration and road tax','Insurance']).map(n=>({n,a:''}))};go('asset');scrollTo(0,0)};
const choice=(attr,on,icon,title,sub)=>`<button type="button" class="choice" ${attr} aria-pressed="${!!on}"><span class="ico">${ic(icon)}</span><span><b>${title}</b><span class="sub block">${sub}</span></span></button>`;
const step=(n,title,body)=>`<section class="card step"><h2><i>${n}</i>${title}</h2>${body}</section>`;
const dateBox=(attr,date)=>{const y=addDays(TODAYISO,-1);return `<div class="field">Date<div class="pills" style="margin-top:4px"><button type="button" class="pill" data-${attr}day="${TODAYISO}" aria-pressed="${date===TODAYISO}">Today</button><button type="button" class="pill" data-${attr}day="${y}" aria-pressed="${date===y}">Yesterday</button><input type="date" aria-label="Another date" data-${attr}="date" max="${TODAYISO}" value="${date}" style="width:auto;margin:0;min-height:38px;padding:6px 12px"></div></div>`};

/* --- buying and selling --- */
function inst(){
 if(TR.mode==='new'){if(TR.pick)return TR.pick;if(TR.man)return{n:clean(TR.mn),t:TR.mt,c:TR.mc,u:TR.mt==='Gold'?'g':'units',px:0,manual:1};return null}
 return H.find(h=>h.id===TR.id)||null}
const whole=h=>h.c==='INR'&&(h.t==='Stock'||h.t==='ETF');
const payFrom=c=>Object.entries(A).filter(([,a])=>!a.lim&&a.c===c).sort((a,b)=>(b[1].k==='Brokerage')-(a[1].k==='Brokerage'));
function setInst(h,last){TR.p=h.px?grp(h.px.toFixed(2),h.c):'';const l=payFor(h).sort((a,b)=>h.tr?0:(b[1].k==='Brokerage')-(a[1].k==='Brokerage')||(own(b[1])===ME)-(own(a[1])===ME));TR.ac=l.some(([i])=>i===last)?last:l[0]?.[0]}
function chooseHolding(id){TR.id=id;const h=H.find(x=>x.id===id);setInst(h,brokerOf(h))}
function sums(){
 const h=inst(),p=N(TR.p),fee=N(TR.fee),sell=TR.mode==='sell';let q=N(TR.units),left=0;
 if(TR.by==='money'){q=p?N(TR.money)/p:0;q=h&&whole(h)?Math.floor(q+1e-9):Math.floor(q*1e4)/1e4;left=N(TR.money)-q*p}
 const gross=q*p,now=h?.tr?pos(h):{u:0,c:0,avg:0},a=A[TR.ac],total=sell?gross-fee:gross+fee,bal=a?a.b:0,short=!sell&&!TR.own&&a?Math.max(0,total-bal):0;
 const mv=h?tradeMove(a,short||total):null;let err='';
 if(!TR.mode)err='Choose whether you are buying or selling.';else if(!h)err=TR.mode==='new'?'Choose what you bought.':'Choose a holding.';
 else if(!h.n)err='Give it a name.';else if(!(q>0))err='Enter how much.';else if(!(p>0))err='Enter the price per unit.';
 else if(whole(h)&&q%1)err='Indian stocks and ETFs trade in whole units.';
 else if(!TR.date||TR.date>TODAYISO)err='The date cannot be in the future.';
 else if(sell&&q>now.u+1e-9)err=`You hold only ${units(now.u,h)}.`;
 else if(sell&&fee>gross)err='The fees are more than the sale.';
 else if(sell){let u=0;const t=[...h.tr,{k:'sell',q,d:TR.date,tm:TR.time||'99'}].sort(byWhen);for(const x of t){u+=x.k==='buy'?x.q:-x.q;if(u<-1e-9)err=`You did not hold that many on ${day(TR.date)}.`}}
 else if(h.c==='USD'&&!RATE)err=NORATE;else if(!TR.own&&!a)err='Choose a brokerage.';else if(mv&&!(mv.sent>0))err='Enter how much you sent to '+a.n+'.';
 return{h,p,fee,q,left,gross,now,a,total,bal,short,sell,mv,err}}
function tradeSummary(){
 const s=sums(),{h,q,p,now,sell,a}=s,c=h?.c||'INR',li=(k,v)=>`<div class="sum"><span>${k}</span><b>${v}</b></div>`;
 if(!h)return `<p class="sub">Summary</p><p style="margin-top:8px">${s.err}</p>`;
 const after=now.u+(sell?-q:q),cost=now.c+s.total,avg=after>0?cost/after:0,part=now.u?now.c*q/now.u:0,profit=s.total-part;
 return `<p class="sub">${sell?'You are selling':TR.own?'You already own':'You are buying'}</p><p class="big" style="font-size:30px">${q>0?units(q,h):'—'}</p><p><b>${esc(h.sym||h.n||'New holding')}</b>${h.sym?' · '+esc(h.n):''}</p>
 <div class="sums">${li('Date',day(TR.date||TODAYISO)+(TR.date===TODAYISO?' (today)':'')+(TR.time?', '+TR.time:''))}${li(`${q>0?units(q,h):'0'} × ${m2(p,c)}`,m2(s.gross,c))}${li('Fees and taxes',(sell?'−':'+')+m2(s.fee,c))}${li(sell?'You receive':'Total cost',`<span class="em">${m2(s.total,c)}</span>`)}${TR.by==='money'&&s.left>.005?li('Left over',m2(s.left,c)):''}</div>
 <div class="sums">${sell?(q>0?li('Profit on this sale',gain(profit,c,part)):'')+li('Units left',q>0&&Math.abs(after)<1e-9?'0, moves to Closed':units(Math.max(0,after),h)):(now.u?li('Units held',`${units(now.u,h)} → ${units(after,h)}`)+li('Average cost',`${m2(now.avg,c)} → ${m2(avg,c)}`):li('Average cost',m2(avg,c)+' with fees'))}${TR.own&&!sell?li('Accounts','No money is taken'):a?li(esc(a.n),`${m2(a.b,c)} → ${m2(sell?a.b+s.total:a.b-s.total+(s.mv?s.mv.got:0),c)}`):''}</div>
 ${s.mv?`<div class="sums">${li('Moved in from '+esc(A[s.mv.from].n),m2(s.mv.sent+s.mv.fee+s.mv.tcs,A[s.mv.from].c))}${s.mv.x&&s.mv.sent?li('Real rate',`₹${((s.mv.sent+s.mv.fee)/s.mv.got).toFixed(2)} per dollar`):''}</div>`:''}${a&&s.short>(s.mv?s.mv.got:0)+.005?`<div class="check" style="display:block">${esc(a.n)} is ${m2(s.short-(s.mv?s.mv.got:0),c)} short.${!s.mv&&a.k==='Brokerage'?' <button type="button" class="btn small" style="margin-top:8px" data-topup>I moved money in for this</button>':''}</div>`:''}
 <p class="sub" style="margin-top:12px">${sell?'The sale is added to your ledger as an investment, not income.':'Added to your ledger as an investment, not spending.'}</p>
 <button type="button" class="btn go" data-tsave ${s.err?'disabled':''}>${sell?'Save sale':'Save purchase'}</button>${s.err?`<p class="sub" style="margin-top:8px" role="status">${s.err}</p>`:''}`}
/* Searching shows what you hold, funds found by name, and the typed word as a ticker. */
function results(){
 const q=TR.find.trim().toLowerCase();if(!q)return '<p class="sub" style="margin-top:10px">Type a fund’s name, or a share’s ticker such as TCS or AAPL.</p>';
 const held=active().filter(h=>!h.manual&&(h.sym+' '+h.n).toLowerCase().includes(q)),old=closed().map(h=>h.sym),words=q.split(/\s+/),found=CATALOG.map((x,i)=>[x,i]).filter(([x])=>{const t=(x.sym+' '+x.n).toLowerCase();return words.every(w=>t.includes(w))}).slice(0,12),tick=/^[a-z0-9.&-]{1,15}$/.test(q)?q.toUpperCase():'';
 return held.map(h=>`<button type="button" class="res" data-tmore="${h.id}"><span><b>${esc(h.sym||h.n)}</b> <span class="sub">${h.sym?esc(h.n):''}</span></span><span class="chip ok">${PEOPLE.length>1?esc(pName(own(h),true))+' holds this':'You hold this'}: buy more</span></button>`).join('')+found.map(([x,i])=>`<button type="button" class="res" data-tpick="${i}"><span><b>${esc(x.sym||x.n)}</b> <span class="sub">${!x.sym||x.sym===x.n?'':esc(x.n)+' · '}${esc(x.ex)}${old.includes(x.sym)?' · held before':''}</span></span>${x.px?`<b class="mono">${m2(x.px,x.c)}</b>`:''}</button>`).join('')+(tick&&!found.some(([x])=>x.sym===tick)?`<p class="sub" style="margin-top:12px">Use <b>${esc(tick)}</b> as a ticker:</p><div class="pills" style="margin-top:6px">${[['NSE','Stock','Indian stock'],['NSE','ETF','Indian ETF'],['US','Stock','US stock'],['US','ETF','US ETF']].map(([ex,t,l])=>`<button type="button" class="pill" data-tickas="${esc(tick)},${ex},${t}">${l}</button>`).join('')}</div>`:'')+`<p class="sub" style="margin-top:12px">${navigator.onLine?'Fund names are looked up at mfapi.in, a free public list. Only the words you type here are sent.':'You’re offline, so funds can’t be looked up. You can still enter it yourself.'}</p>`}

const goodHead=(h,extra='')=>`<div class="picked"><span class="ico">${ic(isProp(h)?'home':'hold')}</span><span class="g"><b>${esc(h.sym||h.n)}</b><span class="sub block">${h.sym?esc(h.n)+' · ':''}${h.t}${h.ex?' · '+h.ex:''}</span></span>${extra}<button type="button" class="btn small" data-tclear>Change</button></div>`;
Object.assign(V,{
holding(){
 const h=H.find(x=>x.id===hid);if(!h)return V.holdings();const p=pos(h),ln=LOANS.find(l=>l.id===h.loan);
 return head(esc(h.n),[h.sym,h.t,h.ex].filter(Boolean).join(' · '),`<div class="pills">${renBtn('h',h.id)}<button class="btn" data-go="holdings">← All investments</button></div>`)+`<div class="grid">${card('hero','',p.u?`<p class="sub">Current value</p><p class="big">${m2(p.v,h.c)}</p><p style="margin-top:6px">${gain(p.g,h.c,p.c)} if sold today</p><span class="facts wide">${fact('Units held',units(p.u,h)||'1')}${fact('Average cost',m2(p.avg,h.c))}${fact('Latest price',m2(h.px,h.c),h.at)}${fact('Profit already taken',(p.re<0?'−':'+')+m2(Math.abs(p.re),h.c))}</span>`:`<p class="sub">Closed. Final profit</p><p class="big">${p.re<0?'−':'+'}${m2(Math.abs(p.re),h.c)}</p><p class="sub" style="margin-top:6px">Sold completely on ${day(h.tr.at(-1).d)}</p>`)}
 <div class="card" style="padding:14px 20px"><div class="pills">${isProp(h)?'':`<button class="btn pri" data-tmore="${h.id}">${p.u?'Buy more':'Buy again'}</button>`}${p.u?`<button class="btn" data-tsell="${h.id}">Sell</button>${h.manual?`<button class="btn" data-value="${h.id}">Update value</button>`:`<button class="btn" data-refresh>Refresh price</button><button class="btn" data-value="${h.id}">Type a price</button>`}`:''}</div></div>
 ${p.u&&!isProp(h)?card('','How this is worked out',`<p class="fx mono" style="margin:0"><b>ƒ</b> bought ${units(sum(h.tr.filter(t=>t.k==='buy'),t=>t.q),h)} − sold ${units(sum(h.tr.filter(t=>t.k==='sell'),t=>t.q),h)} = ${units(p.u,h)}<br><b>ƒ</b> ${units(p.u,h)} × ${m2(h.px,h.c)} = ${m2(p.v,h.c)}</p>`):''}
 ${h.fees?card(ln?'s6':'','What it cost',[['Price',h.tr[0].p],...h.fees].map(([n,a])=>`<div class="sum"><span>${esc(n)}</span><b>${inr(a)}</b></div>`).join('')+`<div class="sum tot"><span>Total cost</span><b>${inr(h.tr[0].p+h.tr[0].fee)}</b></div>`):''}
 ${ln?card('s6','Your share',shareLines(p.v,ln)+`<button class="btn small" style="margin-top:12px" data-loan="${ln.id}">Open the loan</button>`):''}
 ${card('','Ledger',`<div class="scroll"><table><tr><th>Date</th><th>Type</th><th class="n">Units</th><th class="n">Price</th><th class="n">Fees</th><th class="n">Total</th><th>Account</th><th class="n">Held after</th><th></th></tr>${[...h.tr].reverse().map(t=>`<tr><td>${day(t.d)}${t.tm?`<br><span class="sub">${t.tm}</span>`:''}</td><td><span class="chip ${t.k==='sell'?'warn':'ok'}">${t.k==='sell'?'Sold':'Bought'}</span></td><td class="n">${t.k==='sell'?'−':'+'}${units(t.q,h)||1}</td><td class="n">${m2(t.p,h.c)}</td><td class="n">${m2(t.fee,h.c)}</td><td class="n">${m2(t.k==='sell'?t.q*t.p-t.fee:t.q*t.p+t.fee,h.c)}</td><td>${esc(A[t.ac]?.n||'Already owned')}</td><td class="n">${units(t.held,h)||t.held}</td>${fixBtn('h',h.id,h.tr.indexOf(t))}</tr>`).join('')}</table></div>`)}</div>`},
trade(){
 if(!TR)TR={mode:null,date:TODAYISO,units:'',money:'',p:'',fee:'',find:'',by:'units',time:''};
 const h=inst(),sell=TR.mode==='sell',f=(l,k,x='')=>`<label class="field">${l}<input ${MONEY} data-tr="${k}" value="${esc(TR[k])}" ${h?.c==='USD'?'data-cur="USD"':''} ${x}></label>`,cur=h?.c==='USD'?'$':'₹';
 let what='';
 if(TR.mode==='new')what=TR.pick?goodHead(TR.pick,`<span class="mono">${m2(TR.pick.px,TR.pick.c)}</span>`):TR.man?`<div class="form"><label class="field">Name<input data-tr="mn" value="${esc(TR.mn)}" placeholder="Gold coins"></label><label class="field">Type<select data-tr="mt">${['Gold','Crypto','Stock','Mutual fund','Other'].map(x=>`<option ${x===TR.mt?'selected':''}>${x}</option>`).join('')}</select></label><label class="field">Currency<select data-tr="mc">${CUR.map(([v,t])=>`<option value="${v}" ${v===TR.mc?'selected':''}>${t}</option>`).join('')}</select></label></div><button type="button" class="btn small" style="margin-top:12px" data-tclear>Search instead</button>`:`<label class="field">Ticker or name<input id="tfind" data-tr="find" value="${esc(TR.find)}" placeholder="TCS" autocomplete="off"></label><p class="sub" style="margin-top:8px">What you type here is looked up at mfapi.in, a free list of mutual funds. Nothing else about you is sent.</p><div id="tres">${results()}</div><button type="button" class="btn small" style="margin-top:12px" data-tman>Not listed? Enter it myself</button>`;
 else if(TR.mode)what=h?goodHead(h,`<span style="text-align:right"><b>${units(pos(h).u,h)||'1 property'}</b><span class="sub block">${m2(pos(h).v,h.c)}</span></span>`):active().filter(x=>sell||!isProp(x)).map(x=>`<button type="button" class="res" data-thold="${x.id}"><span><b>${esc(x.sym||x.n)}</b> <span class="sub">${x.sym?esc(x.n):x.t}</span></span><span style="text-align:right"><b>${units(pos(x).u,x)||'1'}</b><span class="sub block">${m2(pos(x).v,x.c)}</span></span></button>`).join('');
 const accts=h?payFor(h):[];
 return head('New investment entry','Record what you already did in your brokerage app.','<button class="btn" data-go="holdings">← All investments</button>')+`<div class="duo"><div>
 ${step(1,'What did you do?',`<div class="choices">${choice('data-tm="new"',TR.mode==='new','hold','Bought something new','First time buying it')}${choice('data-tm="more"',TR.mode==='more','swap','Bought more','Add to something you hold')}${choice('data-tm="sell"',sell,'cash','Sold','Part or all of a holding')}</div><p class="sub" style="margin:14px 0 8px">Something else?</p><div class="pills"><button type="button" class="pill" data-fixnew="">FD, scheme or bond</button><button type="button" class="pill" data-asset="property">Property</button><button type="button" class="pill" data-asset="vehicle">Car or bike</button></div>`)}
 ${TR.mode?step(2,{new:'What did you buy?',more:'Which one did you add to?',sell:'Which one did you sell?'}[TR.mode],what):''}
 ${h?step(3,'How much?',`<div class="pills" role="group" aria-label="Enter by" style="margin-bottom:14px"><button type="button" class="pill" data-tby="units" aria-pressed="${TR.by==='units'}">${h.u==='g'?'Grams':'Units'}</button><button type="button" class="pill" data-tby="money" aria-pressed="${TR.by==='money'}">Amount in ${cur}</button></div><div class="form">${TR.by==='units'?f(h.u==='g'?'Grams':'Number of units','units','placeholder="100"'):f(`Amount (${cur})`,'money','placeholder="10,000"')}${f(`Price per ${h.u==='g'?'gram':'unit'} (${cur})`,'p')}${f(`Fees and taxes (${cur})`,'fee','placeholder="0"')}</div>${sell?`<div class="pills" style="margin-top:12px"><button type="button" class="pill" data-tpct=".25">Sell 25%</button><button type="button" class="pill" data-tpct=".5">Sell half</button><button type="button" class="pill" data-tpct="1">Sell all</button></div>`:''}${h.px?`<p class="sub" style="margin-top:12px">Latest price ${m2(h.px,h.c)}, ${h.at}. Change it to the price on your brokerage app.</p>`:''}`)
 +step(4,sell?'When, and where did the money go?':'When, and which brokerage?',`<div class="form">${dateBox('tr',TR.date)}<label class="field">Time (optional)<input type="time" data-tr="time" value="${TR.time}"></label></div>${TR.own&&!sell?'':`<div class="field" style="margin-top:14px">${sell?'Money received in':'Paid from'}</div><div class="choices" style="margin-top:6px">${accts.map(([i,a])=>choice(`data-tac="${i}"`,TR.ac===i,a.k==='Brokerage'?'hold':'bank',esc(a.n),`${a.k} · ${m2(a.b,a.c)}${ownTag(a)}`)).join('')}${choice('data-newbroker',false,'more','Add a brokerage','Groww, Zerodha, Upstox…')}</div>`}${sell||TR.own||A[TR.ac]?.k!=='Brokerage'?'':moveBox()}${sell?'':`<label class="check"><input type="checkbox" data-tr="own" ${TR.own?'checked':''}> <span>I bought this before using LedgerLab. Don’t take money from an account.</span></label>${TR.own&&TR.mode==='new'?`<div style="margin-top:12px">${belongs(TR.o,'data-tr="o"')}</div>`:''}`}`):''}
 </div><aside class="card hero stick" id="tsum" aria-live="polite">${tradeSummary()}</aside></div>`},
asset(){
 if(!AS)AS={kind:'property',o:ME,n:'',sub:'Flat',price:'',val:'',date:TODAYISO,pay:'cash',ac:live('sal'),lamt:'',lr:'',ly:'',lday:'5',lfrom:'',lold:LOANS[0]?.id,fees:[{n:'Broker',a:''}]};
 const pr=AS.kind==='property',f=(l,k,ph='',x=MONEY)=>`<label class="field">${l}<input ${x} data-as="${k}" value="${esc(AS[k])}" placeholder="${ph}"></label>`;
 return head(pr?'Add a property':'Add a car or bike',pr?'Counted as an investment.':'Counted as spending. What you could sell it for still counts in your net worth.',pr?'<button class="btn" data-go="holdings">← All investments</button>':'<button class="btn" data-go="accounts">← All accounts</button>')+`<div class="duo"><div>
 ${step(1,'What is it?',`<div class="choices">${choice('data-asset="property"',pr,'home','Property','An investment')}${choice('data-asset="vehicle"',!pr,'car','Car or bike','Spending, with a resale value')}</div><div class="form" style="margin-top:14px"><label class="field">Name<input data-as="n" value="${esc(AS.n)}" placeholder="${pr?'Pune flat':'Family car'}"></label><label class="field">Type<select data-as="sub">${(pr?['Flat','House','Land','Shop or office','Other']:['Car','Bike','Scooter','Other']).map(x=>`<option ${x===AS.sub?'selected':''}>${x}</option>`).join('')}</select></label>${belongs(AS.o,'data-as="o"')}</div><label class="check"><input type="checkbox" data-as="own" ${AS.own?'checked':''}> <span>I already own this. Don’t record new spending or take money from an account.</span></label>`)}
 ${step(2,'Price and value',`<div class="form">${f(pr?'Purchase price (₹)':'Price paid (₹)','price',pr?'65,00,000':'12,00,000')}${f(pr?'Worth today (₹)':'Could sell for today (₹)','val','Same as the price')}</div><div style="margin-top:14px">${dateBox('as',AS.date)}</div>`)}
 ${step(3,'Fees and extra payments',`<div id="fees">${feeRows()}</div><button type="button" class="btn small" data-feeadd>Add another</button>`)}
 ${step(4,'How was it paid for?',`<div class="choices">${choice('data-pay="cash"',AS.pay==='cash','cash','No loan','All from my account')}${choice('data-pay="new"',AS.pay==='new','loan','New loan','I’ll add it here')}${LOANS.length?choice('data-pay="old"',AS.pay==='old','swap','Existing loan','Already in my Loans'):''}</div>
 ${AS.pay==='new'?`<div class="form" style="margin-top:14px">${f(AS.own?'Loan left (₹)':'Loan amount (₹)','lamt','50,00,000')}${f('Rate (% a year)','lr','8.5')}${f(AS.own?'Years left':'Years','ly','20')}${f('EMI day (1–28)','lday','5')}${f('Lender (optional)','lfrom','','')}</div>`:''}${AS.pay==='old'?`<label class="field" style="margin-top:14px">Which loan?<select data-as="lold">${LOANS.map(l=>`<option value="${l.id}" ${l.id===AS.lold?'selected':''}>${esc(l.n)}, ${inr(l.left)} left</option>`).join('')}</select></label>`:''}
 ${AS.own?'':`<label class="field" style="margin-top:14px">${AS.pay==='cash'?'Paid from':'Rest paid from'}<select data-as="ac">${payFrom('INR').reverse().map(([i,a])=>`<option value="${i}" ${i===AS.ac?'selected':''}>${esc(a.n)}, ${inr(a.b)}</option>`).join('')}</select></label>`}`)}
 </div><aside class="card hero stick" id="asum" aria-live="polite">${assetSummary()}</aside></div>`}
});
const feeRows=()=>AS.fees.map((x,i)=>`<div class="fee"><input aria-label="Name of charge ${i+1}" data-fn="${i}" value="${esc(x.n)}" placeholder="Stamp duty"><input aria-label="Amount of charge ${i+1} in rupees" ${MONEY} data-fa="${i}" value="${esc(x.a)}" placeholder="0"><button type="button" class="btn small" data-feedel="${i}" aria-label="Remove ${esc(x.n||'charge')}">✕</button></div>`).join('');
const shareLines=(v,l)=>{const left=typeof l==='number'?l:l.left,d=v-left;return `<div class="sum"><span>Could sell for</span><b>${inr(v)}</b></div><div class="sum"><span>Loan left</span><b>−${inr(left)}</b></div><div class="sum tot"><span>${d<0?'Debt left if you sold it':'Yours if you sold it'}</span><b class="${d<0?'neg':'pos'}">${inr(Math.abs(d))}</b></div>`};
function assetSums(){
 const price=N(AS.price),val=N(AS.val)||price,fees=AS.fees.map(x=>[clean(x.n)||'Other charge',N(x.a)]).filter(x=>x[1]>0),F=sum(fees,x=>x[1]),total=price+F,old=AS.pay==='old'?LOANS.find(l=>l.id===AS.lold):null,months=Math.round(N(AS.ly)*12),lamt=AS.pay==='new'?N(AS.lamt):0;
 const from=old?old.P0:lamt,debt=old?old.left:lamt,cash=AS.own?0:total-from,a=A[AS.ac],E=lamt&&months?Math.ceil(emi(lamt,N(AS.lr),months)):0,n=clean(AS.n);let err='';
 if(!n)err='Give it a name.';else if([...H,...THINGS].some(x=>own(x)===(AS.o||ME)&&x.n.toLowerCase()===n.toLowerCase()))err=esc(takenMsg(n,AS.o||ME));else if(/\d(?:[\s-]?\d){7,}/.test(n))err='Use a simple name, not a registration or document number.';
 else if(!(price>0))err='Enter the price.';else if(AS.pay==='new'&&!lamt)err='Enter the loan amount.';else if(AS.pay==='new'&&!(N(AS.lr)>0&&N(AS.lr)<=100))err='Enter the loan’s yearly rate.';else if(AS.pay==='new'&&!(months>0&&months<=600))err='Enter how many years the loan lasts.';else if(AS.pay==='new'&&!(N(AS.lday)>=1&&N(AS.lday)<=28&&N(AS.lday)%1===0))err='Enter an EMI day from 1 to 28.';else if(cash<0)err='The loan is more than the total cost.';else if(!AS.date||AS.date>TODAYISO)err='The date cannot be in the future.';
 return{price,val,fees,F,total,old,months,lamt,from,debt,cash,a,E,n,err}}
function assetSummary(){
 const s=assetSums(),pr=AS.kind==='property',li=(k,v)=>`<div class="sum"><span>${k}</span><b>${v}</b></div>`;
 return `<p class="sub">Total cost</p><p class="big" style="font-size:30px">${inr(s.total)}</p><div class="sums">${li('Price',inr(s.price))}${s.fees.map(([n,a])=>li(esc(n),inr(a))).join('')}</div>
 <div class="sums">${s.from?li(s.old?esc(s.old.n):'New loan',inr(s.from)):''}${AS.own?li('Accounts','No money is taken'):li('From '+esc(s.a.n),inr(Math.max(0,s.cash)))}${AS.own?'':li('Balance after',inr(s.a.b-Math.max(0,s.cash)))}</div>
 <p class="check" style="display:block">${s.old?`Linked to <b>${esc(s.old.n)}</b>. No second loan is created.`:AS.pay==='new'?s.E?`A new loan is added to Loans: <b>${inr(s.E)}</b> a month for ${span(s.months)}.`:'Fill in the loan to see its EMI.':'No loan. If you borrowed for this, choose a loan in step 4.'}</p>
 <div class="sums">${shareLines(s.val,s.debt)}</div>${!AS.own&&s.cash>s.a.b?`<p class="sub" style="margin-top:10px">${esc(s.a.n)} doesn’t have enough. You can save, but check the balance.</p>`:''}
 <p class="sub" style="margin-top:12px">${AS.own?'Only its value and loan are added to your net worth.':pr?'Saved as an investment. The fees are part of its cost.':`Saved as ${inr(s.total)} of spending. The ${inr(s.val)} resale value counts in your net worth.`}</p>
 <button type="button" class="btn go" data-asave ${s.err?'disabled':''}>Save ${pr?'property':'vehicle'}</button>${s.err?`<p class="sub" style="margin-top:8px" role="status">${s.err}</p>`:''}`}

const post=(d,n,g,c,a,ac,t,more={})=>{if(a>0){T.push({...onDay(d),n,g,c:catNow(g,c),a,ac,t,base:conv(a,A[ac].c),...more,w:more.w||own(A[ac])});sortT()}};
function saveTrade(){
 const s=sums();if(s.err)return;let h=s.h;
 if(TR.mode==='new'){const o=TR.own?TR.o||ME:A[TR.ac].o||'hh',again=H.find(x=>(x.o||'hh')===o&&((h.sym&&x.sym===h.sym)||x.n.toLowerCase()===h.n.toLowerCase()));if(again)h=again;else{h={...h,o,id:uid('h'),tr:[]};if(h.manual||!h.px){h.px=s.p;h.at=day(TR.date)}H.push(h)}}
 if(s.mv)doMove({...s.mv,d:TR.date});
 const own=TR.own&&!s.sell;
 h.tr.push({d:TR.date,tm:TR.time,k:s.sell?'sell':'buy',q:s.q,p:s.p,fee:s.fee,ac:own?null:TR.ac});h.tr.sort(byWhen);
 if(!own){s.a.b+=s.sell?s.total:-s.total;post(TR.date,`${s.sell?'Sold':'Bought'} ${units(s.q,h)} ${h.sym||h.n}`,'Investment',s.sell?'Sell':'Buy',s.total,TR.ac,'move',{src:h.tr.find(t=>t.d===TR.date&&t.q===s.q&&t.p===s.p&&t.k===(s.sell?'sell':'buy')&&!T.some(r=>r.src===t)),own:h})}
 recalc();hid=h.id;ht='active';tab=h.t==='Gold'?'prop':'market';const done=!pos(h).u;go('holding');scrollTo(0,0);toast(done?`${h.sym||h.n} sold completely. Moved to Closed`:s.sell?'Sale saved':'Purchase saved')}
function saveAsset(){
 const s=assetSums();if(s.err)return;const pr=AS.kind==='property',id=uid('p');let loan=s.old?.id;
 if(AS.pay==='new'){loan='l'+id;const l=makeLoan({id:loan,o:AS.o,n:s.n+' loan',from:clean(AS.lfrom)||'Lender not set',P0:s.lamt,r:N(AS.lr),months:s.months,paid:0,day:N(AS.lday),base:nextDay(N(AS.lday)).slice(0,7)});LOANS.push(l);}
 if(!AS.own)s.a.b-=s.cash;
 if(pr){tab='prop';H.push({id,o:AS.o,n:s.n,sym:'',t:'Property',c:'INR',u:'',px:s.val,at:day(TODAYISO),manual:1,fees:s.fees,loan,newLoan:AS.pay==='new',tr:[{d:AS.date,k:'buy',q:1,p:s.price,fee:s.F,ac:AS.own?null:AS.ac,cash:s.cash}]});if(!AS.own){post(AS.date,'Bought '+s.n,'Investment','Property',s.cash,AS.ac,'move',{src:H.at(-1).tr[0],own:H.at(-1)})}hid=id}
 else{THINGS.push({id,o:AS.o,n:s.n,k:AS.sub,paid:s.total,value:s.val,loan,d:AS.date,newLoan:AS.pay==='new',cash:s.cash});if(!AS.own)post(AS.date,s.n,'Transport','Vehicle purchase',s.total,AS.ac,'out',{big:1,keep:s.val,car:THINGS.at(-1),w:AS.o})}
 recalc();go(pr?'holding':'accounts');scrollTo(0,0);toast(`${s.n} added${AS.pay==='new'?' with its loan':''}`)}
function openValue(id){const h=H.find(x=>x.id===id),t=THINGS.find(x=>x.id===id),x=h||t;$('#dlg').innerHTML=`<h1>Update value</h1><p class="sub" style="margin:4px 0 16px">${esc(x.n)}. An estimate is fine.</p><form id="vf" data-id="${id}"><label class="field">${h?`Worth today per ${h.u==='g'?'gram':h.u||'property'} (${h.c==='USD'?'$':'₹'})`:'Could sell for today (₹)'}<input name="v" ${MONEY} value="${grp(h?h.px:t.value)}" required></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`;$('#dlg').showModal()}
function saveValue(f){const h=H.find(x=>x.id===f.dataset.id),t=THINGS.find(x=>x.id===f.dataset.id),n=N(f.v.value);if(!(n>0))return;if(h){h.px=n;h.at=day(TODAYISO)}else t.value=n;recalc();$('#dlg').close();go(page);toast('Value updated')}
const thingCard=t=>{const l=LOANS.find(x=>x.id===t.loan);return card('s4','',`<div class="cardhead"><div><h2>${esc(t.n)}</h2><p class="sub">${t.k} · paid ${inr(t.paid)}${ownTag(t)}</p></div><span class="ico">${ic('car')}</span></div>${l?shareLines(t.value,l):`<p class="val">${inr(t.value)}</p><p class="sub">could sell for today</p>`}<div class="pills" style="margin-top:12px"><button class="btn small" data-value="${t.id}">Update value</button><button class="btn small" data-sellcar="${t.id}">Sell</button>${renBtn('t',t.id,1)}</div>`)};

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset,re=()=>go('trade'),ra=()=>go('asset');
 if('inv'in d){goTrade(d.inv||null)}
 else if(d.hid){hid=d.hid;go('holding');scrollTo(0,0)}
 else if(d.ht){ht=d.ht;go('holdings')}
 else if('refresh'in d)refreshPrices();
 else if(d.value)openValue(d.value);
 else if(d.tmore)goTrade('more',d.tmore);
 else if(d.tsell)goTrade('sell',d.tsell);
 else if(d.tm){const k=TR.date,ac=TR.ac;goTrade(d.tm);TR.date=k;TR.ac=ac;if(d.tm==='new')$('#tfind')?.focus()}
 else if(d.thold){chooseHolding(d.thold);re()}
 else if(d.tpick)pickFound(CATALOG[d.tpick]);
 else if('tman'in d){TR.man=true;setInst({c:TR.mc});re()}
 else if('tclear'in d){TR.pick=null;TR.man=false;TR.id=null;TR.units=TR.money='';re()}
 else if(d.tby){TR.by=d.tby;re();$(`[data-tr=${d.tby}]`).focus()}
 else if(d.tpct){const h=inst(),u=pos(h).u*d.tpct;TR.by='units';TR.units=grp(whole(h)&&+d.tpct<1?Math.max(1,Math.floor(u)):Math.round(u*1e4)/1e4,h.c);re()}
 else if(d.trday){TR.date=d.trday;re()}
 else if(d.tac){TR.ac=d.tac;TR.top=false;re()}
 else if('newbroker'in d){after='trade';openNew('broker');$('#af').c.value=inst().c;if(inst().tr)$('#af').o.value=own(inst())}
 else if('tsave'in d)saveTrade();
 else if(d.asset){if(page==='asset'&&AS.kind===d.asset)return;if($('#dlg').open)$('#dlg').close();goAsset(d.asset)}
 else if(d.pay){AS.pay=d.pay;ra()}
 else if(d.asday){AS.date=d.asday;ra()}
 else if('feeadd'in d){AS.fees.push({n:'',a:''});$('#fees').innerHTML=feeRows();$(`[data-fn="${AS.fees.length-1}"]`).focus()}
 else if(d.feedel){AS.fees.splice(d.feedel,1);$('#fees').innerHTML=feeRows();$('#asum').innerHTML=assetSummary()}
 else if('asave'in d)saveAsset()});
document.addEventListener('input',e=>{const t=e.target,d=t.dataset;
 if(d.tr&&t.type!=='checkbox'){TR[d.tr]=t.value;if(d.tr==='find')$('#tres').innerHTML=results();else if(d.tr!=='date')$('#tsum').innerHTML=tradeSummary()}
 if(d.as&&t.type!=='checkbox'&&d.as!=='date'){AS[d.as]=t.value;$('#asum').innerHTML=assetSummary()}
 if(d.fn){AS.fees[d.fn].n=t.value;$('#asum').innerHTML=assetSummary()}
 if(d.fa){AS.fees[d.fa].a=t.value;$('#asum').innerHTML=assetSummary()}});
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;
 if(d.tr==='top'){TR.top=t.checked;go('trade')}
 else if(d.tr==='own'){TR.own=t.checked;go('trade')}
 else if(d.tr==='mc'){setInst({c:TR.mc});go('trade')}
 else if(d.tr==='mt'||(d.tr==='date'&&t.value))go('trade');
 if(d.as==='own'){AS.own=t.checked;go('asset')}
 else if(d.as==='date'&&t.value){AS.date=t.value;go('asset')}});
