/* ---------- Explore: tap a number to see what is inside it ---------- */
/* cmp: how many months back to compare with. by and win: set only while looking at an earlier month. */
const EX={k:'save',path:[],per:'month',prop:true,cmp:1,by:null,win:null};
const LOOKAT={save:['Savings','hold','What you hold today'],debt:['Debt','cards','What you owe today'],inc:['Income','cash','What came in'],sp:['Spending','cat','What went out']},USE=['Card use','cards','What you bought on cards'],lookAt=k=>LOOKAT[k]||USE,isFlow=k=>k!=='save'&&k!=='debt';
const KGROUP={Stock:'Stocks',ETF:'ETFs','Mutual fund':'Mutual funds',Gold:'Gold','Fixed deposit':'Fixed deposits','Recurring deposit':'Fixed deposits','Government bond':'Government bonds','LIC savings policy':'LIC and savings policies',PPF:'PPF and pension',NPS:'PPF and pension','Sukanya Samriddhi':'PPF and pension','Senior Citizen Savings':'Post office schemes','Monthly Income Scheme':'Post office schemes',NSC:'Post office schemes','Kisan Vikas Patra':'Post office schemes'};
/* A branch: a name, and either more branches or something to open. */
const twig=(n,kids,more={})=>({n,v:sum(kids,x=>x.v),kids:kids.filter(x=>x.v>.5).sort((a,b)=>b.v-a.v),...more});
const split=(l,key,make)=>[...l.reduce((m,x)=>m.set(key(x),[...(m.get(key(x))||[]),x]),new Map())].map(([n,xs])=>make(n,xs));
const exMonths=()=>EX.win?[EX.win.ym]:EX.per==='month'?[NOWYM]:lastMonths(6),exRows=f=>exMonths().flatMap(m=>inMonth(m,f)).filter(t=>!EX.win||t.d<=EX.win.to),entryCount=l=>l.length+(l.length===1?' entry':' entries');
/* A branch or item is followed by its key, because names can change. */
const idOf=c=>c.key||c.n,theirAccounts=()=>Object.getOwnPropertyNames(A).filter(i=>!FULL||own(A[i])===VIEW);
/* What each thing was worth, in rupees: today, or in the month being looked at. */
const worthNow=()=>{const m={},add=(k,v)=>{if(Math.abs(v)>=.5)m[k]=c2r(v)};theirAccounts().forEach(i=>add('a:'+i,conv(A[i].b,A[i].c)));H.forEach(h=>{const p=pos(h);if(p.u>0)add('h:'+h.id,conv(p.v,h.c))});DEP.forEach(x=>add('d:'+x.id,fixVal(x)));LOANS.forEach(l=>add('l:'+l.id,l.left));PEND.forEach(p=>add('p:'+p.id,conv(p.got,A[p.to].c)));return m};
/* Things that were removed since then, so an old total still adds up. Whose they were is no longer known. */
function goneSince(debt){if(!EX.by||FULL)return[];const has=k=>({a:()=>!!A[k.slice(2)],h:()=>H.some(x=>x.id===k.slice(2)),d:()=>DEP.some(x=>x.id===k.slice(2)),l:()=>LOANS.some(x=>x.id===k.slice(2)),p:()=>false})[k[0]]?.();return Object.entries(EX.by).filter(([k,v])=>!has(k)&&(k[0]==='l'||v<0)===debt).map(([k,v])=>({key:k,n:k[0]==='p'?'Arrived':'Removed',v:Math.abs(v)}))}
const TREE={
 save(){
  const by=EX.by||worthNow(),at=k=>by[k]||0,gone=goneSince(false);
  /* Overpaid cards and money on its way are yours too. With vehicles added and debt taken off, this is your net worth. */
  return twig('Savings',[
   twig('Cash and bank',theirAccounts().map(id=>{const a=A[id];return{key:'a:'+id,n:a.n,sub:(a.lim?'Paid more than owed':a.k)+(a.c==='USD'?' · '+usd(a.b):''),v:Math.max(0,at('a:'+id)),go:'data-go="accounts"'}})),
   ...split(H.filter(h=>at('h:'+h.id)>0&&(EX.prop||h.t!=='Property')),h=>KGROUP[h.t]||h.t,(g,l)=>twig(g,l.map(h=>{const p=pos(h);return{key:'h:'+h.id,n:h.n,sub:(h.sym?h.sym+' · ':'')+(p.g>=0?'up ':'down ')+m2(Math.abs(Math.round(p.g)),h.c)+' since you bought',v:at('h:'+h.id),go:`data-hid="${h.id}"`}}))),
   ...split(DEP.filter(x=>at('d:'+x.id)>0),x=>KGROUP[x.type]||'Other schemes',(g,l)=>twig(g,l.map(x=>({key:'d:'+x.id,n:x.n,sub:x.end?'until '+day(x.end):x.type,v:at('d:'+x.id),go:`data-xid="${x.id}"`})))),
   twig('On the way',[...PEND.map(p=>({key:'p:'+p.id,n:'To '+A[p.to].n,sub:'sent '+day(p.d),v:at('p:'+p.id),go:'data-go="accounts"'})),...gone.filter(x=>x.key[0]==='p')]),
   twig('No longer listed',gone.filter(x=>x.key[0]!=='p'))])},
 debt(){
  const by=EX.by||worthNow(),owed=i=>Math.max(0,-(by['a:'+i]||0)),ids=theirAccounts().filter(i=>owed(i)>0),one=id=>{const a=A[id],more={key:'a:'+id,card:id,sub:pct(-a.b/a.lim)+' of the limit used',go:'data-go="accounts"'};if(EX.by)return{n:a.n,v:owed(id),...more};const s=a.sd?stmt(id):{due:-a.b,fresh:0,by:a.next},late=s.due>0&&s.by<TODAYISO;return twig(a.n,[
   {n:late?'Overdue':a.sd?'On the last bill':'Owed',sub:s.due?'due '+short(s.by):'',v:conv(s.due,a.c),go:`data-pay-key="a:${id}"`,warn:late},{n:'Bought since then',sub:'on the next bill',v:conv(s.fresh,a.c),go:`data-stmt="${id}"`}],more)};
  return twig('Debt',[
   twig('Overdrawn accounts',ids.filter(i=>!A[i].lim).map(i=>({key:'a:'+i,n:A[i].n,sub:A[i].k,v:owed(i),go:'data-go="accounts"'}))),
   twig('Credit cards',split(ids.filter(i=>A[i].lim),i=>A[i].bank||'Bank not set',(n,l)=>twig(n,l.map(one),{sub:l.length+(l.length===1?' card':' cards')}))),
   twig('Loans',split(LOANS.filter(l=>by['l:'+l.id]>0),l=>l.from||'Lender not set',(n,l)=>twig(n,l.map(x=>({key:'l:'+x.id,n:x.n,sub:`${x.r}% a year · ${x.emis} EMIs left`,v:by['l:'+x.id],go:`data-loan="${x.id}"`}))))),
   twig('No longer listed',goneSince(true))])},
 use(){return twig('Card use',split(exRows(()=>spendRows().filter(t=>A[t.ac]?.lim)),t=>t.ac,(id,l)=>twig(A[id].n,split(l,t=>t.c,(c,xs)=>({n:c,sub:entryCount(xs),v:sum(xs,x=>x.base),rows:xs})),{key:'a:'+id,card:id})))},
 inc(){
  const src=t=>t.c==='Interest'?'Interest':t.c==='Dividends'?'Dividends':t.c==='Salary'||t.c==='Bonus'?'Salary':'Other income';
  return twig('Income',split(exRows(()=>MT().filter(t=>t.t==='in')),src,(n,l)=>twig(n,split(l,t=>t.n.replace(/^Interest: /,''),(m,xs)=>({n:m,sub:entryCount(xs),v:sum(xs,x=>x.base),rows:xs})))))},
 sp(){return twig('Spending',split(exRows(spendRows),t=>t.g,(n,l)=>twig(n,split(l,t=>t.c,(m,xs)=>({n:m,sub:entryCount(xs),v:sum(xs,x=>x.base),rows:xs})))))}};
