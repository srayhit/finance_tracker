/* ---------- Goals: targets, rewards and ideas. Money is set aside as a label; no bank balance changes. ---------- */
/* done: the day it was used. Its money is then no longer set aside. HAB: the limits you set yourself; 0 means none.
   k 'save': save the target, then use it. k 'reward': save the target to unlock something smaller. by: month to reach it. use: month to spend it. */
const GOALS=[],IDEAS=[],HAB={cap:0,aim:0},liveGoals=()=>GOALS.filter(g=>!g.done);
const GICON=[['plane','Travel'],['star','Treat'],['shield','Safety'],['home','Home'],['car','Vehicle'],['gift','Gift']];
const ymGap=(a,b)=>(b.slice(0,4)-a.slice(0,4))*12+(b.slice(5)-a.slice(5)),aside=()=>sum(liveGoals(),g=>g.set),byDate=l=>[...l].sort((a,b)=>a.by.localeCompare(b.by));
/* Rupee bank money, less what is already promised: goals, everything owed on cards, and what is still due this month. */
const freeNow=()=>{const x=known(0)[NOWYM],due=x.bill-sum(Object.values(x.cards),v=>v)+x.int+x.pr+x.put;return Math.max(0,Math.floor(sum(Object.values(A).filter(a=>!a.lim&&a.c==='INR'&&a.k!=='Brokerage'),a=>a.b)-aside()-Math.max(0,dues)-due))};
const spareMonth=()=>{const f=future({h:4}).slice(2,5);return sum(f,x=>x.spare)/f.length};
/* Goals are funded in order of date, so an early one is never promised money a later one needs too. */
function goalStates(){
 const free=freeNow(),sp=Math.max(0,spareMonth()),m=new Map();let used=0;
 byDate(liveGoals()).forEach(g=>{
  const need=Math.max(0,g.target-g.set),n=Math.max(0,ymGap(NOWYM,g.by)),can=free+sp*n-used;let st='ok',when='';
  if(!need)st='done';else if(g.by<NOWYM)st='late';else if(need>can)st='no';else if(need>can*.8)st='tight';
  if(st==='no'||st==='late'){let j=1;while(j<120&&free+sp*j-used<need*1.1)j++;when=j<120?shiftYM(NOWYM,j):''}
  /* One that can't be reached doesn't hold back the others. */
  if(st!=='no'&&st!=='late')used+=need;m.set(g,{need,each:Math.ceil(need/(n+1)/100)*100,st,when})});return m}
const SAY={done:['Reached ✓','ok'],ok:['On track','ok'],tight:['Tight','warn'],no:['Not realistic yet','warn'],late:['Date has passed','warn']};
const goalTabs=p=>`<div class="pills xtabs" role="group" aria-label="Goals">${[['goals','Goals'],['ideas','Ideas'],['rewards','Cards and points']].map(([k,t])=>`<button class="pill" data-go="${k}" aria-pressed="${p===k}">${t}</button>`).join('')}</div>`;
function goalSays(g,s){
 if(s.st==='done')return 'You did it. Keep it set aside until you need it.';
 if(s.st==='no'||s.st==='late')return `You’re ${inr(s.need)} short. ${s.when?`<b>${monthFull(s.when)}</b> looks possible.`:'Try a smaller target.'}`;
 return g.by===NOWYM?`<b>${inr(s.need)}</b> to go this month.`:`Set aside <b>${inr(s.each)}</b> a month to get there.`}
