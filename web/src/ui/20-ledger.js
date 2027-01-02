/* ---------- loading and saving ---------- */
/* The screens work on plain lists (A, T, H...). pack() turns them into records to store, and
   unpack() turns records back into lists. Links between things are stored as ids. */
/* open: the lists on screen match the stored ledger. Until then nothing may be saved from them. */
const S={open:false,key:null,pk:null,header:null,doc:null,version:0,seen:null,dev:'',me:'',look:'calm',lock:15,client:'',stay:false,last:0,saving:Promise.resolve()};
const START={cats:structuredClone(CATS),fixed:[...FIXED],schemes:SCHEMES.length};
/* The Google calendar that holds the reminders, if they are on. Shared by every device. */
let CALID='';let SEQ=0;const seq=o=>o.sq??=SEQ=Math.max(SEQ+1,Date.now());

function pack(){
 const m=new Map(),idOf=(o,p)=>o.id??=uid(p),put=(kind,id,o,skip=[],more={})=>{seq(o);const r={...more};for(const k of Object.keys(o))if(k!=='id'&&!skip.includes(k)&&o[k]!==undefined&&o[k]!==null)r[k]=o[k];m.set(kind+'/'+id,r)};
 shownNames();
 m.set('set/main',{tax:MYTAX,fixed:[...FIXED],...(CALID?{cal:CALID}:{}),...(HAB.cap?{cap:HAB.cap}:{}),...(HAB.aim?{aim:HAB.aim}:{}),...(FC.every!==null?{every:FC.every}:{}),...(FC.grow?{grow:FC.grow}:{}),...(RATE?{rate:RATE,rateAt:RATEAT}:{})});
 PEOPLE.forEach(p=>put('person',p.id,p));
 for(const id of Object.getOwnPropertyNames(A))put('account',id,A[id],['n'],CLOSED.includes(id)?{closed:1}:{});
 H.forEach(h=>{put('holding',h.id,h,['tr']);h.tr.forEach(t=>put('trade',idOf(t,'b'),t,['g','held'],{h:h.id}))});
 DEP.forEach(x=>{put('deposit',x.id,x,['tr']);x.tr.forEach(t=>put('paid',idOf(t,'b'),t,[],{x:x.id}))});
 THINGS.forEach(t=>put('thing',t.id,t));
 LOANS.forEach(l=>put('loan',l.id,l,['emis','intLeft','decInt']));
 REG.forEach(r=>put('regular',r.id,r));INS.forEach(i=>put('insurance',i.id,i));BUD.forEach(b=>put('budget',b.id,b,['lvl']));
 GOALS.forEach(g=>put('goal',g.id,g));IDEAS.forEach(x=>put('idea',x.id,x));
 for(const id in CR)if(A[id]){const{name,ok,use,...r}=CR[id];m.set('rule/'+id,{name,ok,use,...(r.at?{r}:{})})}
 const move=x=>{if(!m.has('move/'+idOf(x,'m')))put('move',x.id,x);return x.id};
 MOV.forEach(move);PEND.forEach(p=>m.set('pending/'+p.id,{m:move(p.m),sq:seq(p)}));
 const gone=x=>{if(!m.has('thing/'+x.id))put('thing',x.id,x,[],{gone:1});return x.id};
 T.forEach(t=>idOf(t,'t'));
 T.forEach(t=>put('entry',t.id,t,['grp','src','own','of','car','sold','back'],{...(t.grp?{grp:move(t.grp)}:{}),...(t.src?{src:idOf(t.src,'b')}:{}),...(t.of?{of:t.of.id}:{}),...(t.car?{car:gone(t.car)}:{}),...(t.sold?{sold:gone(t.sold)}:{})}));
 LOG.slice(0,200).forEach(l=>put('fix',idOf(l,'o'),l));
 SCHEMES.filter(s=>s.mine).forEach(s=>put('scheme',s.n.toLowerCase(),s));
 learned.forEach(l=>m.set('learned/'+l.key,{c:l.categoryId,u:l.updatedAt}));
 for(const g in CATS)m.set('cats/'+g,{l:[...CATS[g]]});for(const k in RN)m.set('renamed/'+k,{n:RN[k]});
 for(const y in SNAP)m.set('month/'+y,{...SNAP[y]});
 return m}