const exTone=k=>k==='debt'||k==='sp'||k==='use'?'warm':'';
/* Boxes sized by amount. Each cut splits what is left as evenly as it can, along the longer side. */
function boxes(l,x=0,y=0,w=100,h=100){
 if(!l.length)return[];if(l.length===1)return[{...l[0],x,y,w,h}];
 const t=sum(l,i=>i.v);let a=0,i=0;do a+=l[i++].v;while(i<l.length-1&&a+l[i].v/2<t/2);
 const f=a/t;
 return w*2.3>=h?[...boxes(l.slice(0,i),x,y,w*f,h),...boxes(l.slice(i),x+w*f,y,w*(1-f),h)]:[...boxes(l.slice(0,i),x,y,w,h*f),...boxes(l.slice(i),x,y+h*f,w,h*(1-f))]}
const boxOf=(b,t)=>`<button class="${b.i?'':'top'}" data-xin="${b.i}" style="left:${b.x}%;top:${b.y}%;width:calc(${b.w}% - 2px);height:calc(${b.h}% - 2px)" data-t="${esc(b.n)}\n${show(b.v)}, ${pct(b.v/t)}" aria-label="${esc(b.n)}, ${show(b.v)}">${b.w>12&&b.h>17?`<b>${esc(b.n)}</b>${b.h>24?`<span>${pct(b.v/t)}</span>`:''}`:''}</button>`;
const exMap=n=>{const t=sum(n.kids,c=>c.v);return n.kids.length<2?'':`<div class="xmap ${exTone(EX.k)}">${boxes(n.kids.map((c,i)=>({n:c.n,v:c.v,i}))).map(b=>boxOf(b,t)).join('')}</div>`};
const exSub=c=>c.sub||(c.kids?.length>1?c.kids.length+' inside':c.kids?.[0]?.n)||'';
const exList=(n,was)=>{const mx=n.kids[0]?.v||1;return n.kids.map((c,i)=>`<button class="xrow ${exTone(EX.k)}" ${c.kids?.length||c.rows||c.key?`data-xin="${i}"`:c.go||''}><span class="g"><b>${esc(c.n)}</b>${c.warn?' <span class="chip warn">Late</span>':''}<span class="sub block">${esc(exSub(c))}</span></span><span class="xbar"><i style="width:${Math.max(1.5,c.v/mx*100)}%"></i></span><span class="xamt"><b class="mono">${show(c.v)}</b><span class="sub block">${pct(c.v/n.v)}</span></span><span class="xchg">${was?chg(c.v,kidOf(was,c)?.v||0,EX.k):''}</span><span class="sub" aria-hidden="true">›</span></button>`).join('')};
const kidOf=(n,c)=>n?.kids?.find(x=>idOf(x)===idOf(c));
/* Walks down the chosen path. A branch that has gone (a loan paid off, say) just ends the walk. */
function exAt(){let n=TREE[EX.k]();const was=[n];for(const p of EX.path){const c=n.kids?.find(x=>idOf(x)===p);if(!c)break;was.push(n=c)}EX.path=was.slice(1).map(idOf);return was}
/* --- then and now --- */
const has=m=>SNAP[m]?.by;
/* Income and spending are compared up to the same day of the earlier month, because this month isn't over. */
function thenOf(k,ym=shiftYM(NOWYM,-EX.cmp),whole){
 if(isFlow(k)){const on=FULL?FULL.T:T;if(whole?!on.some(t=>t.ym===ym&&(t.t==='in'||t.t==='out')):!unscoped(()=>fullMonth(ym)))return null;
  const was=EX.win;EX.win={ym,to:whole||TODAY>=monthDays(NOWYM)?31:TODAY};try{return TREE[k]()}finally{EX.win=was}}
 if(!has(ym))return null;const was=EX.by;EX.by=SNAP[ym].by;try{return TREE[k]()}finally{EX.by=was}}
