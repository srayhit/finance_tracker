/* ---------- closing an account: move what's left, then hide it. Its history stays. ---------- */
let CX=null;const isOpen=i=>Object.keys(A).includes(i),brokerOf=h=>h.br||h.tr.filter(t=>t.k==='buy').at(-1)?.ac,heldIn=id=>active().filter(h=>brokerOf(h)===id);
/* You buy and sell with your own accounts. Joint things can use any. */
const payFor=h=>{const l=payFrom(h.c),m=h.tr&&own(h)!=='hh'?l.filter(([,a])=>own(a)===own(h)):[];return m.length?m:l};
function closeTo(id){const a=A[id],o=own(a),neg=a.b<0,l=Object.entries(A).filter(([i,x])=>i!==id&&!x.lim&&(!neg||x.c===a.c)).sort((p,q)=>(q[1].c===a.c)-(p[1].c===a.c)||(own(q[1])===o)-(own(p[1])===o)||(p[1].k==='Brokerage')-(q[1].k==='Brokerage')).map(([i,x])=>[i,`${x.n}, ${m2(x.b,x.c)}`]);return neg?l:[...l,...(Object.values(A).some(x=>x!==a&&x.k==='Cash'&&x.c===a.c&&own(x)===o)?[]:[['cash',`Cash (starts a new cash account)`]])]}
const closeReg=id=>[...REG,...INS].filter(r=>r.ac===id),closeRegTo=id=>Object.entries(A).filter(([i,x])=>i!==id&&x.c===A[id].c&&(!x.lim||!closeReg(id).some(r=>r.kind==='Income'))).sort((p,q)=>(own(q[1])===own(A[id]))-(own(p[1])===own(A[id]))).map(([i,x])=>[i,x.n]),closeHold=id=>Object.entries(A).filter(([i,x])=>i!==id&&x.k==='Brokerage'&&x.c===A[id].c&&own(x)===own(A[id])).map(([i,x])=>[i,x.n]);
function openClose(id){CX={id,to:closeTo(id)[0]?.[0]||'',got:'',jp:'',reg:closeRegTo(id)[0]?.[0]||'',br:closeHold(id)[0]?.[0]||''};drawClose()}
const closeBal=a=>Math.abs(a.b)>.004?c2r(a.b):0;
function drawClose(){
 const{id}=CX,a=A[id],b=closeBal(a),regs=closeReg(id),hs=a.k==='Brokerage'?heldIn(id):[],to=A[CX.to],cross=b>0&&to&&to.c!==a.c,sel=(l,n,o)=>`<label class="field">${l}<select name="${n}">${opts(o,CX[n])}</select></label>`,way=PEND.some(p=>p.to===id);
 const body=`<div class="form">${b?sel(b>0?`Move ${m2(b,a.c)} to`:`Pay the ${m2(-b,a.c)} owed from`,'to',closeTo(id)):''}${cross?mfield('They received','got',CX.got,to.c,'required'):''}${b&&to?(b>0?forWhat(id,CX.to,CX.jp):forWhat(CX.to,id,CX.jp)):''}${regs.length?sel('Regular payments move to','reg',closeRegTo(id)):''}${hs.length?sel('Investments move to','br',[...closeHold(id),['none','No brokerage for now']]):''}</div>`;
 dialog('Close '+esc(a.n),b?(b>0?`It still has ${m2(b,a.c)}. Choose where that goes.`:`It still owes ${m2(-b,a.c)}. Settle that as you close it.`):'It’s empty, so it can be closed now.','xc',body+'<p class="fx" id="xcn" style="font-size:14px" aria-live="polite"></p>','Close account',`data-id="${id}"`);closeNote();
 if(way||(b&&!closeTo(id).length)||(regs.length&&!closeRegTo(id).length)){$('#xc .pri').disabled=true;oops(way?'Money is still on its way to this account. Mark it arrived first.':b&&!closeTo(id).length?`You need another ${a.c==='USD'?'dollar':'rupee'} account to settle this. Add one first.`:`${regs.map(r=>r.n).join(', ')} still use${regs.length>1?'':'s'} it, and there is no other account in this currency. Add one first.`)}}
