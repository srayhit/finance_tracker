/* ---------- Schedule: a diary of regular payments. "Mark paid" is what writes to the ledger. ---------- */
let calM=NOWYM,calD='',planF='all',later=false;const UNDO={};
/* The year is added when the date is a year or more away. */
const short=iso=>{const[y,m,d]=iso.split('-');return `${+d} ${MON[m-1]}${Math.abs(y*12+ +m-NOWYM.slice(0,4)*12-NOWYM.slice(5))>11?' '+y:''}`};
const inDays=d=>{const n=daysTill(d);return n<0?`${-n} day${n===-1?'':'s'} late`:n===0?'today':n===1?'tomorrow':`in ${n} days`};
/* A card with a statement day splits what is owed: this statement, and what was bought since.
   It is worked out from the ledger. A correction (stm) holds until the next statement. */
const onDom=(ym,d)=>ym+'-'+two(Math.min(d,+monthEndOf(ym))),monthEndOf=ym=>new Date(Date.UTC(+ym.slice(0,4),+ym.slice(5),0)).getUTCDate();
function stmt(id,a=A[id]){
 const now=onDom(NOWYM,a.sd),from=now<=TODAYISO?now:onDom(shiftYM(NOWYM,-1),a.sd),then=onDom(shiftYM(from.slice(0,7),1),a.sd),owed=-a.b,fresh=sum(T.filter(t=>t.ac===id&&t.t!=='in'&&isoOf(t)>from),t=>t.a),adj=a.stm?.d===from?a.stm.adj:0;
 const pay=L=>{const s=onDom(L.slice(0,7),a.day);return s>L?s:onDom(shiftYM(L.slice(0,7),1),a.day)},n=c2r(Math.min(owed-fresh+adj,Math.max(0,owed)+Math.max(0,adj))),due=n>.004?n:0;
 return{from,then,due,fresh:Math.max(0,c2r(owed-due)),by:pay(from),next:pay(due?from:then)}}
function cardDates(){for(const id in A)if(A[id].lim&&A[id].sd)A[id].next=stmt(id).next}
/* What to pay now: the statement if it's known, otherwise everything owed. */
const cardDue=id=>(A[id].sd&&stmt(id).due)||Math.max(0,-A[id].b);
const stmtSays=id=>{const a=A[id],s=stmt(id);return s.due?`Statement of ${short(s.from)}`:`Next statement ${short(s.then)}, so far`};
function openStmt(id){const a=A[id],s=a.sd&&stmt(id);dialog(a.n+' statement','Keeps what’s due now apart from what you’ve bought since.','stf',`<div class="form"><label class="field">Statement day (1–31)<input name="sd" type="number" min="1" max="31" value="${a.sd||''}" placeholder="20"></label>${mfield(s?`Still to pay from ${short(s.from)}`:'Still to pay from your last statement','due',s?s.due:'',a.c)}</div><p class="sub" style="margin-top:10px">The day your bank makes the bill, not the day you pay it. ${s?'Change the amount if your bank shows a different one. Leave the day empty to stop using statements.':'Leave the amount empty to let LedgerLab work it out.'}</p>`,'Save',`data-id="${id}"`)}
function saveStmt(f){
 const id=f.dataset.id,a=A[id],d=+f.sd.value;if(!f.sd.value){delete a.sd;delete a.stm;recalc();$('#dlg').close();go(page);return toast('Statements are off for this card')}
 if(!(d>=1&&d<=31&&d%1===0))return oops('Enter a day from 1 to 31.');const typed=f.due.value.trim(),v=N(typed||'0');if(!(v>=0))return oops('Enter the amount, or 0.');
 const was=a.sd&&stmt(id).due,moved=a.sd!==d;a.sd=d;if(moved)delete a.stm;
 const s=stmt(id),want=typed&&!(moved&&was!==undefined&&v===was)?v:!was&&moved&&s.by<TODAYISO?0:null;
 /* A bill whose date has passed is taken as paid, unless an amount says otherwise. */
 if(want!==null){const old=a.stm?.d===s.from?a.stm.adj:0;a.stm={d:s.from,adj:0};const raw=c2r(-a.b-sum(T.filter(t=>t.ac===id&&t.t!=='in'&&isoOf(t)>s.from),t=>t.a));a.stm.adj=want===s.due?old:c2r(want-raw);if(!a.stm.adj)delete a.stm}
 recalc();$('#dlg').close();go(page);toast('Statement saved')}