function goalCard(g,s){
 const p=Math.min(1,g.set/g.target),[t,c]=SAY[s.st],on=p>=1,who=PEOPLE.length>1?pName(g.o||'hh'):'',yr=g.by.slice(0,4)===NOWYM.slice(0,4)?'':' '+g.by.slice(0,4);
 const prize=g.k==='reward'?`<div class="unlock ${on?'on':''}"><span class="ico">${ic(on?'gift':'lock')}</span><span class="g"><b>${esc(g.what)} · ${inr(g.price)}</b><span class="sub block">${on?'Unlocked.':`Unlocks at ${inr(g.target)}.`} Buy it in ${monthName(g.use)}. You’d still keep ${inr(g.target-g.price)}.</span></span></div>`:g.use?`<p class="sub">${on?'Ready to use':'To use'} in ${monthFull(g.use)}.</p>`:'';
 return card('s6 goal','',`<div class="gtop"><span class="gico">${ic(g.i)}</span><span class="g"><h2>${esc(g.n)}</h2><span class="sub block">${esc([who,g.why].filter(Boolean).join(' · '))}</span></span><span class="chip ${c}">${t}</span></div><div class="gnum"><b>${inr(g.set)}</b><span class="sub">of ${inr(g.target)} by the end of ${monthName(g.by)}${yr}</span></div><div class="gbar" role="img" aria-label="${pct(p)} of the way"><i style="width:${p*100}%"></i>${[25,50,75].map(x=>`<u style="left:${x}%"></u>`).join('')}</div>${prize}<p style="margin-top:10px">${goalSays(g,s)}</p><div class="pills" style="margin-top:12px">${s.need?`<button class="btn small pri" data-gput="${g.id}">Set money aside</button>`:`<button class="btn small pri" data-gdone="${g.id}">I’ve ${g.k==='reward'?'bought':'used'} it</button>`}${s.when?`<button class="btn small" data-gmove="${g.id}" data-to="${s.when}">Move to ${monthFull(s.when)}</button>`:''}<button class="btn small" data-gedit="${g.id}">Change</button></div>`)}
function road(){
 const e=liveGoals().map(g=>[g.use||g.by,g]).filter(x=>x[0]>=NOWYM);if(!e.length)return'';const n=Math.min(12,ymGap(NOWYM,e.map(x=>x[0]).sort().at(-1))+1),stop=([,g])=>`<span class="stop">${ic(g.i)}<b>${esc(g.what||g.n)}</b></span>`;
 return `<div class="scroll"><ol class="road" style="grid-template-columns:repeat(${n},minmax(96px,1fr))">${Array.from({length:n},(_,i)=>{const m=shiftYM(NOWYM,i),l=e.filter(x=>x[0]===m);return `<li class="${l.length?'on':''}"><span class="sub">${ymShort(m)}</span><i></i>${l.map(stop).join('')}</li>`}).join('')}</ol></div>`}
const dots=(l,yes,no)=>`<div class="dots">${l.map(([m,ok])=>`<span data-t="${monthName(m)}: ${ok===null?'not finished':ok?yes:no}"><i class="${ok===null?'':ok?'y':'n'}">${ok===null?'':ok?'✓':'–'}</i><span class="sub">${MON[m.slice(5)-1]}</span></span>`).join('')}</div>`;
const streak=l=>{let n=0;for(const[,ok]of [...l].reverse()){if(ok===null)continue;if(!ok)break;n++}return n};
const cardSpend=()=>inMonth(NOWYM,()=>sum(spendRows().filter(x=>A[x.ac]?.lim),x=>x.base));
/* --- habits, all worked out from the ledger --- */
/* Was each card's bill paid by its due date? Only bills made after the card was added here can be checked. */
function paidInFull(id,m){
 const a=A[id];if(!a.sd)return null;const by=onDom(m,a.day),same=onDom(m,a.sd),close=same<by?same:onDom(shiftYM(m,-1),a.sd),since=new Date(a.sq||0).toISOString().slice(0,10);
 if(by>=TODAYISO||close<=since)return null;
 const spent=(from,to)=>sum(T.filter(t=>t.ac===id&&isoOf(t)>from&&isoOf(t)<=to&&t.t!=='refund'&&t.t!=='in'),t=>t.a),back=(from,to)=>sum(T.filter(t=>t.ac===id&&isoOf(t)>from&&isoOf(t)<=to&&(t.t==='refund'||t.t==='in')),t=>Math.abs(t.a))+sum(MOV.filter(x=>x.to===id&&x.d>from&&x.d<=to),x=>x.got);
 const bill=-a.b-spent(close,'9999')+back(close,'9999');return bill<1||back(close,by)>=bill-1}
