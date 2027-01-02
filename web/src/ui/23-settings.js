/* ---------- settings, backup and export ---------- */
const copyText=(t,say)=>navigator.clipboard.writeText(t).then(()=>toast(say),()=>toast('Copying isn’t allowed here. Select the text instead'));
function download(name,data,type='text/plain'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
V.settings=()=>head('Settings','For this device, and for your ledger.')+`<div class="grid">
 ${card('s6','Backup',`<p>An encrypted copy of everything. It opens with your passphrase or recovery key. Make one every month or so, and keep it somewhere else.</p><div class="pills" style="margin-top:14px"><button class="btn pri" data-backup>Download backup</button><button class="btn" data-g="restore">Restore one</button></div>`)}
 ${card('s6','Export',`<p>Spreadsheet files for Excel or Google Sheets. These are <b>not encrypted</b>, so anyone who has them can read them.</p><div class="pills" style="margin-top:14px"><button class="btn" data-export="ledger">Ledger</button><button class="btn" data-export="assets">Accounts and investments</button></div>`)}
 ${card('s6','Security',`<label class="field">Lock when unused for<select data-set="lock" ${S.stay?'disabled':''}>${opts([[5,'5 minutes'],[15,'15 minutes'],[60,'1 hour'],[0,'Never, until it’s closed']],S.lock)}</select></label><label class="check"><input type="checkbox" data-set="stay" ${S.stay?'checked':''}> <span>Stay unlocked on this device. Only if nobody else can open it.</span></label><div id="pkbox" style="margin-top:14px">${passkeyBox()}</div><div class="pills" style="margin-top:14px"><button class="btn small" data-locknow>Lock now</button><button class="btn small" data-chpass>Change passphrase</button><button class="btn small" data-newrec>New recovery key</button></div>`)}
 ${card('s6','Look',`<div class="pills" role="group" aria-label="Look">${[['calm','Calm'],['retro','Full retro']].map(([k,l])=>`<button class="pill" data-look1="${k}" aria-pressed="${S.look===k}">${l}</button>`).join('')}</div><div id="inst" style="margin-top:18px">${installBox()}</div>`)}
 ${card('','Remove from this device',`<p>Deletes the ledger stored here. Your Google Drive and other devices keep theirs.</p><button class="btn small" style="margin-top:12px" data-wipe>Remove it</button>`)}
 <p class="sub" style="grid-column:1/-1">LedgerLab ${VERSION}. ${T.length} entries.</p></div>`;
let installAsk=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();installAsk=e;if(page==='settings')$('#inst').innerHTML=installBox()});
const installBox=()=>matchMedia('(display-mode: standalone)').matches?'<p class="sub">LedgerLab is installed on this device.</p>':installAsk?'<button class="btn small" data-install>Install LedgerLab</button>':'<p class="sub">To install it, open your browser’s menu and choose “Install app” or “Add to Home screen”.</p>';
const csvRows={ledger:()=>[['Date','Type','Description','Category','Account','Account owner','For','Amount','Currency','Value in rupees','Trip or tag'],...T.map(t=>{const r=entryRow(t);return[...r.slice(0,5),pName(own(A[t.ac]),true),r[5],r[6],r[7],c2r(Math.abs(t.base)),t.tag||'']})],
 assets:()=>{const t=sheetTabs();return[...t[2].rows,[],...t[3].rows]}};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('backup'in d)commit().then(()=>Core.seal(S.key,S.header.id,S.doc)).then(x=>{download(`LedgerLab ${TODAYISO}.ledgerlab`,Core.packBackup(S.header,x),'application/json');toast('Backup downloaded')}).catch(x=>toast(sayError(x)));
 else if(d.export){download(`LedgerLab ${d.export==='ledger'?'ledger':'accounts'} ${TODAYISO}.csv`,Core.csv(csvRows[d.export]()),'text/csv');toast('Exported. Anyone with this file can read it')}
 else if(d.look1){S.look=d.look1;look(S.look);keepMeta();go('settings')}
 else if('locknow'in d)lockNow();
 else if('install'in d){installAsk.prompt();installAsk=null}
 else if('chpass'in d)dialog('Change passphrase','Other devices ask for the new one after they next sync.','cpf',pass('Passphrase now','p0')+`<div style="margin-top:12px">${pass('New passphrase','p1','autocomplete="new-password"')}</div><div style="margin-top:12px">${pass('Type it again','p2','autocomplete="new-password"')}</div><p class="sub" style="margin-top:10px">${PASSTIP} Your recovery key stays the same.</p>`);
 else if('newrec'in d)dialog('New recovery key','The old one stops working for this ledger. Backups you already made still need it.','nrf',pass('Passphrase','p'),'Make a new key');
 else if('wipe'in d)dialog('Remove from this device?',S.last&&S.seen.sent===S.version?'Everything here is already in your Google Drive.':'Some of this is <b>not in Google Drive</b>. Download a backup first, or it’s gone for good.','wf','<label class="field">Type REMOVE to confirm<input name="v" autocomplete="off" required></label>','Remove it');
 else if('reloadnow'in d)commit().then(()=>{navigator.serviceWorker.getRegistration().then(r=>r?.waiting?.postMessage('go'))})});
document.addEventListener('change',e=>{const t=e.target,k=t.dataset.set;if(k==='lock'){S.lock=+t.value;keepMeta()}if(k==='stay'){S.stay=t.checked;Core.save({meta:meta(),key:S.stay?S.key:undefined}).then(()=>go('settings'))}});
document.addEventListener('submit',e=>{const f=e.target,id=f.id;if(!['cpf','nrf','wf'].includes(id))return;(async()=>{
 if(id==='cpf'){const bad=passBad(f.p1.value,f.p2.value);if(bad)return oops(bad);S.header=await Core.changePassphrase(S.header,{passphrase:f.p0.value},f.p1.value);await persist();$('#dlg').close();toast('Passphrase changed');syncSoon()}
 if(id==='nrf'){const r=await Core.changeRecovery(S.header,f.p.value);S.header=r.header;await persist();$('#dlg').close();syncSoon();G.recovery(r.recovery,()=>{G.app();go('settings')})}
 if(id==='wf'){if(f.v.value.trim().toUpperCase()!=='REMOVE')return oops('Type REMOVE in the box.');S.open=false;clearTimeout(commitAt);await S.saving;if(S.pk)pkForget(S.pk.cid);await Core.wipe();sessionStorage.clear();location.replace(location.href.split('#')[0])}
 })().catch(err=>oops(err instanceof Core.WrongKey?'That passphrase isn’t right.':sayError(err)))});
