/* ---------- the ledger in memory. 20-ledger.js loads and saves it. ---------- */
/* The people in the household. First names or nicknames only. 'hh' means joint, or for everyone. */
const PEOPLE=[];let ME='',VIEW='all',FULL=null;const own=x=>x?.o||'hh';
/* An account is shown with its owner: "Arun’s savings account". nm is the name as typed. */
function shownName(a){const p=PEOPLE.length>1&&PEOPLE.find(p=>p.id===own(a)),n=a.nm;if(!p)return own(a)==='hh'&&!/joint/i.test(n)&&Object.values(A).some(x=>x!==a&&(x.nm||x.n).toLowerCase()===n.toLowerCase())?'Joint '+n:n;if(n.toLowerCase().includes(p.n.toLowerCase()))return n;return p.n+'’s '+n.replace(/^(Savings|Salary|Current|Checking|Credit|Debit|Travel|Cash|Wallet|Everyday|Main|Bank|Personal|Emergency|Brokerage)\b/,w=>w.toLowerCase())}
function shownNames(){Object.values(A).forEach(a=>{if('nm'in a)return;a.nm=a.n;Object.defineProperty(a,'n',{get:()=>shownName(a),set:v=>{a.nm=v},enumerable:true,configurable:true})})}
const A={};
/* Each holding keeps only its trades and the latest price. Units, cost and gains are worked out. */
const byWhen=(a,b)=>(a.d+(a.tm||'')).localeCompare(b.d+(b.tm||''));
const H=[];
/* What a search found. Only what you pick is kept. */
const CATALOG=[];
const r8=n=>Math.round(n*1e8)/1e8;
/* Average cost. Selling takes out its share of the cost, and the rest is profit. */
function pos(h){let u=0,c=0,re=0,pr=0;for(const t of h.tr){if(t.k==='buy'){u=r8(u+t.q);c+=t.q*t.p+t.fee}else{const part=u?c*t.q/u:0,net=t.q*t.p-t.fee;t.g=net-part;re+=net-part;pr+=net;c-=part;u=r8(u-t.q)}t.held=u;if(!u)c=0}return{u,c,re,pr,avg:u?c/u:0,v:u*h.px,g:u*h.px-c}}
/* Cars and bikes: spending when bought, but what they could sell for counts in net worth. */
const THINGS=[];
/* Money on its way between accounts, and every transfer. */
const PEND=[],MOV=[];
/* Fixed investments: how money goes in (once, regularly) and comes back (paid out, compounding, simple, or a typed value). */
const DEP=[];
/* Starting points only. No rates are stored, because they change. People can save their own. */
const SCHEMES=[['Fixed deposit','once','comp',{m:4}],['Recurring deposit','reg','comp',{m:4,every:1}],['Senior Citizen Savings','once','pay',{pe:3}],['Monthly Income Scheme','once','pay',{pe:1}],['PPF','reg','comp',{m:1,every:12,taxr:0}],['Sukanya Samriddhi','reg','comp',{m:1,every:12,taxr:0}],['NSC','once','comp',{m:1}],['Kisan Vikas Patra','once','comp',{m:1}],['Government bond','once','pay',{pe:6}],['LIC savings policy','reg','open',{every:12}],['NPS','reg','open',{every:1}]].map(([n,inn,out,o])=>({n,inn,out,...o}));
/* Protection-only insurance: the premium is spending and it adds nothing to net worth. */
const INS=[];
/* Regular payments: what, how much, how often and when next. They change nothing until marked paid. */
const REPS={Weekly:{w:1},'Every 2 weeks':{w:2},Monthly:{m:1},'Every 3 months':{m:3},'Every 6 months':{m:6},Yearly:{m:12},Once:{}};
const addDays=(iso,n)=>new Date(Date.parse(iso+'T00:00Z')+n*864e5).toISOString().slice(0,10);
/* Keeps the original day, so a payment on the 31st returns to the 31st after February. */
const nextOn=(r,from)=>{const p=REPS[r.rep];if(p.w)return addDays(from,7*p.w);if(!p.m)return '';const[y,m]=addM(from.slice(0,8)+'01',p.m).split('-').map(Number);return `${y}-${String(m).padStart(2,'0')}-${String(Math.min(r.day,new Date(Date.UTC(y,m,0)).getUTCDate())).padStart(2,'0')}`};
const REG=[];
const addM=(iso,m)=>{const[y,o,d]=iso.split('-').map(Number),last=new Date(Date.UTC(y,o-1+m+1,0)).getUTCDate();return new Date(Date.UTC(y,o-1+m,Math.min(d,last))).toISOString().slice(0,10)};
const after1=(iso,m)=>{let k=1;while(addM(iso,m*k)<=TODAYISO)k++;return addM(iso,m*k)};
const yrs=(a,b)=>{if(!a||!b||b<=a)return 0;let m=0;while(addM(a,m+1)<=b)m++;return m/12+(new Date(b)-new Date(addM(a,m)))/864e5/365};
const rateAt=(x,d)=>(x.rates.filter(r=>r.d<=d).at(-1)||x.rates[0]).r;
const cost=x=>sum(x.tr.filter(t=>t.k==='in'),t=>t.paid??t.a);
/* Grow one payment to a date, changing rate whenever the scheme did. */
function grow(x,a,from,to){const cuts=[from,...x.rates.map(r=>r.d).filter(d=>d>from&&d<to),to];let v=a;for(let i=0;i<cuts.length-1;i++){const r=rateAt(x,cuts[i])/100,y=yrs(cuts[i],cuts[i+1]);v=x.out==='simple'?v+a*r*y:v*(1+r/x.m)**(x.m*y)}return v}
function fixVal(x,at=TODAYISO){if(x.closed)return 0;if(x.out==='open')return x.val||0;if(x.out==='pay')return cost(x);const to=x.end&&x.end<at?x.end:at;return sum(x.tr.filter(t=>t.k==='in'),t=>grow(x,t.a,t.d,to))}
const futures=x=>{const l=[];if(x.inn==='reg'&&x.next&&x.end)for(let k=0;addM(x.next,x.every*k)<x.end&&k<1000;k++)l.push(addM(x.next,x.every*k));return l};
const proj=x=>x.out==='pay'?cost(x)+(x.inn==='reg'?x.amt*futures(x).length:0):fixVal(x,x.end)+sum(futures(x),d=>grow(x,x.amt,d,x.end));
/* Each loan is worked out from its terms: amount borrowed, yearly rate, months, EMIs paid. */
const emi=(P,r,n)=>{const i=r/1200;return i?P*i*(1+i)**n/((1+i)**n-1):P/n};
const makeLoan=l=>{const E=Math.ceil(emi(l.P0,l.r,l.months)),R=sched(l.P0,l.r,E).rows,done=R.slice(0,l.paid);
 return{...l,E,left:done.length?done.at(-1)[2]:l.P0,emis:R.length-l.paid,intPaid:sum(done,x=>x[0]),intLeft:sum(R.slice(l.paid),x=>x[0]),decInt:done.length?Math.round(done.at(-1)[0]):0}};