document.addEventListener('submit',e=>{if(e.target.id==='stf'){e.preventDefault();saveStmt(e.target)}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-stmt]');if(b)openStmt(b.dataset.stmt)});
/* Everything that is due, worked out from the thing itself, so nothing can drift apart. */
function todo(){
 const l=[...REG.map(r=>({key:'r:'+r.id,n:nameIn(r),s:`${r.g} › ${r.c}`,ac:r.ac,a:r.a,c:A[r.ac].c,d:r.next,kind:r.kind==='Income'?'inc':r.kind==='Subscription'?'sub':'bill',r,spend:r.kind!=='Income',inn:r.kind==='Income'})),
  ...INS.map(i=>({key:'i:'+i.id,n:nameIn(i),s:'Insurance renewal',ac:i.ac,a:i.prem,c:A[i.ac].c,d:i.next,kind:'bill',r:i,spend:1})),
  ...Object.entries(A).filter(([,a])=>a.lim&&a.b<-.004).map(([id,a])=>({key:'a:'+id,n:a.n,s:a.sd?stmtSays(id):'Credit card payment',a:cardDue(id),c:a.c,d:a.next,kind:'debt'})),
  ...LOANS.filter(x=>x.left>.004).map(x=>({key:'l:'+x.id,n:nameIn(x),s:'Loan EMI',a:Math.min(x.E,x.left+x.left*x.r/1200),c:'INR',d:loanNext(x),kind:'debt',r:{rep:'Monthly',day:x.day}})),
  ...upcoming().map(e=>({key:'f:'+e.x.id+e.k,n:e.x.n,s:e.t,a:Math.round(e.a),c:'INR',d:e.d,kind:'inv',fix:e.k,x:e.x.id,inn:e.k!=='in'}))];
 return l.sort((a,b)=>a.d.localeCompare(b.d))}
/* Dates an item falls on, up to a day. Only the first can be marked paid. */
function dates(t,to){const l=[];let d=t.d;while(d&&d<=to&&l.length<80){l.push(d);d=t.r?nextOn(t.r,d):''}return l}
const upBills=()=>sum(todo(),t=>{const l=t.key[0]==='l'&&LOANS.find(x=>'l:'+x.id===t.key);return(t.spend||l?conv(l?l.left*l.r/1200:t.a,t.c):0)*dates(t,monthEnd()).length});
const keyName=k=>{const[p,id]=k.split(':'),x=p==='a'?A[id]:({r:REG,i:INS,l:LOANS}[p]||[]).find(y=>y.id===id);return x?.n};
/* Payments already in the ledger that came from the diary. A loan's two lines count as one payment. */
function recorded(ym=NOWYM){
 const m=new Map();T.filter(t=>t.ym===ym).forEach((t,i)=>{const own=t.key||(/^(Interest: |Paid into )/.test(t.n)&&'f');if(!own)return;const k=t.rid||'t'+i,o=m.get(k);
  if(o)o.a+=t.a;else m.set(k,{rid:t.rid,key:own,n:t.key?keyName(t.key)||t.n:t.n.replace(/^(Interest: |Paid into )/,''),a:t.a,c:A[t.ac].c,ac:t.ac,d:t.d,iso:isoOf(t),i,inn:t.t==='in'})});
 return[...m.values()].sort((a,b)=>b.d-a.d||b.i-a.i)}
const canUndo=o=>o.rid&&UNDO[o.rid]&&Object.keys(UNDO).filter(r=>UNDO[r].key===o.key).at(-1)===o.rid;
const badge=iso=>{const[,m,d]=iso.split('-');return `<span class="dbadge ${daysTill(iso)<=3?'soon':''}"><b>${+d}</b>${MON[m-1]}</span>`};
const payBtn=(t,cls='')=>t.fix?`<button class="btn small ${cls}" data-fix="${t.fix}" data-x="${t.x}">${{int:'Mark received',in:'Mark paid',close:'Close it'}[t.fix]}</button>`:`<button class="btn small ${cls}" data-pay-key="${esc(t.key)}">${t.inn?'Mark received':'Mark paid'}</button>`;
const todoRow=(t,d=t.d)=>`<div class="drow ${t.inn?'in':''}">${badge(d)}<span class="g"><b>${esc(t.n)}</b><span class="sub block">${esc(t.s)}${t.ac?' · '+esc(A[t.ac].n):''}<br>${inDays(d)}</span></span>${t.key[0]==='r'?`<button class="pen" data-edreg="${t.key.slice(2)}" aria-label="Edit ${esc(t.n)}" title="Edit">${ic('pen')}</button>`:''}<span class="amt"><b class="mono">${t.a?(t.inn?'+':'')+money(Math.round(t.a*100)/100,t.c):''}</b>${d===t.d?payBtn(t,daysTill(d)<=7?'pri':''):'<span class="sub">Repeats</span>'}</span></div>`;
const doneRow=o=>`<div class="drow ${o.inn?'in':''}"><span class="tick" aria-hidden="true">✓</span><span class="g"><b>${esc(o.n)}</b><span class="sub block">${o.inn?'Received':'Paid'} ${short(o.iso)} · ${esc(A[o.ac].n)}</span></span><span class="amt"><b class="mono">${o.inn?'+':''}${money(Math.round(o.a*100)/100,o.c)}</b>${canUndo(o)?`<button class="btn small" data-undo="${o.rid}">Undo</button>`:''}</span></div>`;
function calendar(l){
 const[y,m]=calM.split('-').map(Number),n=new Date(Date.UTC(y,m,0)).getUTCDate(),lead=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,end=`${calM}-${n}`,on={};
 l.forEach(t=>dates(t,end).forEach(d=>{if(d.startsWith(calM))(on[d]??={due:[],done:[]}).due.push([t,d])}));
 recorded(calM).forEach(o=>{const d=o.iso;(on[d]??={due:[],done:[]}).done.push(o)});
 const cells=Array.from({length:n},(_,i)=>{const d=`${calM}-${String(i+1).padStart(2,'0')}`,o=on[d],out=o?.due.some(([t])=>!t.inn),inn=o?.due.some(([t])=>t.inn);
  return `<button class="cday ${d===TODAYISO?'now':''}" data-cal="${d}" aria-pressed="${calD===d}" aria-label="${short(d)}${o?`, ${[o.due.length&&o.due.length+' due',o.done.length&&o.done.length+' done'].filter(Boolean).join(', ')}`:''}">${i+1}<span class="marks">${o?.done.length?'<i class="mk done"></i>':''}${out?'<i class="mk pay"></i>':''}${inn?'<i class="mk in"></i>':''}</span></button>`}).join('');
 const o=on[calD],det=calD.startsWith(calM)?`<div class="cdet"><p><b>${day(calD)}</b></p>${o?o.done.map(doneRow).join('')+o.due.map(x=>todoRow(...x)).join(''):'<p class="sub">Nothing on this day.</p>'}</div>`:'';
 return `<div class="calhead"><button class="plus" data-calm="-1" aria-label="Previous month" ${calM<=(T[0]?.ym||NOWYM)?'disabled':''}>‹</button><b>${new Date(Date.UTC(y,m-1,1)).toLocaleString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</b><button class="plus" data-calm="1" aria-label="Next month">›</button></div><div class="cal"><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span><span>Su</span>${'<span></span>'.repeat(lead)}${cells}</div><div class="legend" style="margin-top:12px"><span><i class="mk done"></i>Done</span><span><i class="mk pay"></i>To pay</span><span><i class="mk in"></i>Coming in</span></div>${det||'<p class="sub" style="margin-top:8px">Tap a day to see what’s on it.</p>'}`}
V.plan=()=>{
 const all=todo(),f=all.filter(t=>planF==='all'||t.kind===planF),near=f.filter(t=>daysTill(t.d)<=31),far=f.filter(t=>daysTill(t.d)>31),show1=later?f:near,done=recorded(),to=addDays(TODAYISO,30);
 const next=s=>sum(all.filter(t=>!!t.inn===s),t=>conv(t.a,t.c)*dates(t,to).length),pm=r=>{const p=REPS[r.rep]||{};return p.w?52/12/p.w:p.m?1/p.m:0},reg=k=>sum(all.filter(t=>t.spend&&(!k||t.kind===k)),t=>conv(t.a,t.c)*pm(t.r));
 const groups={};show1.forEach(t=>{const k=t.d<TODAYISO?'Late':daysTill(t.d)<=7?'Next 7 days':t.d.startsWith(NOWYM)?'Later this month':day(t.d).replace(/^\d+ /,'');(groups[k]??=[]).push(t)});
 const FL=[['all','All'],['inc','Income'],['bill','Bills'],['sub','Subscriptions'],['debt','Cards and loans'],['inv','Investments']].filter(([k])=>k==='all'||all.some(t=>t.kind===k));
 return head('Schedule','See what’s due and what’s coming in. Tap “Mark paid” or “Mark received”, and it goes into your ledger.','<button class="btn pri" data-new="plan">Add</button>')+`<div class="grid">${card('hero','',`<p class="sub">To pay in the next 30 days</p><p class="big">${inr(Math.round(next(false)))}</p><span class="facts wide">${fact('Coming in',inr(Math.round(next(true))),'next 30 days')}${fact('Regular bills',inr(Math.round(reg())),'a month on average')}${fact('Subscriptions',inr(Math.round(reg('sub'))),'part of regular bills')}${fact('Done this month',done.length,'in your ledger')}</span>`)}
 ${card('s7','To do',`<div class="pills" role="group" aria-label="Show">${FL.map(([k,l])=>`<button class="pill" data-planf="${k}" aria-pressed="${planF===k}">${l}</button>`).join('')}</div><div class="legend key" style="margin-top:12px"><span><i></i>Going out</span><span><i class="kin"></i>Coming in</span></div>${Object.entries(groups).map(([k,v])=>`<h3 class="dgroup">${k}</h3>${v.map(t=>todoRow(t)).join('')}`).join('')||'<p style="margin-top:14px">Nothing due in the next month.</p>'}${far.length?`<button class="btn small" style="margin-top:14px" data-later>${later?'Show less':`Show ${far.length} later`}</button>`:''}`)}
 <div class="s5 stackcol">${card('','Calendar',calendar(all))}${card('','Done this month',done.length?done.map(doneRow).join(''):'<p>Nothing yet.</p>','<button class="btn small" data-go="ledger">See ledger</button>')}</div>
 ${insCard()}</div>`};

/* --- marking something paid --- */
const INCATS={Income:new Core.CategoryBook().categories.filter(c=>c.groupId==='income').map(c=>c.name)};
const catOpts=(s,inc)=>`<option value="">Choose a category</option>`+Object.entries(inc?INCATS:CATS).map(([g,l])=>`<optgroup label="${esc(g)}">${l.map(c=>`<option value="${esc(g+' › '+c)}" ${g+' › '+c===s?'selected':''}>${esc(c)}</option>`).join('')}</optgroup>`).join('');
const repOpts=s=>opts(Object.keys(REPS).map(x=>[x,x]),s);
function openPay(key){
 const t=todo().find(x=>x.key===key);if(!t)return;const k=key[0],same=Object.entries(A).filter(([,a])=>a.c===t.c&&((k==='r'||k==='i')&&!t.inn||!a.lim)),who=k==='a'?own(A[key.slice(2)]):k==='l'?own(LOANS.find(l=>'l:'+l.id===key)):'',from=t.ac||same.sort((a,b)=>(own(b[1])===who)-(own(a[1])===who)||b[1].b-a[1].b)[0]?.[0];
 dialog(esc(t.n),'Check the details, then save. This records it. LedgerLab never moves real money.','py',`<div class="form">${mfield(t.inn?'Amount received':'Amount paid','a',Math.round(t.a*100)/100,t.c,'required')}${dfield(t.inn?'Date received':'Date paid','d')}<label class="field">${t.inn?'Into':'Paid from'}<select name="ac">${opts(same.map(([i,a])=>[i,`${a.n}, ${a.lim?'card':m2(a.b,a.c)}`]),from)}</select></label>${k==='r'?`<label class="field">Category<select name="cat">${catOpts(t.s,t.inn)}</select></label>${forWho(t.r.w,t.inn)}`:''}${k==='a'?forWhat(from,key.slice(2),''):''}</div><div id="pyn" aria-live="polite"></div>`,'Save to ledger',`data-key="${esc(key)}"`);
 if(k==='r'||k==='i')$('#py > div:last-child').insertAdjacentHTML('afterbegin',`<button type="button" class="btn" style="margin-right:auto" data-skip="${esc(key)}">Skip this one</button>`);payNote()}
function cardLeft(id,a,c){const s=stmt(id),left=c2r(s.due-a);return left>.004?`<br>Leaves ${money(left,c)} of this statement to pay by ${short(s.by)}.`:s.due&&s.fresh-Math.max(0,-left)>.004?`<br>${money(c2r(s.fresh+Math.min(0,left)),c)} bought since then goes on your next statement.`:''}
function payNote(){
 const f=$('#py'),key=f.dataset.key,t=todo().find(x=>x.key===key),k=key[0],a=N(f.a.value),l=k==='l'&&LOANS.find(x=>key==='l:'+x.id),nx=t.r&&nextOn(t.r,t.d),was=f.keep?.checked,clr=f.clear?f.clear.checked:true;
 const it=l?Math.round(l.left*l.r/12)/100:0,diff=Math.abs(a-t.a)>.005;
 if(f.jp)f.querySelector('[data-jpw]').hidden=!between(f.ac.value,key.slice(2));
 $('#pyn').innerHTML=`<p class="fx mono">${l?(a>it?`<b>ƒ</b> interest ${inr(it,2)} + principal ${inr(a-it,2)}<br>`:'This must be more than the interest, '+inr(it,2)+'.<br>'):''}${k==='a'?`Moves ${money(a,t.c)} to your card. What you bought with the card already counted as spending, so this doesn’t count again.${A[key.slice(2)].sd?cardLeft(key.slice(2),a,t.c):''}`:k==='l'?'Interest is spending. Principal lowers your loan.':`Adds ${money(a,t.c)} to ${esc((f.cat?f.cat.value:'Money › '+catNow('Money','Insurance'))||'your ledger')}.`}${nx&&k!=='a'?`<br>Next one: ${day(nx)}`:''}${(k==='a'||k==='l')&&f.ac.value&&own(A[f.ac.value])!==own(l||A[key.slice(2)])?'<br>'+(k==='l'?'The principal counts'+moveSays(f.ac.value,key.slice(2)).slice(6):moveSays(f.ac.value,key.slice(2),f.jp?.value)):''}</p>${(k==='r'||k==='i')&&diff&&nx?`<label class="check"><input type="checkbox" name="keep" ${was?'checked':''}> <span>Use ${money(a,t.c)} next time too</span></label>`:''}${k==='a'&&!A[key.slice(2)].sd&&a<t.a-.004?`<label class="check"><input type="checkbox" name="clear" ${clr?'checked':''}> <span>This covers what’s due now. Remind me about the rest next month</span></label>`:''}`}
function record(key,v){
 const[k,id]=[key[0],key.slice(2)],rid=uid('p'),x=k==='a'?A[id]:{r:REG,i:INS,l:LOANS}[k].find(y=>y.id===id),bal=Object.fromEntries(Object.entries(A).map(([i,a])=>[i,a.b])),F0=k==='l'?['left','emis','intPaid','intLeft','paid','adv']:k==='r'?['next','a']:['next','prem'],old=Object.fromEntries(F0.map(y=>[y,x[y]])),tag={key,rid,due:k==='l'?loanNext(x):k==='a'?x.next+':'+v.a:x.next};
 if(k==='r'||k==='i'){const[g,c]=(v.cat||(k==='r'?x.g+' › '+x.c:'Money › '+catNow('Money','Insurance'))).split(' › ');const inc=x.kind==='Income';A[v.ac].b+=inc?v.a:-v.a;post(v.d,x.n,g,c,v.a,v.ac,inc?'in':'out',{...tag,reg:1,w:k==='i'?own(x):v.w||x.w});if(v.keep)x[k==='r'?'a':'prem']=v.a;goNext(x)}
 if(k==='a'){A[v.ac].b-=v.a;x.b+=v.a;post(v.d,'To '+x.n,'Transfer','Card payment',v.a,v.ac,'move',{...tag,jp:v.jp});if(!x.sd&&(v.clear||x.b>=-.004)){goNext({...x,rep:'Monthly'},x);T.forEach(t=>{if(t.rid===rid)t.moved=1})}}
 if(k==='l'){const it=Math.round(x.left*x.r/12)/100,pr=Math.min(v.a-it,x.left),pd=it+pr;A[v.ac].b-=pd;x.left-=pr;x.paid++;x.adv=(x.adv||0)+1;const R=x.left>.005?sched(x.left,x.r,x.E).rows:[];x.emis=R.length;x.intPaid+=it;x.intLeft=sum(R,y=>y[0]);post(v.d,x.n+' interest','Money','Loan interest',it,v.ac,'out',{...tag,w:own(x)});post(v.d,x.n+' principal','Transfer','Loan principal',pr,v.ac,'move',tag)}
 UNDO[rid]={key,delta:Object.entries(A).map(([i,a])=>[i,a.b-(bal[i]??a.b)]).filter(y=>y[1]),back:()=>{Object.assign(x,old);if(k==='r'&&!REG.includes(x))REG.push(x)}};recalc()}
/* Move to the next date. Something that happens once is finished. */
function goNext(r,into=r){const n=nextOn(r,r.next);if(n)into.next=n;else if(REG.includes(r))REG.splice(REG.indexOf(r),1)}
function undoPay(rid){const u=UNDO[rid],off=u.delta.find(([i,d])=>d&&!isOpen(i));if(off)return toast(A[off[0]].n+' is closed. Reopen it first');u.delta.forEach(([i,d])=>A[i].b-=d);u.back();for(let i=T.length;i--;)if(T[i].rid===rid)T.splice(i,1);delete UNDO[rid];recalc();go(page);toast('Undone. It’s back in your to-do list')}
function savePay(f){
 const key=f.dataset.key,k=key[0],a=N(f.a.value),d=f.d.value,n=keyName(key),t=todo().find(x=>x.key===key);
 if(!(a>0))return oops('Enter the amount.');if(!d||d>TODAYISO)return oops('The date cannot be in the future.');if(!f.ac.value)return oops('Add an account in this currency first.');if(f.cat&&!f.cat.value)return oops('Choose a category.');
 if(k==='l'){const l=LOANS.find(l=>'l:'+l.id===key);if(a<=l.left*l.r/1200)return oops('The payment must be more than this month’s interest.')}
 record(key,{a,d,ac:f.ac.value,cat:f.cat?.value,w:f.w?.value,jp:k==='a'?jpOf(f.ac.value,key.slice(2),f.jp?.value):undefined,keep:f.keep?.checked,clear:f.clear?f.clear.checked:true});$('#dlg').close();go(page);toast(`${n} saved to your ledger`)}

/* --- adding and editing regular payments --- */
function regHint(f){const p=f.paid.value==='yes',a=N(f.bal.value),c=A[f.ac.value].c,d=f.date.value;$('#bh').innerHTML=p?`<b>Goes into your ledger now:</b> ${a?money(a,c):'the amount'} on ${d?day(d):'the date'}.${REPS[f.rep.value].m||REPS[f.rep.value].w?` Next reminder: ${d?day(nextOn({rep:f.rep.value,day:+d.slice(8)},d)):'the date after'}.`:''}`:'<b>Saved as a reminder.</b> Your ledger doesn’t change until you tap '+(f.type.value==='Income'?'Mark received.':'Mark paid.')}
/* The name usually says what it is, so suggest the category until the person picks one. */
const HELP=/\b(maid|cook|cleaner|driver|gardener|nanny|househelp|house help)\b/i;
function guessCat(n){
 const w=n.toLowerCase(),hit=Object.entries(CATS).flatMap(([g,l])=>l.map(c=>[g,c])).filter(([,c])=>w.includes(c.toLowerCase())).sort((a,b)=>b[1].length-a[1].length)[0];
 if(hit)return hit.join(' › ');if(HELP.test(n))return 'Home › '+catNow('Home','Household help');
 const o=parse('100 '+n);return o.categoryId==='needs'?'':book().label(o.categoryId)}
function regKind(f){const inc=f.type.value==='Income';if(inc!==!!f.dataset.inc){f.cat.innerHTML=catOpts('',inc);inc?f.dataset.inc=1:delete f.dataset.inc}}
function regGuess(f){if(f.dataset.own)return;const pay=/^(my )?(salary|pension|stipend|bonus|rent received|freelance)\b/i.exec(f.n.value.trim()),l=pay?'Income › '+({pension:'Other income',stipend:'Other income',bonus:'Bonus','rent received':'Rental',freelance:'Freelance'}[pay[2].toLowerCase()]||'Salary'):guessCat(f.n.value);f.type.value=pay?'Income':l.startsWith('Digital')?'Subscription':'Bill';regKind(f);f.cat.value=l;if(f.cat.selectedIndex<0)f.cat.value=''}
function openReg(id){const r=REG.find(x=>x.id===id);dialog('Edit '+esc(r.n),'Changes apply from the next payment. Past entries stay as they are.','rg',`<div class="form"><label class="field">Name<input name="n" value="${esc(r.n)}" maxlength="40" autocomplete="off" required></label>${mfield('Usual amount','a',r.a,A[r.ac].c)}<label class="field">Kind<select name="type">${opts(r.kind==='Income'?[['Income','Money coming in']]:[['Bill','Bill'],['Subscription','Subscription']],r.kind)}</select></label><label class="field">Category<select name="cat">${catOpts(r.g+' › '+r.c,r.kind==='Income')}</select></label><label class="field">Account<select name="ac">${opts(payers(r.kind!=='Income'),r.ac)}</select></label>${forWho(r.w,r.kind==='Income')}<label class="field">Repeats<select name="rep">${repOpts(r.rep)}</select></label>${dfield('Next due','d',r.next,'required')}</div>`,'Save',`data-id="${id}"`);$('#rg > div:last-child').insertAdjacentHTML('afterbegin',`<button type="button" class="btn" style="margin-right:auto" data-stop="${id}">Stop it</button>`)}
const regTaken=(n,self,o)=>[...REG,...INS].some(x=>x!==self&&ownerOf(x)===o&&x.n.toLowerCase()===n.toLowerCase());
function saveReg(f){
 const r=REG.find(x=>x.id===f.dataset.id),n=f.n.value.replace(/[<>"›]/g,'').trim(),a=N(f.a.value);if(!n)return oops('Give it a name.');if(/\d(?:[\s-]?\d){7,}/.test(n))return oops('Use a simple name, not an account or customer number.');if(regTaken(n,r,f.w.value))return oops(takenMsg(n,f.w.value));if(!(a>0))return oops('Enter the amount.');if(!f.cat.value)return oops('Choose a category.');if(!f.d.value)return oops('Choose the next date.');
 const[g,c]=f.cat.value.split(' › ');T.forEach(t=>{if(t.key==='r:'+r.id&&t.n===r.n)t.n=n});if(f.d.value!==r.next)r.day=+f.d.value.slice(8);Object.assign(r,{n,a,g,c,kind:f.type.value,ac:f.ac.value,w:f.w.value,rep:f.rep.value,next:f.d.value});$('#dlg').close();go(page);toast(n+' updated')}
/* Typed it in by hand instead? Offer to tick off the matching reminder, so it isn't recorded twice. */
function matchReg(t){
 const w=t.n.toLowerCase();return REG.find(r=>r.kind!=='Income'&&A[r.ac].c===A[t.ac].c&&daysTill(r.next)<=14&&(w.includes(r.n.toLowerCase())||(r.g===t.g&&r.c===t.c&&Math.abs(r.a-t.a)<=r.a*.1)))}
function askTick(r,t){t.rid=uid('q');$('#dlg').innerHTML=`<h1>Is this your ${esc(r.n)} payment?</h1><p style="margin:10px 0 18px">It’s in your schedule for ${day(r.next)}. Ticking it off stops you recording it twice.</p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-close>No, it’s separate</button><button class="btn pri" data-tick="${r.id},${t.rid}">Yes, tick it off</button></div>`;$('#dlg').showModal()}
const dueSoon=()=>todo().filter(t=>!t.fix&&!t.inn&&daysTill(t.d)<=14);

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.payKey)openPay(d.payKey);
 else if(d.undo)undoPay(d.undo);
 else if(d.planf){planF=d.planf;later=false;go('plan')}
 else if('later'in d){later=!later;go('plan')}
 else if(d.cal){calD=calD===d.cal?'':d.cal;go('plan');$(`[data-cal="${d.cal}"]`).focus({preventScroll:true})}
 else if(d.calm){calM=addM(calM+'-01',+d.calm).slice(0,7);calD='';go('plan')}
 else if(d.edreg)openReg(d.edreg);
 else if(d.stop){const i=REG.findIndex(r=>r.id===d.stop),n=REG[i].n;REG.splice(i,1);$('#dlg').close();go(page);toast(n+' stopped. Past entries stay in your ledger')}
 else if(d.skip){const r=[...REG,...INS].find(x=>x.id===d.skip.slice(2)),n=r.n;goNext(r);$('#dlg').close();go(page);toast(`${n} skipped. Nothing was recorded`)}
 else if(d.tick){const[i,rid]=d.tick.split(','),r=REG.find(x=>x.id===i),t=T.find(x=>x.rid===rid);Object.assign(t,{key:'r:'+i,reg:1});goNext(r);recalc();$('#dlg').close();go(page);toast(r.n+' ticked off in Schedule')}});
document.addEventListener('input',e=>{const f=e.target.form;if(f?.id==='py'&&e.target.type!=='checkbox')payNote();
 if(f?.id==='af'&&f.dataset.kind==='bill'){if(e.target.name==='n')regGuess(f);if(e.target.name==='cat')f.dataset.own=1;if(e.target.name==='type')regKind(f);if(e.target.name==='paid'&&f.paid.value==='yes'&&f.date.value>TODAYISO)f.date.value=TODAYISO;regHint(f)}});
document.addEventListener('submit',e=>{if(e.target.id==='py')savePay(e.target);if(e.target.id==='rg')saveReg(e.target)});
