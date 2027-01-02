/* ---------- charts ---------- */
const hit=(x,y,w,h,t)=>`<rect class="hit" tabindex="0" x="${x}" y="${y}" width="${w}" height="${h}" data-t="${esc(t)}" aria-label="${esc(t)}"/>`;
const k=n=>n>0&&n<1000?String(Math.round(n)):n>=100000?(n/100000).toFixed(1).replace('.0','')+'L':n?(n/1000).toFixed(0)+'K':'0';
function cashflow(){
 const W=560,b=200,inc=hist('i'),out=hist('o'),ms=lastMonths(6),M=ms.map(m=>MON[m.slice(5)-1]),first=T[0]?.ym||NOWYM,top=Math.max(...inc,...out),st=[500,1e3,2e3,5e3,1e4,2e4,5e4].find(s=>s*3.16>=top)||Math.ceil(top/3e5)*1e5,mx=st*3.2,y=v=>b-v/mx*180,bw=(W-50)/6;let s='';
 [0,st,st*2,st*3].forEach(v=>s+=`<line x1="44" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#E4D9C4"/><text x="38" y="${y(v)+4}" text-anchor="end">${k(v)}</text>`);
 const r=(x,v,c)=>{const h=b-y(v);return `<path d="M${x} ${b}v${-(h-4)}q0-4 4-4h12q4 0 4 4v${h-4}z" fill="${c}"/>`};
 M.forEach((m,i)=>{const cx=50+i*bw+bw/2;s+=r(cx-21,inc[i],'var(--c1)')+r(cx+1,out[i],'var(--c2)')+`<text x="${cx}" y="220" text-anchor="middle">${m}${i===5?'*':''}</text>`});
 const avg=out.map((_,i)=>i<2||ms[i-2]<first?null:(out[i]+out[i-1]+out[i-2])/3);
 s+=`<polyline fill="none" stroke="var(--ink)" stroke-width="2" points="${avg.map((v,i)=>v===null?'':`${50+i*bw+bw/2+11},${y(v)}`).join(' ')}"/>`;
 M.forEach((m,i)=>s+=hit(50+i*bw,10,bw,195,`${m}\nIn ${inr(inc[i])}\nOut ${inr(Math.round(out[i]))}${avg[i]?`\n3-month average ${inr(Math.round(avg[i]))}`:''}`));
 return `<div class="legend"><span><i style="background:var(--c1)"></i>In</span><span><i style="background:var(--c2)"></i>Out</span><span><i style="background:var(--ink);height:3px;vertical-align:4px"></i>3-month average out</span></div><svg class="plot" viewBox="0 0 ${W} 230" role="img" aria-label="Money in and out by month">${s}</svg><p class="sub">* ${monthName(NOWYM)} so far, in rupees</p>`+tbl(['Month','In','Out'],M.map((m,i)=>[m,inr(inc[i]),inr(Math.round(out[i]))]))}
/* Labels for a scale. When the amounts are close together, enough decimals are shown to tell them apart. */
function ticks(l){
 const sign=(v,t)=>(v<0&&!/^0/.test(t)?'−':'')+t,top=Math.max(...l.map(Math.abs)),[by,u]=top>=1e5?[1e5,'L']:top>=1000?[1000,'K']:[1,''];let out=l.map(v=>sign(v,k(Math.abs(v))));
 for(let d=1;d<5&&new Set(out).size<l.length;d++)out=l.map(v=>sign(v,(Math.abs(v)/by).toFixed(d)+u));return out}
