/* ---------- Forecast: known payments first, then an estimate of everyday spending ---------- */
const FC={m:'cash',h:6,every:null,grow:0,less:0,buy:0,when:'',goals:true};
const FM={cash:'Cash',net:'Net worth',debt:'Debt',inc:'Income',sp:'Spending',rate:'Savings rate'};
/* What is already in the Schedule, by month. Anything late is counted in this month. */
function known(h){
 const end=monthEnd(shiftYM(NOWYM,h)),m=Object.fromEntries(Array.from({length:h+1},(_,i)=>[shiftYM(NOWYM,i),{inc:0,bill:0,int:0,pr:0,put:0,back:0,ends:[],cards:{},items:[]}])),on=d=>m[d<TODAYISO?NOWYM:d.slice(0,7)];
 todo().filter(t=>'ri'.includes(t.key[0])).forEach(t=>dates(t,end).forEach(d=>{const o=on(d),v=conv(t.a,t.c);o[t.inn?'inc':'bill']+=v;if(!t.inn&&A[t.ac]?.lim)o.cards[t.ac]=(o.cards[t.ac]||0)+v;else o.items.push({k:t.inn?'inc':'bill',n:t.n,d,v})}));
 LOANS.filter(l=>l.left>.004).forEach(l=>(sched(l.left,l.r,l.E)?.rows||[]).forEach(([i,p],j)=>{const o=on(loanOn(l,j));if(o){o.int+=i;o.pr+=p;o.items.push({k:'emi',n:l.n,d:loanOn(l,j),v:i+p})}}));
 const every=(from,n,stop,f)=>{for(let j=0,d=from;d<=end&&(!stop||d<=stop);d=addM(from,n*++j))f(d)};
 openDeps().forEach(x=>{
  if(x.out==='pay'&&x.npay)every(x.npay,x.pe,x.end,d=>{const o=on(d),v=payout(x);o.inc+=v;o.items.push({k:'inc',n:x.n+' interest',d,v})});
  if(x.inn==='reg'&&x.next)every(x.next,x.every,x.end,d=>{const o=on(d);o.put+=x.amt;o.items.push({k:'put',n:x.n,d,v:x.amt})});
  if(x.end&&x.end<=end){const o=on(x.end),v=fixVal(x,x.end);o.back+=v;o.ends.push([x,v])}});
 return m}
const pastSpend=()=>lastMonths(4).slice(0,-1).filter(fullMonth).map(m=>inMonth(m,spentC));
/* Until there is a full month, only you can say what an ordinary month costs. */
const noUsual=()=>FC.every===null&&!pastSpend().length;
/* A usual month, less what the Schedule already covers, so nothing is counted twice. */
function usualDay(){const p=pastSpend();if(!p.length)return 0;const s=Object.values(known(3)).slice(1),fix=sum(s,x=>x.bill+x.int)/s.length;return Math.max(0,Math.round((sum(p,x=>x)/p.length-fix)/100)*100)}
const swing=()=>{const p=pastSpend(),a=sum(p,x=>x)/(p.length||1);return p.length<2?0:Math.sqrt(sum(p,x=>(x-a)**2)/(p.length-1))};
/* Only goals that look reachable, so a wish doesn't distort the picture. */
const goalBuys=()=>{const st=goalStates();return liveGoals().filter(g=>g.use>=NOWYM&&!['no','late'].includes(st.get(g).st)).map(g=>({ym:g.use,a:g.k==='reward'?g.price:g.target,n:g.what||g.n}))};
/* How much of the everyday spending goes on each card, from this month and the last. */
function cardShare(){
 const l=[shiftYM(NOWYM,-1),NOWYM].flatMap(m=>inMonth(m,()=>spendRows().filter(x=>!x.reg&&!x.big&&!FIXED.includes(x.c)))),by={},all=sum(l,x=>x.base);
 l.forEach(x=>{if(A[x.ac]?.lim)by[x.ac]=(by[x.ac]||0)+x.base});return id=>all>0?Math.min(1,Math.max(0,(by[id]||0)/all)):0}
