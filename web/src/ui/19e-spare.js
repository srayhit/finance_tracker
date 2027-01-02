/* ---------- Spare money: what one month really leaves, by when the money moves ----------
   What you buy on a card this month is paid next month or later. So a month pays for its own fixed costs,
   and for the card bills that fall due in it. Buying on a card in that month is left out: a later month pays. */
const SP={ym:'',a:0,id:''};
const dueAfter=(id,close)=>{const d=onDom(close.slice(0,7),A[id].day);return d>close?d:onDom(shiftYM(close.slice(0,7),1),A[id].day)};
/* Every card bill still to come. v is already spent; e is a guess at what is still to be bought before the bill closes. */
function cardBills(plan,extra={}){
 const ms=Object.values(plan).slice(1),usual=cardMonth(plan,FC.every??usualDay()),out=[];
 Object.entries(A).filter(([,a])=>a.lim).forEach(([id,a])=>{
  const month=usual(id),more=extra.id===id?extra.a:0,add=(by,v,e,hit)=>out.push({id,by,ym:by.slice(0,7),v,e,hit:hit&&more>0});
  if(!a.sd){add(a.next,Math.max(0,conv(-a.b,a.c))+more,0,1);for(let i=1;i<=ms.length;i++)add(addM(a.next,i),0,month);return}
  const s=stmt(id);if(s.due)add(s.by,conv(s.due,a.c),0);
  for(let i=0;i<=ms.length;i++){const close=onDom(shiftYM(s.then.slice(0,7),i),a.sd);add(dueAfter(id,close),i?0:conv(s.fresh,a.c)+more,month*(i?1:Math.min(1,daysTill(close)/30)),!i)}});
 return out.filter(b=>b.v+b.e>.5)}
function spareIn(ym,extra){
 const plan=known(4),x=plan[ym],every=FC.every??usualDay(),part=cardShare(),cards=cardBills(plan,extra).filter(b=>b.ym===ym),onCards=Math.min(1,sum(Object.keys(A).filter(i=>A[i].lim),part));
 const r={inc:x.inc,bill:x.bill-sum(Object.values(x.cards),v=>v),emi:x.int+x.pr,int:x.int,put:x.put,back:x.back,items:x.items,cards,card:sum(cards,b=>b.v+b.e),day:every*(1-onCards)};
 r.spare=r.inc-r.bill-r.emi-r.card-r.day-r.put;r.rate=r.inc>0?(r.inc-r.bill-r.int-r.card-r.day)/r.inc:0;
 const st=goalStates();r.goals=liveGoals().filter(g=>g.by>=ym&&['ok','tight'].includes(st.get(g).st)).map(g=>[g.n,st.get(g).each]);
 return r}
const nextSpare=()=>spareIn(shiftYM(NOWYM,1));
/* One step of the sum: a bar that starts where the last one stopped. */
function spareSteps(r){
 const steps=[['Fixed income','Salary and deposit interest',r.inc,1,'Known',r.items.filter(i=>i.k==='inc').map(i=>[i.n,short(i.d),i.v])],
  ['Fixed bills','Rent, utilities and others paid from your bank',-r.bill,0,'Known',r.items.filter(i=>i.k==='bill').map(i=>[i.n,short(i.d),i.v])],
  ['Loan EMIs','Interest and principal',-r.emi,0,'Known',r.items.filter(i=>i.k==='emi').map(i=>[i.n,short(i.d),i.v])],
  ['Card bills to pay','What you already bought, paid for now',-r.card,0,r.cards.some(b=>b.e>.5)?'Part estimate':'Known',r.cards.map(b=>[A[b.id].n,`due ${short(b.by)}${b.v>.5?`, ${inr(Math.round(b.v))} so far`:''}${b.e>.5?`, about ${inr(Math.round(b.e))} still to come`:''}`,b.v+b.e])],
  ['Everyday, not on a card','UPI, cash and debit',-r.day,0,'Estimate',[]],
  ['Regular deposits','Such as PPF or LIC',-r.put,0,'Known',r.items.filter(i=>i.k==='put').map(i=>[i.n,short(i.d),i.v])]].filter((s,i)=>i<5||s[2]);
 const top=Math.max(r.inc,1),low=Math.min(0,r.spare),pc=v=>(v-low)/(top-low)*100;let run=0;
 const row=([n,s,v,first,c,l],cls='')=>{const a=first||cls==='end'?0:run,b=first||cls==='end'?v:run+v;run=b;const lo=Math.min(a,b),w=pc(Math.max(a,b))-pc(lo),body=`<span class="g"><b>${n}</b><span class="sub block">${s}</span></span><span class="wbar"><i class="${first?'in':cls==='end'?(v<0?'bad':'left'):'out'}" style="left:${pc(lo)}%;width:${Math.max(v?.6:0,w)}%"></i></span><span class="wamt"><b class="mono">${first||cls==='end'?minus(v):(Math.round(v)?'−':'')+inr(Math.abs(Math.round(v)))}</b>${c?`<span class="sub block">${c}</span>`:''}</span>`;
  return l?.length?`<details class="wstep"><summary class="wrow">${body}</summary><div class="wmore">${l.map(([t,d,a])=>`<div class="sum"><span>${esc(t)} <span class="sub">${esc(d)}</span></span><b class="mono">${inr(Math.round(a))}</b></div>`).join('')}</div></details>`:`<div class="wrow ${cls}">${body}</div>`};
 return steps.map(s=>row(s)).join('')+row([r.spare<0?'Short by':'Spare money','What is left to save or enjoy',r.spare,0,'',null],'end')}
