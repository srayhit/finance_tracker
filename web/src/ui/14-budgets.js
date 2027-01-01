/* ---------- budgets ---------- */
const budName=b=>(b.k==='all'?'Everything':b.k==='usd'?'US spending':b.c||b.g)+(b.w?` (${pName(b.w)})`:''),topBud=()=>FULL?undefined:BUD.find(b=>b.k==='all'&&!b.w),budCur=b=>b.k==='usd'?'USD':'INR';
const budSub=b=>b.k==='all'?'All spending, in rupees':b.k==='usd'?'Dollar accounts only':b.c?'In '+b.g:'Whole group';
const inBud=(b,g,c)=>b.k==='all'||(b.g===g&&(!b.c||b.c===c));
/* What is still due this month counts too, so a budget doesn't look safer than it is. */
function budDue(b){return unscoped(()=>sum(todo(),t=>{const n=dates(t,monthEnd()).length;if(!n)return 0;
 const l=t.key[0]==='l'&&LOANS.find(x=>'l:'+x.id===t.key);if(!t.spend&&!l)return 0;if(b.w&&(l?own(l):t.key[0]==='i'?own(t.r):t.r.w)!==b.w)return 0;
 const[g,c]=l?['Money','Loan interest']:t.key[0]==='i'?['Money',catNow('Money','Insurance')]:[t.r.g,t.r.c],a=l?l.left*l.r/1200:t.a;
 return b.k==='usd'?(t.c==='USD'?a*n:0):inBud(b,g,c)?conv(a,t.c)*n:0}))}
const bleft=()=>Math.max(1,monthDays(NOWYM)-TODAY),budLvl=(b,s=budSpent(b))=>s>b.lim?2:s>=b.lim*b.warn/100?1:0;
function budLine(b,s){
 const c=budCur(b),due=budDue(b),left=b.lim-s,f=n=>money(c==='USD'?Math.round(n*100)/100:Math.round(n),c);
 if(left<0)return `<b>${f(-left)} over budget</b>`;
 const safe=left-due;return `<b>${f(left)} left</b>${due?`, and ${f(due)} of it is for payments still due this month`:''}. ${safe>0?`That’s ${f(Math.floor(safe/bleft()))} a day until ${short(monthEnd())}.`:due?'Not enough for what’s still due.':''}`}
function budRow(b){
 const s=budSpent(b),c=budCur(b),v=budLvl(b,s);
 return `<div class="bud"><div class="budtop"><span class="g"><button class="budname" data-budsee="${b.id}" title="See entries">${esc(budName(b))}</button><span class="sub block">${esc(budSub(b))}${v?` <span class="chip warn">${v===2?'Over budget':'Almost used'}</span>`:''}</span></span><button class="pen" data-budedit="${b.id}" aria-label="Edit ${esc(budName(b))} budget" title="Edit">${ic('pen')}</button><span class="mono" style="text-align:right">${money(s,c)}<br><span class="sub">of ${money(b.lim,c)}</span></span></div>${meter(s/b.lim,b.warn/100)}<p class="sub">${budLine(b,s)}</p></div>`}
function budCard(){
 const all=topBud(),gs=sum(BUD.filter(b=>b.k==='cat'&&!b.w&&(!b.c||!BUD.some(x=>x.k==='cat'&&!x.c&&x.g===b.g))),b=>b.lim);
 return '<div id="budgets" style="grid-column:1/-1;scroll-margin-top:16px">'+card('','Budgets for '+monthName(NOWYM),BUD.length?`<div class="bgrid">${BUD.map(budRow).join('')}</div>${all&&gs>all.lim?`<p class="fx">Your separate budgets add up to ${inr(gs)}, more than your ${inr(all.lim)} for everything.</p>`:''}<p class="sub" style="margin-top:16px">Every budget starts again on the 1st. One purchase can count in more than one, such as Food and Everything.${big()?' Vehicle purchases are left out.':''}</p>`:'<p>No budgets yet. Set a monthly limit for everything, a group or one category.</p>','')+'</div>'}