/* What a usual month puts on a card: its share of everyday spending, and the regular payments made with it. */
function cardMonth(plan,every){const part=cardShare(),l=Object.values(plan),ms=l.length>1?l.slice(1):l;return id=>every*part(id)+sum(ms,x=>x.cards[id]||0)/ms.length}
function future(o={}){
 const h=o.h||FC.h,plan=known(h),every=Math.max(0,(FC.every??usualDay())+(o.more||0)-(o.less||0)),left=1-TODAY/monthDays(NOWYM);
 const cardUse=sum(Object.keys(A).filter(i=>A[i].lim),cardMonth(plan,every)),buys=[...(o.goals?goalBuys():[]),...(o.buy&&o.when?[{ym:o.when,a:o.buy,n:'Your what-if'}]:[])];
 let c=cash,du=dues,lo=LOAN,mk=sum(H,x=>conv(pos(x).v,x.c)),put=0;const gone=new Set(),out=[{ym:'now',cash:c,debt:du+lo,net:NET,buys:[]}];
 Object.entries(plan).forEach(([ym,x],i)=>{
  const mine=buys.filter(y=>y.ym===ym),sp=x.bill+x.int+every*(i?1:left)+sum(mine,y=>y.a),nd=i?cardUse:du;
  c+=x.inc-sp-x.pr-x.put+x.back-(du-nd);du=nd;lo=Math.max(0,lo-x.pr);mk*=i?1+(o.grow||0)/1200:1;put+=x.put;x.ends.forEach(([y])=>gone.add(y));
  const dep=sum(openDeps().filter(y=>!gone.has(y)),y=>fixVal(y,monthEnd(ym)))+put,inc=x.inc+(i?0:earned()),s=sp+(i?0:spentC());
  out.push({ym,cash:c,debt:du+lo,net:c+way+things+mk+dep-du-lo,inc,sp:s,rate:inc>0?(inc-s+sum(mine,y=>y.a))/inc:0,spare:x.inc-sp-x.pr-x.put,buys:mine})});
 return out}
const ymShort=y=>y==='now'?'Now':MON[y.slice(5)-1]+(y.endsWith('-01')?' '+y.slice(2,4):'');
/* A line with the range it could fall in. */
function bandLine(mid,lo,hi,labels,say,o={}){
 const W=640,H1=250,b=H1-28,all=[...mid,...lo,...hi,...(o.alt||[])],top=Math.max(...all,0),bot=Math.min(...all),mn=o.zero||bot<=0||bot<top*.55?Math.min(0,bot*1.08):bot-(top-bot||top*.1)*.6,mx=top+(top-mn||1)*.07,x=i=>54+i*(W-78)/Math.max(1,mid.length-1),y=v=>b-(v-mn)/(mx-mn)*(b-12),pts=l=>l.map((v,i)=>`${x(i)},${y(v)}`),path=l=>pts(l).join(' '),tk=ticks([0,1,2,3].map(i=>mn+(mx-mn)*i/3));let s='';
 for(let i=0;i<4;i++){const v=mn+(mx-mn)*i/3;s+=`<line x1="50" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#E4D9C4"/><text x="44" y="${y(v)+4}" text-anchor="end">${o.pct?Math.round(v*100)+'%':tk[i]}</text>`}
 s+=`<polygon points="${path(hi)} ${pts(lo).reverse().join(' ')}" fill="var(--c1)" opacity=".16"/><polyline points="${path(mid)}" fill="none" stroke="var(--c1)" stroke-width="2.5" stroke-linejoin="round" ${o.alt?'stroke-dasharray="6 4"':''}/>`;
 if(o.alt)s+=`<polyline points="${path(o.alt)}" fill="none" stroke="var(--c2)" stroke-width="3" stroke-linejoin="round"/>`;
 const marks=o.marks||[],st=(W-78)/Math.max(1,mid.length-1);
 marks.forEach(([i])=>s+=`<circle cx="${x(i)}" cy="${y((o.alt||mid)[i])}" r="6" fill="var(--amber)" stroke="var(--ink)" stroke-width="2"/>`);
 labels.forEach((l,i)=>{if(labels.length<9||i%2===0)s+=`<text x="${x(i)}" y="${H1-6}" text-anchor="middle">${l}</text>`;const t=[l,'Expected '+say(mid[i]),...(hi[i]-lo[i]>1e-6?[`From ${say(lo[i])} to ${say(hi[i])}`]:[]),...(o.alt?['Your what-if '+say(o.alt[i])]:[]),...marks.filter(m=>m[0]===i).map(m=>m[1])];s+=hit(x(i)-st/2,0,st,b,t.join('\n'))});
 return `<svg class="plot" viewBox="0 0 ${W} ${H1}" role="img" aria-label="${esc(o.label)}">${s}</svg>`}
