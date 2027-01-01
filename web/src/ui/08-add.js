/* ---------- adding accounts, cards, investments and bills ---------- */
const NEW={bank:['Bank account','bank'],card:['Credit card','cards'],broker:['Brokerage','hold'],wallet:['Wallet','cash'],cash:['Cash','cash'],buy:['Investment','hold'],property:['Property','home'],vehicle:['Car or bike','car'],loan:['Loan','loan'],bill:['Regular payment','plan'],ins:['Insurance','plan'],budget:['Budget','chart'],fix:['FD, scheme or bond','bank']};
const tiles=l=>`<div class="tiles">${l.map(k=>`<button class="tile" ${k==='loan'?'data-loan="add"':k==='buy'?'data-inv=""':k==='fix'?'data-fixnew=""':k==='property'||k==='vehicle'?`data-asset="${k}"`:`data-new="${k}"`}><span class="ico">${ic(NEW[k][1])}</span>${NEW[k][0]}</button>`).join('')}</div>`;
const inp=(l,n,o='')=>`<label class="field" data-w="${n}">${l}<input name="${n}" autocomplete="off" ${o}></label>`;
const pick=(l,n,opts,s)=>`<label class="field" data-w="${n}">${l}<select name="${n}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${v===s?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const NUM='type="text" inputmode="decimal" data-money',CUR=[['INR','₹ Rupees'],['USD','$ US dollars']];
const payers=cards=>Object.entries(A).filter(([,a])=>cards||!a.lim).map(([i,a])=>[i,`${a.n} (${a.c})`]);
function openNew(k){
 const wrap=(t,sub,body)=>{$('#dlg').innerHTML=`<h1>${t}</h1><p class="sub" style="margin:4px 0 16px">${sub}</p>${body}`;if(!$('#dlg').open)$('#dlg').showModal()};
 if(k==='budget')return openBud();
 if(k==='account')return wrap('What are you adding?','You can change or close it later.',tiles(['bank','card','broker','wallet','cash','loan'])+closeRow);
 if(k==='plan')return wrap('What are you adding?','Regular payments are for things that repeat: rent, household help, subscriptions, phone bills.',tiles(['bill','ins'])+'<p style="margin-top:16px">Just want to record something you paid? <button class="btn small" data-go="add" data-shut>New entry</button></p>'+closeRow);
 if((k==='bill'||k==='ins')&&!Object.keys(A).length)return wrap('Add an account first','A regular payment needs an account to be paid from.',tiles(['bank','card','wallet','cash'])+closeRow);
 const F2={
 ins:['Add insurance',inp('Name','n','placeholder="Health cover" required')+pick('Type','type',['Term life','Health','Car or bike','Home','Travel','Other'].map(x=>[x,x]))+inp('Cover amount','cover',NUM)+inp('Premium','bal',NUM+' required')+pick('Paid','rep',['Yearly','Every 6 months','Every 3 months','Monthly'].map(x=>[x,x]))+pick('Paid from','ac',payers(true))+inp('Renewal date','date',`type="date" value="${shiftYM(NOWYM,1)}-01" min="${TODAYISO}"`)+belongs()+'<div class="field" style="grid-column:1/-1">Does it pay you back at the end? <button type="button" class="btn small" style="margin-left:8px" data-fixnew="LIC savings policy">Add it as a savings policy</button></div>'],
 bank:['Add a bank account',inp('Nickname','n','placeholder="Joint savings" required')+inp('Bank (optional)','bank')+pick('Type','type',[['Savings','Savings'],['Current','Current'],['Checking','Checking (US)']])+pick('Currency','c',CUR)+inp('Balance now','bal',NUM+' value="0"')+inp('As of','date',`type="date" value="${TODAYISO}" max="${TODAYISO}"`)+belongs()],
 card:['Add a credit card',inp('Nickname','n','placeholder="Travel card" required')+inp('Bank (optional)','bank')+pick('Currency','c',CUR)+inp('Credit limit','lim',NUM+' required')+inp('Owed now','bal',NUM+' value="0"')+inp('Payment due day (1–31)','due','type="number" min="1" max="31" required')+inp('Statement day (optional)','sd','type="number" min="1" max="31" placeholder="20"')+belongs()],
 broker:['Add a brokerage',inp('Name','n','placeholder="Zerodha" required')+pick('Currency','c',CUR)+inp('Cash in it now','bal',NUM+' value="0"')+belongs()+'<p class="sub" style="grid-column:1/-1">What you buy in it belongs to the same person. Add the investments you already hold from Investments › New entry.</p>'],
 wallet:['Add a wallet',inp('Nickname','n','placeholder="Metro wallet" required')+pick('Currency','c',CUR)+inp('Balance now','bal',NUM+' value="0"')+belongs()],
 cash:['Add cash',inp('Nickname','n','placeholder="Cash at home" required')+pick('Currency','c',CUR)+inp('Amount now','bal',NUM+' value="0"')+belongs()],
 bill:['Add a regular payment',inp('Name','n','placeholder="Household help" required')+inp('Amount','bal',NUM+' required')+`<label class="field">Category<select name="cat">${catOpts('')}</select></label>`+pick('Kind','type',[['Bill','Bill'],['Subscription','Subscription'],['Income','Money coming in']])+pick('Account','ac',payers(true))+pick('Repeats','rep',Object.keys(REPS).map(x=>[x,x]),'Monthly')+pick('Already done this one?','paid',[['no','No, remind me'],['yes','Yes, add it to my ledger']])+inp('Date','date',`type="date" value="${shiftYM(NOWYM,1)}-01"`)+forWho(own(A[payers(true)[0]?.[0]]))+'<p class="fx" id="bh" style="grid-column:1/-1;margin:0;font-size:14px"></p>']};
 const[t,f]=F2[k],sub=k==='bill'?'Anything that repeats. LedgerLab never moves real money.':k==='ins'?'For policies that only protect you. Never type a policy number.':'Use a nickname. Never type an account or card number.';
 wrap(t,sub,`<form id="af" data-kind="${k}"><div class="form">${f}</div><p class="err" id="ae" role="alert" hidden></p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px"><button type="button" class="btn" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`);if(k==='bill')regHint($('#af'))}
