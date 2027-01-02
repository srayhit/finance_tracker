/* ---------- Google sign-in and sync ---------- */
const CHANGES=[];let syncing=false,again=false,syncErr='',later2=null,sheetId=null,sheetSent='';
const haveToken=()=>!!S.token&&S.token.until>Date.now();
const sayError=e=>e instanceof Core.SignInNeeded?'Sign in to Google again.':!navigator.onLine||e instanceof TypeError?'You seem to be offline. Try again when you’re connected.':e instanceof Core.GoogleError?(e.status===403?'Google refused this: '+e.message:e.status===429||e.status>=500?'Google is busy. It will try again soon.':'Google says: '+e.message):e.message||'Something went wrong. Try again.';
const signPage=()=>new URL('signin.html',location.href.split('#')[0]).href;

/* Opens Google's own page. It hands back a pass that lasts an hour and only reaches files LedgerLab made. */
function signIn(cal=!!CALID){return new Promise((ok,no)=>{
 const state=Core.randomId(24);localStorage.setItem('ll-state',state);localStorage.removeItem('ll-signin');
 const w=window.open(Core.signInUrl(S.client,signPage(),state,cal),'ll-signin','width=480,height=680');if(!w)return no(Error('Your browser blocked the Google window. Allow pop-ups for LedgerLab, then try again.'));
 const look=()=>{const h=localStorage.getItem('ll-signin');if(!h)return;stop();localStorage.removeItem('ll-signin');localStorage.removeItem('ll-state');const r=Core.readSignIn(h,state,Date.now());if(r.error)return no(Error(r.error));S.token=r;sessionStorage.setItem('ll-token',JSON.stringify(r));ok()};
 const t=setInterval(look,700),end=setTimeout(()=>{stop();no(Error('Google sign-in took too long. Try again.'))},3e5),stop=()=>{clearInterval(t);clearTimeout(end);removeEventListener('storage',look)};addEventListener('storage',look)})}

const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'};
const syncWord=()=>!S.client||!S.last&&!haveToken()?'Not set up':syncing?'Syncing…':syncErr?'Problem':CHANGES.length?'Review':haveToken()&&S.last?ago(S.last):'Tap to sync';
function drawSync(){$$('[data-syncs]').forEach(e=>e.textContent=syncWord())}

let syncAt;function syncSoon(){if(!haveToken())return drawSync();clearTimeout(syncAt);syncAt=setTimeout(()=>syncNow(),4e3)}
/* A tap may sign in again. In the background it never opens a window. */
async function syncNow(tap){
 if(!S.open||!S.client)return;if(syncing){again=true;return}if(!haveToken()){if(!tap)return drawSync();try{await signIn()}catch(e){syncErr=sayError(e);drawSync();if(page==='drive')go('drive');return toast(syncErr)}}
 const mine=S.dev;syncing=true;syncErr='';drawSync();
 try{await commit();
  const r=await Core.sync({token:S.token.token,header:S.header,key:S.key,doc:S.doc,version:S.version,device:S.dev,seen:S.seen});
  if(S.dev!==mine||!S.open)return; // another ledger was opened meanwhile
  if(r.other){JOIN=r.other;askOther()}
  else{sheetId=r.sheet;calMarks=r.calendars;calFolder=r.folder;/* This includes anything that was still waiting, because what has been seen only moves on once it is brought in. */
   if(r.doc&&busy())later2=r;else{later2=null;await bringIn(r)}
   if(!later2&&sheetId)await sheetSync();if(!later2)await calSync();S.last=Date.now();await keepMeta();if(tap&&!CHANGES.length)toast('Synced')}
 }catch(e){if(e instanceof Core.SignInNeeded){S.token=null;sessionStorage.removeItem('ll-token');if(tap)toast('Sign in to Google again')}else{if(!(e instanceof TypeError))console.error(e);syncErr=sayError(e);if(tap)toast(syncErr)}}
 finally{syncing=false;if(again){again=false;syncSoon()}drawSync();if(page==='drive'&&!$('#dlg').open)go('drive')}}
