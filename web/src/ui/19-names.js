/* ---------- the same account name for different people ---------- */
/* Each person can have their own "Savings account". The same person can't have two. */
const baseN=x=>x.nm||x.n,ownerOf=x=>x.o||x.w||'hh',nameIn=x=>PEOPLE.length>1&&[REG,INS,LOANS,DEP,THINGS].some(l=>l.includes(x)&&l.some(y=>y!==x&&y.n.toLowerCase()===x.n.toLowerCase()))?(ownerOf(x)==='hh'?'Joint ':pName(ownerOf(x))+'’s ')+x.n:x.n;
const takenMsg=(n,o)=>PEOPLE.length<2?`You already have “${n}”. Choose another name.`:`${o==='hh'?'You already have a joint':pName(o)+' already has'} “${n}”. Choose another name.`;
/* Ledger lines that mention an account follow when its shown name changes. */
function follow(f){const all=[...Object.values(A),...CLOSED.map(i=>A[i])],was=all.map(a=>a.n);f();let c=0;all.forEach((a,i)=>{if(a.n!==was[i]){followName(was[i],a.n);c=1}});if(c&&page==='ledger')list()}
/* When things move to one owner, a second "Savings account" gets its old owner's name added. */
function freeName(x,lists,to,was){const n=baseN(x),hit=m=>lists.some(y=>y!==x&&ownerOf(y)===to&&baseN(y).toLowerCase()===m.toLowerCase());if(!hit(n))return;let m=`${n} (${was})`,i=2;while(hit(m))m=`${n} (${was} ${i++})`;x.n=m}
/* Names as quick entry sees them. If several people share a name, the plain one means yours. Names made only of common words, like "Savings account", get a code word so they match exactly. */
const COMMON=/^(?:(?:the|my|credit|debit|bank|card|cards|account|accounts|wallet|cash|saving|savings)\s+)+(?:card|account|wallet|cash|savings)$/i;
function EN(){const r={},by={},code=i=>'xq'+[...String(Object.keys(A).indexOf(i))].map(d=>'abcdefghij'[d]).join('')+'z';Object.entries(A).forEach(([i,a])=>(by[baseN(a).toLowerCase()]??=[]).push(i));Object.values(by).forEach(l=>{const m=l.find(i=>own(A[i])===ME)||l.find(i=>own(A[i])==='hh')||l[0];l.forEach(i=>r[i]=i===m&&!COMMON.test(baseN(A[i]))?baseN(A[i]):code(i));Object.defineProperty(r,'plain',{value:{...r.plain,[baseN(A[m])]:m},configurable:true})});return r}
const mainOf=i=>Object.values(EN().plain).includes(i);
/* "arun's savings" -> the account Arun calls Savings account */
function mentions(s){const en=EN();for(const[i,a]of Object.entries(A).sort((x,y)=>baseN(y[1]).length-baseN(x[1]).length)){const o=own(a),who=o==='hh'?'joint':pName(o),n=baseN(a),w=n.split(' ');if(n.toLowerCase().startsWith(who.toLowerCase()))continue;for(const t of[n,w[0]]){const r=new RegExp(`\\b${reEsc(who)}(?:['’]?s)?\\s+${reEsc(t)}(?![\\w])`,'i');if(r.test(s)){s=s.replace(r,en[i]);break}}}for(const n in en.plain){const i=en.plain[n];if(en[i]!==n)s=s.replace(new RegExp(`\\b${reEsc(n)}(?![\\w])`,'gi'),en[i])}return s}