const minus=v=>(Math.round(v)<0?'−':'')+inr(Math.abs(Math.round(v))),fcSay=m=>m==='rate'?pct:minus;
function fcOut(){
 const m=FC.m,say=fcSay(m),flow=['inc','sp','rate'].includes(m),base={grow:FC.grow,goals:FC.goals},sd=swing(),run=o=>{const l=future({...base,...o});return flow?l.slice(1):l},mid=run({}),bad=run({more:sd}),good=run({more:-sd}),alt=(FC.less||FC.buy&&FC.when)&&run({less:FC.less,buy:FC.buy,when:FC.when});
 const once=m==='rate'&&(alt||mid).some(x=>x.buys.length);
 const lo=mid.map((_,i)=>Math.min(bad[i][m],good[i][m])),hi=mid.map((_,i)=>Math.max(bad[i][m],good[i][m])),L=mid.map(x=>ymShort(x.ym)),marks=['inc','debt','rate'].includes(m)?[]:(alt||mid).flatMap((x,i)=>x.buys.map(b=>[i,`${b.n}: ${inr(b.a)}`])),end=mid.at(-1),z=(alt||mid).find(x=>x.cash<0),wide=hi.some((x,i)=>x-lo[i]>1e-6),last=mid.length-1;
 const diff=alt&&alt[last][m]-end[m],key=(c,t)=>`<span><i style="${c}"></i>${t}</span>`;
 return `<p class="xbig">${say(end[m])}</p><p class="sub" style="margin-bottom:12px">${flow?'expected in':'expected at the end of'} ${monthFull(end.ym)}${wide?`. Likely between ${say(lo[last])} and ${say(hi[last])}.`:'.'}</p>${alt?`<p class="fx"><b>With your what-if:</b> ${say(alt[last][m])}, ${Math.abs(diff)<1e-6?'no change by then':say(Math.abs(diff))+(diff>0?' more':' less')}</p>`:''}
 <div class="legend" style="margin-top:12px">${key('background:var(--c1)','Expected')}${wide?key('background:var(--c1);opacity:.25','Likely range'):''}${alt?key('background:var(--c2)','Your what-if'):''}${marks.length?key('background:var(--amber);border:2px solid var(--ink);border-radius:50%','A goal or purchase'):''}</div>
 ${bandLine(mid.map(x=>x[m]),lo,hi,L,say,{pct:m==='rate',zero:flow&&m!=='rate',alt:alt&&alt.map(x=>x[m]),marks,label:FM[m]+' forecast'})}
 ${once?'<p class="sub" style="margin-top:8px">Goal purchases are left out of the savings rate, because you save for them first.</p>':''}${z?`<p class="inset"><b>Cash would run out in ${monthFull(z.ym)}.</b> Spend less, or move a purchase later.</p>`:''}
 ${tbl(['Month','Expected',...(wide?['Lowest','Highest']:[]),...(alt?['What-if']:[])],mid.map((x,i)=>[L[i],say(x[m]),...(wide?[say(lo[i]),say(hi[i])]:[]),...(alt?[say(alt[i][m])]:[])]))}`}