/* Another device's changes. Yours are put in first, in the same step, so neither can be lost. */
async function bringIn(r){
 S.header=r.header;if(r.doc){collect();const v=VIEW,y=scrollY;if(Core.merge(S.doc,r.doc)){const cal=CALID;unpack(Core.view(S.doc));if(cal&&CALID&&cal!==CALID)calOld.add(cal);VIEW=PEOPLE.length>1&&(v==='hh'||PEOPLE.some(p=>p.id===v))?v:'all';if(!PEOPLE.some(p=>p.id===ME))ME=PEOPLE[0]?.id||'';go(page);scrollTo(0,y)}}
 S.seen=r.seen;await persist()}
setInterval(()=>{if(!S.open)return;if(later2&&!busy()&&!syncing){const r=later2;later2=null;bringIn(r).then(()=>sheetId&&syncNow()).catch(e=>console.error(e))}else if(!document.hidden&&haveToken()&&!later2&&Date.now()-S.last>6e4&&!syncErr)syncNow();else if(!document.hidden&&syncErr&&haveToken()&&Date.now()-S.last>3e5){syncErr='';syncNow()}drawSync()},5e3);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.open&&haveToken())syncNow()});
addEventListener('online',()=>{syncErr='';syncNow()});

function askOther(){dialog('Your Drive already has a ledger','It was started on another device. Two ledgers can’t be mixed.','gother',`<p>${Object.keys(A).length?'Using it here <b>replaces</b> what’s on this device. Download a backup first if you need it.':'Nothing has been added on this device yet, so you can switch safely.'}</p><div style="margin-top:12px">${pass('Passphrase of the ledger in Drive','p')}</div>`,'Use the one in Drive')}
document.addEventListener('submit',e=>{if(e.target.id!=='gother')return;const f=e.target;(async()=>{const key=await Core.openVault(JOIN,f.p.value),r=await Core.findLedger(S.token.token),got=await Core.join(S.token.token,r.files,r.header,key);await takeOver(r.header,key,got.doc,got.seen);$('#dlg').close();await openLedger(true)})().catch(err=>oops(err instanceof Core.WrongKey?'That passphrase isn’t right.':sayError(err)))});

/* ---------- the Google Sheet ---------- */
const TYPE={out:'Spent',in:'Earned',refund:'Refund',move:'Moved'},entryRow=t=>[isoOf(t),TYPE[t.t],t.n,t.g+' › '+t.c,A[t.ac].n,t.t==='move'?'':pName(t.w),c2r(Math.abs(t.a)),A[t.ac].c];
function sheetTabs(){
 const list=T.slice(-19000).reverse(),r0=n=>Math.round(n),who=[...PEOPLE.map(p=>p.id),...(PEOPLE.length>1?['hh']:[])];
 return[{title:'Ledger',hideFrom:8,text:[0,2],size:20000,rows:[[...Core.COLUMNS],...list.map(t=>Core.withCheck(entryRow(t),t.id))]},
 {title:'Summary',rows:[['Month','Earned (₹)','Spent (₹)','Saved (₹)'],...lastMonths(12).reverse().filter(m=>m>=(T[0]?.ym||NOWYM)).map(m=>inMonth(m,()=>[m,r0(earned('all')),r0(spentC('all')),r0(earned('all')-spentC('all'))])),[],['This month','Earned (₹)','Spent (₹)','Saved (₹)','Net worth (₹)'],...inMonth(NOWYM,()=>who.map(p=>[pName(p,true),r0(earned(p)),r0(spentC(p)),r0(earned(p)-spentC(p)),r0(worth(p))])),['Household',r0(inMonth(NOWYM,()=>earned('all'))),r0(inMonth(NOWYM,()=>spentC('all'))),r0(inMonth(NOWYM,()=>earned('all')-spentC('all'))),r0(NET)]]},
 {title:'Accounts',rows:[['Name','Type','Belongs to','Balance','Currency'],...Object.values(A).map(a=>[a.n,a.k,pName(own(a),true),c2r(a.b),a.c]),...LOANS.filter(l=>l.left>.004).map(l=>[nameIn(l),'Loan',pName(own(l),true),-c2r(l.left),'INR'])]},
 {title:'Holdings',rows:[['Name','Type','Belongs to','Units','Price','Value','You put in','Currency'],...active().map(h=>{const p=pos(h);return[h.n,h.t,pName(own(h),true),p.u,h.px,c2r(p.v),c2r(p.c),h.c]}),...openDeps().map(x=>[x.n,x.type,pName(own(x),true),'','',r0(fixVal(x)),r0(cost(x)),'INR'])]},
 {title:'_ids',hidden:true,size:20000,rows:list.length?list.map(t=>[t.id]):[['']]}]}