const habitMonths=f=>lastMonths(6).map(m=>[m,m===NOWYM?null:f(m)]).filter(x=>x[0]===NOWYM||x[1]!==null);
const aimRow=()=>habitMonths(m=>fullMonth(m)?inMonth(m,()=>earned()-spentC())>=HAB.aim:null);
const fullRow=()=>habitMonths(m=>{const l=Object.keys(A).filter(i=>A[i].lim).map(i=>paidInFull(i,m)).filter(x=>x!==null);return l.length?l.every(Boolean):null});
function habits(){
 const cs=cardSpend(),left=earned()-spentC(),aims=aimRow(),full=fullRow(),a=streak(aims),b=streak(full),cards=Object.values(A).some(x=>x.lim),sd=Object.values(A).some(x=>x.lim&&x.sd),run=(n,more='')=>n>1?n+' months in a row'+more:n?'Last month':'';
 const aim=HAB.aim?`<p class="sub">${minus(left)} of ${inr(HAB.aim)} so far this month</p>${meter(Math.max(0,left/HAB.aim),9)}${aims.length>1?`<p class="sub">${run(a)||'A fresh start this month'}</p>`+dots(aims,'target met','target missed'):''}`:'<p class="sub">Choose how much to have left over each month.</p>';
 const paid=!cards?'<p class="sub">You have no credit cards. Nice.</p>':!sd?'<p class="sub">Set a statement day on your cards in Accounts to follow this.</p>':full.length>1?`<p class="sub">${run(b,', so no card interest')||'Pay the full bill to start'}</p>`+dots(full,'paid in full','not paid in full'):'<p class="sub">Starts after your next card bill is due.</p>';
 const limit=HAB.cap?`<p class="sub">${inr(Math.round(cs))} of the ${inr(HAB.cap)} limit you set</p>${meter(cs/HAB.cap)}<p class="sub">${cs>HAB.cap?'Over your limit. Use your bank or UPI for the rest of the month.':inr(Math.round(HAB.cap-cs))+' left'}</p>`:`<p class="sub">${inr(Math.round(cs))} so far. A limit helps you stop in time.</p>`;
 return card('','Good habits',`<div class="hab"><div><b>Monthly savings target</b>${aim}<button class="btn small" style="margin-top:10px" data-haim>${HAB.aim?'Change target':'Set a target'}</button></div><div><b>Cards paid in full</b>${paid}</div>${cards?`<div><b>Card spending this month</b>${limit}<button class="btn small" style="margin-top:10px" data-hcap>${HAB.cap?'Change limit':'Set a limit'}</button></div>`:''}</div>`)}
V.goals=()=>{
 const st=goalStates(),l=byDate(liveGoals()),now=l.filter(g=>g.by===NOWYM),old=GOALS.filter(g=>g.done),way=road();
 return head('Goals','Something to save for, and a reason not to swipe.','<button class="btn pri" data-gnew>Add a goal</button>')+goalTabs('goals')+`<div class="grid">${card('hero','',`<p class="sub">Set aside for your goals</p><p class="big">${inr(aside())}</p><span class="facts wide">${fact('You can still set aside',inr(freeNow()),'after bills and cards')}${fact('To go this month',inr(sum(now,g=>st.get(g).need)),now.length?esc(now[0].n):'no goal ends now')}${fact('Usual spare money',noUsual()||noIncome()?'Not known yet':minus(Math.round(spareMonth()/100)*100),'a month, from the forecast')}${fact('Goals reached',(old.length+l.filter(g=>g.set>=g.target).length)+' of '+GOALS.length)}</span><p class="sub" style="margin-top:12px">The money stays in your bank. This is a label, so you don’t spend it by accident.</p>`)}${l.length&&(noUsual()||noIncome())?card('','',usualMissing()):''}${way?card('','The road ahead',way):''}${l.map(g=>goalCard(g,st.get(g))).join('')||card('','','<p>No goals yet. What would make saving worth it?</p>')}${habits()}${old.length?card('','Done',old.map(g=>`<div class="row"><span class="gico">${ic(g.i)}</span><span class="g"><b>${esc(g.what||g.n)}</b><span class="sub block">${day(g.done)} · you saved ${inr(g.set)}</span></span><button class="btn small" data-gdel="${g.id}">Remove</button></div>`).join('')):''}</div>`};
