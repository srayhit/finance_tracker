/* Made-up data for the tests: the household from the design, on 20 December 2026.
   Runs inside the page, after the app's own scripts. It is never part of the built app. */
function seed(){
RATE=85;RATEAT='2026-12-20';MYTAX=20;
PEOPLE.splice(0,PEOPLE.length,{id:'p1',n:'Maya',tax:20},{id:'p2',n:'Arun',tax:20});ME=S.me='p1';
Object.assign(A,{
 sal:{n:'Salary account',bank:'HDFC',k:'Savings',c:'INR',b:284500},
 wal:{n:'Everyday wallet',k:'Wallet',c:'INR',b:6500},
 joi:{n:'Joint account',bank:'SBI',k:'Savings',c:'INR',b:60000},
 aru:{n:'Savings account',bank:'ICICI',k:'Savings',c:'INR',b:120000},
 usb:{n:'US checking',k:'Checking',c:'USD',b:4200},
 zer:{n:'Zerodha',k:'Brokerage',c:'INR',b:42500},
 gro:{n:'Groww',k:'Brokerage',c:'INR',b:12000},
 ibk:{n:'US brokerage',k:'Brokerage',c:'USD',b:150},
 reg:{n:'Regal card',bank:'HDFC',k:'Credit card',c:'INR',b:-18400,lim:200000,next:'2026-12-23',day:23},
 ust:{n:'US travel card',k:'Credit card',c:'USD',b:-320,lim:5000,next:'2027-01-12',day:12}});
Object.entries({sal:'p1',zer:'p1',usb:'p1',ibk:'p1',reg:'p1',ust:'p1',gro:'p2',aru:'p2',wal:'hh',joi:'hh'}).forEach(([i,o])=>A[i].o=o);
const AT='20 Dec, 3:30 pm',B=(d,tm,q,p,fee,ac)=>({k:'buy',d,tm,q,p,fee,ac}),X=(d,tm,q,p,fee,ac)=>({k:'sell',d,tm,q,p,fee,ac});
H.push(
 {id:'mon',n:'Motilal Oswal Nasdaq 100 ETF',sym:'MON100',ex:'NSE',t:'ETF',c:'INR',u:'units',px:275.2,at:AT,tr:[B('2025-08-12','10:42',100,250,0,'zer'),B('2026-02-10','14:05',50,260,0,'zer'),X('2026-10-06','11:18',30,280,0,'zer')]},
 {id:'nif',n:'Nippon India Nifty 50 BeES',sym:'NIFTYBEES',ex:'NSE',t:'ETF',c:'INR',u:'units',px:289.4,at:AT,tr:[B('2025-04-15','09:58',300,228.4,18,'zer'),B('2025-11-20','15:11',300,251.1,20,'zer')]},
 {id:'inf',n:'Infosys',sym:'INFY',ex:'NSE',t:'Stock',c:'INR',u:'units',px:1562,at:AT,tr:[B('2026-03-18','12:30',40,1480,62,'gro')]},
 {id:'ppf',n:'Parag Parikh Flexi Cap Fund',sym:'Flexi Cap',ex:'Mutual fund',t:'Mutual fund',c:'INR',u:'units',px:92.46,at:'NAV, 18 Dec',tr:[B('2025-06-05','',1250.412,72.15,0,'gro'),B('2026-12-09','',108.9325,91.8,0,'gro')]},
 {id:'vti',n:'Vanguard Total Stock Market ETF',sym:'VTI',ex:'NYSE',t:'ETF',c:'USD',u:'units',px:296,at:'19 Dec',tr:[B('2025-10-02','',12.5,260,0,'ibk')]},
 {id:'gol',n:'Gold coins',sym:'',t:'Gold',c:'INR',u:'g',px:7250,at:'1 Dec 2026',manual:1,tr:[B('2024-11-01','',20,5500,0,null)]},
 {id:'apt',n:'Apartment',sym:'',t:'Property',c:'INR',u:'',px:4500000,at:'1 Dec 2026',manual:1,fees:[['Broker',40000],['Lawyer',25000],['Registrar and stamp duty',135000]],tr:[B('2023-05-20','',1,4000000,200000,null)]},
 {id:'hdb',n:'HDFC Bank',sym:'HDFCBANK',ex:'NSE',t:'Stock',c:'INR',u:'units',px:1702,at:'14 Sep',tr:[B('2025-02-10','10:15',50,1450,20,'zer'),X('2026-09-14','13:40',50,1690,20,'zer')]});
CATALOG.push(...[['TCS','NSE','Tata Consultancy Services','Stock','INR',3310],['RELIANCE','NSE','Reliance Industries','Stock','INR',1418.6],['HDFCBANK','NSE','HDFC Bank','Stock','INR',1702],['GOLDBEES','NSE','Nippon India Gold ETF','ETF','INR',98.4],['JUNIORBEES','NSE','Nippon India Nifty Next 50 ETF','ETF','INR',742.1],['UTI Nifty 50','Mutual fund','UTI Nifty 50 Index Fund','Mutual fund','INR',178.32],['AAPL','NASDAQ','Apple','Stock','USD',271.3],['VOO','NYSE','Vanguard S&P 500 ETF','ETF','USD',628.4]].map(([sym,ex,n,t,c,px])=>({sym,ex,n,t,c,px,u:'units',at:AT})));
Object.entries({mon:'p1',nif:'p1',hdb:'p1',vti:'p1',inf:'p2',ppf:'p2',gol:'hh',apt:'hh'}).forEach(([i,o])=>H.find(h=>h.id===i).o=o);
THINGS.push({id:'car1',n:'Family car',k:'Car',paid:1285000,value:660000,loan:'car',d:'2025-06-10',o:'p1'});
DEP.push(
 {id:'fd1',n:'Bank FD',type:'Fixed deposit',inn:'once',out:'comp',m:4,rates:[{d:'2025-03-15',r:7.1}],start:'2025-03-15',end:'2027-03-15',tr:[{d:'2025-03-15',k:'in',a:200000,ac:'sal'}]},
 {id:'scs',n:'Senior Citizen Savings',type:'Senior Citizen Savings',inn:'once',out:'pay',pe:3,rates:[{d:'2025-04-01',r:8.2}],start:'2025-04-01',end:'2030-04-01',npay:'2027-01-01',tr:[{d:'2025-04-01',k:'in',a:1000000,ac:null},{d:'2026-07-01',k:'int',a:18450,tax:2050,fee:0,ac:'sal'},{d:'2026-10-01',k:'int',a:18450,tax:2050,fee:0,ac:'sal'}]},
 {id:'ppf1',n:'PPF',type:'PPF',inn:'reg',out:'comp',m:1,every:12,amt:50000,next:'2027-04-05',taxr:0,rates:[{d:'2021-04-05',r:7.1}],start:'2021-04-05',end:'2036-04-01',tr:[{d:'2026-04-01',k:'in',a:312000,paid:270000,ac:null},{d:'2026-04-05',k:'in',a:50000,ac:'sal'}]},
 {id:'bnd',n:'Government bond 2037',type:'Government bond',inn:'once',out:'pay',pe:6,rates:[{d:'2024-07-24',r:7.18}],start:'2024-07-24',end:'2037-07-24',npay:'2027-01-24',tr:[{d:'2024-07-24',k:'in',a:100000,ac:'sal'},{d:'2026-07-24',k:'int',a:3590,tax:0,fee:0,ac:'sal'}]},
 {id:'lic',n:'LIC endowment',type:'LIC savings policy',inn:'reg',out:'open',every:12,amt:24000,next:'2027-06-10',val:78000,valAt:'10 Jun 2026',cover:500000,rates:[{d:'2022-06-10',r:0}],start:'2022-06-10',end:'2040-06-10',tr:[{d:'2026-06-10',k:'in',a:120000,ac:null}]},
 {id:'fd0',n:'Old FD',type:'Fixed deposit',inn:'once',out:'comp',m:4,closed:1,rates:[{d:'2025-05-10',r:6.8}],start:'2025-05-10',end:'2026-05-10',tr:[{d:'2025-05-10',k:'in',a:100000,ac:'sal'},{d:'2026-05-10',k:'close',a:106277,tax:698,fee:0,ac:'sal',how:'Reached its end'}]});
DEP.forEach(x=>x.o=x.id==='lic'?'p2':'p1');
INS.push({id:'ins0',n:'Home insurance',k:'Home',cover:3000000,prem:4200,next:'2026-12-28',day:28,rep:'Yearly',ac:'joi',o:'hh'});
REG.push(...[['salary','Salary','Income','Salary',145000,'sal','2027-01-01',2],['asal','Arun salary','Income','Salary',92000,'aru','2027-01-01',2,'p2'],['rent','Rent','Home','Rent',25000,'joi','2027-01-01',0,'hh'],['cloud','Cloud server','Digital','Cloud & storage',12,'ust','2027-01-04',1],['elec','Electricity','Utilities','Electricity',1920,'joi','2027-01-07',0,'hh'],['fibre','Fibre internet','Utilities','Internet',999,'joi','2027-01-10',0,'hh'],['ai','AI assistant plan','Digital','AI tools',20,'ust','2027-01-11',1],['stream','Streaming','Digital','Streaming',649,'reg','2027-01-17',1,'hh'],['gym','Gym','Health','Fitness',1800,'aru','2027-01-19',0,'p2']].map(([id,n,g,c,a,ac,next,s,w='p1'])=>({id,w,n,g,c,a,ac,next,day:+next.slice(8),rep:'Monthly',kind:s===2?'Income':s?'Subscription':'Bill'})));
LOANS.push(...[
 {id:'car',n:'Car loan',from:'City Bank',o:'p1',P0:1000000,r:9,months:60,paid:18,day:5,base:'2027-01'},
 {id:'personal',n:'Personal loan',from:'Quick Finance',o:'p2',P0:300000,r:14,months:36,paid:10,day:10,base:'2027-01'}
].map(makeLoan));
T.push(...[
 [1,'Salary','Income','Salary',145000,'sal','in'],
 [1,'Arun salary','Income','Salary',92000,'aru','in'],
 [1,'December rent','Home','Rent',25000,'joi','out'],
 [2,'BigBasket weekly shop','Food','Groceries',2340,'reg','out','hh'],
 [3,'Uber to office','Transport','Cabs',250,'aru','out'],
 [4,'Cloud server','Digital','Cloud & storage',12,'ust','out'],
 ...LOANS.flatMap(l=>[[l.day,l.n+' interest','Money','Loan interest',l.decInt,l.o==='p2'?'aru':'sal','out'],[l.day,l.n+' principal','Transfer','Loan principal',l.E-l.decInt,l.o==='p2'?'aru':'sal','move']]),
 [6,'Dinner with friends','Food','Dining out',1860,'reg','out','hh'],
 [7,'Electricity bill','Utilities','Electricity',1920,'joi','out'],
 [8,'Mechanical keyboard','Tech','Accessories',6499,'reg','out'],
 [9,'Bought 108.9325 units Flexi Cap','Investment','Buy',10000,'gro','move'],
 [9,'US groceries','Food','Groceries',86,'ust','out'],
 [10,'Fibre internet','Utilities','Internet',999,'joi','out'],
 [11,'AI assistant plan','Digital','AI tools',20,'ust','out'],
 [12,'Medicine','Health','Medicine',640,'wal','out','p1'],
 [13,'Refund: headphones','Tech','Accessories',-1500,'reg','refund'],
 [14,'Swiggy: 2 kg apples','Food','Groceries',180,'sal','out','hh'],
 [15,'Cricket tickets','Leisure','Movies & events',1400,'reg','out'],
 [16,'Metro card top-up','Transport','Public transit',500,'wal','out'],
 [17,'Streaming','Digital','Streaming',649,'reg','out','hh'],
 [18,'To US checking','Transfer','Between accounts',87000,'sal','move'],
 [18,'Transfer fee','Money','Bank & card fees',500,'sal','out'],
 [19,'Gym','Health','Fitness',1800,'aru','out'],
 [20,'Uber home','Transport','Cabs',310,'sal','out'],
 [2,'To Joint account','Transfer','Between accounts',30000,'sal','move',,'joi'],
 [2,'To Joint account','Transfer','Between accounts',20000,'aru','move',,'joi'],
 [10,'To Salary account','Transfer','Between accounts',5000,'aru','move',,'sal'],
 [7,'Weekly shop','Transfer','Between accounts',1500,'aru','move',,'sal',{g:'Food',c:'Groceries'}]
].sort((a,b)=>a[0]-b[0]).map(([d,n,g,c,a,ac,t,w,to,jp])=>({ym:'2026-12',d,n,g,c,a,ac,t,w:w||own(A[ac]),...(to?{grp:{jp,label:jp?n:undefined,from:ac,to,sent:a,got:a,fee:0,tcs:0,d:`2026-12-${String(d).padStart(2,'0')}`}}:{}),base:a*(A[ac].c==='USD'?RATE:1)})));
Object.entries({'December rent':'r:rent','Cloud server':'r:cloud','Electricity bill':'r:elec','Fibre internet':'r:fibre','AI assistant plan':'r:ai',Streaming:'r:stream',Gym:'r:gym',Salary:'r:salary','Arun salary':'r:asal',...Object.fromEntries(LOANS.flatMap(l=>[[l.n+' interest','l:'+l.id],[l.n+' principal','l:'+l.id]]))}).forEach(([n,key])=>{const t=T.find(x=>x.n===n);t.key=key;t.rid='s'+key;if(key[0]==='r')t.reg=1});
BUD.push({id:'b1',k:'all',lim:90000,warn:80},{id:'b2',k:'cat',g:'Food',lim:15000,warn:80},{id:'b3',k:'cat',g:'Digital',lim:4000,warn:80},{id:'b4',k:'usd',lim:400,warn:80},{id:'b5',k:'cat',g:'Health',lim:2500,warn:80,w:'p2'});
{const m={from:'sal',to:'usb',sent:87000,got:1000,fee:500,tcs:0,d:'2026-12-18'};T.forEach(t=>{if(t.n==='To US checking'||t.n==='Transfer fee')t.grp=m});const h=H.find(h=>h.id==='ppf');Object.assign(T.find(t=>t.n.startsWith('Bought 108')),{src:h.tr[1],own:h})}
/* Earlier months: one salary each, money into Joint, and spending by each owner. */
const INC=[230000,230000,233000,237000,237000],OUT=[61200,72400,58900,83100,66800],old=(ym,n,g,c,a,ac,t,w,more={})=>T.push({ym,d:15,n,g,c,a,ac,t,w,base:a,...more});
['2026-07','2026-08','2026-09','2026-10','2026-11'].forEach((ym,i)=>{const o=OUT[i];old(ym,'Earlier pay','Income','Salary',INC[i]-92000,'sal','in','p1');old(ym,'Earlier pay','Income','Salary',92000,'aru','in','p2');
 [['sal',.4],['aru',.2],['joi',.4]].forEach(([ac,x])=>old(ym,'Earlier costs','Food','Groceries',o*x,ac,'out','hh'));
 [['sal',30000],['aru',20000]].forEach(([from,a])=>old(ym,'To Joint account','Transfer','Between accounts',a,from,'move',own(A[from]),{grp:{from,to:'joi',sent:a,got:a,fee:0,tcs:0,d:ym+'-15'}}))});
sortT();recalc();
[823900,670900,501900,363900].forEach((x,i)=>{const ym='2026-'+(i<3?'0':'')+(7+i);SNAP[ym]={net:NET-x,cum:cum(ym),us:0,rate:0}});SNAP['2026-11']={net:NET-added()-8100-3400,cum:cum('2026-11'),us:OVERSEAS/RATE,rate:RATE-3400/(OVERSEAS/RATE)};
}