function unpack(m){
 const by={};for(const[key,r]of m){const i=key.indexOf('/');(by[key.slice(0,i)]??=[]).push({id:key.slice(i+1),...structuredClone(r)})}
 const all=k=>(by[k]||[]).sort((a,b)=>(a.sq||0)-(b.sq||0)||(a.id<b.id?-1:1)),fill=(l,x)=>l.splice(0,l.length,...x),map=k=>new Map((by[k]||[]).map(x=>[x.id,x]));
 const set=by.set?.[0]||{};RATE=set.rate||0;RATEAT=set.rateAt||'';CALID=set.cal||'';HAB.cap=set.cap||0;HAB.aim=set.aim||0;FC.every=set.every??null;FC.grow=set.grow||0;MYTAX=set.tax??20;fill(FIXED,set.fixed||START.fixed);
 fill(PEOPLE,all('person'));
 Object.getOwnPropertyNames(A).forEach(i=>delete A[i]);CLOSED.length=0;
 all('account').forEach(({id,closed,...a})=>{A[id]={...a,n:a.nm,b:c2r(a.b||0)};delete A[id].nm;if(closed)CLOSED.push(id)});
 const held=new Map(),parts=(k,ref)=>all(k).forEach(t=>{const o=t[ref];delete t[ref];held.set(t.id,[t,o])});parts('trade','h');parts('paid','x');
 const withTr=l=>l.map(h=>{const o={...h,tr:[]};held.forEach(v=>{if(v[1]===h.id){o.tr.push(v[0]);v[1]=o}});return o});
 fill(H,withTr(all('holding')));fill(DEP,withTr(all('deposit')));H.forEach(h=>h.tr.sort(byWhen));DEP.forEach(x=>x.tr.sort((a,b)=>a.d.localeCompare(b.d)));
 /* Sold vehicles stay linked to their old entries, but are no longer listed. */
 const things=map('thing');fill(THINGS,all('thing').filter(t=>!t.gone));things.forEach(t=>delete t.gone);
 fill(LOANS,all('loan').map(l=>{l.left=Math.max(0,c2r(l.left||0));const R=l.left>.005?sched(l.left,l.r,l.E)?.rows||[]:[];return{...l,paid:l.paid||0,adv:l.adv||0,intPaid:c2r(l.intPaid||0),emis:R.length,intLeft:sum(R,x=>x[0]),decInt:0}}));
 fill(REG,all('regular'));fill(INS,all('insurance'));fill(BUD,all('budget'));
 fill(GOALS,all('goal').map(g=>({...g,set:Math.max(0,c2r(g.set||0))})));fill(IDEAS,all('idea'));
 for(const k in CR)delete CR[k];(by.rule||[]).forEach(({id,r,...x})=>CR[id]={...blankRule(),...r,...x});
 const moves=map('move');fill(MOV,all('move'));fill(PEND,all('pending').filter(p=>moves.has(p.m)).map(p=>({...moves.get(p.m),m:moves.get(p.m),id:p.id,sq:p.sq})));
 const entries=map('entry');
 fill(T,all('entry').filter(t=>Object.prototype.hasOwnProperty.call(A,t.ac)).map(t=>{
  if(t.grp)t.grp=moves.get(t.grp);if(t.src){const s=held.get(t.src);t.src=s?.[0];t.own=s?.[1]}
  if(t.of)t.of=entries.get(t.of);if(t.car)t.car=things.get(t.car);if(t.sold)t.sold=things.get(t.sold);
  for(const k of['grp','src','own','of','car','sold'])if(t[k]===undefined)delete t[k];return t}));
 T.forEach(t=>{if(t.of)t.of.back=c2r((t.of.back||0)+Math.abs(t.a))});sortT();
 fill(LOG,all('fix').reverse());SCHEMES.length=START.schemes;(by.scheme||[]).forEach(({id,...s})=>{const i=SCHEMES.findIndex(x=>x.n.toLowerCase()===id);i<0?SCHEMES.push(s):SCHEMES[i]=s});
 learned=(by.learned||[]).map(l=>({key:l.id,categoryId:l.c,updatedAt:l.u}));
 for(const g in CATS)CATS[g]=[...START.cats[g]];(by.cats||[]).forEach(c=>{if(CATS[c.id])CATS[c.id]=c.l});
 for(const k in RN)delete RN[k];(by.renamed||[]).forEach(r=>RN[r.id]=r.n);
 for(const k in SNAP)delete SNAP[k];(by.month||[]).forEach(({id,...s})=>SNAP[id]=s);
 for(const k in UNDO)delete UNDO[k];
 shownNames();CLOSED.forEach(i=>Object.defineProperty(A,i,{value:A[i],enumerable:false,configurable:true,writable:true}));
 VIEW='all';FULL=null;recalc();alerts=[]}

/* What this device remembers about itself. Nothing here is about money. */
const meta=()=>({version:S.version,seen:S.seen,dev:S.dev,me:ME||S.me,look:S.look,lock:S.lock,client:S.client,stay:S.stay,last:S.last});
const keepMeta=()=>Core.save({meta:meta()});
async function persist(){const data=await Core.seal(S.key,S.header.id,S.doc);await Core.save({header:S.header,data,meta:meta(),key:S.stay?S.key:undefined})}
/* Puts the lists into the stored ledger. Returns whether anything was different. */
function collect(){tick();totals();if(Object.getOwnPropertyNames(A).length)SNAP[NOWYM]={net:c2r(NET),cum:c2r(cum(NOWYM)),us:RATE?c2r(OVERSEAS/RATE):0,rate:RATE,by:worthNow()};
 const changed=Core.update(S.doc,pack(),S.dev,Date.now());if(changed)S.version++;return changed}
/* Runs after every action. Saves go one at a time, in order. */
function commit(){return S.saving=S.saving.then(async()=>{if(!S.open||FULL||!(collect()||S.unsaved))return;S.unsaved=true;await persist();S.unsaved=false;$('#warn').hidden=true;syncSoon()}).catch(e=>{console.error(e);warn('Your last change couldn’t be saved on this device. Free some space, then make another change to try again.')})}
document.addEventListener('change',e=>{if(e.target.id==='me')keepMeta()});
const warn=t=>{$('#warn').textContent=t;$('#warn').hidden=false};
let commitAt;const commitSoon=()=>{clearTimeout(commitAt);commitAt=setTimeout(commit,30)};
['click','submit','change'].forEach(n=>document.addEventListener(n,commitSoon));
document.addEventListener('visibilitychange',()=>{if(document.hidden)commit();else{const was=TODAYISO;tick();if(S.open&&was!==TODAYISO&&!busy()){recalc();go(page)}}});

/* In the middle of something: a dialog, a form, or typing. Changes from other devices wait. */
const busy=()=>$('#dlg').open||['add','trade','asset','fixnew'].includes(page)||(page==='loan'&&at)||['INPUT','SELECT'].includes(document.activeElement?.tagName);
