/* ---------- starting up ---------- */
/* A change to the month or the year can leave the calendar behind. */
async function boot(){
 const[header,m,pk]=await Promise.all(['header','meta','pk'].map(k=>Core.load(k))),quiet=sessionStorage.getItem('ll-quiet');sessionStorage.removeItem('ll-quiet');S.pk=pk&&pk.id===header?.id?pk:null;if(m)Object.assign(S,m);S.header=header||null;look(S.look);
 const link=/^#client=(.+)$/.exec(location.hash);if(link&&Core.isClientId(decodeURIComponent(link[1]))){S.client=decodeURIComponent(link[1]);history.replaceState(null,'',location.pathname);if(header)await keepMeta()}
 if(!S.client)try{const c=(await(await fetch('config.json',{cache:'no-cache'})).json()).googleClientId;if(Core.isClientId(c||''))S.client=c}catch(e){}
 try{const t=JSON.parse(sessionStorage.getItem('ll-token'));if(t?.until>Date.now())S.token=t}catch(e){}
 if(!S.header)return link?G.join():G.welcome();
 const key=S.stay&&await Core.load('key');if(!key)return G.unlock(!quiet&&!document.hidden);
 try{S.key=key;S.doc=await readLocal(key)}catch(e){console.error(e);S.key=null;S.stay=false;return G.unlock()}await openLedger()}
async function offline(){
 if(!('serviceWorker'in navigator))return;const had=!!navigator.serviceWorker.controller,r=await navigator.serviceWorker.register('sw.js'),tell=()=>{if(r.waiting&&had){$('#fresh').hidden=false}};
 tell();r.addEventListener('updatefound',()=>r.installing?.addEventListener('statechange',tell));let once;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!once){once=1;location.reload()}})}
addEventListener('unhandledrejection',e=>console.error(e.reason));
takeTab().then(ok=>ok&&boot()).catch(e=>{console.error(e);gate('<div class="card"><h1>LedgerLab can’t start here</h1><p style="margin-top:8px">It needs a recent browser that allows storage. Private windows often don’t.</p></div>')});offline().catch(()=>{});