async function makeSheet(){
 const tabs=sheetTabs(),id=await Core.createSheet(S.token.token,(await Core.listFiles(S.token.token)).find(f=>f.appProperties?.kind==='folder').id,'LedgerLab',tabs);
 await Core.writeSheet(S.token.token,id,tabs);sheetId=id;sheetSent=JSON.stringify(tabs)}
/* Look for edits first, and never write over one that hasn't been decided yet.
   Entries this device has never heard of mean another one wrote the Sheet later, so wait and sync again.
   If they are still unknown then, they are from a ledger that was replaced by a backup. */
let sheetAhead=false;
async function sheetSync(){
 const t=S.token.token,[rows,ids]=await Core.readSheet(t,sheetId,['Ledger','_ids']),known=ids.map(r=>String(r[0]||'')).filter(Boolean);
 if(!sheetAhead&&known.some(id=>!S.doc.recs['entry/'+id])){sheetAhead=again=true;return}sheetAhead=false;
 if(known.length||rows.length>1){findChanges(Core.findEdits(rows,known));if(CHANGES.length)return}
 const tabs=sheetTabs(),now=JSON.stringify(tabs);if(now===sheetSent&&known.length===T.slice(-19000).length)return;await Core.writeSheet(t,sheetId,tabs);sheetSent=now}
function findChanges(e){
 if(CHANGES.some(c=>c.ok!==null))return;const l=[],say=r=>`${money(Core.toNumber(r[6])||0,r[7]==='USD'?'USD':'INR')}, ${r[3]||'no category'}, ${r[0]}`;
 e.changed.forEach(({id,row})=>{const t=T.find(t=>t.id===id);if(!t)return;const was=entryRow(t),d=was.map((v,i)=>[v,row[i]??'',i]).filter(([a,b,i])=>i===6?Math.abs(a-(Core.toNumber(b)||0))>.004:String(a)!==String(b).trim());if(d.length)l.push({k:'Changed',n:t.n,v:d.map(([a,b])=>`${a||'empty'} → ${b||'empty'}`).join(', '),run:()=>fromSheet(t,row)})});
 e.added.forEach(row=>l.push({k:'New',n:String(row[2]||'No description'),v:say(row),run:()=>addFromSheet(row)}));
 e.deleted.forEach(id=>{const t=T.find(t=>t.id===id);if(t)l.push({k:'Deleted',n:t.n,v:say(entryRow(t)),run:()=>{if(!T.includes(t))return;const D=lockShut(t,describe(t));if(!D||D.locked)return D?.locked||'This can’t be removed.';return D.remove()}})});
 CHANGES.splice(0,CHANGES.length,...l.map(c=>({...c,ok:null})))}