function closeNote(){
 const a=A[CX.id],b=closeBal(a),x=A[CX.to],regs=closeReg(CX.id),hs=a.k==='Brokerage'?heldIn(CX.id):[],l=[];
 if(b&&CX.to==='cash')l.push(`A cash account is added with ${m2(b,a.c)}.`);else if(b>0&&x)l.push(`<b>${esc(x.n)}</b> ${m2(x.b,x.c)} → ${x.c===a.c?m2(x.b+b,x.c):N(CX.got)?m2(x.b+N(CX.got),x.c):'enter what arrived'}`);else if(b<0&&x)l.push(`<b>${esc(x.n)}</b> ${m2(x.b,x.c)} → ${m2(x.b+b,x.c)}`);
 if(b&&x&&own(x)!==own(a))l.push(b>0?moveSays(CX.id,CX.to,CX.jp):moveSays(CX.to,CX.id,CX.jp));
 if(regs.length)l.push(`Regular payments: ${esc(regs.map(r=>r.n).join(', '))}.`);if(hs.length)l.push(`Investments: ${esc(hs.map(h=>h.sym||h.n).join(', '))}. Only where they are kept changes. Nothing is sold.`);
 l.push('Old entries stay in your ledger, and you can reopen it later.');$('#xcn').innerHTML=l.join('<br>')}
function saveClose(){
 const{id}=CX,a=A[id],b=closeBal(a),d=TODAYISO,nm='Closing '+a.n;let to=CX.to;
 if(b&&!to)return oops('Choose an account.');const cross=b>0&&A[to]&&A[to].c!==a.c;if(cross&&!(N(CX.got)>0))return oops('Enter the amount that arrived.');
 if(b>0){if(to==='cash'){to=uid('x');let n='Cash',i=2;while(nameTaken(n,null,own(a)))n='Cash '+i++;A[to]={n,k:'Cash',c:a.c,b:0,o:own(a)}}doMove({from:id,to,sent:b,got:cross?N(CX.got):b,fee:0,tcs:0,d,label:nm,jp:jpOf(id,to,CX.jp)})}
 if(b<0){if(a.lim)record('a:'+id,{a:-b,d,ac:to,clear:true,jp:jpOf(to,id,CX.jp)});else doMove({from:to,to:id,sent:-b,got:-b,fee:0,tcs:0,d,label:nm,jp:jpOf(to,id,CX.jp)})}
 closeReg(id).forEach(r=>r.ac=CX.reg);if(a.k==='Brokerage')heldIn(id).forEach(h=>h.br=CX.br||'none');
 a.b=0;Object.defineProperty(A,id,{value:a,enumerable:false,configurable:true,writable:true});CLOSED.push(id);recalc();$('#dlg').close();go('accounts');toast(a.n+' closed. Its history stays')}
/* An entry in a closed account can't be changed until it's reopened, or money would go somewhere you can't see. */
function shutBy(r){const k=r.key||'',ids=[r.ac,r.grp?.from,r.grp?.to,k[0]==='a'?k.slice(2):null];return ids.filter(Boolean).find(i=>A[i]&&!isOpen(i))}
const lockShut=(r,D)=>{const i=shutBy(r);return i&&D?{...D,locked:`${A[i].n} is closed. Reopen it in Accounts first if you need to change this.`}:D};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b?.dataset.closeacc)openClose(b.dataset.closeacc)});
document.addEventListener('input',e=>{const t=e.target;if(t.form?.id==='xc'){CX[t.name]=t.value;if(t.tagName!=='SELECT')closeNote()}});
document.addEventListener('change',e=>{const t=e.target;if(t.form?.id==='xc'&&t.tagName==='SELECT'){const n=t.name;if(n==='to')CX.jp='';drawClose();$(`#xc [name=${n}]`)?.focus()}});
document.addEventListener('submit',e=>{if(e.target.id==='xc')saveClose()});