const goTo=(n,path)=>{for(const p of path){n=n?.kids?.find(x=>idOf(x)===p);if(!n)return null}return n};
const thenSays=k=>{const m=shiftYM(NOWYM,-EX.cmp),n=monthName(m);return isFlow(k)&&TODAY<monthDays(NOWYM)?`1–${Math.min(TODAY,monthDays(m))} ${n}`:isFlow(k)?n:'the end of '+n};
const by100=p=>{const v=Math.abs(p)*100;return(v<10?String(+v.toFixed(1)):String(Math.round(v)))+'%'};
/* Good and bad are said in colour, up and down by the arrow, so neither depends on the other. */
function chg(now,old,k){
 const d=now-old,good=k==='save'||k==='inc'?d>0:d<0;if(Math.abs(d)<.5||old>.5&&Math.abs(d/old)<.0005)return '<span class="chg same">No change</span>';
 if(old<.5)return `<span class="chg ${good?'good':'bad'}">${isFlow(k)?'Was '+show(0):'New'}</span>`;const p=d/old;
 return `<span class="chg ${good?'good':'bad'}"><span aria-hidden="true">${d>0?'▲':'▼'}</span><span class="sr">${d>0?'Up':'Down'}</span> ${p>9.99?Math.round(now/old)+' times':by100(p)}</span>`}
