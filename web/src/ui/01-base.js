const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Rupees for one US dollar. 0 means it isn't known yet. Every entry keeps the rate it was saved with. */
let RATE=0,RATEAT='',cur='INR';const NORATE='Enter today’s dollar rate on the Accounts page first.';
const two=n=>String(n).padStart(2,'0'),uid=p=>p+Core.randomId(10);
/* Today, and the month being looked at. YM is this month everywhere except when browsing older months. */
let TODAYISO,TODAY,NOWYM,YM;
function tick(){const d=new Date();TODAY=d.getDate();NOWYM=d.getFullYear()+'-'+two(d.getMonth()+1);TODAYISO=NOWYM+'-'+two(TODAY)}tick();YM=NOWYM;
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],MONTH=['January','February','March','April','May','June','July','August','September','October','November','December'],WEEK=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const monthDays=(ym=YM)=>{const[y,m]=ym.split('-').map(Number);return new Date(Date.UTC(y,m,0)).getUTCDate()},lastDay=(ym=YM)=>ym===NOWYM?TODAY:monthDays(ym),monthEnd=(ym=NOWYM)=>ym+'-'+two(monthDays(ym)),monthName=(ym=YM)=>MONTH[ym.slice(5)-1],monthFull=(ym=YM)=>monthName(ym)+' '+ym.slice(0,4),weekdayOf=iso=>new Date(iso+'T00:00Z').getUTCDay();
const shiftYM=(ym,n)=>{const[y,m]=ym.split('-').map(Number);return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7)},lastMonths=n=>Array.from({length:n},(_,i)=>shiftYM(NOWYM,i-n+1)),inMonth=(ym,f)=>{const was=YM;YM=ym;try{return f()}finally{YM=was}};
/* The next time this day of the month comes round, after today. The 31st becomes the last day of a short month. */
const nextDay=d=>{const ym=d>TODAY&&TODAY<monthDays(NOWYM)?NOWYM:shiftYM(NOWYM,1);return ym+'-'+two(Math.min(d,monthDays(ym)))};
const inr=(n,d=0)=>(n<0?'−':'')+'₹'+Math.abs(n).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
const usd=(n,d=2)=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const show=n=>cur==='INR'?inr(Math.round(n)):usd(n/RATE,0);
const money=(n,c)=>c==='USD'?usd(n):inr(n);
const pct=n=>(n*100).toFixed(1)+'%';
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
/* Amounts are typed with commas: 12,34,567 for rupees and 1,234,567 for dollars. */
const N=v=>+String(v??'').replace(/,/g,'')||0;
const grp=(v,c)=>{const[a,...f]=String(v??'').replace(/[^\d.]/g,'').split('.');return a.replace(/^0+(?=\d)/,'').replace(c==='USD'?/\B(?=(\d{3})+$)/g:/\B(?=(\d{2})*\d{3}$)/g,',')+(f.length?'.'+f.join(''):'')};
document.addEventListener('input',e=>{const t=e.target;if(!('money'in t.dataset))return;const before=t.value.slice(0,t.selectionStart).replace(/[^\d.]/g,'').length,v=grp(t.value,t.dataset.cur||(t.form?.c||{}).value);t.value=v;let i=0,n=0;while(i<v.length&&n<before)if(v[i++]!==',')n++;t.setSelectionRange(i,i)},true);