function saveNew(f){
 const k=f.dataset.kind,v=Object.fromEntries(new FormData(f)),fail=t=>{$('#ae').textContent=t;$('#ae').hidden=false};
 const n=(v.n||'').replace(/[<>&"]/g,'').trim();
 if(!n)return fail('Give it a name.');
 if(/\d(?:[\s-]?\d){7,}/.test(n+' '+(v.bank||'')))return fail('That looks like an account or card number. Use a nickname instead.');
 if(k!=='bill'&&k!=='ins'&&nameTaken(n,null,v.o||ME))return fail(takenMsg(n,v.o||ME));
 if(v.c==='USD'&&!RATE)return fail(NORATE);
 const id=uid('x'),dd=+(v.date||'').slice(8);
 if((k==='ins'||k==='bill')&&regTaken(n,null,v.o||v.w||ME))return fail(takenMsg(n,v.o||v.w||ME));
 if((k==='ins'||k==='bill')&&!v.date)return fail('Choose a date.');
 if(k==='ins'){if(!(N(v.bal)>0))return fail('Enter the premium.');INS.push({id,n,k:v.type,cover:N(v.cover),prem:N(v.bal),next:v.date,day:dd,rep:v.rep,ac:v.ac,o:v.o})}
 else if(k==='bill'){
  if(!(N(v.bal)>0))return fail('Enter the amount.');if(!v.cat)return fail('Choose a category.');if(v.type==='Income'&&A[v.ac].lim)return fail('Choose a bank account or wallet for money coming in.');if(v.paid==='yes'&&v.date>TODAYISO)return fail('You can’t record a payment in the future. Change the date, or choose “No, remind me”.');
  const[g,c]=v.cat.split(' › ');REG.push({id,n,g,c,a:N(v.bal),ac:v.ac,rep:v.rep,next:v.date,day:dd,kind:v.type,w:v.w});if(v.paid==='yes')record('r:'+id,{a:N(v.bal),d:v.date,ac:v.ac,cat:v.cat})}
 else if(k==='card'){
  if(!(N(v.lim)>0))return fail('Enter the credit limit.');
  const d=+v.due,iso=nextDay(d);
  A[id]={n,bank:v.bank,k:'Credit card',c:v.c,b:-N(v.bal),lim:N(v.lim),next:iso,day:d,o:v.o};
  /* A statement whose due date has passed is taken as paid, so nothing looks late on the first day. */
  if(+v.sd){A[id].sd=+v.sd;const s=stmt(id);if(s.by<TODAYISO&&s.due)A[id].stm={d:s.from,adj:-s.due}}
 }else A[id]={n,bank:v.bank||'',k:k==='bank'?v.type:NEW[k][0],c:v.c,b:N(v.bal),o:v.o};
 recalc();if(pending){const l=pending;pending=null;toast(n+' added');return review(l)}
 $('#dlg').close();if(after){after=null;if(A[id].c===inst()?.c)TR.ac=id;go('trade');return toast(n+' added')}go(k==='bill'||k==='ins'?'plan':'accounts');scrollTo(0,0);toast(k==='bill'?(v.paid==='yes'?n+' saved to your ledger':n+' is in your schedule. Tap '+(v.type==='Income'?'Mark received when it arrives':'Mark paid when you pay')+''):`${n} added`)}