/* The pieces of two trees side by side, including any that only one of them has. */
const pairs=(n,o)=>[...new Map([...(n?.kids||[]),...(o?.kids||[])].map(c=>[idOf(c),c])).keys()].map(id=>{const a=n?.kids?.find(c=>idOf(c)===id),b=o?.kids?.find(c=>idOf(c)===id);return{id,c:a||b,a,b,now:a?.v||0,old:b?.v||0,d:(a?.v||0)-(b?.v||0)}}).sort((x,y)=>Math.abs(y.d)-Math.abs(x.d));
/* The single accounts, cards or categories inside a group. */
const singles=p=>p.c.key||p.c.rows||!(p.a?.kids?.length||p.b?.kids?.length)?[p]:pairs(p.a,p.b).flatMap(singles);
const exPast=()=>lastMonths(6).filter(m=>m!==NOWYM);
/* One small line per row: the last six months of it. */
function tinyLine(vals){if(vals.length<3)return '<span></span>';const mx=Math.max(...vals),mn=Math.min(...vals),x=i=>2+i*76/(vals.length-1),y=v=>mx===mn?12:22-(v-mn)/(mx-mn)*20;return `<svg class="tiny" viewBox="0 0 80 24" aria-hidden="true"><polyline points="${vals.map((v,i)=>x(i)+','+y(v)).join(' ')}" fill="none" stroke="var(--ink2)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(vals.length-1)}" cy="${y(vals.at(-1))}" r="2.5" fill="var(--ink)"/></svg>`}
function changedCard(n,old,path,cls){
 const k=EX.k,l=pairs(n,old).filter(p=>Math.abs(p.d)>=.5),pick=`<div class="pills" role="group" aria-label="Compare with">${[[1,'Last month'],[3,'3 months ago']].map(([c,t])=>`<button class="pill" data-xcmp="${c}" aria-pressed="${EX.cmp===c}">${t}</button>`).join('')}</div>`;
 if(!old)return EX.cmp===1?'':card('','What changed',`<p>There’s nothing saved from ${monthName(shiftYM(NOWYM,-EX.cmp))} to compare with yet.</p>`,pick);
 const now=n?.v||0,was=old.v,d=now-was,flat=Math.abs(d)<.5||was>.5&&Math.abs(d/was)<.03,all=pairs(n,old).flatMap(singles),moved=all.filter(p=>p.old>.5&&Math.abs(p.d/p.old)>=.1).sort((x,y)=>Math.abs(y.d)-Math.abs(x.d)),name=esc(n.n),past=exPast().map(m=>goTo(thenOf(k,m,true),path)).filter(Boolean);
 const says=flat?`<b>${name}</b> ${Math.abs(d)<.5?'hasn’t changed':'has hardly changed'}${moved.length>1?', but its parts have':''}.`:`<b>${name}</b> ${was<.5?'is new':`${d>0?'went up':'went down'} by <b>${show(Math.abs(d))}</b>`}.`;
 const mx=Math.max(1,...l.map(p=>Math.abs(p.d))),good=v=>k==='save'||k==='inc'?v>0:v<0,i=p=>n.kids?.findIndex(c=>idOf(c)===p.id)??-1;
 const row=p=>{const inside=singles(p),top=inside.length>1||inside[0]?.id!==p.id?inside.filter(x=>Math.abs(x.d)>=.5).sort((x,y)=>Math.abs(y.d)-Math.abs(x.d)):[],w=Math.abs(p.d)/mx*50,vals=[...past.map(t=>kidOf(t,p.c)?.v||0),p.now],open=i(p)>=0&&(p.a.kids?.length||p.a.rows||p.a.key);
  return `<button class="crow" ${open?`data-xin="${i(p)}"`:'disabled'}><span class="g"><b>${esc(p.c.n)}</b><span class="sub block">${show(p.old)} → ${show(p.now)}</span></span>${tinyLine(vals)}<span class="cbar" aria-hidden="true"><i class="${good(p.d)?'good':'bad'}" style="${p.d>0?'left':'right'}:50%;width:${Math.max(1,w)}%"></i></span><span class="xamt"><b class="mono">${p.d>0?'+':'−'}${show(Math.abs(p.d))}</b><span class="block">${chg(p.now,p.old,k)}</span></span>${top.length?`<span class="cin">${top.slice(0,4).map(x=>`<span>${esc(x.c.n)} ${chg(x.now,x.old,k)}</span>`).join('')}${top.length>4?`<span class="sub">and ${top.length-4} more</span>`:''}</span>`:''}</button>`};
 const fresh=isFlow(k)?0:sum(all.filter(p=>p.old<.5),p=>p.now);
 return card(cls,'What changed',`<p class="csay">${says} <span class="sub">Compared with ${thenSays(k)}.</span></p>${l.length?`<div class="crows">${l.map(row).join('')}</div>`:''}${fresh>=.5&&path.length===0?`<p class="sub" style="margin-top:10px">Includes ${show(fresh)} in things that weren’t in LedgerLab then.</p>`:''}`,pick)}