const WARN=[[70,'70% used'],[80,'80% used'],[90,'90% used'],[100,'Only when I go over']];
const budOf=v=>v==='all'||v==='usd'?{k:v}:(([g,c])=>({k:'cat',g,...(c?{c}:{})}))(v.split(' › ')),budSame=(a,b)=>a.k===b.k&&a.g===b.g&&a.c===b.c&&(a.w||'')===(b.w||'');
const budOpts=w=>{const o=(v,t)=>BUD.some(x=>budSame(x,{...budOf(v),w}))?'':`<option value="${esc(v)}">${esc(t)}</option>`;return `<option value="">Choose</option>${o('all','Everything')}${o('usd','US spending (dollar accounts)')}${Object.entries(CATS).map(([g,l])=>{const i=o(g,'All of '+g)+l.map(c=>o(g+' › '+c,c)).join('');return i?`<optgroup label="${esc(g)}">${i}</optgroup>`:''}).join('')}`};
function openBud(id){
 const b=BUD.find(x=>x.id===id),c=b?budCur(b):'INR',w0=VIEW==='all'?'':VIEW;
 dialog(b?'Edit '+esc(budName(b))+' budget':'Add a budget','A monthly limit. It warns you, and never blocks an entry.','bg',`<div class="form">${b?'':`<label class="field" style="grid-column:1/-1">What is it for?<select name="s">${budOpts(w0)}</select></label>${PEOPLE.length<2?'':`<label class="field" style="grid-column:1/-1">Whose costs?<select name="who">${opts([['','Everyone'],['hh','Household costs only'],...PEOPLE.map(p=>[p.id,'For '+p.n])],w0)}</select></label>`}`}<label class="field"><span id="bgl">Monthly limit (${c==='USD'?'$':'₹'})</span><input name="a" ${MONEY} data-cur="${c}" value="${b?grp(b.lim,c):''}" required></label><label class="field">Warn me at<select name="w">${opts(WARN,b?b.warn:80)}</select></label></div><p class="fx" id="bgn" style="font-size:14px" aria-live="polite"></p>`,'Save',b?`data-id="${id}"`:'');
 if(b)$('#bg > div:last-child').insertAdjacentHTML('afterbegin',`<button type="button" class="btn" style="margin-right:auto" data-buddel="${id}">Remove</button>`);budNote()}
function budNote(){
 const f=$('#bg'),b=BUD.find(x=>x.id===f.dataset.id)||(f.s.value?{...budOf(f.s.value),w:f.who?.value||undefined}:null);if(!b){$('#bgn').innerHTML='Choose what the limit is for. You’ll see what you’ve spent on it so far.';return}
 const c=budCur(b),s=budSpent(b),lim=N(f.a.value);f.a.dataset.cur=c;$('#bgl').textContent=`Monthly limit (${c==='USD'?'$':'₹'})`;
 $('#bgn').innerHTML=`Spent so far this month: <b>${money(s,c)}</b>.${lim?' '+budLine({...b,lim},s):''}`}
function saveBud(f){
 const b=BUD.find(x=>x.id===f.dataset.id),lim=N(f.a.value),w=+f.w.value;if(!b&&!f.s.value)return oops('Choose what the budget is for.');if(!(lim>0))return oops('Enter a limit above zero.');
 const x=b||{id:uid('b'),...budOf(f.s.value),w:f.who?.value||undefined};Object.assign(x,{lim,warn:w});if(!b)BUD.push(x);x.lvl=budLvl(x);$('#dlg').close();go(b?page:'budgets');if(!b)$(`[data-budsee="${x.id}"]`).scrollIntoView({block:'center'});toast(budName(x)+' budget saved')}

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.budedit)openBud(d.budedit);
 else if(d.buddel){const i=BUD.findIndex(x=>x.id===d.buddel),n=budName(BUD[i]);BUD.splice(i,1);$('#dlg').close();go(page);toast(n+' budget removed. Your entries stay')}
 else if(d.budsee){const x=BUD.find(y=>y.id===d.budsee),r=budRows(x);$('#dlg').innerHTML=`<h1>${esc(budName(x))}</h1><p class="sub" style="margin:4px 0 12px">${money(budSpent(x),budCur(x))} this month, refunds taken off.</p>${[...r].reverse().map(txE).join('')||'<p>Nothing spent yet.</p>'}${closeRow}`;$('#dlg').showModal()}});
['input','change'].forEach(n=>document.addEventListener(n,e=>{const f=e.target.form;if(f?.id==='bg'){if(e.target.name==='who'&&n==='change'){const s=f.s.value;f.s.innerHTML=budOpts(f.who.value);f.s.value=s;if(f.s.selectedIndex<0)f.s.value=''}budNote()}}));
document.addEventListener('submit',e=>{if(e.target.id==='bg')saveBud(e.target)});
/* A message about a mistake goes away once the form is changed. */
['input','change'].forEach(n=>document.addEventListener(n,e=>{const m=e.target.form?.querySelector('.err');if(m)m.hidden=true}));