const sheetCat=(s,inc)=>{const[g,c]=String(s).split(/\s*[›>]\s*/),l=inc?INCATS:CATS,G1=Object.keys(l).find(x=>x.toLowerCase()===String(g||'').trim().toLowerCase()),C1=G1&&l[G1].find(x=>x.toLowerCase()===String(c||'').trim().toLowerCase());return C1?G1+' › '+C1:''};
const sheetAc=s=>Object.keys(A).find(i=>A[i].n.replace(/’/g,"'").toLowerCase()===String(s).replace(/’/g,"'").trim().toLowerCase()),sheetWho=s=>{const v=String(s).trim().toLowerCase();return v===''||v==='household'||v==='joint'?'hh':PEOPLE.find(p=>p.n.toLowerCase()===v)?.id},sheetDay=s=>{const v=String(s).trim();return /^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v+'T00:00Z'))&&new Date(v+'T00:00Z').toISOString().slice(0,10)===v&&v<=TODAYISO?v:''};
/* A Sheet edit goes through the same checks as correcting the entry in the app. */
function fromSheet(t,row){
 if(!T.includes(t))return'This entry no longer exists.';const D=lockShut(t,describe(t)),d=sheetDay(row[0]),a=Core.toNumber(row[6]);if(!D||D.locked)return D?.locked||'Change this one in LedgerLab.';if(!d)return'Write the date like 2027-01-31, and not in the future.';if(!(a>0))return'Enter an amount above zero.';
 const f=document.createElement('form');f.innerHTML=D.f;const v=Object.fromEntries(new FormData(f)),plain='cat'in v;if(!plain&&(t.t!=='move'||!(t.grp||t.key?.[0]==='a')||(t.grp&&A[t.grp.from].c!==A[t.grp.to].c)))return'This one is linked to other things. Change it in LedgerLab.';
 if(String(row[1]).trim()!==TYPE[t.t]||String(row[7]).trim()!==A[t.ac].c)return'The type and currency can’t be changed. Remove the entry and add it again.';
 const ac=sheetAc(row[4]);if(!ac)return`There is no open account called “${row[4]}”.`;
 if(plain){const inc=t.t==='in',same=String(row[3]).trim()===t.g+' › '+t.c,cat=same?v.cat:sheetCat(row[3],inc),w=sheetWho(row[5]);if(!same&&!cat)return`There is no category called “${row[3]}”.`;if(!w)return`There is nobody called “${row[5]}”.`;if(A[ac].c!==A[t.ac].c||(inc&&A[ac].lim))return'That account can’t be used for this entry.';Object.assign(v,{cat,w,ac,n:String(row[2])})}
 else if(ac!==t.ac||String(row[2]).trim()!==t.n||String(row[3]).trim()!==t.g+' › '+t.c)return'Only the date and amount of a transfer can be changed here.';
 const r=D.save({...v,a:String(a),d});return typeof r==='string'?r:undefined}
function addFromSheet(row){
 const d=sheetDay(row[0]),a=Core.toNumber(row[6]),ty=String(row[1]||'').trim().toLowerCase(),t=ty==='earned'||(!ty&&/^income/i.test(row[3]))?'in':ty==='refund'?'refund':ty===''||ty==='spent'?'out':'',ac=sheetAc(row[4]),w=sheetWho(row[5]??'');
 if(!t)return'Only Spent, Earned and Refund can be added here. Record transfers in LedgerLab.';if(!d)return'Write the date like 2027-01-31, and not in the future.';if(!(a>0))return'Enter an amount above zero.';if(!ac)return`There is no open account called “${row[4]||''}”.`;if(!w)return`There is nobody called “${row[5]}”.`;if(t==='in'&&A[ac].lim)return'Money can’t be earned into a card.';
 const cat=sheetCat(row[3]||'',t==='in');if(!cat)return`There is no category called “${row[3]||''}”.`;const[g,c]=cat.split(' › '),n=Core.redact(String(row[2]||'').trim())||c;put(ac,t==='out'?-a:a);post(d,n,g,c,a,ac,t,{w});if(t==='refund'){const r=T.findLast(r=>r.t==='refund'&&r.a>0);r.a=-r.a;r.base=-r.base}}