const exTabs=p=>`<div class="pills xtabs" role="group" aria-label="Explore">${[['explore','Breakdown'],['forecast','Forecast']].map(([k,t])=>`<button class="pill" data-go="${k}" aria-pressed="${p===k}">${t}</button>`).join('')}</div>`;
function exFacts(root){
 const f=(...l)=>`<span class="facts">${l.join('')}</span>`,e=earned(),s=spentC(),top=fact('Biggest part',esc(root.kids[0]?.n||'–'),root.v?pct((root.kids[0]?.v||0)/root.v):'');
 if(EX.k==='save'){const c=root.kids.find(x=>x.n==='Cash and bank')?.v||0;return f(fact('Saved this month',(e-s<0?'−':'')+show(Math.abs(e-s)),e>0?pct((e-s)/e)+' of income':''),fact('Ready to use',show(c),'cash and bank'),fact('Invested',show(root.v-c)),top)}
 if(EX.k==='debt'){const on=LOANS.filter(l=>l.left>.004),last=[...on].sort((a,b)=>b.emis-a.emis)[0],soon=sum(Object.keys(A).filter(i=>A[i].lim&&A[i].b<0),i=>conv(cardDue(i),A[i].c));return f(fact('Card bills to pay now',show(soon)),fact('EMIs each month',show(sum(on,l=>l.E))),fact('Loan interest each month',show(sum(on,l=>l.left*l.r/1200))),fact('Loan-free by',last?due(last,last.emis-1):'–'))}
 if(EX.k==='use'){const all=TREE.sp().v,lim=sum(Object.values(A).filter(a=>a.lim),a=>conv(a.lim,a.c));return f(fact('Of all your spending',all>0?pct(root.v/all):'–',EX.per==='six'?'in 6 months':'this month'),top,fact('Owed now',show(sum(Object.values(A).filter(a=>a.lim),a=>conv(Math.max(0,-a.b),a.c)))),fact('Limits together',show(lim)))}
 const h=lastMonths(6).slice(0,-1).filter(fullMonth).map(m=>inMonth(m,()=>EX.k==='inc'?earned():spentC())),avg=sum(h,x=>x)/h.length;
 return f(fact('This month',show(EX.k==='inc'?e:s),'so far'),fact('Usual month',h.length?show(avg):'–',h.length?h.length===1?'from 1 full month':`average of ${h.length} months`:'needs a full month'),top,EX.k==='inc'?fact('Without working',show(sum(root.kids.filter(x=>['Interest','Dividends'].includes(x.n)),x=>x.v)),'interest and dividends'):fact('Share of income',e>0?pct(s/e):'–','this month'))}
