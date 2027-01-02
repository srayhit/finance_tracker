/* ---------- opening with a fingerprint, face or device PIN ---------- */
/* A passkey on this device gives the same secret each time, but only after the device has checked
   who is there. That secret unlocks the ledger key. The passphrase and recovery key always work too.
   S.pk is what this device remembers: {id, cid, cred, salt, iv, key}. It never syncs. */
const PKNAME='fingerprint, face or PIN';
let pkCan=null,pkStop=null;
const pkRandom=n=>crypto.getRandomValues(new Uint8Array(n));
class PasskeyOff extends Error{}
async function pkCheck(){
 const C=globalThis.PublicKeyCredential;if(!C||!navigator.credentials)return false;
 const caps=await C.getClientCapabilities?.().catch(()=>null);if(caps?.['extension:prf']===false)return false;
 return await C.isUserVerifyingPlatformAuthenticatorAvailable()}
pkCheck().catch(()=>false).then(x=>{pkCan=x;const e=$('#pkbox');if(e)e.innerHTML=passkeyBox()});

/* Asks the device. Gives the secret, or nothing if the device can't make one. */
async function pkSecret(cred,salt){
 pkStop?.abort();const stop=pkStop=new AbortController();
 const c=await navigator.credentials.get({signal:stop.signal,publicKey:{challenge:pkRandom(32),allowCredentials:[{type:'public-key',id:cred,transports:['internal']}],userVerification:'required',timeout:6e4,extensions:{prf:{eval:{first:salt}}}}});
 return c.getClientExtensionResults().prf?.results?.first}
/* Asks the device's password manager to drop a passkey we no longer use. Not every browser can. */
const pkForget=cid=>PublicKeyCredential.signalUnknownCredential?.({rpId:location.hostname,credentialId:cid}).catch(()=>{});

/* Each device gets its own passkey. A shared user id would make one device's passkey replace another's. */
async function pkCreate(passphrase){
 const full=await Core.openVault(S.header,passphrase,true),salt=pkRandom(32),on=navigator.userAgentData?.platform,name='LedgerLab'+(on?' on '+on:'');
 const c=await navigator.credentials.create({publicKey:{challenge:pkRandom(32),rp:{name:'LedgerLab'},user:{id:pkRandom(16),name,displayName:name},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'required',userVerification:'required'},timeout:12e4,extensions:{prf:{eval:{first:salt}}}}});
 try{
  /* Some devices say yes and then give nothing, so only a real unlock counts. */
  const said=c.getClientExtensionResults().prf,first=said?.results?.first;if(said?.enabled===false)throw new PasskeyOff();
  const secret=await pkSecret(c.rawId,salt);if(!secret)throw new PasskeyOff();
  const same=first?new Uint8Array(first).every((x,i)=>x===new Uint8Array(secret)[i]):true;if(!same)throw new PasskeyOff();
  const pk={cid:c.id,cred:new Uint8Array(c.rawId),...await Core.lockWithPasskey(full,S.header.id,secret,salt)};
  await readLocal(await Core.openWithPasskey(S.header,pk,secret));return pk
 }catch(e){pkForget(c.id);throw e}}

async function pkOpen(auto){
 const b=$('[data-pkopen]');if(!b||b.disabled)return;$('#ge').hidden=true;working('Waiting for you…');
 try{
  const secret=await pkSecret(S.pk.cred,S.pk.salt);if(S.open||!b.isConnected)return;if(!secret)throw new Core.WrongKey();
  const key=await Core.openWithPasskey(S.header,S.pk,secret),doc=await readLocal(key);if(S.open||!b.isConnected)return;
  S.key=key;S.doc=doc;await openLedger()
 }catch(e){
  if(!b.isConnected)return;
  if(e instanceof Core.WrongKey)return gateErr('This passkey can’t open your ledger any more. Use your passphrase, then set it up again in Settings.');
  if(!['NotAllowedError','AbortError'].includes(e.name)){console.error(e);return gateErr(sayError(e))}
  gateErr('That didn’t go through. Try again, or use your passphrase.');if(auto)$('#ge').hidden=true}}

const passkeyBox=()=>S.pk?`<p><b>${PKNAME[0].toUpperCase()+PKNAME.slice(1)} unlock is on</b> for this device.</p><p class="sub" style="margin-top:4px">Keep your passphrase and recovery key safe. You still need them on a new device, or if the passkey is deleted.</p><button class="btn small" style="margin-top:10px" data-pkoff>Turn it off</button>`
 :pkCan?`<button class="btn small" data-pkon>Unlock with ${PKNAME}</button>`:pkCan===false?`<p class="sub">To unlock with a ${PKNAME}, first set up a screen lock or Windows Hello on this device, then open LedgerLab again. Some browsers can’t do it.</p>`:'';
async function dropPasskey(){const pk=S.pk;S.pk=null;await Core.save({pk:undefined});if(pk)pkForget(pk.cid)}

document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if('pkopen'in d)pkOpen();
 else if('pkon'in d)dialog(`Unlock with ${PKNAME}`,'For this device only. Your device will ask for you twice: once to make a passkey, and once to check that it works. LedgerLab never sees your fingerprint or face.','pkf',pass('Your passphrase','p')+'<p class="sub" style="margin-top:10px">Anyone who can unlock this device with its PIN, or whose fingerprint is saved on it, could open your ledger too.</p>','Turn it on');
 else if('pkoff'in d)dropPasskey().then(()=>{go('settings');toast('Turned off. Your passphrase opens LedgerLab')})});
document.addEventListener('submit',e=>{
 const f=e.target;if(f.id!=='pkf')return;const b=f.querySelector('.pri');if(b.disabled)return;b.disabled=true;$('#ae').hidden=true;
 pkCreate(f.p.value).then(async pk=>{
  S.pk=pk;S.stay=false;await Core.save({pk,meta:meta(),key:undefined});
  if(f.isConnected)$('#dlg').close();go('settings');toast('Turned on. Use it next time LedgerLab locks')
 }).catch(x=>{
  if(!f.isConnected)return;b.disabled=false;
  if(x instanceof Core.WrongKey)return oops('That passphrase isn’t right.');
  if(x instanceof PasskeyOff||x.name==='NotSupportedError'||x.name==='ConstraintError')return oops('This device can’t do this safely yet, so nothing has changed. Your passphrase still works.');
  if(['NotAllowedError','AbortError'].includes(x.name))return oops('That didn’t go through, so nothing has changed. Try again when you’re ready.');
  console.error(x);oops(sayError(x))})});
