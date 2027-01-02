/* ---------- Cards and points: reward rules come from you, by way of Gemini. The app itself asks no AI. ---------- */
/* CR: account id -> the card's real name and its rules. null means not known, which is never the same as 0. */
const CR={},PAY={a:5000,c:'dining',s:''},CATSR=Core.REWARD_ON,onName=Core.rewardName;
const blankRule=()=>({...Core.noRewards(),name:'',ok:0,use:'cash',at:''}),rule=id=>CR[id]||blankRule(),ruleOf=id=>CR[id]??=blankRule();
const myCards=()=>Object.keys(A).filter(i=>A[i].lim&&A[i].c==='INR'),realName=id=>rule(id).name||[A[id].bank,A[id].nm].filter(Boolean).join(' ');
const worthOf=r=>Core.pointWorth(r.pv,r.use),near=x=>String(+x.toFixed(2)),lots=n=>n.toLocaleString('en-IN');

/* --- the pop-up: copy, paste, check --- */
let RM=null;
/* Said inside the pop-up, because anything else would be hidden behind it. */
const rmSay=t=>{const m=$('#dlg .err');m.textContent=t;m.hidden=false;m.scrollIntoView({block:'nearest'})};
const rmNames=()=>RM.ids.map(realName);
function openRules(only){RM={ids:only?[only]:myCards(),step:1,copied:false,text:'',err:'',res:null};RM.ids.length?drawRules():toast('Add a credit card first')}
const rmCopy=()=>`<h1>Refresh reward rules</h1><p class="sub" style="margin:4px 0 16px">Free, and only your cards’ names are shared. Never amounts.</p><section class="rmstep"><h2><i>1</i>Copy this into Gemini</h2><details class="rmnames" ${RM.ids.some(i=>!rule(i).ok)?'open':''}><summary>Check the card name${RM.ids.length>1?'s':''}</summary><p class="sub" style="margin:4px 0 10px">Use the bank’s full name for the card, such as “Regalia Gold”. You only do this once.</p><div class="form">${RM.ids.map(i=>`<label class="field">${esc(A[i].nm)}<input data-rmname="${i}" value="${esc(realName(i))}" maxlength="60" autocomplete="off"></label>`).join('')}</div></details><textarea class="rmtext mono" id="rmp" readonly rows="5" aria-label="Prompt for Gemini">${esc(Core.rewardPrompt(rmNames()))}</textarea><div class="pills"><button class="btn pri" data-rmcopy>${RM.copied?'Copied ✓':'Copy prompt'}</button><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer">Open Gemini ↗</a></div></section><section class="rmstep"><h2><i>2</i>Paste Gemini’s answer</h2><textarea class="rmtext mono" id="rma" rows="4" placeholder="Paste here. It’s checked straight away." aria-label="Gemini’s answer" spellcheck="false">${esc(RM.text)}</textarea><p class="err" role="alert" ${RM.err?'':'hidden'}>${esc(RM.err)}</p><div class="pills"><button class="btn ${RM.copied?'pri':''}" data-rmpaste>Paste from clipboard</button><button class="btn" data-rmcheck>Check it</button></div></section><div class="rmfoot"><button class="btn" data-close>Close</button></div>`;
const rmCheck=()=>`<h1>Check before saving</h1><p class="sub" style="margin:4px 0 16px">Gemini can be wrong. Nothing changes until you save.</p>${RM.res.cards.map(rmReview).join('')}${RM.res.missing.map(i=>RM.ids[i]).map(i=>`<div class="inset" style="margin-bottom:12px"><b>${esc(realName(i))}</b> wasn’t in the answer. Its old rules stay.</div>`).join('')}<p class="err" role="alert" hidden></p><div class="rmfoot"><button class="btn" data-rmback>Back</button><button class="btn pri" data-rmsave>Save rules</button></div>`;
function drawRules(){const d=$('#dlg');d.classList.add('roomy');d.innerHTML=RM.step===1?rmCopy():rmCheck();if(!d.open)d.showModal();if(RM.err)$('#rma').scrollIntoView({block:'center'});else d.scrollTop=0}
function rmReview({i,rules:r,notes:bad,found:got,same}){
 const id=RM.ids[i],o=rule(id),nk='Not known',pcty=v=>v===null?nk:near(v)+'%',rs=v=>v===null?nk:v?inr(v):'Free',pv=v=>v===null?nk:'₹'+near(v),rw=(l,key)=>{const x=l.find(y=>y.on===key);return x&&`${near(x.p)} points${x.cap?`, up to ${lots(x.cap)} a month`:''}`},names=l=>l.map(onName).join(', ')||'–';
 const rows=[['Yearly fee',rs(o.fee),rs(r.fee)],['Fee waived after spending',o.waive===null?nk:inr(o.waive),r.waive===null?nk:inr(r.waive)],['Interest a month',pcty(o.int),pcty(r.int)],['Overseas fee',pcty(o.fx),pcty(r.fx)],['1 point as cash',pv(o.pv.cash),pv(r.pv.cash)],['1 point for travel',pv(o.pv.travel),pv(r.pv.travel)],...[...new Set([...o.rewards,...r.rewards].map(x=>x.on))].map(key=>[onName(key)+', per ₹100',rw(o.rewards,key)||'–',rw(r.rewards,key)||'Removed']),['No points on',names(o.none),names(r.none)]];
 const ch=rows.filter(x=>x[1]!==x[2]).length,says=!o.at?'First time':ch?`${ch} change${ch===1?'':'s'}`:'Nothing has changed';
 return `<section class="rmcard"><label class="check" style="margin:0"><input type="checkbox" data-rmuse="${id}" ${same?'checked':''}> <span><b>${esc(realName(id))}</b><span class="sub block">${says}</span></span></label>${same?'':`<p class="inset"><b>This may be a different card.</b> Gemini looked up “${esc(got)}”. Tick the box only if that’s yours.</p>`}${bad.length?`<ul class="rmbad">${bad.map(b=>`<li>${esc(b)}</li>`).join('')}</ul>`:''}<table class="rmt"><tr><th></th><th>Now</th><th>New</th></tr>${rows.map(([n,a,b])=>`<tr class="${a!==b?'ch':''}"><td>${esc(n)}</td><td>${esc(a)}</td><td>${a!==b?`<b>${esc(b)}</b>`:esc(b)}</td></tr>`).join('')}</table>${r.src.length?`<p class="sub" style="margin-top:8px">Sources: ${r.src.map(u=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(new URL(u).hostname)}</a>`).join(', ')}</p>`:''}</section>`}
function checkRules(t){const r=Core.readRewards(t,RM.ids.map(i=>({name:realName(i),use:rule(i).use})));Object.assign(RM,r.error?{text:t,err:r.error}:{text:t,err:'',res:r,step:2});drawRules()}
async function copyRules(t){try{await navigator.clipboard.writeText(t);return true}catch(e){const a=$('#rmp');a.focus();a.select();return document.execCommand('copy')}}
async function copyPrompt(b){
 RM.ids.forEach(i=>ruleOf(i).ok=1);if(!await copyRules(Core.rewardPrompt(rmNames())))return rmSay('Your browser blocked copying. Select the prompt and copy it yourself.');
 RM.copied=true;b.textContent='Copied ✓';$('[data-rmpaste]')?.classList.add('pri');$('#dlg .err').hidden=true}
async function pasteAnswer(){let t;try{t=await navigator.clipboard.readText()}catch(e){$('#rma').focus();return rmSay('Your browser didn’t allow that button. Paste into the box instead.')}checkRules(t)}
function saveRules(){
 const on=$$('[data-rmuse]').filter(x=>x.checked).map(x=>x.dataset.rmuse);if(!on.length)return rmSay('Tick at least one card.');
 RM.res.cards.forEach(({i,rules})=>{const id=RM.ids[i];if(on.includes(id))CR[id]={...rules,name:realName(id),use:rule(id).use,ok:1,at:TODAYISO}});$('#dlg').close();go('rewards');toast(on.length===1?'Rules saved':`Rules saved for ${on.length} cards`)}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('rules'in d)openRules(d.rules);else if('rmcopy'in d)copyPrompt(b);else if('rmpaste'in d)pasteAnswer();
 else if('rmcheck'in d)checkRules($('#rma').value);
 else if('rmback'in d){RM.step=1;drawRules()}else if('rmsave'in d)saveRules();
 else if(d.ruse){ruleOf(d.ruse).use=d.as;go('rewards')}});
document.addEventListener('input',e=>{
 const t=e.target;if(t.id==='rma')RM.text=t.value;
 if(t.dataset.rmname){ruleOf(t.dataset.rmname).name=Core.redact(clean(t.value),60);$('#rmp').value=Core.rewardPrompt(rmNames());RM.copied=false;$('[data-rmcopy]').textContent='Copy prompt'}
 if(t.dataset.pay){PAY[t.dataset.pay]=t.dataset.pay==='a'?N(t.value):t.value;$('#payo').innerHTML=payOut()}});
document.addEventListener('paste',e=>{if(e.target.id==='rma')setTimeout(()=>checkRules($('#rma').value),30)});
$('#dlg').addEventListener('close',()=>$('#dlg').classList.remove('roomy'));

/* --- which card for this purchase, or none --- */
function rewardFor(id,a,c,s){
 const r=rule(id),w=worthOf(r),brand=s.trim()&&r.rewards.find(x=>x.on.startsWith('brand:')&&s.toLowerCase().includes(onName(x.on).toLowerCase())),x=brand||(r.none.includes(c)?{on:c,p:0,cap:null}:r.rewards.find(y=>y.on===c)||r.rewards.find(y=>y.on==='other'));
 if(!r.at||!x||w===null)return{id,v:null,net:-1,why:r.at?'Its rules are incomplete':'No rules yet'};
 if(c==='overseas'&&r.fx===null)return{id,v:null,net:-1,why:'Its overseas fee isn’t known'};
 const full=a*x.p/100,v=Math.min(full,x.cap??Infinity)*w,fee=c==='overseas'?a*r.fx/100*1.18:0;
 return{id,v,fee,net:v-fee,cut:x.cap!==null&&full>x.cap,room:A[id].lim+A[id].b,why:x.p?`${near(x.p*w)}% back on ${onName(x.on).toLowerCase()}`:`No points on ${onName(c).toLowerCase()}`}}
function payWhy(a){
 const late=Object.keys(A).some(i=>A[i].lim&&(A[i].sd?stmt(i).due>0&&stmt(i).by<TODAYISO:A[i].b<-.004&&A[i].next<TODAYISO)),cs=cardSpend(),free=freeNow();
 if(late)return 'A card still has an unpaid bill. New purchases start costing interest from day one, far more than any points. Pay that bill first.';
 if(a>free)return `You have ${inr(free)} free after bills, cards and goals. You might not be able to pay this bill in full, so points aren’t worth it.`;
 if(HAB.cap&&cs+a>HAB.cap)return `This takes you over your ${inr(HAB.cap)} monthly card limit. You’ve used ${inr(Math.round(cs))}. You can change the limit in Goals.`;
 return ''}
/* When a purchase made today would have to be paid: the bill after the next statement. */
const payBy=id=>{const a=A[id];if(!a.sd)return a.next;const s=stmt(id).then,d=onDom(s.slice(0,7),a.day);return d>s?d:onDom(shiftYM(s.slice(0,7),1),a.day)};
function payOut(){
 const{a,c,s}=PAY;if(!(a>0))return '<p>Enter an amount to see which card to use.</p>';
 const l=myCards().map(i=>rewardFor(i,a,c,s)).sort((x,y)=>y.net-x.net),best=l.find(x=>x.v!==null&&x.room>=a),stop=payWhy(a)||(!best?'None of your cards can be compared for this yet.':best.net<=0?`No card pays you back on this.${best.fee?' The overseas fee is more than the reward.':''}`:'');
 const box=(k,t,p,cls='')=>`<div class="verdict ${cls}"><span class="ico">${ic(k)}</span><span class="g"><span class="sub block">Best way to pay</span><b class="xbig">${t}</b>${p}</span></div>`;
 const top=stop?box('bank','Bank or UPI',`<p>${stop}</p>`,'stop'):box('cards',esc(realName(best.id)),`<p>You get back about <b>${inr(Math.round(best.net))}</b>: ${esc(best.why)}.</p><p class="sub" style="margin-top:6px">${best.cut?'This purchase goes past the monthly points cap. ':''}Only worth it if you pay the full bill by ${short(payBy(best.id))}. Carrying it for a month would cost about ${inr(Math.round(a*(rule(best.id).int??3.5)/100*1.18))}.</p>`);
 return top+`<div style="margin-top:14px">${l.map(x=>`<div class="row"><span class="g"><b>${esc(realName(x.id))}</b><span class="sub block">${esc(x.why)}${x.fee?`, less ${inr(Math.round(x.fee))} overseas fee`:''}${x.v!==null&&x.room<a?' · not enough limit left':''}</span></span><b class="mono">${x.v===null?'–':minus(x.net)}</b></div>`).join('')}</div><p class="sub" style="margin-top:8px">Assumes you haven’t used up this month’s points cap.</p>`}
const ageSay=r=>{if(!r.at)return['No rules yet','warn'];const n=-daysTill(r.at);return n>90?['Check again','warn']:[n<1?'Checked today':`Checked ${n} day${n===1?'':'s'} ago`,'ok']};
function ruleCard(i){
 const r=rule(i),w=worthOf(r),[t,c]=ageSay(r),use=[['cash','Cash'],['travel','Travel']].map(([key,n])=>`<button class="pill" data-ruse="${i}" data-as="${key}" aria-pressed="${r.use===key}" ${r.pv[key]===null?'disabled':''}>${n}${r.pv[key]===null?'':' ₹'+near(r.pv[key])}</button>`).join('');
 const body=r.at?r.rewards.slice().sort((x,y)=>y.p-x.p).map(x=>`<div class="row"><span class="g"><b>${esc(onName(x.on))}</b><span class="sub block">${near(x.p)} points per ₹100${x.cap?`, up to ${lots(x.cap)} a month`:''}</span></span><b class="mono">${w===null?'–':near(x.p*w)+'%'}</b></div>`).join('')+`<div class="facts">${fact('Yearly fee',r.fee===null?'Not known':r.fee?inr(r.fee):'Free',r.waive?'free after '+inr(r.waive):'')}${fact('No points on',esc(r.none.map(onName).join(', ')||'–'))}</div><div class="pills" style="margin-top:14px;align-items:center"><span class="sub">1 point is worth</span>${use}</div>`:'<p>Refresh the rules to compare this card.</p>';
 return card('s6','',`<div class="cardhead"><div><h2>${esc(realName(i))}</h2><p class="sub">${esc(A[i].n)}</p></div><span class="chip ${c}">${t}</span></div>${body}<button class="btn small" style="margin-top:14px" data-rules="${i}">Refresh this card</button>`)}
V.rewards=()=>head('Goals','Use a card only when it pays you.','<button class="btn pri" data-rules>Refresh reward rules</button>')+goalTabs('rewards')+`<div class="grid">${card('s7','How should I pay?',`<div class="form">${mfield('Amount','pa',PAY.a,'INR','data-pay="a"')}<label class="field">For<select data-pay="c">${opts(Object.entries(CATSR),PAY.c)}</select></label><label class="field">Shop (optional)<input data-pay="s" value="${esc(PAY.s)}" placeholder="Swiggy" autocomplete="off"></label></div><div id="payo" style="margin-top:16px">${payOut()}</div>`)}<div class="stackcol s5">${card('hero','',`<p class="sub">LedgerLab says yes to a card only if</p><ol class="rulesl"><li>No card has an unpaid bill</li><li>You can pay this in full, after bills and goals</li><li>It fits your card limit for the month</li><li>The reward is more than the fee</li></ol>`)}</div>${myCards().map(ruleCard).join('')||card('','','<p>Add a credit card to compare rewards.</p>')}</div>`;
