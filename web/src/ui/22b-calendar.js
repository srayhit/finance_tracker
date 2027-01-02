/* ---------- reminders, in a Google calendar the app makes for itself ---------- */
let calErr='',calSent='',calBusy=false;
const ZONE=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Kolkata';
/* Names and dates only. Amounts never leave the encrypted ledger this way. */
function calRule(t){
 const p=t.key[0]==='a'?{m:1}:t.r&&REPS[t.r.rep];if(!p||!(p.w||p.m))return'';if(p.w)return`FREQ=WEEKLY;INTERVAL=${p.w}`;
 const on=+t.d.slice(8),day=Math.max(on,(t.key[0]==='a'?A[t.key.slice(2)].day:t.r.day)||on),fits=on===Math.min(day,monthEndOf(t.d.slice(0,7))),d=fits?day:on,l=t.key[0]==='l'&&LOANS.find(x=>'l:'+x.id===t.key);
 /* The 31st becomes the last day of a shorter month. */
 return`FREQ=MONTHLY;INTERVAL=${p.m};BYMONTHDAY=${d<29?d:Array.from({length:d-27},(_,i)=>28+i).join()+';BYSETPOS=-1'}${l?';COUNT='+Math.max(1,l.emis):''}`}
const calWant=()=>todo().filter(t=>!t.inn).map(t=>{const rule=calRule(t);return{key:t.key,title:t.n+' due',date:t.d,...(rule?{rule}:{})}});
const calSays=e=>e instanceof Core.GoogleError&&e.status===403?'Google Calendar isn’t switched on for your project. Enable the Google Calendar API in Google Cloud, wait a few minutes, then try again.':sayError(e);
const isGone=e=>e instanceof Core.GoogleError&&(e.status===404||e.status===410),unlessGone=p=>p.catch(e=>{if(!isGone(e))throw e});
/* Which calendars Drive says hold reminders, oldest first. There should be one. */
let calMarks=[],calFolder='';
/* Calendars this device was using until another device's choice replaced them. */
const calOld=new Set();
async function calLook(){const files=await Core.listFiles(S.token.token);calMarks=Core.calendarMarks(files);calFolder=files.find(f=>f.appProperties?.kind==='folder')?.id||calFolder}
/* Every device settles on the oldest calendar. Any other one the app made is removed, so reminders never double up. */
async function calSettle(want){
 const t=S.token.token,keep=calMarks[0]?.calendar||CALID;
 try{await Core.syncCalendar(t,keep,want,ZONE())}
 catch(e){if(!isGone(e))throw e;
  for(const m of calMarks.filter(m=>m.calendar===keep))await unlessGone(Core.deleteFile(t,m.file));calMarks=calMarks.filter(m=>m.calendar!==keep);if(CALID===keep)CALID='';
  if(calMarks.length||CALID)return calSettle(want);return false}
 for(const c of new Set([CALID,...calOld,...calMarks.map(m=>m.calendar)]))if(c&&c!==keep)await unlessGone(Core.deleteCalendar(t,c));calOld.clear();
 for(const m of calMarks.slice(1))await unlessGone(Core.deleteFile(t,m.file));
 calMarks=calMarks.length?[calMarks[0]]:[await Core.markCalendar(t,calFolder,keep)];CALID=keep;return true}
/* Never stops the ledger itself from syncing. */
async function calSync(){
 if(!CALID||!S.token?.calendar)return;const was=CALID,want=calWant(),sig=()=>CALID+JSON.stringify(want);if(sig()===calSent&&!calErr&&!calOld.size&&calMarks.length===1&&calMarks[0].calendar===CALID)return;
 try{if(await calSettle(want)){calSent=sig();calErr=''}else calErr='The LedgerLab calendar was deleted in Google, so reminders are off.'}
 catch(e){if(e instanceof Core.SignInNeeded)throw e;calErr=calSays(e)}
 if(CALID!==was)commit()}
async function calTurn(on){
 calBusy=true;calErr='';go('drive');
 try{
  if(!haveToken()||!S.token.calendar)await signIn(true);if(!S.token.calendar)throw Error('Tick the calendar box when Google asks, then try again.');
  /* Bring in what other devices did first. One of them may have turned reminders on already. */
  while(syncing)await new Promise(r=>setTimeout(r,200));await syncNow();await calLook();const t=S.token.token;
  if(on){
   if(!CALID&&calMarks.length){CALID=calMarks[0].calendar;calSent='';await calSync();calErr=''}
   if(!CALID){CALID=await Core.createCalendar(t,ZONE());calSent=''}
   await commit();await calSync();await calLook();await calSync()}
  else{for(const c of new Set([CALID,...calOld,...calMarks.map(m=>m.calendar)]))if(c)await unlessGone(Core.deleteCalendar(t,c));for(const m of calMarks)await unlessGone(Core.deleteFile(t,m.file));calMarks=[];calOld.clear();CALID='';calSent='';await commit()}
  /* Tell the other devices straight away. */
  calBusy=false;await syncNow();toast(on?calErr||'Reminders are on':'Reminders are off')}
 catch(e){calErr=calSays(e)}
 calBusy=false;if(page==='drive')go('drive')}
const calCard=()=>card('','Phone reminders',`<span class="chip ${calErr?'warn':'ok'}">${calBusy?'Working…':calErr?'Problem':CALID?'On ✓':'Off'}</span><p style="margin-top:12px">${calErr?esc(calErr):CALID?'Google Calendar reminds you at 9 in the morning, the day before and on the day.':'Get a reminder from Google Calendar the day before a payment is due, and on the day, even when LedgerLab is closed.'}</p><p class="sub" style="margin-top:8px">${CALID?(haveToken()&&!S.token.calendar?'Sign in again to keep the reminders up to date. ':'Reminders change when you sync. '):''}Only names and dates are sent, never amounts. They aren’t encrypted, so Google can read them. LedgerLab can’t see your other calendars.</p><button class="btn small" style="margin-top:12px" data-calon="${CALID?'':1}" ${calBusy||!S.last?'disabled':''}>${CALID?'Turn off':'Turn on reminders'}</button>${!CALID&&!S.last?'<p class="sub" style="margin-top:8px">Sync first.</p>':''}`);
document.addEventListener('click',e=>{const b=e.target.closest('[data-calon]');if(b)calTurn(!!b.dataset.calon)});