const LOANS=[];
/* i = 0 is the next EMI; -1 is the one just paid. */
const loanOn=(l,i)=>{const m=addM(l.base+'-01',i+(l.adv||0)),[y,o]=m.split('-').map(Number);return m.slice(0,8)+String(Math.min(l.day,new Date(Date.UTC(y,o,0)).getUTCDate())).padStart(2,'0')},due=(l,i)=>day(loanOn(l,i)),loanNext=l=>loanOn(l,0);
const span=m=>[Math.floor(m/12)&&Math.floor(m/12)+' yr',m%12&&m%12+' mo'].filter(Boolean).join(' ');
const daysTo=l=>daysTill(loanNext(l));
/* Ledger entries, oldest first. ym is the month and d the day; base is the amount in rupees on that day. */
const T=[],isoOf=r=>r.ym+'-'+two(r.d),onDay=iso=>({ym:iso.slice(0,7),d:+iso.slice(8)}),sortT=()=>T.sort((a,b)=>a.ym<b.ym?-1:a.ym>b.ym?1:a.d-b.d),MT=()=>T.filter(t=>t.ym===YM);
const spendRows=()=>MT().filter(x=>x.t==='out'||x.t==='refund').concat(FULL?jointRows():[]);
const spent=()=>sum(spendRows(),x=>x.base),income=()=>sum(MT().filter(x=>x.t==='in'),x=>x.base);
const inGroup=g=>sum(spendRows().filter(x=>x.g===g),x=>x.base);
const conv=(n,c)=>n*(c==='USD'?RATE:1);
/* Monthly limits. k: everything, US accounts, or a group or category. lvl: 0 fine, 1 warned, 2 over. */
const BUD=[];let alerts=[];
const budRows=b=>inMonth(NOWYM,()=>unscoped(spendRows)).filter(x=>!x.big&&(!b.w||x.w===b.w)&&(b.k==='all'||(b.k==='usd'?A[x.ac].c==='USD':b.g===x.g&&(!b.c||b.c===x.c)))),budSpent=b=>Math.round(sum(budRows(b),x=>b.k==='usd'?x.a:x.base)*100)/100;
function budWatch(){BUD.forEach(b=>{const s=budSpent(b),n=s>b.lim?2:s>=b.lim*b.warn/100?1:0;if(b.lvl!==undefined&&n>b.lvl)alerts.push(budName(b)+(n===2?' is now over budget':` budget is ${Math.floor(s/b.lim*100)}% used`));b.lvl=n})}
let cash,dues,hold,things,LOAN,NET,OVERSEAS,way;
function recalc(){
 cardDates();shownNames();budWatch();totals()}