async function applyChanges(){
 const yes=CHANGES.filter(c=>c.ok),no=CHANGES.length-yes.length,bad=[];yes.forEach(c=>{const r=c.run();if(typeof r==='string')bad.push([c.n,r])});recalc();CHANGES.length=0;await commit();
 try{const tabs=sheetTabs();await Core.writeSheet(S.token.token,sheetId,tabs);sheetSent=JSON.stringify(tabs)}catch(e){syncErr=sayError(e)}
 go('drive');drawSync();if(bad.length){$('#dlg').innerHTML=`<h1>Some changes couldn’t be used</h1><p class="sub" style="margin:4px 0 12px">Your Sheet now shows what LedgerLab has.</p>${bad.map(([n,r])=>`<div class="row"><span class="g"><b>${esc(n)}</b><span class="sub block">${esc(r)}</span></span></div>`).join('')}${closeRow}`;$('#dlg').showModal()}else toast(`${yes.length} accepted, ${no} rejected`)}

/* ---------- the Sync page ---------- */
V.drive=()=>{
 const on=!!S.client,left=CHANGES.filter(c=>c.ok===null).length,link=location.href.split('#')[0]+'#client='+S.client;
 return head('Sync','Google Drive and Sheet. Your data goes only to your own Google Drive.')+`<div class="grid">${!on?card('','Set up Google Drive',`<p>This keeps your devices in step. It’s free, and optional: LedgerLab works fully on one device without it.</p><form id="cidf" style="margin-top:14px"><label class="field">Google client ID<input name="c" autocomplete="off" spellcheck="false" placeholder="1234-abc.apps.googleusercontent.com" required></label><p class="sub" style="margin-top:8px">The setup guide shows how to make one. You do it once.</p><p class="err" id="cide" role="alert" hidden></p><button class="btn pri" style="margin-top:14px">Save</button></form>`):`
 ${card('s6','Google Drive',`<span class="chip ${syncErr||!haveToken()?'warn':'ok'}">${syncing?'Syncing…':syncErr?'Problem':haveToken()?'Connected ✓':S.last?'Signed out':'Not connected yet'}</span><p style="margin-top:12px">${syncErr?esc(syncErr):'LedgerLab can see only the files it created. They are encrypted before they leave this device.'}</p><p class="sub" style="margin-top:8px">${S.last?'Last synced '+ago(S.last)+'. ':''}Google asks you to sign in again about once an hour.</p><button class="btn pri" style="margin-top:14px" data-syncnow ${syncing?'disabled':''}>${haveToken()?'Sync now':'Sign in and sync'}</button>`)}
 ${card('s6','Google Sheet',`<span class="chip warn">Readable copy</span><p style="margin-top:12px">Optional. A normal Sheet of your ledger that you can open and edit online. It is not encrypted, so Google and anyone you share it with can read it.</p><p class="sub" style="margin-top:8px">Prices don’t need it. Refresh prices keeps its own small Sheet, with only tickers and prices.</p>${sheetId?`<a class="btn small" style="margin-top:12px;display:inline-flex;align-items:center;text-decoration:none;color:inherit" target="_blank" rel="noopener noreferrer" href="https://docs.google.com/spreadsheets/d/${esc(sheetId)}/edit">Open Sheet</a>`:`<button class="btn small" style="margin-top:12px" data-mksheet ${haveToken()&&S.last?'':'disabled'}>Create my Sheet</button>${haveToken()&&S.last?'':'<p class="sub" style="margin-top:8px">Sync first.</p>'}`}`)}
 ${calCard()}${CHANGES.length?card('',`${CHANGES.length} change${CHANGES.length>1?'s':''} found in your Sheet`,`<p class="sub">Nothing changes in LedgerLab until you apply it. Your Sheet isn’t updated until you decide.</p>${CHANGES.length>3?'<div class="pills" style="margin-top:10px"><button class="btn small" data-chall="1">Accept all</button><button class="btn small" data-chall="0">Reject all</button></div>':''}${CHANGES.map((c,i)=>`<div class="row change" style="flex-wrap:wrap"><span class="chip ${c.k==='Deleted'?'warn':'ok'}">${c.k}</span><span class="g"><b>${esc(c.n)}</b><span class="sub block mono" style="overflow-wrap:anywhere">${esc(c.v)}</span></span><span class="pills"><button class="pill" data-ch="${i},1" aria-pressed="${c.ok===true}">Accept</button><button class="pill" data-ch="${i},0" aria-pressed="${c.ok===false}">Reject</button></span></div>`).join('')}<div style="text-align:right;margin-top:14px"><button class="btn pri" data-apply ${left?'disabled':''}>${left?left+' left to decide':'Apply decisions'}</button></div>`):''}
 ${card('','Add your phone or another device',`<p>Open this link on it, choose “Connect to my ledger in Google Drive”, sign in with the same Google account, and enter your passphrase.</p><p class="fx mono" style="margin:12px 0">${esc(link)}</p><button class="btn small" data-linkcopy>Copy link</button> <button class="btn small" data-cidclear>Change client ID</button>`)}`}</div>`};