function line(vals,labels,o={}){
 const W=560,h=o.h||190,b=h-26,mn=o.min??Math.min(...vals)*.985,mx=o.max??Math.max(...vals)*1.01,step=(W-62)/Math.max(1,vals.length-1),x=i=>46+i*step,y=v=>b-(v-mn)/(mx-mn||1)*(b-14),tk=ticks([0,1,2].map(i=>mn+(mx-mn)*i/2));
 const p=vals.map((v,i)=>`${x(i)},${y(v)}`).join(' ');let s='';
 for(let i=0;i<3;i++){const v=mn+(mx-mn)*i/2;s+=`<line x1="46" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#E4D9C4"/><text x="40" y="${y(v)+4}" text-anchor="end">${tk[i]}</text>`}
 if(o.ideal)s+=`<polyline points="${o.ideal.map((v,i)=>`${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
 s+=`<polygon points="${x(0)},${b} ${p} ${x(vals.length-1)},${b}" fill="var(--c1)" opacity=".1"/><polyline points="${p}" fill="none" stroke="var(--c1)" stroke-width="2" stroke-linejoin="round"/><circle cx="${x(vals.length-1)}" cy="${y(vals.at(-1))}" r="5" fill="var(--c1)" stroke="#fff" stroke-width="2"/>`;
 const every=Math.ceil(labels.length/7);
 labels.forEach((l,i)=>{if(i%every===0)s+=`<text x="${x(i)}" y="${h-6}" text-anchor="middle">${l}</text>`;s+=hit(x(i)-step/2,0,step,b,`${o.pre||''}${l}\n${inr(Math.round(vals[i]))}${o.ideal?'\nEven pace '+inr(Math.round(o.ideal[i])):''}`)});
 return `<svg class="plot" viewBox="0 0 ${W} ${h}" role="img" aria-label="${o.label||'Trend'}">${s}</svg>`+tbl(['When','Amount'],labels.map((l,i)=>[(o.pre||'')+l,inr(Math.round(vals[i]))]))}
function heat(){
 const n=monthDays(),end=lastDay(),m=MON[YM.slice(5)-1],d=Array(n+1).fill(0),w=weekdayOf(YM+'-01');spendRows().forEach(x=>{if(!FIXED.includes(x.c))d[x.d]+=x.base});
 const col=['#F4E6CB','#F9C9A3','#F5A96F','#EE7B30','#B85412'],lv=v=>v<=0?0:v<700?1:v<1700?2:v<5000?3:4;
 return `<div class="heat">${Array.from({length:7},(_,i)=>`<span class="sub" style="text-align:center">${WEEK[(w+i)%7].slice(0,2)}</span>`).join('')}${d.slice(1).map((v,i)=>i+1>end?`<button disabled style="background:none;border:1px solid #E6D5B5;color:var(--ink2)">${i+1}</button>`:`<button style="background:${col[lv(v)]};color:${lv(v)===4?'#fff':'var(--ink)'}" data-t="${i+1} ${m}\n${inr(Math.round(v))}">${i+1}</button>`).join('')}</div><p class="sub" style="margin-top:8px">Darker means more spent. Rent and loan interest are left out.</p>`+tbl(['Day','Spent'],d.map((v,i)=>[i+' '+m,inr(Math.round(v))]).slice(1,end+1))}
function treemap(){
 const g=topGroups().filter(x=>x[1]>0);if(!g.length)return '<p>Nothing spent yet.</p>';const t=sum(g,x=>x[1]),main=g.slice(0,5),rest=g.slice(5);if(rest.length)main.push(['Other',sum(rest,x=>x[1])]);
 const cols=[main.slice(0,1),main.slice(1,3),main.slice(3)];
 return `<div class="map">${cols.map((c,ci)=>`<div style="flex:${sum(c,x=>x[1])} 1 60px">${c.map(x=>`<button class="${ci?'':'top'}" style="flex:${x[1]} 1 0" data-group="${esc(x[0])}" data-t="${esc(x[0])}\n${inr(Math.round(x[1]))}, ${pct(x[1]/t)}"><b>${esc(x[0])}</b><br>${pct(x[1]/t)}</button>`).join('')}</div>`).join('')}</div>`+tbl(['Group','Spent','Share'],g.map(x=>[x[0],inr(Math.round(x[1])),pct(x[1]/t)]))}
function bridge(){
 const s0=since();if(!s0)return '<p>This starts next month, when there is something to compare with.</p>';
 const steps=[[monthName(s0.ym),s0.from,0],['Money added',s0.add,1],['Values',s0.rest,1],['Currency',s0.fx,1],['Now',NET,0]],W=560,runs=[s0.from,s0.from+s0.add,s0.from+s0.add+s0.rest,NET],gap=Math.max(1,Math.max(...runs)-Math.min(...runs)),mn=Math.min(...runs)-gap*.35,mx=Math.max(...runs)+gap*.15,y=v=>190-(v-mn)/(mx-mn)*165;let run=0,s='';
 steps.forEach(([l,v,d],i)=>{const x=14+i*110,a=d?run:mn,b=d?run+v:v;run=d?run+v:v;s+=`<rect x="${x+38}" y="${y(Math.max(a,b))}" width="24" height="${Math.max(3,Math.abs(y(a)-y(b)))}" rx="4" fill="${d?'var(--c2)':'var(--c1)'}"/><text x="${x+50}" y="${y(Math.max(a,b))-7}" text-anchor="middle" style="fill:var(--ink);font-weight:650">${d&&v>=0?'+':''}${inr(Math.round(v))}</text><text x="${x+50}" y="212" text-anchor="middle">${l}</text>`+hit(x+5,10,90,185,`${l}\n${inr(Math.round(v))}`)});
 return `<svg class="plot" viewBox="0 0 ${W} 222" role="img" aria-label="Why net worth changed">${s}</svg><p class="sub">The scale starts near ${monthName(s0.ym)}’s total so the changes are visible. Values covers prices, interest, and anything you started tracking.</p>`+tbl(['Step','Amount'],steps.map(x=>[x[0],inr(Math.round(x[1]))]))}
function spark(){
 const ms=lastMonths(6).filter(m=>m===NOWYM||SNAP[m]);if(ms.length<2)return '';
 const v=ms.map(m=>m===NOWYM?NET:netAt(m)),gap=Math.max(1,Math.max(...v)-Math.min(...v)),mn=Math.min(...v)-gap*.08,x=i=>22+i*510/(ms.length-1),y=n=>52-(n-mn)/(gap*1.08)*42,p=v.map((n,i)=>`${x(i)},${y(n)}`).join(' '),l=ms.map(m=>MON[m.slice(5)-1]);
 return `<svg class="spark" viewBox="0 0 560 74" style="width:100%;margin-top:12px;display:block" role="img" aria-label="Net worth trend, ${monthName(ms[0])} to ${monthName(NOWYM)}"><polyline points="${p}" fill="none" stroke="#F2B33D" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${x(v.length-1)}" cy="${y(NET)}" r="5" fill="#F2B33D" stroke="#43251A" stroke-width="2"/>${v.map((n,i)=>`<text x="${x(i)}" y="70" text-anchor="middle" fill="#EAD6B8">${l[i]}</text>`+hit(x(i)-50,0,100,58,`${l[i]}\n${(n<0?'−':'')+show(Math.abs(n))}`)).join('')}</svg>`}
function burn(){
 const B=topBud()?.lim,v=[];let c=0;for(let d=1;d<=lastDay();d++){c+=sum(spendRows().filter(x=>x.d===d&&!x.big),x=>x.base);v.push(c)}
 return `<div class="legend"><span><i style="background:var(--c1)"></i>Spent so far</span>${B?`<span><i style="background:none;border-top:2px dashed var(--ink2);height:0;vertical-align:4px;border-radius:0"></i>Even pace for ${inr(B)}</span>`:''}</div>`+line(v,v.map((_,i)=>i+1),{min:0,max:Math.max(B||1,...v),ideal:B&&v.map((_,i)=>B/monthDays()*(i+1)),pre:MON[YM.slice(5)-1]+' ',label:'Budget used so far'})}