function totals(){
 cash=sum(Object.values(A).filter(a=>!a.lim),a=>conv(a.b,a.c));
 dues=sum(Object.values(A).filter(a=>a.lim),a=>conv(-a.b,a.c));
 hold=sum(H,h=>conv(pos(h).v,h.c))+sum(DEP,x=>fixVal(x));way=sum(PEND,p=>conv(p.got,A[p.to].c));things=sum(THINGS,t=>t.value);LOAN=Math.round(sum(LOANS,l=>l.left));
 NET=Math.round(cash+hold+things+way-dues-LOAN);OVERSEAS=RATE*(sum(Object.values(A).filter(a=>a.c==='USD'),a=>a.b)+sum(H.filter(h=>h.c==='USD'),h=>pos(h).v))}
/* Net worth at the end of each month the app was used: what it was, and how much had been added by then.
   An entry added later for an old month still moves that month's figure. */
const SNAP={},cum=ym=>sum(T.filter(t=>t.ym<=ym&&['in','out','refund'].includes(t.t)),t=>(t.t==='in'?t.base:-t.base)+(t.big?t.keep:0)),netAt=ym=>SNAP[ym]&&SNAP[ym].net+cum(ym)-SNAP[ym].cum;
/* Why net worth moved since the last month on record: money added, the dollar, and everything else. */
function since(){const ym=Object.keys(SNAP).filter(m=>m<NOWYM).sort().at(-1);if(!ym)return null;const from=netAt(ym),add=cum(NOWYM)-cum(ym),fx=SNAP[ym].rate&&RATE?SNAP[ym].us*(RATE-SNAP[ym].rate):0;return{ym,from,add,fx,rest:NET-from-add-fx,all:NET-from}}

const CATS={Home:['Rent','Maintenance','Household help','Repairs','Furniture & appliances'],Utilities:['Electricity','Water','Cooking gas','Internet','Mobile'],Food:['Groceries','Dining out','Food delivery','Coffee & snacks'],Transport:['Fuel','EV charging','Cabs','Public transit','Parking & tolls','Vehicle service','Vehicle purchase'],Tech:['Devices','Accessories','Repairs & protection','Smart home','Hobby electronics'],Digital:['Streaming','Software & apps','Cloud & storage','AI tools','Domains & hosting','Games'],'Work & learning':['Courses','Books','Certifications','Home office','Professional fees'],Health:['Doctor','Medicine','Tests','Fitness','Mental wellness'],Family:['Childcare','School','Parents','Pets'],Personal:['Clothing','Grooming','Gifts','Donations'],Leisure:['Movies & events','Hobbies','Sports'],Travel:['Flights & trains','Hotels','Visa & documents','Trip spending'],Money:['Insurance','Loan interest','Bank & card fees','Forex charges','Taxes']};