/* On a new ledger the sums are missing something only you know, so say what. */
const askFor=(t,s,go,b)=>`<div class="inset" style="margin:0 0 14px"><b>${t}</b><p class="sub" style="margin:4px 0 10px">${s}</p><button class="btn small pri" ${go}>${b}</button></div>`;
const noIncome=()=>!REG.some(r=>r.kind==='Income')&&!openDeps().some(x=>x.out==='pay');
const usualMissing=()=>(noIncome()?askFor('There’s no regular income in Schedule yet.','Add your salary or other regular income, so spare money and goals can be worked out.','data-new="bill" data-payday','Add regular income'):'')+(noUsual()?askFor('Everyday spending is missing, so spare money looks too high.','There isn’t a full month of entries yet. Enter what you usually spend.','data-go="forecast"','Enter it'):'');
const usualAsk=()=>`<p><b>What do you usually spend in a month?</b></p><p class="sub" style="margin:4px 0 12px">Food, fuel, shopping and so on. Leave out rent, bills and EMIs that are in Schedule. There isn’t a full month of entries to work it out from yet.</p><div style="max-width:260px">${mfield('Everyday spending a month','fe',FC.every??'','INR','data-fc="every" placeholder="25,000"')}</div>`;
function fcWhy(ask){
 const l=Object.values(known(FC.h)).slice(1),av=f=>inr(Math.round(sum(l,f)/l.length)),e=FC.every??usualDay(),row=(t,s,v,c='Known')=>`<div class="row"><span class="g"><b>${t}</b><span class="sub block">${s}</span></span><span class="chip ${c==='Known'?'ok':'warn'}">${c}</span><b class="mono">${v}</b></div>`;
 return row('Income','Salary and deposit interest, from Schedule',av(x=>x.inc))+row('Bills and insurance','From Schedule',av(x=>x.bill))+row('Loan EMIs','Interest and principal',av(x=>x.int+x.pr))+l.flatMap(x=>x.ends).map(([x,v])=>row(esc(x.n)+' ends',day(x.end)+', back into your bank',inr(Math.round(v)))).join('')+row('Everyday spending',(n=>FC.every!==null?'The amount you entered':n?`Average of your last ${n===1?'full month':n+' full months'}, less the bills above`:'Not known yet')(pastSpend().length),inr(e),'Estimate')+`<div class="form" style="margin-top:14px">${ask?'':mfield('Everyday spending a month','fe',e,'INR','data-fc="every"')}<label class="field">Investment growth a year (%)<input type="number" min="-50" max="50" step="0.5" value="${FC.grow}" data-fc="grow"></label></div><p class="sub" style="margin-top:10px">Share and fund prices can’t be predicted, so they stay as they are unless you enter a growth rate. Cards are assumed to be paid in full every month. Amounts are an average month.</p>`}
V.forecast=()=>{
 const ask=!pastSpend().length;
 const ms=Array.from({length:FC.h},(_,i)=>shiftYM(NOWYM,i+1)),tabs=Object.entries(FM).map(([k,t])=>`<button class="pill" data-fm="${k}" aria-pressed="${FC.m===k}">${t}</button>`).join(''),far=[3,6,12].map(h=>`<button class="chip" data-fh="${h}" aria-pressed="${FC.h===h}">${h} months</button>`).join('');
 return head('Explore','What your money could look like, for the whole household.')+exTabs('forecast')+`<div class="grid">${!ask&&noIncome()?card('','',usualMissing()):''}${ask?card('','',usualAsk()):''}${card('s8','',`<div class="pills" role="group" aria-label="What to forecast">${tabs}</div><div class="pills" style="margin:10px 0 16px" role="group" aria-label="How far ahead">${far}</div><div id="fco">${fcOut()}</div>`)}
 <div class="stackcol s4">${card('','What if…',`<label class="field">I spend less each month: <b id="fcl">${inr(FC.less)}</b><input type="range" min="0" max="30000" step="1000" value="${FC.less}" data-fc="less"></label><div class="form" style="margin-top:12px">${mfield('I buy something for','fb',FC.buy||'','INR','data-fc="buy" placeholder="45,000"')}<label class="field">In<select data-fc="when">${opts([['','Choose a month'],...ms.map(m=>[m,monthFull(m)])],FC.when)}</select></label></div><label class="check"><input type="checkbox" data-fc="goals" ${FC.goals?'checked':''}> <span>Include goals I’m on track for</span></label><button class="btn small" style="margin-top:12px" data-fcreset>Clear</button><p class="sub" style="margin-top:10px">Trying things here never changes your ledger.</p>`)}</div>
 ${card('','What these numbers are based on',fcWhy(ask))}</div>`};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if('payday'in d){const t=$('#af [name=type]');if(t){t.value='Income';t.dispatchEvent(new Event('change',{bubbles:true}))}}if(d.fm){FC.m=d.fm;go('forecast')}else if(d.fh){FC.h=+d.fh;if(FC.when>shiftYM(NOWYM,FC.h))FC.when='';go('forecast')}else if('fcreset'in d){Object.assign(FC,{less:0,buy:0,when:''});go('forecast')}});
document.addEventListener('input',e=>{const t=e.target,f=t.dataset.fc;if(!f)return;FC[f]=f==='goals'?t.checked:f==='when'?t.value:f==='grow'?Math.max(-50,Math.min(50,+t.value||0)):f==='every'&&!t.value.trim()?null:N(t.value);if(f==='less')$('#fcl').textContent=inr(FC.less);$('#fco').innerHTML=fcOut()});
