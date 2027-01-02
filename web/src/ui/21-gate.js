/* ---------- first use, unlocking and recovery ---------- */
const gate=body=>{document.body.dataset.locked='1';if($('#dlg').open)$('#dlg').close();$('#gate').innerHTML=`<div class="gatebox"><div class="brand">${LOGO}</div>${body}</div>`;scrollTo(0,0);$('#gate input:not([type=file]):not([type=checkbox])')?.focus()};
const gateForm=(id,title,sub,body,go,more='')=>gate(`<form id="${id}" class="card"><h1>${title}</h1><p class="sub" style="margin:6px 0 16px">${sub}</p>${body}<p class="err" id="ge" role="alert" hidden></p><button class="btn pri wide">${go}</button>${more}</form>`);
const gateErr=t=>{const e=$('#ge');e.textContent=t;e.hidden=false;const b=$('#gate .pri');if(b){b.disabled=false;b.textContent=b.dataset.t||b.textContent}};
const working=t=>{const b=$('#gate .pri');b.dataset.t=b.textContent;b.textContent=t;b.disabled=true};
const pass=(l,n,o='autocomplete="current-password"')=>`<label class="field">${l}<input type="password" name="${n}" required ${o}></label>`;
const BACKTO='<button type="button" class="btn wide" data-g="welcome">Back</button>',PASSTIP=`At least ${Core.MIN_PASSPHRASE} characters. Three or four random words work well.`;
const passBad=(a,b)=>a.length<Core.MIN_PASSPHRASE?`Use at least ${Core.MIN_PASSPHRASE} characters.`:new Set(a).size<4?'That is too easy to guess.':a!==b?'The two passphrases don’t match.':'';
let JOIN=null,FILE=null;

const G={
 welcome(){gate(`<div class="card"><h1>Your money, kept private</h1><p class="sub" style="margin:6px 0 18px">Everything is encrypted on this device before it’s stored or synced. No sign-up, no ads, no cost.</p><button class="btn pri wide" data-g="create">Start a new ledger</button><button class="btn wide" data-g="join">Connect to my ledger in Google Drive</button><button class="btn wide" data-g="restore">Restore a backup</button></div>`)},
 create(){gateForm('gnew','Start a new ledger','Use first names or nicknames only.',`<label class="field">Your name<input name="me" maxlength="20" autocomplete="off" required></label><label class="field">Someone else in your household (optional)<input name="other" maxlength="20" autocomplete="off"></label>${pass('Choose a passphrase','p1','autocomplete="new-password"')}${pass('Type it again','p2','autocomplete="new-password"')}<p class="sub" style="margin-top:10px">${PASSTIP} Nobody can reset it for you, so you’ll get a recovery key next.</p>`,'Create my ledger',BACKTO)},
 recovery(key,next){gate(`<div class="card"><h1>Save your recovery key</h1><p style="margin:8px 0 14px">If you forget your passphrase, this is the only way back in. Keep it somewhere safe that isn’t this device.</p><p class="reckey mono" id="rk">${key}</p><div class="pills" style="margin:12px 0"><button class="btn small" data-rkcopy>Copy</button><button class="btn small" data-rkfile>Download</button></div><label class="check"><input type="checkbox" id="rkok"> <span>I’ve saved it</span></label><button class="btn pri wide" id="rkgo" disabled>Continue</button></div>`);G.after=next},
 unlock(auto){if(!S.pk)return G.bypass();gate(`<div class="card"><h1>Welcome back</h1><p class="sub" style="margin:6px 0 16px">Open your ledger with your ${PKNAME}.</p><p class="err" id="ge" role="alert" hidden></p><button class="btn pri wide" data-pkopen>Unlock</button><button class="btn wide" data-g="bypass">Use my passphrase instead</button></div>`);$('[data-pkopen]').focus();if(auto===true)pkOpen(true)},
 bypass(){pkStop?.abort();gateForm('gopen','Welcome back','Enter your passphrase to open your ledger.',pass('Passphrase','p')+`<label class="check"><input type="checkbox" name="stay" ${S.stay?'checked':''}> <span>Stay unlocked on this device. Only if nobody else can open it.</span></label>`,'Unlock',(S.pk?`<button type="button" class="btn wide" data-g="unlock">Use ${PKNAME}</button>`:'')+'<button type="button" class="btn wide" data-g="forgot">I forgot my passphrase</button>')},
 forgot(){gateForm('grec','Use your recovery key','Then choose a new passphrase. Your ledger stays as it is.',`<label class="field">Recovery key<input name="r" class="mono" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>${pass('New passphrase','p1','autocomplete="new-password"')}${pass('Type it again','p2','autocomplete="new-password"')}<p class="sub" style="margin-top:10px">${PASSTIP}</p>`,'Open my ledger','<button type="button" class="btn wide" data-g="back">Back</button>')},
 join(){if(!S.client)return gateForm('gclient','Connect Google Drive','Paste the Google client ID you made when you set up LedgerLab. On your first device it’s on the Sync page, with a link you can open here instead.',`<label class="field">Google client ID<input name="c" autocomplete="off" spellcheck="false" placeholder="1234-abc.apps.googleusercontent.com" required></label>`,'Continue',BACKTO);
  gate(`<div class="card"><h1>Connect Google Drive</h1><p style="margin:8px 0 14px">Sign in with the Google account that holds your ledger. LedgerLab can only see files it made itself.</p><p class="err" id="ge" role="alert" hidden></p><button class="btn pri wide" data-gsign>Sign in with Google</button><button class="btn wide" data-gclear>Use a different client ID</button>${BACKTO}</div>`)},
 joinpass(){gateForm('gjoin','We found your ledger','Enter the passphrase you chose on your first device.',pass('Passphrase','p'),'Open my ledger',BACKTO)},
 who(){gate(`<div class="card"><h1>Who uses this device?</h1><p class="sub" style="margin:6px 0 16px">New entries will start as theirs. You can change it in Household.</p>${PEOPLE.map(p=>`<button class="btn wide" data-gwho="${p.id}">${esc(p.n)}</button>`).join('')}</div>`)},
 restore(){gateForm('gfile','Restore a backup','Choose a LedgerLab backup file, then enter the passphrase it was made with. Your recovery key works too. If that ledger also syncs with Google Drive, anything newer there comes back when you sync.',`<label class="field">Backup file<input type="file" name="f" accept=".ledgerlab,application/json" required></label>${pass('Passphrase or recovery key','p')}`,'Restore',S.open?'<button type="button" class="btn wide" data-g="app">Cancel</button>':BACKTO)},
 other(){gate('<div class="card"><h1>LedgerLab is open in another tab</h1><p style="margin:8px 0 16px">It runs in one tab at a time, so nothing gets saved twice.</p><button class="btn pri wide" data-gtake>Use it here instead</button></div>')},
 app(){delete document.body.dataset.locked;$('#gate').innerHTML='';go('home');drawSync()},
 back(){S.header?G.unlock():G.welcome()}};

