/* ---------- loan maths ---------- */
function sched(P,r,E){const i=r/1200,rows=[];let ti=0;if(!(P>0)||!(E>P*i))return null;while(P>.005&&rows.length<720){const it=Math.round(P*i*100)/100,pr=Math.min(Math.round((E-it)*100)/100,P);P=Math.round((P-pr)*100)/100;ti+=it;rows.push([it,pr,P])}return P>.005?null:{rows,ti}}
function rateFor(P,E,n){if(E*n<=P)return null;let a=1e-4,b=60;for(let j=0;j<100;j++){const m=(a+b)/2;emi(P,m,n)<E?a=m:b=m}return a}
let at=null; /* null: all loans; a loan id: its dashboard; 'add': new loan form */
const blank=()=>({o:ME,mode:'old',P:0,E:0,r:'',n:0,by:'rate',NP:0,NR:'',NY:0,x:0,name:'',from:'',date:addM(NOWYM+'-05',1),orig:0,done:0,ac:'',got:TODAYISO});
let L=blank();
const openLoan=id=>{at=id;const l=LOANS.find(x=>x.id===id);L=blank();if(l)Object.assign(L,{P:Math.round(l.left),E:l.E,r:l.r,n:l.emis});go('loan');scrollTo(0,0)};
function loanOut(){
 const v=loanTerms();if(!v)return card('','','<p>Fill in the numbers to see the full schedule, the interest and when it ends.</p>');const{P,E,r}=v;
 const s=r===null?null:sched(P,r,E);
 if(!s)return card('','',`<p><b>These numbers don’t pay off the loan.</b> The EMI must be more than the monthly interest, and the months left must cover the balance.</p>`);
 const s2=L.x>0&&L.x<P?sched(P-L.x,r,E):null,R=s.rows,own=LOANS.find(l=>l.id===at),step=R.length>60?12:6,yr=R.filter((_,i)=>(i+1)%step===0||i===R.length-1),tick=i=>step===12?'Yr '+(i+1):'EMI '+Math.min((i+1)*step,R.length),max=Math.max(...yr.map(x=>x[0]+x[1])),W=560,b=170,bw=(W-10)/yr.length;let g='';
 yr.forEach((x,i)=>{const w=Math.min(20,bw-3),X=8+i*bw+(bw-w)/2,h1=x[1]/max*145,h2=x[0]/max*145;g+=`<rect x="${X}" y="${b-h1}" width="${w}" height="${h1}" fill="var(--c1)"/><rect x="${X}" y="${b-h1-h2-2}" width="${w}" height="${h2}" rx="3" fill="var(--c2)"/>`+(i%Math.ceil(yr.length/8)===0?`<text x="${X+w/2}" y="188" text-anchor="middle">${tick(i)}</text>`:'')+hit(8+i*bw,5,bw,165,`EMI ${Math.min((i+1)*step,R.length)}\nInterest ${inr(x[0])}\nPrincipal ${inr(x[1])}\nStill owed ${inr(x[2])}`)});
 const st=(a,v)=>card('s3','',`<p class="sub">${a}</p><p class="val">${v}</p>`);
 return `<div class="grid">${st('Monthly EMI',inr(E))}${st('Rate'+(L.mode==='old'&&L.by==='months'?' (worked out)':''),r.toFixed(2)+'%')}${own?st('Interest paid so far',inr(Math.round(own.intPaid))):st('EMIs left',R.length)}${st(own?'Interest still to pay':'Total interest',inr(Math.round(s.ti)))}
${card('s6','Where each EMI goes',`<div class="legend"><span><i style="background:var(--c2)"></i>Interest</span><span><i style="background:var(--c1)"></i>Principal</span></div><svg class="plot" viewBox="0 0 ${W} 194" role="img" aria-label="Interest and principal over time">${g}</svg>`)}
${card('s6','What you still owe',line([P,...yr.map(x=>x[2])],['Now',...yr.map((_,i)=>tick(i))],{min:0,max:P,h:206,label:'Balance left over time'}))}
${card('s5','Pay extra now',`<label class="field">One-time extra payment (₹)<input data-l="x" type="text" inputmode="decimal" data-money value="${grp(L.x)}"></label><p style="margin-top:12px">${s2?`Saves <b>${inr(Math.round(s.ti-s2.ti))}</b> in interest and finishes <b>${R.length-s2.rows.length} months</b> sooner.`:'Enter an amount to see what it saves.'}</p>`)}
${card('s7','EMI table',table([own?'Due':'EMI','Interest','Principal','Still owed'],R.map((x,i)=>[own?due(own,i):'#'+(i+1),inr(x[0],2),inr(x[1],2),inr(x[2],2)])).replace('class="scroll"','class="scroll" style="max-height:420px"'))}</div>`}