function spareOut(){
 const ex=SP.a>0&&SP.id?{a:SP.a,id:SP.id}:undefined,r=spareIn(SP.ym,ex),usual=spareMonth(),d=r.spare-usual,fixed=r.bill+r.emi,g=sum(r.goals,x=>x[1]),mn=monthName(SP.ym),hitsOn=ex&&cardBills(known(4),ex).find(b=>b.hit),where=ex&&(hitsOn?hitsOn.ym:'');
 return `<span class="facts wide" style="margin:0 0 14px;padding:0;border:0">${fact('Fixed income',inr(Math.round(r.inc)))}${fact('Fixed expenses',inr(Math.round(fixed)),r.inc?pct(fixed/r.inc)+' of income':'')}${fact('Card bills to pay',inr(Math.round(r.card)),r.inc?pct(r.card/r.inc)+' of income':'')}${fact('Savings rate',pct(r.rate),'loan principal counts as saved')}</span>
 <div class="water">${spareSteps(r)}</div>
 ${r.back?`<p class="inset">${inr(Math.round(r.back))} from a deposit that ends in ${mn} isn’t counted. It’s savings coming back, not new money.</p>`:''}
 <p style="margin-top:14px">${Math.abs(d)<1000?`About the same as a usual month.`:`That’s <b>${inr(Math.abs(Math.round(d)))} ${d<0?'less':'more'}</b> than a usual month (${inr(Math.round(usual))}).`} ${r.spare<0?`<b>${mn}’s income doesn’t cover it.</b> Keep this much back from your savings, and hold off on card spending.`:g?`Your goals need ${inr(g)} of it, which leaves <b>${minus(r.spare-g)}</b> for anything else.`:''}</p>
 ${ex?`<p class="inset">${where===SP.ym?`Included above: ${inr(SP.a)} on ${esc(A[SP.id].n)}. ${mn} pays for it.`:`${inr(SP.a)} on ${esc(A[SP.id].n)} doesn’t change ${mn}. It’s paid in <b>${monthFull(where)}</b>.`}</p>`:''}`}
function spareCard(){
 const ms=[1,2,3].map(i=>shiftYM(NOWYM,i));if(!ms.includes(SP.ym))SP.ym=ms[0];if(!A[SP.id]?.lim)SP.id=Object.keys(A).find(i=>A[i].lim)||'';
 return card('',`Spare money in ${monthFull(SP.ym)}`,`${usualMissing()}<p class="sub" style="margin:-6px 0 14px">The card spending you’ve already done decides part of it. Tap a line to see what’s inside.</p><div id="spo">${spareOut()}</div>${SP.id?`<div class="inset" style="margin-top:14px"><b>Try it: what if I buy something on a card today?</b><div class="form" style="margin-top:8px">${mfield('Amount','spa',SP.a||'','INR','data-sp="a" placeholder="10,000"')}<label class="field">On<select data-sp="id">${opts(Object.keys(A).filter(i=>A[i].lim).map(i=>[i,A[i].n]),SP.id)}</select></label></div></div>`:''}`,`<div class="pills" role="group" aria-label="Month">${ms.map(m=>`<button class="pill" data-spm="${m}" aria-pressed="${SP.ym===m}">${ymShort(m)}</button>`).join('')}</div>`)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-spm]');if(b){const y=scrollY;SP.ym=b.dataset.spm;go('ideas');scrollTo(0,y)}});
document.addEventListener('input',e=>{const t=e.target,f=t.dataset.sp;if(!f)return;SP[f]=f==='a'?N(t.value):t.value;const open=$$('.water details').map(x=>x.open);$('#spo').innerHTML=spareOut();$$('.water details').forEach((x,i)=>x.open=!!open[i])});