document.addEventListener('submit',e=>{if(e.target.id!=='cidf')return;const c=e.target.c.value.trim();if(!Core.isClientId(c)){$('#cide').textContent='That doesn’t look like a client ID. It ends with apps.googleusercontent.com.';$('#cide').hidden=false;return}S.client=c;keepMeta();go('drive');drawSync()});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('syncnow'in d){if(!S.client||(CHANGES.length&&page!=='drive'))return go('drive');syncNow(true)}
 else if('mksheet'in d){b.disabled=true;b.textContent='Creating…';makeSheet().then(()=>{go('drive');toast('Your Sheet is ready')}).catch(err=>{go('drive');toast(sayError(err))})}
 else if(d.ch){const[i,v]=d.ch.split(',');CHANGES[i].ok=v==='1';go('drive')}
 else if(d.chall){CHANGES.forEach(c=>c.ok=d.chall==='1');go('drive')}
 else if('apply'in d)applyChanges();
 else if('linkcopy'in d)copyText(location.href.split('#')[0]+'#client='+S.client,'Link copied');
 else if('cidclear'in d){S.client='';S.token=null;sessionStorage.removeItem('ll-token');keepMeta();go('drive');drawSync()}});

/* ---------- prices and the dollar rate ---------- */
const getJson=async(u,wait=15e3)=>{const r=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(wait)});if(!r.ok)throw Error('That service didn’t answer. Try again later.');return r.json()};
/* The whole table is fetched, so the service can't tell which currencies you use. */
async function getRate(){const r=(await getJson('https://api.frankfurter.dev/v2/rates?base=USD')).find(x=>x.quote==='INR');if(!(r?.rate>20&&r.rate<500))throw Error('The dollar rate looked wrong, so it wasn’t used.');RATE=c2r(r.rate);RATEAT=r.date>TODAYISO?TODAYISO:r.date;recalc();await commit()}
/* Once a day, when the app opens. A rate you typed today is kept. */
function freshRate(){if(navigator.onLine&&RATEAT<TODAYISO)getRate().then(()=>{if(!busy())go(page)}).catch(()=>{})}
const rateCard=()=>card(RATE?'s4':'','Dollar rate',`<p class="val">${RATE?inr(RATE,2):'Not set'}</p><p class="sub">${RATE?'for 1 US dollar, '+short(RATEAT):'Only needed for dollar accounts'}</p><div class="pills" style="margin-top:12px"><button class="btn small" data-rateget>Update</button><button class="btn small" data-ratetype>Type it</button></div>`);
/* mfapi.in knows every fund by name. It leaves out the header that lets a web page read its answer when the
   answer comes from its cache, so each request carries a value that changes. Fresh answers are quick or never come. */
