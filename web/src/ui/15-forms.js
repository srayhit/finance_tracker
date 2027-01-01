/* ---------- full form: the same checks and saving as quick entry ---------- */
let EF={};
const TYPES={Expense:'expense',Income:'income',Refund:'refund',Transfer:'transfer','Card payment':'card'};
function form(t){EF={t,w:ME,part:'',w2:'',amt:'',date:TODAYISO,ac:mine('sal'),to:'',desc:'',cat:'needs',tag:'',qty:'',recv:'',fee:'',orig:''};if(!isOpen(EF.to)||EF.to===EF.ac)EF.to=Object.keys(A).find(i=>i!==EF.ac);EF.w=own(A[EF.ac]);if(t==='Card payment'){const c=Object.entries(A).filter(([,a])=>a.lim).sort((a,b)=>a[1].b-b[1].b)[0];EF.to=c?.[0]||'';if(c)cardPick()}drawForm()}
function cardPick(){const c=A[EF.to];EF.amt=c.b<0?grp(cardDue(EF.to),c.c):'';EF.ac=Object.keys(A).find(i=>!A[i].lim&&A[i].c===c.c)||''}
function drawForm(){
 const e=EF,t=e.t,x=A[e.ac],y=A[e.to],c=(t==='Card payment'?y:x)?.c||'INR',sg=q=>q==='USD'?'$':'₹';
 const txt=(l,n,ph='',o='')=>`<label class="field">${l}<input name="${n}" value="${esc(e[n])}" placeholder="${ph}" autocomplete="off" maxlength="80" ${o}></label>`,num=(l,n,q,o='')=>`<label class="field">${l} (${sg(q)})<input name="${n}" ${MONEY} data-cur="${q}" value="${esc(e[n])}" ${o}></label>`,dt=`<label class="field">Date<input name="date" type="date" value="${e.date}" max="${TODAYISO}" required></label>`;
 const ac=(l,n,f)=>`<label class="field">${l}<select name="${n}">${opts(Object.entries(A).filter(([i,a])=>f(a,i)).map(([i,a])=>[i,`${a.n} (${a.c})`]),e[n])}</select></label>`;
 const b=book(),cats=inc=>`<label class="field">Category<select name="cat"><option value="needs">Choose a category</option>${b.groups.filter(g=>g.id!=='needs'&&(g.name==='Income')===inc).map(g=>`<optgroup label="${esc(g.name)}">${b.categories.filter(k=>k.groupId===g.id).map(k=>`<option value="${k.id}" ${k.id===e.cat?'selected':''}>${esc(k.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
 const cash=a=>!a.lim,cards=Object.values(A).some(a=>a.lim);
 const m={
 Expense:()=>num('Amount','amt',c,'required')+dt+ac('Paid from','ac',()=>1)+txt('Description','desc','Uber to office')+cats(false)+forWho(e.w)+txt('Trip or tag (optional)','tag','Goa trip')+splitBox(e,c),
 Income:()=>num('Amount','amt',c,'required')+dt+ac('Received in','ac',cash)+txt('From','desc','Salary')+cats(true)+forWho(e.w,true),
 Refund:()=>`<label class="field">Original purchase<select name="orig"><option value="">Not in the list</option>${T.map((r,i)=>[r,i]).filter(([r])=>r.t==='out'&&isoOf(r)>=addDays(TODAYISO,-365)&&!/^(r|i|l):/.test(r.key||'')).reverse().map(([r,i])=>`<option value="${i}" ${String(i)===e.orig?'selected':''}>${esc(r.n)}, ${money(r.a,A[r.ac].c)}, ${short(isoOf(r))}</option>`).join('')}</select></label>`+num('Refund amount','amt',c,'required')+dt+ac('Received in','ac',()=>1)+(e.orig===''?txt('Description','desc','Returned shoes')+cats(false)+forWho(e.w):''),
 Transfer:()=>ac('From','ac',cash)+ac('To','to',(a,i)=>!a.lim&&i!==e.ac)+num(x.c===y?.c?'Amount':'You sent','amt',x.c,'required')+(y&&x.c!==y.c?num('They received','recv',y.c,'required'):'')+num('Fee, if any','fee',x.c)+dt+forWhat(e.ac,e.to,e.jp),
 'Card payment':()=>cards?ac('Card','to',a=>a.lim)+ac('Paid from','ac',a=>!a.lim&&a.c===c)+num('Amount','amt',c,'required')+dt+forWhat(e.ac,e.to,e.jp):'<p>Add a credit card first.</p>'};
 if(t==='Transfer'&&(!y||y.lim||e.to===e.ac)){e.to=Object.keys(A).find(i=>i!==e.ac&&!A[i].lim)||'';return e.to?drawForm():($('#ff').innerHTML='<p>Add a second account first.</p>')}
 $('#ff').innerHTML=`<form id="ef"><input type="hidden" name="type" value="${TYPES[t]}"><div class="form">${m[t]()}</div><p class="fx" id="tx" style="font-size:14px" aria-live="polite" hidden></p><p class="err" id="ee" role="alert" hidden></p>${t==='Card payment'&&!cards?'':'<button class="btn pri" style="margin-top:16px">Save entry</button>'}</form>`;formNote()}
function formNote(){
 const e=EF,x=A[e.ac],y=A[e.to],n=N(e.amt),r=N(e.recv),f=N(e.fee),o=e.orig!==''&&T[e.orig];let s='';
 if(e.t==='Transfer'&&y&&x.c!==y.c){const inrSide=x.c==='INR'?[n,r]:[r,n];s=n>0&&r>0?`<b>ƒ</b> ${inr(inrSide[0])} ÷ ${usd(inrSide[1])} = ₹${(inrSide[0]/inrSide[1]).toFixed(2)} per dollar${f&&x.c==='INR'?`, or ₹${((n+f)/r).toFixed(2)} with the fee`:''}`:'Enter both amounts to see your real rate.';if(own(x)!==own(y))s+='<br>'+moveSays(e.ac,e.to,e.jp)}
 else if(e.t==='Transfer')s=moveSays(e.ac,e.to,e.jp)+(f?' The fee is spending.':'');
 if(e.t==='Card payment'&&y)s=`You owe ${money(Math.max(0,-y.b),y.c)} on this card. Paying it is not counted as spending again.`+(own(x)!==own(y)?' '+moveSays(e.ac,e.to,e.jp):'');
 if(e.t==='Refund')s=o?`Lowers your ${esc(o.g)} › ${esc(o.c)} spending this month. It is not income.`:'Lowers spending in the category you choose. It is not income.';
 $('#tx').innerHTML=s;$('#tx').hidden=!s}
function editForm(t){
 const n=t.name;if(!n||n==='type')return;EF[n]=t.value;const f=$('#ef');
 if(n==='desc'&&EF.t!=='Refund'&&!EF.own){const g=catId(t.value);EF.cat=EF.guess=f.cat.querySelector(`option[value="${g}"]`)?g:'needs';f.cat.value=EF.cat}
 if(n==='cat')EF.own=1;if(n==='w')EF.wown=1;if(n==='ac'&&!EF.wown)EF.w=own(A[t.value]);
 if(t.tagName==='SELECT'&&n!=='cat'){
  if(n==='orig'&&t.value!==''){const o=T[t.value];EF.ac=o.ac;EF.amt=grp(o.a-(o.back||0),A[o.ac].c)}
  if(n==='to'&&EF.t==='Card payment')cardPick();
  drawForm();$(`#ef [name=${n}]`).focus({preventScroll:true})}
 else formNote()}
const catId=s=>{const b=book(),l=EF.t==='Income'?'':guessCat(s),hit=l&&b.categories.find(c=>b.label(c.id)===l);if(hit)return hit.id;const o=parse('100 '+s+(EF.t==='Income'?' received':''));return o.categoryId};
function saveForm(f){
 const e=EF,n=N(e.amt),bad=t=>{$('#ee').textContent=t;$('#ee').hidden=false};if(!(n>0))return bad('Enter an amount above zero.');
 if(e.t==='Expense'||e.t==='Income'||(e.t==='Refund'&&e.orig==='')){if(e.cat==='needs')return bad('Choose a category.');f.dataset.cat=e.t==='Expense'&&e.desc.trim()?(e.guess||'needs'):e.cat;return saveEntry(f)}
 if(e.t==='Refund'){const o=T[e.orig],b=book(),left=o.a-(o.back||0),c=A[o.ac].c;if(A[e.ac].c!==c)return bad('Choose an account in the same currency as the purchase.');if(n>left+.004)return bad(left>0?`Only ${money(left,c)} of this purchase is left to refund.`:'This purchase was already fully refunded.');
  if(!e.date||e.date>TODAYISO)return bad('The date cannot be in the future.');if(e.date<isoOf(o))return bad('The refund can’t be before the purchase.');o.back=(o.back||0)+n;A[e.ac].b+=n;post(e.date,'Refund: '+o.n,o.g,o.c,n,e.ac,'refund',{of:o,w:o.w});const r=T.find(r=>r.t==='refund'&&r.a>0);if(r){r.a=-r.a;r.base=-r.base}return doneForm('Refund saved')}
 if(!e.date||e.date>TODAYISO)return bad('The date cannot be in the future.');if([e.ac,e.to].some(i=>A[i]?.c==='USD')&&!RATE)return bad(NORATE);
 if(twice(f,{d:e.date,a:n,ac:e.ac,t:'move'},bad))return;
 if(e.t==='Card payment'){record('a:'+e.to,{a:n,d:e.date,ac:e.ac,clear:n>=-A[e.to].b-.004,jp:jpOf(e.ac,e.to,e.jp)});return doneForm('Card payment saved')}
 const x=A[e.ac],y=A[e.to],got=x.c===y.c?n:N(e.recv);if(!(got>0))return bad('Enter the amount they received.');doMove({from:e.ac,to:e.to,sent:n,got,fee:N(e.fee),tcs:0,d:e.date,way:false,jp:jpOf(e.ac,e.to,e.jp)});doneForm('Transfer saved')}
const doneForm=t=>{recalc();go('ledger');scrollTo(0,0);toast(t)};
/* Same day, account and amount: ask once, never block. */
function twice(f,r,bad){if(f.dataset.sure===JSON.stringify(r))return false;const t=T.find(x=>isoOf(x)===r.d&&x.ac===r.ac&&x.t===r.t&&Math.abs(Math.abs(x.a)-r.a)<.005);if(!t)return false;f.dataset.sure=JSON.stringify(r);bad(`You already have “${t.n}” for ${money(r.a,A[r.ac].c)} on ${short(r.d)}. If this is a different one, save again.`);return true}

/* ---------- adding a loan, and changing its terms ---------- */
function loanTerms(){
 if(L.mode==='new'){const P=L.NP,r=L.NR,n=Math.round(L.NY*12);return P>0&&n>0&&r!==''?{P,r,E:Math.ceil(emi(P,r,n)-1e-6)}:null}
 if(!(L.P>0&&L.E>0)||(L.by==='months'?!(L.n>0):L.r===''))return null;const r=L.by==='rate'?L.r:rateFor(L.P,L.E,L.n);return{P:L.P,E:L.E,r}}
function saveLoan(f){
 const n=L.name.replace(/[<>"›]/g,'').trim(),old=L.mode==='old',own=LOANS.find(l=>l.id===at),v=loanTerms();
 if(!own){if(!n)return oopsL('Give the loan a name.');if(/\d(?:[\s-]?\d){7,}/.test(n+' '+L.from))return oopsL('Use a simple name, not a loan or account number.');if(nameTaken(n,null,L.o||ME))return oopsL(takenMsg(n,L.o||ME))}
 const rate=f.querySelector(`[data-l=${L.mode==='new'?'NR':'r'}]`);if(rate&&rate.value.trim()==='')return oopsL('Enter the yearly rate. Type 0 if there is no interest.');
 if(!v)return oopsL('Fill in the amounts first.');const s=v.r===null?null:v.r>60?null:sched(v.P,v.r,v.E);if(!s)return oopsL('These numbers don’t pay off the loan. Check the EMI, rate and months.');
 if(own){const left=Math.round(own.left)===v.P?own.left:v.P,R=sched(left,v.r,v.E).rows;Object.assign(own,{left,r:v.r,E:v.E,emis:R.length,intLeft:sum(R,x=>x[0]),P0:Math.max(own.P0,left)});for(const k in UNDO)if(UNDO[k].key==='l:'+own.id)delete UNDO[k];recalc();openLoan(own.id);return toast('New terms saved')}
 if(!L.date||L.date<TODAYISO)return oopsL('The next EMI date must be today or later.');
 const P0=old&&L.orig?L.orig:v.P,paid=old?Math.round(L.done):0;if(P0<v.P)return oopsL('The amount first borrowed can’t be less than what remains.');
 if(!old&&L.ac&&(!L.got||L.got>TODAYISO))return oopsL('The date you received the money can’t be in the future.');
 const id=uid('n'),l={id,n,o:L.o,from:clean(L.from)||'Lender not set',P0,r:v.r,months:s.rows.length,paid,day:+L.date.slice(8),base:L.date.slice(0,7),E:v.E,left:v.P,emis:s.rows.length,intPaid:paid&&L.orig?Math.max(0,paid*v.E-(P0-v.P)):0,intLeft:s.ti,decInt:0};
 LOANS.push(l);if(!old&&L.ac){A[L.ac].b+=v.P;post(L.got,n+' received','Transfer','Loan received',v.P,L.ac,'move',{loan:id})}recalc();openLoan(id);toast(n+' added. Its EMIs are in Schedule')}
const oopsL=t=>{$('#le').textContent=t;$('#le').hidden=false};

document.addEventListener('input',e=>{const t=e.target;if(t.form?.id==='ef')editForm(t);if(t.dataset.lt)L[t.dataset.lt]=t.value});
document.addEventListener('change',e=>{const t=e.target;if(t.form?.id==='ef'&&t.tagName!=='SELECT')editForm(t);if(t.dataset.lt==='ac'){L.ac=t.value;go('loan')}});
document.addEventListener('submit',e=>{if(e.target.id==='ef')saveForm(e.target);if(e.target.id==='lf')saveLoan(e.target)});