/* Shows the ledger that is now in S. */
async function openLedger(ask){
 unpack(Core.view(S.doc));S.open=true;if(!PEOPLE.some(p=>p.id===S.me)){ME=PEOPLE[0]?.id||'';S.me=ME;if(ask&&PEOPLE.length>1)return G.who()}else ME=S.me;
 G.app();lastActive=Date.now();freshRate();if(haveToken())syncNow();navigator.storage?.persist?.()}
/* A ledger from a backup or from Drive gets a new device name, so its running totals never clash. */
async function takeOver(header,key,doc,seen){
 S.open=false;clearTimeout(commitAt);await S.saving;if(S.pk&&S.pk.id!==header.id)await dropPasskey();Object.assign(S,{header,doc,seen:seen||Core.freshSeen(),version:1,dev:uid(''),me:'',stay:false,last:0});calSent='';calErr='';calOld.clear();S.key=key;if(seen)S.seen.sent=-1;await persist()}

const gateDo={
 async gnew(f){
  const clean=s=>s.replace(/[<>"›]/g,'').replace(/\s+/g,' ').trim(),me=clean(f.me.value),other=clean(f.other.value),bad=passBad(f.p1.value,f.p2.value);
  if(!me)return gateErr('Enter your name.');if([me,other].some(n=>/\d{4,}|@/.test(n)))return gateErr('Use a first name or nickname only.');if([me,other].some(n=>['household','joint','everyone','me'].includes(n.toLowerCase())))return gateErr('That name means something else in LedgerLab. Choose another.');if(me.toLowerCase()===other.toLowerCase())return gateErr('Use two different names.');if(bad)return gateErr(bad);
  working('Creating…');const v=await Core.createVault(f.p1.value),doc=Core.emptyDoc();
  const ids=[uid('p'),uid('p')],m=new Map([[ 'person/'+ids[0],{n:me,tax:20,sq:1}],...(other?[['person/'+ids[1],{n:other,tax:20,sq:2}]]:[])]);Core.update(doc,m,'setup',Date.now());
  await takeOver(v.header,v.key,doc);S.me=ids[0];await keepMetaWith(ids[0]);G.recovery(v.recovery,()=>openLedger())},
 async gopen(f){working('Opening…');const p=f.p.value,stay=f.stay.checked;S.key=await Core.openVault(S.header,p);S.doc=await readLocal(S.key);if(stay!==S.stay){S.stay=stay;await Core.save({key:stay?S.key:undefined})}await openLedger()},
 async grec(f){const bad=passBad(f.p1.value,f.p2.value);if(bad)return gateErr(bad);working('Opening…');const key=await Core.openWithRecovery(S.header,f.r.value);S.header=await Core.changePassphrase(S.header,{recovery:f.r.value},f.p1.value);S.key=key;S.doc=await readLocal(key);await persist();await openLedger();toast('Your new passphrase is set')},
 async gclient(f){const c=f.c.value.trim();if(!Core.isClientId(c))return gateErr('That doesn’t look like a client ID. It ends with apps.googleusercontent.com.');S.client=c;G.join()},
 async gjoin(f){working('Opening…');const{header,files}=JOIN,key=await Core.openVault(header,f.p.value),got=await Core.join(S.token.token,files,header,key);if(!Object.keys(got.doc.recs).length)return gateErr('That ledger is still empty. Sync your first device, then try again.');await takeOver(header,key,got.doc,got.seen);JOIN=null;await openLedger(true)},
 async gfile(f){const b=Core.readBackup(await f.f.files[0].text());if(!b)return gateErr('That isn’t a LedgerLab backup.');working('Opening…');let key;try{key=await Core.openVault(b.header,f.p.value)}catch(e){key=await Core.openWithRecovery(b.header,f.p.value)}const doc=await Core.unseal(key,b.header.id,b.data);if(!Core.isDoc(doc))return gateErr('That backup is damaged.');await takeOver(b.header,key,doc);await openLedger(true);toast('Backup restored')}};
const keepMetaWith=me=>{ME=me;return keepMeta()};
async function readLocal(key){const d=await Core.unseal(key,S.header.id,await Core.load('data'));if(!Core.isDoc(d))throw Error('The ledger on this device is damaged. Restore a backup.');return d}
document.addEventListener('submit',e=>{const f=e.target;if(!gateDo[f.id])return;e.preventDefault();gateDo[f.id](f).catch(err=>{if(!(err instanceof Core.WrongKey))console.error(err);gateErr(err instanceof Core.WrongKey?(f.id==='grec'?'That recovery key doesn’t match.':'That passphrase isn’t right.'):sayError(err))})});
document.addEventListener('change',e=>{if(e.target.id==='rkok')$('#rkgo').disabled=!e.target.checked});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.g)G[d.g]();
 else if(b.id==='rkgo')G.after();
 else if('rkcopy'in d)copyText($('#rk').textContent,'Copied. Paste it somewhere safe');
 else if('rkfile'in d)download('LedgerLab recovery key.txt',`LedgerLab recovery key\n\n${$('#rk').textContent}\n\nAnyone with this key and your LedgerLab files can read them. Keep it private.\n`);
 else if('gclear'in d){S.client='';G.join()}
 else if(d.gwho){ME=S.me=d.gwho;keepMeta();openLedger()}
 else if('gtake'in d)takeTab(true);
 else if('gsign'in d)signIn().then(async()=>{const r=await Core.findLedger(S.token.token);if(!r)return gateErr('There is no ledger in this Google account yet. Sync your first device, or sign in with the other account.');JOIN=r;G.joinpass()}).catch(err=>gateErr(sayError(err)))});

/* --- locking --- */
let lastActive=Date.now();['pointerdown','keydown'].forEach(n=>document.addEventListener(n,()=>lastActive=Date.now(),true));
/* Starting again is the surest way to clear everything from memory. ll-quiet: don't ask for a
   fingerprint straight after locking, when there may be nobody there. */
async function lockNow(){await commit();sessionStorage.setItem('ll-quiet','1');location.reload()}
const idleCheck=()=>{if(S.open&&!S.stay&&S.lock&&!document.body.dataset.locked&&Date.now()-lastActive>S.lock*6e4)lockNow()};
setInterval(idleCheck,15e3);document.addEventListener('visibilitychange',()=>{if(!document.hidden)idleCheck()});

/* --- one tab at a time --- */
function takeTab(steal){return new Promise(ok=>{navigator.locks.request('ledgerlab',steal?{steal:true}:{ifAvailable:true},l=>{if(!l){G.other();return ok(false)}ok(true);if(steal)boot();return new Promise(()=>{})}).catch(()=>{S.open=false;S.key=null;G.other()})})}