async function fundApi(path,q={}){for(let i=1;;i++)try{return await getJson('https://api.mfapi.in/mf/'+path+'?'+new URLSearchParams({...q,t:Date.now()+'-'+i}),4e3)}catch(e){if(i>=5)throw e}}
class NoPrice extends Error{}
const navOf=(nav,d)=>+nav>0&&/^\d{4}-\d\d-\d\d$/.test(d)?{px:+nav,d}:null,isIsin=s=>/^INF[A-Z0-9]{9}$/.test(s||'');
async function navByCode(code){const r=await fundApi(encodeURIComponent(code)+'/latest'),x=r.data?.[0],i=r.meta?.isin_growth||r.meta?.isin_div_reinvestment;return{p:navOf(x?.nav,(x?.date||'').split('-').reverse().join('-')),isin:isIsin(i)?i:''}}
async function navByIsin(isin){const r=await getJson('https://mf.captnemo.in/nav/'+isin,1e4);return r.ISIN===isin?navOf(r.nav,r.date):null}
/* mf.captnemo.in has newer prices but only knows a fund's ISIN, which mfapi.in gives once and we then keep. */
async function fundPrice({code,isin}){
 let p=null,err=null;const ask=async()=>{try{const r=await navByCode(code);isin=r.isin||isin;return r.p}catch(e){err=e;return null}},better=q=>{if(q&&(!p||q.d>p.d))p=q};
 if(!isIsin(isin)){isin='';better(await ask())}
 if(isin)try{better(await navByIsin(isin))}catch(e){err=e;if(!p)better(await ask())}
 if(!p)throw err||new NoPrice('No price is listed for this fund. Type it instead.');
 return{px:p.px,at:'NAV, '+short(p.d),...(isin?{isin}:{})}}
let fundAt,fundAsk='';
document.addEventListener('input',e=>{if(e.target.dataset.tr!=='find')return;const q=e.target.value.trim();clearTimeout(fundAt);if(q.length<3||!navigator.onLine)return;fundAt=setTimeout(async()=>{fundAsk=q;try{const l=await fundApi('search',{q});if(fundAsk!==q||page!=='trade')return;l.slice(0,40).forEach(f=>{const code=String(f.schemeCode);if(!CATALOG.some(x=>x.code===code))CATALOG.push({code,sym:'',n:clean(f.schemeName),ex:'Mutual fund',t:'Mutual fund',c:'INR',px:0,u:'units',at:''})});if($('#tres'))$('#tres').innerHTML=results()}catch(err){}},500)});
async function pickFound(x){TR.pick={...x};setInst(TR.pick);go('trade');if(x.code&&!x.px)try{Object.assign(x,await fundPrice(x));if(TR.pick?.code===x.code&&page==='trade'){Object.assign(TR.pick,{px:x.px,at:x.at,...(x.isin?{isin:x.isin}:{})});if(!TR.p){TR.p=grp(x.px.toFixed(2),x.c);go('trade')}}}catch(e){}}
/* Funds come from two free public lists. Shares and ETFs are worked out by Google, in a
   small Sheet of their own that holds only tickers and prices. It is made the first time it is needed. Typing a price always works.
   Anything that can't be updated is listed with the reason. */