/* --- ideas: wait a while, then decide --- */
const WAIT=30,ideaAge=x=>Math.round((Date.parse(TODAYISO)-Date.parse(x.d))/864e5);
function ideaCard(x,r,ym){
 const a=ideaAge(x),ok=a>=WAIT,mn=monthName(ym),left=r.spare-sum(r.goals,g=>g[1]),says=r.spare<=0?`${mn} has no spare money for this.`:x.a>left?`More than ${mn} has left after your goals.`:`${pct(x.a/r.spare)} of ${mn}’s spare money.`;
 return card('s4 goal','',`<div class="gtop"><span class="gico">${ic(x.i)}</span><span class="g"><h2>${esc(x.n)}</h2><span class="sub block">Added ${short(x.d)}</span></span></div><p class="val" style="margin-top:12px">${inr(x.a)}</p><p class="sub">${says}</p><div class="gbar" style="margin:12px 0 6px" role="img" aria-label="${Math.min(a,WAIT)} of ${WAIT} days waited"><i style="width:${Math.min(1,a/WAIT)*100}%"></i></div><p class="sub">${ok?`You’ve waited ${WAIT} days. Still want it?`:`${WAIT-a} days left to think about it.`}</p><div class="pills" style="margin-top:12px"><button class="btn small ${ok?'pri':''}" data-igoal="${x.id}">Make it a goal</button><button class="btn small" data-idrop="${x.id}">Don’t need it</button></div>`)}
V.ideas=()=>{
 const r=nextSpare(),ym=shiftYM(NOWYM,1),drop=IDEAS.filter(x=>x.gone),on=IDEAS.filter(x=>!x.gone);
 return head('Goals','Park a wish here instead of buying it today.','<button class="btn pri" data-inew>Add an idea</button>')+goalTabs('ideas')+`<div class="grid">${card('hero','',`<p class="sub">Not spent, because you waited</p><p class="big">${inr(sum(drop,x=>x.a))}</p><p class="sub" style="margin-top:6px">${drop.length} idea${drop.length===1?'':'s'} you decided against.</p>`)}${spareCard()}${on.map(x=>ideaCard(x,r,ym)).join('')||card('','','<p>No ideas waiting. Add the next thing you’re tempted by.</p>')}</div>`};