/* A month counts as full once it is over and everyday spending was being added from its start. Something bought long ago and added later doesn't count. */
const dayToDay=t=>t.t==='out'&&!t.big&&!t.grp,fullMonth=m=>{const l=FULLT().filter(dayToDay),f=l[0];return !!f&&m<NOWYM&&l.some(t=>t.ym===m)&&(m>f.ym||f.d<6)};
const debtNow=()=>LOAN+sum(Object.values(A).filter(a=>a.b<0),a=>conv(-a.b,a.c)),propertyNow=()=>sum(H.filter(h=>h.t==='Property'),h=>conv(pos(h).v,h.c));
/* The chosen part over the last six months. */
function exTrend(path,now){
 const k=EX.k,l=[];exPast().forEach(m=>{const t=thenOf(k,m,true);if(t)l.push([m,goTo(t,path)?.v||0])});l.push([NOWYM,now]);
 /* Nothing is drawn for the months before it existed. */
 while(l.length>1&&l[0][1]<.5)l.shift();
 if(l.length<2)return `<p>Changes and trends start next month, when there is something to compare with.</p>`;
 return line(l.map(x=>x[1]),l.map(x=>MON[x[0].slice(5)-1]),{...(isFlow(k)?{min:0}:{}),label:lookAt(k)[0]+' over time'})+`<p class="sub">${isFlow(k)?monthName(NOWYM)+' is so far.':'Recorded once a month.'}</p>`}