let pricing=false;
async function refreshPrices(){
 const l=active().filter(h=>!h.manual),funds=l.filter(h=>h.code),shares=l.filter(h=>!h.code&&h.sym&&h.t!=='Mutual fund'),why=new Map();
 if(pricing)return;if(!l.length)return toast('Nothing to look up. Gold and property prices are typed in');if(!navigator.onLine)return toast('You’re offline. Connect to the internet, then try again');
 pricing=true;toast('Looking up prices…');
 try{
  l.forEach(h=>{if(!funds.includes(h)&&!shares.includes(h))why.set(h,'This one has no code to look up. Type its price.')});
  await Promise.all([
   sharePrices(shares,why).catch(e=>{if(!(e instanceof Core.SignInNeeded))console.error(e);shares.forEach(h=>why.set(h,sayError(e)))}),
   ...funds.map(async h=>{try{Object.assign(h,await fundPrice(h))}catch(e){why.set(h,e instanceof NoPrice?e.message:'The free fund price services didn’t answer. Try again in a few minutes.')}})]);
  recalc();await commit();if(busy())return toast(`${l.length-why.size} of ${l.length} prices updated`);go(page);
  const n=l.length-why.size;if(!why.size)return toast(`${n} price${n===1?'':'s'} updated`);
  $('#dlg').innerHTML=`<h1>${n?`${n} of ${l.length} prices updated`:'No prices updated'}</h1><p class="sub" style="margin:4px 0 12px">These keep the price they had. You can open one and choose Type a price.</p>${l.filter(h=>why.has(h)).map(h=>`<div class="row"><span class="g"><b>${esc(h.sym||h.n)}</b><span class="sub block">${esc(why.get(h))}</span></span></div>`).join('')}${closeRow}`;$('#dlg').showModal()
 }finally{pricing=false}}
async function sharePrices(shares,why){
 if(!shares.length)return;const all=t=>shares.forEach(h=>why.set(h,t));
 if(!S.client||!S.last)return all('Share prices come from Google. Set up Google Drive on the Sync page first.');
 /* The sign-in lasts an hour. Signing in opens a window, so it has to come straight from the tap. */
 if(!haveToken()){await signIn();drawSync()}
 const files=await Core.listFiles(S.token.token),folder=Core.kind(files,'folder')[0]?.id;let id=Core.kind(files,'prices')[0]?.id;
 if(!id){if(!folder)return all('Tap Sync now on the Sync page, then refresh again.');id=await Core.createSheet(S.token.token,folder,'LedgerLab prices',[{title:'Prices',rows:[]}],'prices')}
 const got=await Core.askPrices(S.token.token,id,shares.map(h=>({BSE:'BOM:',NSE:'NSE:'}[h.ex]||'')+h.sym),()=>new Promise(r=>setTimeout(r,2500))).catch(e=>{throw e instanceof Core.GoogleError&&e.status===400?Error('The “LedgerLab prices” Sheet was changed. Delete it in Google Drive, then refresh again to get a new one.'):e});
 got.forEach((p,i)=>{const h=shares[i];if(typeof p==='number'){h.px=p;h.at=short(TODAYISO)+', '+new Date().toTimeString().slice(0,5)}else why.set(h,p==='waiting'?'Google is still working it out. Try again in a minute.':'Google Finance has no price for this ticker. Check the ticker, or type the price.')})}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('rateget'in d){b.disabled=true;getRate().then(()=>{go(page);toast('Dollar rate updated')}).catch(err=>{b.disabled=false;toast(sayError(err))})}
 else if('ratetype'in d)dialog('Dollar rate','Rupees for one US dollar. Past entries keep the rate they were saved with.','ratef',`<label class="field">1 US dollar (₹)<input name="v" type="text" inputmode="decimal" value="${RATE||''}" autocomplete="off" required></label>`);
 else if(d.tickas){const[sym,ex,t]=d.tickas.split(',');pickFound({sym,n:sym,ex,t,c:ex==='US'?'USD':'INR',px:0,u:'units',at:''})}});
document.addEventListener('submit',e=>{if(e.target.id!=='ratef')return;const v=N(e.target.v.value);if(!(v>20&&v<500))return oops('Enter a rate such as 93.50.');RATE=v;RATEAT=TODAYISO;recalc();$('#dlg').close();go(page);toast('Dollar rate saved')});