/* --- forms --- */
const pickMonth=(l,n,v,none='')=>`<label class="field">${l}<select name="${n}">${opts([...(none?[['',none]]:[]),...[...new Set([v,...Array.from({length:36},(_,i)=>shiftYM(NOWYM,i))])].filter(Boolean).sort().map(m=>[m,monthFull(m)])],v)}</select></label>`;
function openGoal(g,pre={}){
 const x=g||{k:'save',n:'',i:'plane',target:'',by:shiftYM(NOWYM,2),use:shiftYM(NOWYM,3),...pre},rw=x.k==='reward',hide=rw?'':'hidden';
 const kinds=[['save','Save for something','Save the full price, then use it'],['reward','Earn a reward','Save a bigger amount to unlock a treat']].map(([k,t,s])=>`<button type="button" class="choice" data-gk="${k}" aria-pressed="${x.k===k}"><span><b>${t}</b><span class="sub block">${s}</span></span></button>`).join('');
 dialog(g?'Change goal':'Add a goal','Give your savings a job.','gf',`<div class="choices" style="margin-bottom:14px">${kinds}</div><div class="form">${inp('Name','n',`value="${esc(x.n)}" placeholder="March vacation" maxlength="40" required`)}${pick('Picture','i',GICON,x.i)}${mfield('Save','target',x.target,'INR','placeholder="1,00,000" required')}${pickMonth('By the end of','by',x.by)}<div data-rw ${hide}>${inp('The reward','what',`value="${esc(x.what||'')}" placeholder="Drone" maxlength="40"`)}</div><div data-rw ${hide}>${mfield('Its price','price',x.price||'','INR','placeholder="45,000"')}</div>${pickMonth('Use it in','use',x.use,'Just keep it')}${pick('Whose goal','o',[['hh','Household'],...PEOPLE.map(p=>[p.id,p.n])],x.o||'hh')}</div><div style="margin-top:12px">${inp('Why it matters to you (optional)','why',`value="${esc(x.why||'')}" placeholder="A week off together" maxlength="80"`)}</div>${g?`<button type="button" class="btn small" style="margin-top:14px" data-gdel="${g.id}">Remove goal</button>`:''}`,g?'Save':'Add goal',`data-k="${x.k}" data-id="${g?.id||''}" data-idea="${pre.idea||''}"`)}
function saveGoal(f){
 const k=f.dataset.k,v={k,n:clean(f.n.value),i:f.i.value,target:N(f.target.value),by:f.by.value,use:f.use.value,o:f.o.value,why:clean(f.why.value)};
 if(!v.n)return oops('Give the goal a name.');if(!(v.target>0))return oops('Enter how much to save.');if(v.use&&v.use<v.by)return oops('The month you use it can’t be before you’ve saved for it.');
 if(k==='reward'){v.what=clean(f.what.value);v.price=N(f.price.value);if(!v.what||!(v.price>0))return oops('Enter the reward and its price.');if(!v.use)return oops('Choose the month you’ll buy it.');if(v.price>=v.target)return oops('The reward should cost less than you save. Otherwise choose “Save for something”.')}
 const g=GOALS.find(x=>x.id===f.dataset.id);if(g){delete g.what;delete g.price;Object.assign(g,v)}else GOALS.push({id:uid('g'),set:0,...v});
 if(f.dataset.idea)IDEAS.splice(IDEAS.findIndex(x=>x.id===f.dataset.idea),1);$('#dlg').close();go('goals');toast(g?'Goal changed':'Goal added')}