const OPENS={a:'Open Accounts',h:'Open this investment',d:'Open this investment',l:'Open this loan',p:'Open Accounts'};
V.explore=()=>{
 const was=exAt(),root=was[0],n=was.at(-1),K=lookAt(EX.k),flow=isFlow(EX.k),six=flow&&EX.per==='six',more={debt:'. Lower is better',save:'. Vehicles are left out'}[EX.k]||'',olds=Object.fromEntries([...Object.keys(LOOKAT),'use'].map(k=>[k,six&&isFlow(k)?null:thenOf(k)])),old=goTo(olds[EX.k],EX.path)||(olds[EX.k]?{n:n.n,v:0,kids:[]}:null);
 const debts=EX.k==='debt'||EX.k==='use',pills=(name,l,key,on)=>`<div class="pills" role="group" aria-label="${name}">${l.map(([k,t])=>`<button class="pill" data-${key}="${k}" aria-pressed="${on===k}">${t}</button>`).join('')}</div>`;
 const kinds=Object.entries(LOOKAT).map(([k,[t,i]])=>{const v=k===EX.k?root.v:TREE[k]().v;return `<button class="xkind" data-xk="${k}" aria-pressed="${k===EX.k||k==='debt'&&EX.k==='use'}"><span class="ico">${ic(i)}</span><span><span class="sub block">${t}</span><b>${show(v)}</b>${olds[k]?`<span class="block">${chg(v,olds[k].v,k)}</span>`:''}</span></button>`}).join('');
 const crumbs=was.map((w,i)=>i<was.length-1?`<button data-xup="${i}">${esc(w.n)}</button><span aria-hidden="true">›</span>`:`<b>${esc(w.n)}</b>`).join('');
 const opt=(debts?pills('Cards',[['debt','What you owe'],['use','Card use']],'xk',EX.k):'')+(flow?pills('Months',[['month','This month'],['six','6 months']],'xper',EX.per):EX.k==='save'&&H.some(h=>h.t==='Property')?`<label class="check" style="margin:0"><input type="checkbox" data-xprop ${EX.prop?'checked':''}> <span>Include property</span></label>`:'');
 const open=n.key&&n.go?`<button class="btn small" ${n.go}>${OPENS[n.key[0]]}</button>`:'',other=n.card&&EX.k==='debt'?`<button class="btn small" data-xcard="${n.card}">See what you bought on it</button>`:'';
 const inside=n.rows?`<div style="margin-top:12px">${n.rows.slice().reverse().map(txE).join('')}</div>`:n.kids?.length?exMap(n)+`<div style="margin-top:12px">${exList(n,old)}</div>`:n.key?`<p style="margin-top:10px">${esc(n.sub||'')}</p>`:'<p style="margin-top:14px">Nothing here yet.</p>';
 const changed=six?'':changedCard(n,old,EX.path,n.kids?.length?'':'s5');
 return head('Explore','Tap any part to see what’s inside it.',curBtn())+exTabs('explore')+`<div class="xkinds" role="group" aria-label="What to look at">${kinds}</div><div class="grid">${card('','',`<div class="xtop"><nav class="crumbs" aria-label="Where you are">${crumbs}</nav><div class="xopt">${opt}</div></div><p class="xbig">${show(n.v)} ${old?chg(n.v,old.v,EX.k):''}</p><p class="sub">${n===root?K[2]+more:pct(n.v/(root.v||1))+' of '+root.n.toLowerCase()}${old?`. Compared with ${thenSays(EX.k)}`:''}.</p>${old&&!six&&n.kids?.length?`</section>${changed}<section class="card"><h2>What’s inside</h2>`:''}${inside}${open||other?`<div class="pills" style="margin-top:14px">${open}${other}</div>`:''}`)}${!six&&!(old&&n.kids?.length)?changed:''}${n===root?card('hero s5','',`<p class="sub">${K[0]} in short</p>${exFacts(root)}`):''}${card(n===root||!n.kids?.length&&old&&!six?'s7':'','Over time',exTrend(EX.path,six?goTo(thenOf(EX.k,NOWYM,true),EX.path)?.v||0:n.v))}</div>`};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.xk){Object.assign(EX,{k:d.xk,path:[]});go('explore');if(!b.classList.contains('xkind'))scrollTo(0,0)}
 else if(d.xin){const n=scoped(()=>exAt().at(-1));EX.path.push(idOf(n.kids[d.xin]));go('explore');if(!b.classList.contains('xrow')&&!b.classList.contains('top'))scrollTo(0,0)}
 else if(d.xcmp){const y=scrollY;EX.cmp=+d.xcmp;go('explore');scrollTo(0,y)}
 else if(d.xcard){Object.assign(EX,{k:'use',path:['a:'+d.xcard]});go('explore');scrollTo(0,0)}
 else if(d.xup){EX.path.length=+d.xup;go('explore')}
 else if(d.xper){EX.per=d.xper;go('explore')}});
document.addEventListener('change',e=>{if('xprop'in e.target.dataset){EX.prop=e.target.checked;EX.path=[];go('explore')}});
/* On Home: the same four, each with a strip of its parts. */
function lookCard(){
 const was=EX.per;EX.per='month';const said=[];
 const tile=([k,[t]])=>{const n=TREE[k](),top=n.kids[0],old=thenOf(k);if(old)said.push(k);return `<button class="xtile ${exTone(k)}" data-xk="${k}"><span class="sub block">${t}${k==='inc'||k==='sp'?' this month':''}</span><b class="val block">${show(n.v)}</b>${old?`<span class="block">${chg(n.v,old.v,k)}</span>`:''}<span class="xstrip" aria-hidden="true">${n.kids.slice(0,6).map((c,i)=>`<i style="flex:${c.v} 1 0;opacity:${[1,.72,.52,.38,.28,.2][i]}"></i>`).join('')}</span><span class="sub block trunc">${top?`${esc(top.n)} ${pct(top.v/n.v)}`:'Nothing yet'}</span></button>`};
 try{return card('','Look inside',`<div class="xtiles">${Object.entries(LOOKAT).map(tile).join('')}</div>${said.length?`<p class="sub" style="margin-top:10px">Compared with ${[...new Set(said.map(thenSays))].join(', and ')}.</p>`:''}`,'<button class="btn small" data-go="forecast">See the forecast</button>')}finally{EX.per=was}}