const openPut=g=>{const f=freeNow();dialog('Set money aside',`For ${esc(g.n)}. You can set aside up to ${inr(f)} now.`,'gp',`<div class="pills" style="margin-bottom:12px"><button type="button" class="pill" data-gdir="1" aria-pressed="true">Set aside</button><button type="button" class="pill" data-gdir="-1" aria-pressed="false" ${g.set?'':'disabled'}>Take back</button></div>${mfield('Amount','a',Math.min(goalStates().get(g).each,f)||'','INR','required')}<p class="sub" style="margin-top:10px">Nothing moves in your bank.</p>`,'Save',`data-id="${g.id}" data-dir="1"`)};
function savePut(f){
 const g=GOALS.find(x=>x.id===f.dataset.id),a=N(f.a.value),dir=+f.dataset.dir;
 if(!(a>0))return oops('Enter the amount.');if(dir>0&&a>freeNow())return oops(`Only ${inr(freeNow())} is free after bills, cards and your other goals.`);if(dir<0&&a>g.set)return oops(`Only ${inr(g.set)} is set aside.`);
 const was=g.set/g.target;g.set+=dir*a;const p=g.set/g.target,step=[.75,.5,.25].find(x=>p>=x&&was<x);$('#dlg').close();go('goals');
 toast(p>=1&&was<1?(g.k==='reward'?g.what+' unlocked!':g.n+': you did it!'):step?`${step*100}% of the way to ${g.n}`:dir>0?'Set aside':'Taken back')}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset,G1=i=>GOALS.find(x=>x.id===i),I1=i=>IDEAS.find(x=>x.id===i),press=s=>$$(s).forEach(x=>x.setAttribute('aria-pressed',x===b));
 if('gnew'in d)openGoal();else if(d.gedit)openGoal(G1(d.gedit));else if(d.gput)openPut(G1(d.gput));
 else if(d.gmove){const g=G1(d.gmove);g.by=d.to;if(g.use&&g.use<g.by)g.use=g.by;go('goals');toast('Moved to '+monthFull(d.to))}
 else if(d.gk){$('#gf').dataset.k=d.gk;press('[data-gk]');$$('[data-rw]').forEach(x=>x.hidden=d.gk!=='reward')}
 else if(d.gdir){$('#gp').dataset.dir=d.gdir;press('[data-gdir]')}
 else if(d.gdel){if(!d.sure){d.sure=1;b.textContent='Tap again to remove';return}GOALS.splice(GOALS.indexOf(G1(d.gdel)),1);if($('#dlg').open)$('#dlg').close();go('goals');toast('Goal removed')}
 else if(d.gdone){const g=G1(d.gdone);g.done=TODAYISO;go('goals');toast(`${g.what||g.n}: enjoy it! Remember to add what you spent`)}
 else if('hcap'in d)dialog('Monthly card limit','A limit you set for yourself, not your bank’s.','hc',mfield('Limit for all cards, or 0 for none','a',HAB.cap||'','INR','required'));
 else if('haim'in d)dialog('Monthly savings target','How much you want left over each month: what you earn, less what you spend.','hm',mfield('Save each month, or 0 for none','a',HAB.aim||'','INR','required'));
 else if('inew'in d)dialog('Add an idea',`Wait ${WAIT} days. If you still want it, make it a goal.`,'idf',`<div class="form">${inp('What is it?','n','placeholder="Camera lens" maxlength="40" required')}${mfield('Price','a','','INR','required')}${pick('Picture','i',GICON,'star')}</div>`,'Add idea');
 else if(d.igoal){const x=I1(d.igoal);openGoal(null,{n:x.n,i:x.i,target:x.a,idea:x.id})}
 else if(d.idrop){const x=I1(d.idrop);x.gone=1;go('ideas');toast(inr(x.a)+' stays with you')}});
document.addEventListener('submit',e=>{
 const f=e.target;if(f.id==='gf')saveGoal(f);if(f.id==='gp')savePut(f);
 if(f.id==='hc'||f.id==='hm'){if(!/\d/.test(f.a.value))return oops('Enter an amount, or 0.');HAB[f.id==='hc'?'cap':'aim']=N(f.a.value);$('#dlg').close();go(page)}
 if(f.id==='idf'){const n=clean(f.n.value),a=N(f.a.value);if(!n||!(a>0))return oops('Enter a name and a price.');IDEAS.push({id:uid('w'),n,a,i:f.i.value,d:TODAYISO});$('#dlg').close();go('ideas');toast(`Parked. Come back in ${WAIT} days`)}});
const goalHome=()=>{const st=goalStates(),l=byDate(liveGoals()).filter(g=>g.set<g.target).slice(0,3);return card('','Goals',l.length?`<div class="ghome">${l.map(g=>`<button class="ghg" data-go="goals"><span class="gico">${ic(g.i)}</span><span class="g"><b class="trunc">${esc(g.n)}</b><span class="gbar"><i style="width:${g.set/g.target*100}%"></i></span><span class="sub block">${inr(st.get(g).need)} to go by ${monthName(g.by)}</span></span></button>`).join('')}</div>`:'<p>Save for something you want, such as a trip or a new phone.</p>','<button class="btn small" data-go="goals">Open Goals</button>')};
