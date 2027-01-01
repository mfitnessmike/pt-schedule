{
const COLORS=['#4fd3e3','#62d394','#f6cf4f','#f6793c','#e3c6ea','#e46a6a','#ef9b9b','#8fb4ff','#c4e86b','#ffb86b'];
const HOURS=[];for(let h=6;h<=23;h++)HOURS.push(h);
const WD=['일','월','화','수','목','금','토'];
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const fromKey=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(k,n)=>{const d=fromKey(k);d.setDate(d.getDate()+n);return key(d)};
const okColor=c=>COLORS.includes(c)?c:COLORS[0];
const monday=k=>{const d=fromKey(k);return addDays(k,-((d.getDay()+6)%7))};
const won=n=>Math.round(Number(n)||0).toLocaleString('ko-KR')+'원';
const toMan=v=>v==null||v===''?'':v,fromMan=v=>Math.round(num(v)),manwon=won;
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0};
const rid=()=>Math.random().toString(36).slice(2,10);
const ymLabel=ym=>{const [y,m]=ym.split('-');return `${y}년 ${Number(m)}월`};
const shiftYm=(ym,n)=>{const [y,m]=ym.split('-').map(Number);const d=new Date(y,m-1+n,1);return d.getFullYear()+'-'+pad(d.getMonth()+1)};
const lastDay=ym=>{const [y,m]=ym.split('-').map(Number);return key(new Date(y,m,0))};

let db=null,live=false,canWrite=true,isAdmin=false,isDesk=false,uid=null;
let cfg={name:'',trainers:[]};
let docs={},reps={},members={},pendingMembers={},policy={base:50,tiers:[]},pays={};
let sel=key(new Date()),payYm=sel.slice(0,7);
let memYm=payYm;   /* 회원 목록·펼침 패널에 보여 줄 달 — 정산에서 고른 달을 따라가고, 펼침 패널의 ◀▶로도 바꿔요 */
const ymEmptyMsg=ym=>ym===key(new Date()).slice(0,7)?'이번 달 수업이 없어요.':`${Number(ym.slice(5))}월 수업이 없어요.`;
const memMonthNav=()=>`<span class="mymn"><button type="button" class="b sm" data-mym="-1" aria-label="이전 달">◀</button><span class="mymlb">${ymLabel(memYm)}</span><button type="button" class="b sm" data-mym="1" aria-label="다음 달">▶</button>${memYm!==curYm()?`<button type="button" class="b sm" data-mym="0">이번 달</button>`:''}</span>`;
let me='';try{me=localStorage.getItem('pt-me')||''}catch(_){}
let view='board',mode='week',editing=null,editMember=null,peditId=null;
let calc=null,mfTouched=false,openMem=null,notes={},noteKey=null;
const djb=t=>{let h=5381;for(const c of String(t))h=((h<<5)+h+c.codePointAt(0))>>>0;return h.toString(36)};
const noteId=(tid,name)=>tid+'_'+djb(name);
const noteOf=(tid,name)=>{const n=notes[noteId(tid,name)];return n&&n.name===name?n.text:''};
const queues={};

const docId=(d,t)=>d+'_'+t;
const isPending=m=>!!(m&&m.pending);   /* 원장 승인 대기 중인 수강권(트레이너 등록 요청) — 확정 전까지 members 에서 빠져 있어 집계에 안 들어가요 */
const hasEditReq=m=>!!(m&&!isPending(m)&&m.editReq&&m.editReq.data);   /* 확정 회원권에 달린 '수정 승인 요청' — 승인 전까지 원래 확정 값 그대로 집계 */
const CN_TID='center';   /* 담당 트레이너가 없는 '센터' 담당 회원권의 담당 값 (트레이너 목록에 없는 tid 도 모두 센터로 봐요) */
const isCenterTid=tid=>{const t=cfg.trainers.find(x=>x.id===tid);return !t||String(t.name||'').trim()==='센터'};
const whoKey=tid=>isCenterTid(tid)?CN_TID:tid;
const tName=tid=>{const t=cfg.trainers.find(t=>t.id===tid);return t?t.name:'센터'};
function repAt(date,tid,hr){const wd=fromKey(date).getDay();return (reps[tid]||[]).find(r=>r.wd===wd&&r.hr===hr&&date>=r.from&&(!r.until||date<=r.until))}
function cell(date,tid,hr){
  const d=docs[docId(date,tid)]||{},s=d.s||{},off=d.off||{},mn=d.mn||{},tt=d.t||{},r=repAt(date,tid,hr);
  const ty=v=>v==='svc'||v==='own'||v==='ot'||v==='trial'?v:'';
  if(d.dayoff||(d.x&&d.x[hr]))return {name:'',kind:'blocked',rep:r,min:0,type:'',day:!!d.dayoff};
  const ns=(d.ns||{})[hr]==='c'?'c':'',ex2=ns&&(d.s2||{})[hr]?{name:String(d.s2[hr]),min:Math.max(0,Math.min(59,num((d.mn2||{})[hr])))}:null;
  if(s[hr])return {name:String(s[hr]),kind:'one',rep:r,min:Math.max(0,Math.min(59,num(mn[hr]))),type:ty(tt[hr]),ns,extra:ex2};
  if(r&&!off[hr])return {name:String(r.name),kind:'rep',rep:r,min:Math.max(0,Math.min(59,num(r.mn))),type:ty(r.t),ns,extra:ex2};
  return {name:'',kind:r?'off':'',rep:r,min:0,type:''};
}
function count(tid,from,to){let n=0;for(let k=from;k<=to;k=addDays(k,1))HOURS.forEach(h=>{const c=cell(k,tid,h);if(c.name&&!c.type){n++;if(c.extra)n++}});return n}
function setNote(t){$('note').textContent=t}

// ---------- the engine: every session, matched to a member's package in order ----------
const vatOn=()=>policy.vat!==false,netOf=v=>vatOn()?(Number(v)||0)/1.1:(Number(v)||0),unitOf=m=>m&&m.count?netOf(m.total)/m.count:0;
const capOf=m=>m.refund?Math.max(0,num(m.refund.keep)):m.xfer?Math.max(0,m.count-num(m.xfer.n)):m.count;
function compute(){
  if(calc)return calc;
  const today=key(new Date()),nowH=new Date().getHours();
  let start=today;
  Object.values(docs).forEach(d=>{if(d.date<start)start=d.date});
  Object.values(reps).forEach(l=>l.forEach(r=>{if(r.from<start)start=r.from}));
  Object.values(members).forEach(m=>{if(m.start<start)start=m.start});
  const end=addDays(today,120);
  const groups={};
  Object.values(members).sort((a,b)=>a.start.localeCompare(b.start)||(a.created||0)-(b.created||0)).forEach(m=>{(groups[m.tid+'|'+m.name]=groups[m.tid+'|'+m.name]||[]).push(m)});
  // 페이롤 기준값을 같은 회원(같은 트레이너·이름)의 회원권 전체에 맞춰요. 그 뒤 수업은 결제가 빠른 회원권부터 차감해요.
  const effB={};Object.values(groups).forEach(g0=>{
    // "11월 말 잔여"를 직접 넣은 회원권은 그 숫자가 기준이에요 (가장 확실)
    g0.filter(m=>m.open!=null&&m.start<=(m.openAt||OPEN_AT)).forEach(m=>effB[m.id]={at:m.openAt||OPEN_AT,used:capOf(m)-Math.min(capOf(m),Math.max(0,num(m.open)))});
    const g=g0.filter(m=>!effB[m.id]);const bs=g.filter(m=>m.base);if(!bs.length)return;const at=bs.reduce((a,m)=>m.base.at>a?m.base.at:a,'');
    let rem=bs.reduce((a,m)=>a+Math.max(0,capOf(m)-num(m.base.used)),0);const B=g.filter(m=>m.start<=at),cu=null;
    if(cu){   // 원장·트레이너가 "진행 중"으로 지정한 회원권: 남은 횟수는 여기에, 그 전 회원권은 끝난 것, 그 뒤 회원권은 아직 시작 안 한 것
      const ci=B.indexOf(cu);[cu,...B.slice(0,ci).reverse()].forEach(m=>{const c=capOf(m),r=Math.min(c,rem);rem-=r;effB[m.id]={at,used:c-r}});B.slice(ci+1).forEach(m=>effB[m.id]={at,used:0})}
    else{   // 지정이 없으면: 페이롤이 붙은 회원권은 그 숫자 그대로, 그보다 먼저 결제한 회원권은 끝난 것, 나중에 결제한 회원권은 아직 시작 안 한 것
      if(bs.length===1){   // 페이롤 계약이 하나면: 같은 횟수의 가장 먼저 결제한 회원권이 그 계약이에요 (나중에 기존 회원권을 추가해도 맞게)
        const bm=bs[0],ti=Math.max(0,B.indexOf(B.find(m=>capOf(m)===capOf(bm))||bm));B.forEach((m,i)=>{effB[m.id]={at,used:i<ti?capOf(m):i===ti?Math.min(capOf(m),num(bm.base.used)):0}})}
      else{const f=B.findIndex(m=>m.base);B.forEach((m,i)=>{effB[m.id]={at,used:m.base?Math.min(capOf(m),num(m.base.used)):i<f?capOf(m):0}})}}});
  const stat={};Object.values(members).forEach(m=>stat[m.id]={used:m.open!=null&&effB[m.id]?effB[m.id].used:Math.min(capOf(m),Math.max(0,num(m.prior)+(effB[m.id]?effB[m.id].used:0))),booked:0,svc:0});const init={};Object.values(members).forEach(m=>init[m.id]=stat[m.id].used);const pre={};const svcKey={};
  const sessions={},unreg={},byKey={};
  cfg.trainers.forEach(t=>{
    const list=sessions[t.id]=[];
    for(let k=start;k<=end;k=addDays(k,1))HOURS.forEach(hr=>{
      const c=cell(k,t.id,hr);if(!c.name)return;
      if(c.type==='svc'){const name=c.name.trim(),g=(groups[t.id+'|'+name]||[]).filter(m=>m.svc>0),pk=g.find(m=>m.start<=k&&stat[m.id].svc<m.svc)||g.filter(m=>m.start<=k).pop();
        if(pk){stat[pk.id].svc++;svcKey[t.id+'|'+k+'|'+hr]={pkg:pk,ord:stat[pk.id].svc,tot:pk.svc,done:k<today||(k===today&&hr<=nowH)}}return}
      if(c.type)return;
      const add=(nm,min,ns,suf)=>{const name=nm.trim(),done=k<today||(k===today&&hr<=nowH)||ns==='c';
      const g=groups[t.id+'|'+name]||[];
      const bc=g.filter(m=>effB[m.id]&&k<=effB[m.id].at&&m.start<=k),cu=null,bk=bc.length?bc[bc.length-1]:null;   // 기준일 이전 수업은 페이롤 누적에 이미 들어 있어요
      const fr=m=>m.start<=k&&stat[m.id].used+stat[m.id].booked<capOf(m),ym=k.slice(0,7),rk=m=>(m.firstYm===ym?0:2)+(m.kind==='fixed'?0:1),pk=bk||g.filter(fr).sort((a,b)=>rk(a)-rk(b))[0]||(g.find(m=>m.start>k&&!m.refund&&!m.xfer&&stat[m.id].used+stat[m.id].booked<capOf(m)));   /* 남은 회원권이 없으면 나중에 등록한 회원권으로 (수업 먼저 하고 결제·등록이 늦은 경우) */   /* 원장님이 그달 '먼저 이용'으로 고른 회원권 → 패키지 → 결제가 빠른 회원권 순 */   // 진행 중 지정 회원권 먼저, 그다음 결제가 빠른 회원권부터
      let left=null;
      if(bk){left=capOf(bk)-stat[bk.id].used}
      else if(pk){left=capOf(pk)-(stat[pk.id].used+stat[pk.id].booked);done?stat[pk.id].used++:stat[pk.id].booked++;if(done&&k<=editAt())pre[pk.id]=(pre[pk.id]||0)+1}
      else if(done){const u=unreg[t.id+'|'+name]=unreg[t.id+'|'+name]||{tid:t.id,name,n:0,reason:g.length?'회원권 횟수 초과':'회원권 미등록'};u.n++}
      const se={date:k,hr,min,name,done,ns,pkg:pk||null,left,ord:pk&&!bk?capOf(pk)-left+1:0,tot:pk&&!bk?capOf(pk):0,pre:!!bk};/* 기준일(전달 말) 이전 수업은 입력한 잔여에 이미 들어 있어서 회차를 따로 안 붙여요 */list.push(se);byKey[t.id+'|'+k+'|'+hr+suf]=se};
      add(c.name,c.min,c.ns,'');if(c.extra)add(c.extra.name,c.extra.min,'','|2');
    });
  });
  return calc={stat,sessions,unreg:Object.values(unreg),groups,byKey,svcKey,effB,init,pre};
}
function nsHtml(tid,date,hr,c){if(!c||!c.ns)return '';const se2=compute().byKey[tid+'|'+date+'|'+hr+'|2'];
  return (c.extra?`<span class="ns2"><span class="nsdiv">/</span> ${c.extra.min?`<span class="mm">:${pad(c.extra.min)}</span>`:''}${esc(c.extra.name)}${se2&&se2.pkg?cnSup(se2.pkg):''}${ordTag(tid,date,hr,'|2')}</span>`:'')}
function contractNo(m){if(!m)return 0;const c=compute();if(!c.cno){c.cno={};const ym=key(new Date()).slice(0,7);
    Object.values(c.groups).forEach(g=>{const live=g.filter(x=>remainOf(x).remain>0||(c.sessions[x.tid]||[]).some(s=>s.pkg&&s.pkg.id===x.id&&s.date.slice(0,7)===ym));if(live.length>1)live.forEach((x,i)=>c.cno[x.id]=i+1)})}
  return c.cno[m.id]||0}
const cnSup=m=>{const n=contractNo(m);return n?`<sup class="cn" title="${n}번째 수강권">${n}</sup>`:''};
function svcTag(tid,date,hr){const v=compute().svcKey[tid+'|'+date+'|'+hr];return v?`<span class="ttag${v.ord>v.tot?' over':''}" title="서비스 수업 ${v.ord}회째 / 받은 서비스 ${v.tot}회${v.ord>v.tot?` · ${v.ord-v.tot}회 초과`:''} · 금액 0원">서비스 ${v.ord}/${v.tot}</span>`:'<span class="ttag">서비스</span>'}
function ordTag(tid,date,hr,suf){const s=compute().byKey[tid+'|'+date+'|'+hr+(suf||'')];if(!s||!s.pkg||!s.tot)return '';return `<span class="lf" title="${s.ord}회차 / 총 ${s.tot}회 · 이 수업 뒤 남은 ${s.tot-s.ord}회">${s.ord}/${s.tot}</span>`}
function nearInfo(tid,date,hr){const s=compute().byKey[tid+'|'+date+'|'+hr];if(!s||!s.pkg||s.left==null||s.left>3)return null;
  return s.left===1?{cls:'last',tip:'마지막 수업 · 재등록 상담'}:{cls:'near',tip:`잔여 ${s.left}회째 · 재등록 임박`,left:s.left}}
function curOf(m){return null;const c=compute(),g=c.groups[m.tid+'|'+m.name]||[];if(g.length<2)return null;const set=g.find(x=>x.cur);if(set)return {id:set.id,set:true};
  const t=key(new Date()),a=g.find(x=>x.start<=t&&capOf(x)-c.stat[x.id].used>0);return a?{id:a.id,set:false}:null}
function remainOf(m){const s=compute().stat[m.id]||{used:0,booked:0};return {...s,remain:capOf(m)-s.used}}
function latestFor(tid,name){const g=compute().groups[tid+'|'+name]||[];return g[g.length-1]}

function bonusFor(sales){if(sales==null||sales==='')return 0;const tiers=[...(policy.tiers||[])].filter(t=>t&&num(t.min)>=0&&num(t.rate)>0).sort((a,b)=>num(b.min)-num(a.min));const t=tiers.find(t=>num(sales)>=num(t.min));return t?Math.max(0,num(t.bonus)):0}
function rateFor(sales){
  const tiers=[...(policy.tiers||[])].filter(t=>t&&num(t.min)>=0&&num(t.rate)>0).sort((a,b)=>num(b.min)-num(a.min));
  if(sales!=null&&sales!==''){const t=tiers.find(t=>num(sales)>=num(t.min));if(t)return num(t.rate)}
  return num(policy.base)||null;   // 기본 비율은 정하지 않으면 없음 (50% 자동 적용 안 함)
}
function payFor(tid,ym){
  const c=compute(),from=ym+'-01',to=lastDay(ym);
  const list=(c.sessions[tid]||[]).filter(s=>s.done&&s.date>=from&&s.date<=to);
  const by={};let classRev=0,unpaid=0,rateRev=0,fixedPay=0,fixedN=0;const pkr=pkgRateOf(tid,ym);
  list.forEach(s=>{const unit=s.pkg?unitOf(s.pkg):0;classRev+=unit;if(!s.pkg)unpaid++;
    const fx=s.pkg&&s.pkg.kind==='fixed';if(fx){fixedPay+=pkr;fixedN++}else rateRev+=unit;
    const g=s.pkg?(c.groups[s.pkg.tid+'|'+s.pkg.name]||[]):[],gi=g.length>1?g.indexOf(s.pkg)+1:0,k=s.pkg?s.pkg.id:'u|'+s.name;   // 같은 사람이라도 회원권(계약)마다 따로
    (by[k]=by[k]||{name:s.name+(gi?gi:'')+(s.pkg?(fx?' (패키지)':''):((c.groups[tid+'|'+s.name]||[]).length?' (횟수 초과 · 재등록 필요)':' (미등록)')),n:0,unit,amt:0,fee:fx?pkr:0,fx,mem:s.pkg||null,ord:gi,pn:s.name,start:s.pkg?s.pkg.start:''});by[k].n++;by[k].amt+=unit});
  const newSales=autoSales(tid,ym),sm0=salesFor(tid,ym),salesManual=sm0==null||!(num(sm0)>0)?null:num(sm0),sales=salesManual!=null?num(salesManual):newSales;
  const plan=(c.sessions[tid]||[]).filter(s=>!s.done&&s.date>=from&&s.date<=to);let planRate=0,planFixed=0;
  plan.forEach(s=>{if(!s.pkg)return;if(s.pkg.kind==='fixed')planFixed+=pkr;else planRate+=unitOf(s.pkg)});
  const base=rateFor(sales),rr=rateOf(tid,base);const noRate=rr.rate==null,rate=noRate?0:rr.rate;
  const ov=pkgOverride(tid,ym),fixedEst=fixedPay;
  return {n:list.length,classRev,rateRev,fixedPay,fixedEst,pkgSet:ov!=null,pkgRate:pkr,fixedN,by:(()=>{const v=Object.values(by),tot={};v.forEach(x=>tot[x.pn]=(tot[x.pn]||0)+x.amt);return v.sort((a,b)=>tot[b.pn]-tot[a.pn]||a.pn.localeCompare(b.pn)||a.ord-b.ord)})(),unpaid,newSales,sales,salesManual,planN:plan.length,planRate,planFixed,rate,rateSrc:rr.src,baseRate:base,noRate,sup:supFor(tid,ym),bonus:bonusOf(tid,ym,sales),pay:rateRev*rate/100+fixedPay+supFor(tid,ym)+bonusOf(tid,ym,sales)};
}
const bonusOf=(tid,ym,sales)=>{const o=window.rollBonus?rollBonus(tid,ym):null;return o!=null?o:bonusFor(sales)};
function linkOf(tid){return Object.entries(pays).find(([id,v])=>v.tid===tid&&!id.startsWith('t-')&&id!=='_rates'&&id!=='_roll')}
let adminRates={},adminPkg={};
const pkgPrice=()=>{const v=policy.pkgPrice;return v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>0?Number(v):22000};
const pkgBase=()=>{const v=policy.pkgRate;return v!=null&&v!==''&&Number.isFinite(Number(v))?Math.max(0,Number(v)):20000};
const pkgRateOf=(tid,ym)=>{const o=pkgOverride(tid,ym);return o!=null?o:pkgBase()};
function pkgOverride(tid,ym){const v=(adminPkg[ym]||{})[tid];return v==null||v===''?null:Math.max(0,num(v))}
function saveAdminPkg(tid,val){const r=JSON.parse(JSON.stringify(adminPkg));r[payYm]=r[payYm]||{};if(val==='')delete r[payYm][tid];else r[payYm][tid]=Math.max(0,Math.round(num(val)));adminPkg=r;writeDoc('pay/_rates',{rates:adminRates,pkgRate:r});changed()}
const okRate=v=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100;
function rateOf(tid,base){
  if(isAdmin){if(okRate(adminRates[tid]))return {rate:Number(adminRates[tid]),src:'center'};return base==null?{rate:null,src:'none'}:{rate:base,src:'base'}}
  const mine=pays[uid];if(mine&&mine.tid===tid){if(okRate(mine.myRate))return {rate:Number(mine.myRate),src:'mine'};if(okRate(mine.officialRate))return {rate:Number(mine.officialRate),src:'center'}}
  return base==null?{rate:null,src:'none'}:{rate:base,src:'base'}}
const srcLabel={center:'센터 지정',mine:'내가 설정',base:'매출 구간 기준',none:'미설정'};
function saveAdminRate(tid,val){const v=val===''?null:Math.min(100,Math.max(0,num(val)));const r={...adminRates};if(v==null)delete r[tid];else r[tid]=v;adminRates=r;writeDoc('pay/_rates',{rates:r,pkgRate:adminPkg});
  const l=linkOf(tid);if(l){const d={...l[1]};if(v==null)delete d.officialRate;else d.officialRate=v;pays[l[0]]=d;writeDoc('pay/'+l[0],d)}changed()}
const tcOv={};   // 계산하기로 넣은 값 (원장님 미리보기는 저장하지 않고 화면에서만 계산)
function applyOv(p,ov){const rate=ov.rate,sup=ov.sup,sales=ov.sales!=null?ov.sales:p.sales,bonus=bonusFor(sales);return {...p,rate,noRate:false,rateSrc:'mine',sup,sales,salesManual:ov.sales,bonus,pay:p.rateRev*rate/100+p.fixedPay+sup+bonus}}
function saveMyRate(val,tid){if(!uid)return;const v=val===''?null:Math.min(100,Math.max(0,num(val)));const d={...(pays[uid]||{}),...(tid?{tid}:{})};if(!d.tid)return;if(v==null)delete d.myRate;else d.myRate=v;pays[uid]=d;writeDoc('pay/'+uid,d);changed()}
function salesLines(tid,ym){const out=[];
  Object.values(members).forEach(m=>{if(m.tid!==tid||m.legacy)return;const pym=m.start.slice(0,7),base=m.salesAmt!=null?num(m.salesAmt):m.total;
    if(!m.noSales){const rf=m.refund,rym=rf&&rf.date.slice(0,7);
      if(pym===ym){out.push({date:m.start,name:m.name,label:(m.from?`인계받음 (${tName(m.from.tid)}) · `:'')+m.count+'회 결제'+(m.kind==='fixed'?' · 패키지':'')+(m.salesAmt!=null?' · 원장 수정':'')+(vatOn()?` (결제 ${won(base)})`:''),amt:netOf(base),m,pay:1});if(rf&&rym===ym)out.push({date:rf.date,name:m.name,label:'같은 달 환불'+(vatOn()?` (${won(rf.amt)})`:''),amt:-netOf(rf.amt),m,neg:1})}
      else if(rf&&rym===ym&&rf.pen>0){out.push({date:rf.date,name:m.name,label:'위약금',amt:netOf(rf.pen),m});out.push({date:rf.date,name:m.name,label:'지난달 결제분 환불 차감',amt:-netOf(rf.amt),m,neg:1})}
      const mo=movedOut(m,ym);if(mo>0)out.push({date:m.xfer.at,name:m.name,label:`${tName(m.xfer.to)}님에게 인계 · 매출 이전`+(vatOn()?` (${won(mo)})`:''),amt:-netOf(mo),m,neg:1})}});
  Object.values(adjs).filter(a=>a.tid===tid&&a.ym===ym&&a.amt).forEach(a=>out.push({date:ym+'-'+'99',name:'원장님 추가 매출',label:a.memo||'',amt:a.amt,adj:1}));
  return out.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0)}
function centerSales(ym){const r={pt:0,pkOn:0,pkOff:0,etc:0,ref:0,adj:0,pkOffList:[],pk:{n:0,cnt:0,amt:0,on:0,off:0,by:{}}};
  Object.values(members).forEach(m=>{if(m.legacy)return;const pym=m.start.slice(0,7),base=m.salesAmt!=null?num(m.salesAmt):m.total,rf=m.refund,rym=rf&&rf.date.slice(0,7),fx=m.kind==='fixed';
    if(fx&&!m.from&&pym===ym){const rr=m.xfer?receiverOf(m):null,onR=!!(rr&&!rr.noSales),on=(m.pkgSales&&!m.noSales)||onR,who=rr?rr.tid:m.tid;r.pk.n++;r.pk.cnt+=m.count;r.pk.amt+=base;on?r.pk.on++:r.pk.off++;const wk=whoKey(who);r.pk.by[wk]=(r.pk.by[wk]||0)+1}
    if(m.noSales){if(m.from)return;   // 매출 없이 인계받은 건 원래 회원권에서 이미 셌어요
      if(pym===ym){const v=netOf(base);if(fx){r.pkOff+=v;if(!m.xfer||isCenterTid(m.tid))r.pkOffList.push(m)}else r.etc+=v;if(rf&&rym===ym)r.ref-=netOf(rf.amt)}
      else if(rf&&rym===ym&&rf.pen>0)r.ref+=netOf(rf.pen)-netOf(rf.amt);
      const mc=movedOutCenter(m,ym);if(mc>0){if(fx)r.pkOff-=netOf(mc);else r.etc-=netOf(mc)}return}
    // 트레이너 매출과 똑같이: 결제 +, 환불 −, 매출 인계 (보낸 쪽 −, 받은 쪽 +)
    const cat=fx?'pkOn':'pt';
    if(pym===ym){r[cat]+=netOf(base);if(rf&&rym===ym)r.ref-=netOf(rf.amt)}
    else if(rf&&rym===ym&&rf.pen>0)r.ref+=netOf(rf.pen)-netOf(rf.amt);
    const mo=movedOut(m,ym);if(mo>0)r[cat]-=netOf(mo)});
  Object.values(adjs).filter(a=>a.ym===ym).forEach(a=>r.adj+=num(a.amt));
  r.pkOffList.sort((a,b)=>a.start.localeCompare(b.start));r.total=r.pt+r.pkOn+r.pkOff+r.etc+r.ref+r.adj;return r}
function payLedger(ym){const out=[],g=v=>Math.round(vatOn()?v:v);
  Object.values(members).forEach(m=>{if(m.legacy||(m.from&&m.noSales))return;const base=m.salesAmt!=null?num(m.salesAmt):m.total,rf=m.refund,mo=movedOutCenter(m,ym);if(mo>0)out.push({d:m.xfer.at,name:m.name,cnt:m.count,amt:-Math.round(mo),t:m.tid,note:`${tName(m.xfer.to)}님에게 매출 인계`});
    if(m.start.slice(0,7)===ym)out.push({d:m.start,name:m.name,cnt:m.count,amt:Math.round(base),t:m.tid,note:[m.from?'인계받음':'',m.xfer?`→ ${tName(m.xfer.to)} 인계${num(m.xfer.sales)>0?'(매출 포함)':'(매출 없이)'}`:'',m.kind==='fixed'?(m.pkgSales?'패키지(적용)':'패키지(미적용)'):'',m.noSales&&m.kind!=='fixed'?'매출 제외':'',m.salesAmt!=null?'인정액 수정':''].filter(Boolean).join(' ')});
    if(rf&&rf.date.slice(0,7)===ym&&(m.start.slice(0,7)===ym||rf.pen>0)){out.push({d:rf.date,name:m.name,cnt:m.count,amt:-Math.round(num(rf.amt)),t:m.tid,note:'환불'});if(rf.pen>0&&m.start.slice(0,7)!==ym)out.push({d:rf.date,name:m.name,cnt:m.count,amt:Math.round(num(rf.pen)),t:m.tid,note:'위약금'})}});
  Object.values(adjs).filter(a=>a.ym===ym&&a.amt).forEach(a=>out.push({d:ym+'-99',name:'원장 추가 매출',cnt:0,amt:Math.round(vatOn()?a.amt*1.1:a.amt),t:a.tid,note:a.memo||''}));
  return out.sort((a,b)=>a.d.localeCompare(b.d)||a.name.localeCompare(b.name))}
function movedOut(o,ym){if(!o||o.legacy||!o.xfer||o.noSales||o.salesAmt!=null)return 0;if(String(o.xfer.at||'').slice(0,7)!==ym)return 0;
  const r=receiverOf(o);if(r)return r.noSales?0:(r.salesAmt!=null?num(r.salesAmt):r.total);return num(o.xfer.sales)}
function movedOutCenter(o,ym){if(!o||o.legacy||!o.xfer||o.salesAmt!=null)return 0;if(String(o.xfer.at||'').slice(0,7)!==ym)return 0;const r=receiverOf(o);if(r)return r.noSales?0:(r.salesAmt!=null?num(r.salesAmt):r.total);return o.noSales?0:num(o.xfer.sales)}
function receiverOf(o){if(!o||!o.xfer)return null;const c=Object.values(members).filter(r=>r.from&&r.from.tid===o.tid&&r.tid===o.xfer.to&&r.name===o.name);return c.find(r=>r.start===o.xfer.at)||c[0]||null}
function originOf(r){if(!r||!r.from)return null;const c=Object.values(members).filter(o=>o.xfer&&o.tid===r.from.tid&&o.xfer.to===r.tid&&o.name===r.name);return c.find(o=>o.xfer.at===r.start)||c[0]||null}
function unsoldXfers(){return Object.values(members).filter(o=>o.xfer&&!o.noSales&&!o.legacy).map(o=>({o,r:receiverOf(o)})).filter(x=>x.r&&x.r.noSales).sort((a,b)=>String(a.o.xfer.at).localeCompare(String(b.o.xfer.at)))}
function xferAmt(o,r){return Math.round(r.total>0?r.total:(o.count?o.total/o.count*r.count:0))}
function moveSalesRetro(o,r,quiet){if(!o||!r||!canWrite)return 0;const amt=xferAmt(o,r);if(!(amt>0))return 0;
  const d=memData(o);if(d.salesAmt===0)delete d.salesAmt;d.xfer={...d.xfer,sales:amt};
  const e=memData(r);delete e.noSales;if(amt!==r.total)e.salesAmt=amt;else delete e.salesAmt;if(r.kind==='fixed')e.pkgSales=true;
  if(!quiet)beginAction(`${o.name} 매출 ${won(amt)} → ${tName(r.tid)} 인계`,o.tid);putMember(o.id,d);putMember(r.id,e);if(!quiet){changed();toast(`${o.name} 매출 ${won(amt)}을 ${tName(r.tid)}님에게 옮겼어요`,undoLast)}return amt}
function recognize(id){const m=members[id];if(!m||!canWrite)return;const o=m.from?originOf(m):null;if(o){moveSalesRetro(o,m);return}
  const d=memData(m);delete d.noSales;if(m.kind==='fixed')d.pkgSales=true;if(d.salesAmt===0)delete d.salesAmt;beginAction(`${m.name} 매출 인정`,m.tid);putMember(id,d);changed();toast(`${m.name} ${won(m.total)}을 ${tName(m.tid)}님 매출로 인정했어요`,undoLast)}
// ---------- 전산 대조 (원장 전용) ----------
const RECON_ON=false; // 전산 대조: 보류 중 (true로 바꾸면 다시 보여요)
let reconText='',reconHTML='';
const nmKey=n=>String(n||'').replace(/\(.*?\)|\[.*?\]/g,'').replace(/\s+/g,'').toLowerCase();
const parseMoney=v=>{const t=String(v??'').trim();if(!t)return null;const neg=/-|^\(.*\)$/.test(t),d=t.replace(/[^\d.]/g,'');if(!d)return null;const n=Math.round(Number(d));return Number.isFinite(n)?(neg?-n:n):null};
async function readXlsx(buf){const u8=new Uint8Array(buf),dv=new DataView(buf);let e=-1;for(let i=u8.length-22;i>=0;i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break}if(e<0)throw new Error('xlsx 아님');
  const n=dv.getUint16(e+10,true);let off=dv.getUint32(e+16,true);const files={},td=new TextDecoder();
  for(let k=0;k<n;k++){const method=dv.getUint16(off+10,true),csize=dv.getUint32(off+20,true),nl=dv.getUint16(off+28,true),el=dv.getUint16(off+30,true),cl=dv.getUint16(off+32,true),lo=dv.getUint32(off+42,true);files[td.decode(u8.subarray(off+46,off+46+nl))]={method,csize,lo};off+=46+nl+el+cl}
  const get=async name=>{const f=files[name];if(!f)return null;const st=f.lo+30+dv.getUint16(f.lo+26,true)+dv.getUint16(f.lo+28,true),data=u8.subarray(st,st+f.csize);if(f.method===0)return td.decode(data);
    return td.decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())};
  const P=new DOMParser();let sheet='xl/worksheets/sheet1.xml';
  try{const w=P.parseFromString(await get('xl/workbook.xml'),'application/xml'),s1=w.getElementsByTagName('sheet')[0],rid=s1.getAttribute('r:id'),r=P.parseFromString(await get('xl/_rels/workbook.xml.rels'),'application/xml');
    for(const x of r.getElementsByTagName('Relationship'))if(x.getAttribute('Id')===rid){const t=x.getAttribute('Target').replace(/^\//,'');sheet=t.startsWith('xl/')?t:'xl/'+t}}catch(_){}
  const ss=[],ssx=await get('xl/sharedStrings.xml');if(ssx)for(const si of P.parseFromString(ssx,'application/xml').getElementsByTagName('si'))ss.push([...si.getElementsByTagName('t')].map(t=>t.textContent).join(''));
  const out=[];for(const r of P.parseFromString(await get(sheet),'application/xml').getElementsByTagName('row')){const row=[];for(const c of r.getElementsByTagName('c')){const ref=(c.getAttribute('r')||'').replace(/\d+/g,''),col=ref?ref.split('').reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1:row.length,t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0],is=c.getElementsByTagName('is')[0];let val=v?v.textContent:is?is.textContent:'';if(t==='s')val=ss[+val]||'';row[col]=val}
    out.push(Array.from(row,x=>x??'').join('\t'))}return out.join('\n')}
async function readReconFile(f){const buf=await f.arrayBuffer();if(/\.xlsx$/i.test(f.name))return readXlsx(buf);if(/\.xls$/i.test(f.name))throw new Error('예전 엑셀(.xls)은 읽을 수 없어요. 엑셀에서 "다른 이름으로 저장 → .xlsx"로 바꾸거나, 칸을 복사해 붙여 넣어 주세요.');
  let t=new TextDecoder('utf-8').decode(buf);if(t.includes('\uFFFD'))try{t=new TextDecoder('euc-kr').decode(buf)}catch(_){}return t}
function parseErp(text){const lines=String(text).replace(/\r/g,'').split('\n').filter(l=>l.trim());if(!lines.length)return {rows:[],cols:null};
  const split=l=>(l.includes('\t')?l.split('\t'):l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)).map(c=>c.replace(/^"|"$/g,'').trim());
  const all=lines.map(split);let hi=all.findIndex(r=>r.some(c=>/회원|이름|성명|고객/.test(c))&&r.some(c=>/결제|금액|매출|판매|가격/.test(c)));
  let ni=0,pi=-1,ri=-1;
  if(hi>=0){const h=all[hi];ni=h.findIndex(c=>/회원|이름|성명|고객/.test(c));ri=h.findIndex(c=>/환불|취소/.test(c));pi=h.findIndex((c,i)=>i!==ri&&/결제금액|결제 금액|판매금액|매출|결제|금액|가격/.test(c))}
  const body=all.slice(hi+1),rows=[];
  body.forEach(r=>{const name=(r[ni]||'').trim();if(!name||/^(합계|총계|소계|total)$/i.test(name))return;let pay,ref=0;
    if(pi>=0){pay=parseMoney(r[pi])??0;if(ri>=0){const x=parseMoney(r[ri])??0;ref=x>0?-x:x}}
    else{const nums=r.map((c,i)=>i===ni?null:parseMoney(c)).filter(x=>x!=null);if(!nums.length)return;pay=nums[nums.length-1]}
    rows.push({name,key:nmKey(name),amt:pay+ref,pay,ref})});
  return {rows,cols:hi>=0?{name:all[hi][ni],pay:pi>=0?all[hi][pi]:'(마지막 숫자 칸)',ref:ri>=0?all[hi][ri]:''}:null}}
function runRecon(text){const {rows,cols}=parseErp(text),ym=payYm,mo=Number(ym.slice(5));if(!rows.length)return '<p class="muted">읽을 줄이 없어요. 회원명과 결제금액 칸이 들어 있는지 확인해 주세요.</p>';
  const led=payLedger(ym),site={},erp={};
  led.forEach(x=>{const k=nmKey(x.name);(site[k]=site[k]||{name:x.name,amt:0,lines:[]}).amt+=x.amt;site[k].lines.push(x)});
  rows.forEach(x=>{(erp[x.key]=erp[x.key]||{name:x.name,amt:0,refund:0,n:0}).amt+=x.amt;erp[x.key].refund+=x.ref;erp[x.key].n++});
  const es=rows.reduce((a,x)=>a+x.amt,0),ssum=led.reduce((a,x)=>a+x.amt,0),diff=[];let ok=0;
  new Set([...Object.keys(site),...Object.keys(erp)]).forEach(k=>{const s=site[k],e=erp[k],sa=s?s.amt:0,ea=e?e.amt:0;if(sa===ea){ok++;return}
    const ms=Object.values(members).filter(m=>nmKey(m.name)===k),lines=s?s.lines:[],why=[];
    if(lines.some(l=>l.note.includes('인정액 수정')))why.push('결제 인정액이 수정돼 있어요 (정산 → 트레이너별 상세 → 매출 내역)');
    if(ms.some(m=>m.from&&m.noSales))why.push('매출 없이 인계된 회원권이 있어요 (위 "매출 인계" 버튼)');
    if(ea&&!sa&&!lines.length){const other=ms.filter(m=>m.start.slice(0,7)!==ym&&!m.from);why.push(other.length?`사이트 결제일이 ${other.map(m=>m.start).join(', ')}로 등록돼 있어요`:ms.length?'사이트 회원권은 있지만 이 달 매출로 잡힌 게 없어요':'사이트에 이 회원 회원권이 없어요 (등록 누락)')}
    if(sa>ea&&e&&e.refund<0&&!lines.some(l=>l.amt<0))why.push(`전산 환불 ${won(-e.refund)}이 사이트에 반영 안 됐어요 (회원 줄 → 환불)`);
    if(sa>ea&&!e)why.push('전산에는 없는 결제예요 (테스트 입력·중복 등록·다른 달 결제인지 확인)');
    if(sa>ea&&e&&lines.filter(l=>l.amt>0).length>e.n)why.push('사이트에 같은 회원 결제가 더 많이 등록돼 있어요 (중복 등록?)');
    if(!why.length)why.push('금액이 달라요 · 횟수·금액 입력을 확인해 주세요');
    diff.push({k,name:(e||s).name,ea,sa,d:sa-ea,lines,why})});
  diff.sort((a,b)=>Math.abs(b.d)-Math.abs(a.d));const gap=ssum-es;
  return `<div class="kv" style="margin:8px 0"><div><span>전산 합계 (${rows.length}줄${cols?'':' · 머리줄 없이 읽음'})</span><b>${won(es)}</b></div><div><span>사이트 ${mo}월 결제 합계</span><b>${won(ssum)}</b></div><div><span>차이 (사이트 − 전산)</span><b style="color:${gap?'#d63b2f':'var(--ok)'}">${gap>0?'+':''}${won(gap)}</b></div><div><span>일치한 회원</span><b>${ok}명</b></div></div>
  ${cols?`<p class="muted" style="font-size:12px;margin:0 0 6px">읽은 칸: 회원 "${esc(cols.name)}" · 금액 "${esc(cols.pay)}"${cols.ref?` · 환불 "${esc(cols.ref)}"`:''}</p>`:''}
  ${diff.length?`<div class="scroll"><table class="ledger stack"><thead><tr><th>회원</th><th class="n">전산</th><th class="n">사이트</th><th class="n">차이</th><th>사이트에 잡힌 내역</th><th>확인할 점</th></tr></thead><tbody>${diff.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td class="n">${won(x.ea)}</td><td class="n">${won(x.sa)}</td><td class="n" style="color:#d63b2f;font-weight:700">${x.d>0?'+':''}${won(x.d)}</td><td style="font-size:13px">${x.lines.map(l=>`${esc(tName(l.t))} ${l.cnt?l.cnt+'회 ':''}${won(l.amt)}${l.note?' · '+esc(l.note):''}`).join('<br>')||'<span class="muted">없음</span>'}</td><td style="font-size:13px">${x.why.map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table></div>`:'<p style="font-weight:700;color:var(--ok)">✓ 모든 회원 금액이 전산과 일치해요.</p>'}`}
let pkgTab='';
function pkgItems(ym){const out=[];Object.values(members).forEach(m=>{if(m.kind!=='fixed'||m.from||m.legacy||m.start.slice(0,7)!==ym)return;const rr=m.xfer?receiverOf(m):null,onR=!!(rr&&!rr.noSales);
  out.push({m,rr,on:(m.pkgSales&&!m.noSales)||onR,who:whoKey(rr?rr.tid:m.tid),amt:m.salesAmt!=null?num(m.salesAmt):m.total})});return out.sort((a,b)=>a.m.start.localeCompare(b.m.start)||a.m.name.localeCompare(b.m.name))}
function pkgPanel(){const it=pkgItems(payYm),mo=Number(payYm.slice(5));if(!it.length)return `<div class="card pkp" style="max-width:none;margin:0 0 18px"><b>${mo}월 패키지 배정 현황</b><p class="muted" style="margin:0">이번 달 등록된 패키지가 없어요.</p></div>`;
  const by={};it.forEach(x=>{const b=by[x.who]=by[x.who]||{on:0,off:0,amt:0};x.on?b.on++:b.off++;b.amt+=x.amt});
  const ts=Object.keys(by).sort((a,b)=>(by[b].on+by[b].off)-(by[a].on+by[a].off)||tName(a).localeCompare(tName(b))),max=Math.max(...ts.map(t=>by[t].on+by[t].off)),on=it.filter(x=>x.on).length;
  if(pkgTab&&!by[pkgTab])pkgTab='';const list=pkgTab?it.filter(x=>x.who===pkgTab):it;
  const tab=(id,label,n)=>`<button type="button" role="tab" aria-selected="${pkgTab===id}" class="pkt${pkgTab===id?' on':''}" data-pktab="${esc(id)}">${esc(label)} <b>${n}</b></button>`;
  return `<div class="card pkp" style="max-width:none;margin:0 0 18px">
  <div><b style="font-size:17px">${mo}월 패키지 배정 현황</b> <span class="muted">· 총 ${it.length}건 · 매출 적용 ${on}건 · 미적용 ${it.length-on}건</span></div>
  <div class="pktabs" role="tablist" aria-label="트레이너 선택">${tab('','전체',it.length)}${ts.map(t=>tab(t,tName(t),by[t].on+by[t].off)).join('')}</div>
  ${pkgTab?'':`<div class="pkchart" role="img" aria-label="트레이너별 패키지 배정 건수">${ts.map(t=>{const b=by[t],w=v=>max?v/max*100:0;return `<button type="button" class="pkrow" data-pktab="${esc(t)}" aria-label="${esc(tName(t))} 적용 ${b.on}건 미적용 ${b.off}건"><span class="pkname">${esc(tName(t))}</span><span class="pktrack">${b.on?`<span class="pkseg on" style="width:${w(b.on)}%" data-tip="${esc(tName(t))} · 매출 적용 ${b.on}건"></span>`:''}${b.off?`<span class="pkseg off" style="width:${w(b.off)}%" data-tip="${esc(tName(t))} · 미적용 ${b.off}건"></span>`:''}</span><span class="pkval"><b>${b.on+b.off}건</b> <small>적용 ${b.on} · 미적용 ${b.off}</small></span></button>`}).join('')}</div>
  <div class="legend" style="margin:0"><span><i class="pkdot on"></i>매출 적용</span><span><i class="pkdot off"></i>미적용</span></div>`}
  ${pkgTab?'':`<details class="pkall"${openDet.has('pkall')?' open':''} data-dt="pkall"><summary class="muted" style="font-size:14px">전체 ${it.length}건 목록 보기</summary>`}<div class="scroll"><table class="ledger stack pkl"><thead><tr><th>결제일</th><th>회원</th>${pkgTab?'':'<th>선생님</th>'}<th class="n">횟수</th><th class="n">금액</th><th>매출</th><th>비고</th></tr></thead><tbody>${list.map(x=>`<tr><td>${x.m.start.slice(5).replace('-','/')}</td><td><b>${esc(x.m.name)}</b></td>${pkgTab?'':`<td>${esc(tName(x.who))}</td>`}<td class="n">${x.m.count}회</td><td class="n">${won(x.amt)}</td><td>${x.on?'<span class="tag go">✓ 적용</span>':`<span class="tag warn">미적용</span> ${canWrite?(x.rr?`<button class="b sm" type="button" data-recog="${esc(x.rr.id)}">매출 적용</button>`:`<button class="b sm" type="button" data-pkon="${esc(x.m.id)}">매출 적용</button>`):''}`}</td><td class="muted" style="font-size:13px">${x.rr?`${esc(tName(x.m.tid))} → ${esc(tName(x.rr.tid))} 인계`:''}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="${pkgTab?3:4}">합계 ${list.length}건</td><td class="n">${won(list.reduce((a,x)=>a+x.amt,0))}</td><td colspan="2">적용 ${list.filter(x=>x.on).length} · 미적용 ${list.filter(x=>!x.on).length}</td></tr></tfoot></table></div>${pkgTab?'':'</details>'}</div>`}
function centerCard(ed){const c=centerSales(payYm),mo=Number(payYm.slice(5)),noAmt=c.pkOffList.filter(m=>!m.total).length,g=v=>vatOn()?v*1.1:v;
  const kv=[['PT 수업',c.pt],['패키지 · 매출 적용',c.pkOn],['패키지 · 매출 미적용',c.pkOff],...(c.etc?[['매출 제외 회원권',c.etc]]:[]),...(c.ref?[['환불·위약금',c.ref]]:[]),...(c.adj?[['원장 추가 매출',c.adj]]:[])];
  return `<div class="card" style="max-width:none;margin:0 0 18px"><div><span class="muted">${mo}월 센터 총매출 (모든 트레이너 합계)</span>${vatOn()?`<div style="display:flex;gap:6px 28px;flex-wrap:wrap;align-items:baseline"><div><div class="big">${won(g(c.total))}</div><span class="muted">부가세 포함</span></div><div><div class="big" style="color:var(--mut)">${won(c.total)}</div><span class="muted">부가세 제외</span></div></div>`:`<div class="big">${won(c.total)}</div>`}<details class="help"><summary>도움말</summary><div>패키지는 트레이너 매출 적용 여부와 상관없이 모두 합쳐요. 인계로 옮긴 매출은 두 번 세지 않아요.${noAmt?` 결제 금액이 비어 있는 패키지 ${noAmt}건은 합계에 안 들어가요.`:''}</div></details></div>
  <div class="kv">${kv.map(([k,v])=>`<div><span>${k}</span><b>${won(g(v))}</b>${vatOn()?`<span>부가세 제외 ${won(v)}</span>`:''}</div>`).join('')}</div>
  <div style="border-top:1px solid var(--line);padding-top:12px;display:grid;gap:4px"><span class="muted">${mo}월 패키지 판매</span><div><b style="font-size:26px">${c.pk.n}건</b> <span class="muted">총 ${c.pk.cnt}회 · ${won(c.pk.amt)}${vatOn()?' (부가세 포함)':''} · 매출 적용 ${c.pk.on}건 · 미적용 ${c.pk.off}건</span></div>${c.pk.n?`<div class="muted" style="font-size:13px">${[...cfg.trainers.filter(t=>c.pk.by[t.id]&&whoKey(t.id)!==CN_TID).map(t=>`${esc(t.name)} ${c.pk.by[t.id]}건`),...(c.pk.by[CN_TID]?[`센터 ${c.pk.by[CN_TID]}건`]:[])].join(' · ')}</div>`:''}</div>
  ${ed?(()=>{const u=unsoldXfers();if(!u.length)return '';return `<div style="border:1.5px solid #e0a03a;border-radius:10px;padding:10px 12px;display:grid;gap:8px"><div><b>매출 없이 인계된 회원권 ${u.length}건</b> <details class="help"><summary>도움말</summary><div>매출과 판매 수업이 받은 선생님에게 안 넘어간 상태예요. [매출 인계]를 누르면 받은 선생님 매출로 옮겨지고, 보낸 쪽의 0원 수정도 정리돼요.</div></details></div>
    <div class="scroll"><table class="ledger stack"><thead><tr><th>회원</th><th>보낸 → 받은 선생님</th><th>인계일</th><th class="n">횟수</th><th class="n">옮길 매출</th><th></th></tr></thead><tbody>${u.map(({o,r})=>`<tr><td><b>${esc(o.name)}</b>${o.salesAmt===0?' <span class="tag warn">보낸 쪽 0원 수정됨</span>':''}</td><td>${esc(tName(o.tid))} → ${esc(tName(r.tid))}</td><td>${esc(String(o.xfer.at||'').slice(5).replace('-','/'))}</td><td class="n">${r.count}회</td><td class="n">${won(xferAmt(o,r))}</td><td><button class="b sm pri" type="button" data-xs="${esc(o.id)}">매출 인계</button></td></tr>`).join('')}</tbody></table></div>
    ${u.length>1?`<div><button class="b sm pri" type="button" data-xsall>모두 매출 인계 (${u.length}건 · ${won(u.reduce((a,x)=>a+xferAmt(x.o,x.r),0))})</button></div>`:''}</div>`})():''}
  ${ed?(()=>{const l=payLedger(payYm),sum=l.reduce((a,x)=>a+x.amt,0),ms=Object.values(members),fd=d=>d?d.slice(5).replace('-','/'):'-',ft=t=>{if(!(t>1e12))return '-';const x=new Date(t);return `${x.getMonth()+1}/${x.getDate()} ${pad(x.getHours())}:${pad(x.getMinutes())}`},
    kindOf=m=>[m.from?'인계받음':'',m.kind==='fixed'?'패키지':'',m.legacy?'기존 회원':'',(c=>c.length>1&&c[0]!==m?'재등록':'')(compute().groups[m.tid+'|'+m.name]||[])].filter(Boolean).join(' · ')||'신규',
    nm=m=>`<a href="#" class="mlink" data-gom="${esc(m.tid)}" data-gon="${esc(m.name)}" data-goid="${esc(m.id)}">${esc(m.name)}</a>${m.due?` <span class="tag due">미수 ${won(m.due.amt)}</span>`:''}`,
    reg=ms.filter(m=>m.created>1e12).sort((a,b)=>b.created-a.created).slice(0,30),paid=ms.filter(m=>!m.xfer||m.from||(isCenterTid(m.tid)&&!receiverOf(m))).sort((a,b)=>b.start.localeCompare(a.start)||(b.created||0)-(a.created||0)).slice(0,30),
    tb=(k,l)=>`<button type="button" class="ltab${ledTab===k?' on':''}" data-ltab="${k}">${l}</button>`;
   return `<div class="ltabs">${tb('ledger',`📄 ${mo}월 결제 내역 <small>${l.length}건 · ${won(sum)}</small>`)}${tb('reg','🆕 최근 등록 내역')}${tb('paid','💳 최근 결제 내역')}</div>
   ${ledTab==='ledger'?`<div class="lpanel"><div style="margin:8px 0"><input type="search" data-lsearch placeholder="회원·트레이너 이름 검색" style="width:16em" aria-label="결제 내역 검색"></div>
    <div class="scroll"><table class="ledger stack" data-ltable><thead><tr><th>결제일</th><th>회원</th><th>트레이너</th><th class="n">횟수</th><th class="n">금액 (부가세 포함)</th><th>비고</th></tr></thead><tbody>${l.map(x=>`<tr data-q="${esc((x.name+' '+tName(x.t)).toLowerCase())}"><td>${x.d.endsWith('-99')?'-':x.d.slice(5).replace('-','/')}</td><td>${x.name==='원장 추가 매출'?`<b>${esc(x.name)}</b>`:`<a href="#" class="mlink" data-gom="${esc(x.t)}" data-gon="${esc(x.name)}">${esc(x.name)}</a>`}</td><td>${esc(tName(x.t))}</td><td class="n">${x.cnt||''}${x.cnt?'회':''}</td><td class="n"${x.amt<0?' style="color:#c0392b"':''}>${won(x.amt)}</td><td>${esc(x.note)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4">합계</td><td class="n" data-lsum>${won(sum)}</td><td></td></tr></tfoot></table></div></div>`:ledTab==='reg'?`<div class="lpanel"><p class="muted" style="margin:0 0 6px">최근 입력 30건 · 이름을 누르면 회원 목록으로 이동</p><div class="scroll"><table class="ledger stack"><thead><tr><th>입력 시각</th><th>회원</th><th>트레이너</th><th>결제일</th><th class="n">횟수</th><th class="n">결제 금액</th><th>구분</th></tr></thead><tbody>${reg.map(m=>`<tr><td>${ft(m.created)}</td><td>${nm(m)}</td><td>${esc(tName(m.tid))}</td><td>${fd(m.start)}</td><td class="n">${m.count}회</td><td class="n">${won(m.total)}</td><td><small>${esc(kindOf(m))}</small></td></tr>`).join('')||'<tr><td colspan="7" class="muted">아직 없어요</td></tr>'}</tbody></table></div></div>`:ledTab==='paid'?`<div class="lpanel"><p class="muted" style="margin:0 0 6px">최근 결제 30건 · 건을 누르면 등록 수정 화면이 열려요</p><div class="scroll"><table class="ledger stack"><thead><tr><th>결제일</th><th>회원</th><th>트레이너</th><th class="n">횟수</th><th class="n">결제 금액</th><th>구분</th><th></th></tr></thead><tbody>${paid.map(m=>`<tr class="peditrow" data-pedit="${esc(m.id)}" title="눌러서 수정" style="cursor:pointer"><td>${fd(m.start)}</td><td>${nm(m)}</td><td>${esc(tName(m.tid))}</td><td class="n">${m.count}회</td><td class="n">${won(m.total)}</td><td><small>${esc(kindOf(m))}</small>${needsAssign(m)?` <button type="button" class="tag warn assigntag" data-assignjump="${esc(m.id)}" title="눌러서 담당 트레이너 배정">배정 필요</button>`:''}</td><td>${canWrite?`<button type="button" class="b sm" data-pedit="${esc(m.id)}">수정</button>`:''}</td></tr>`).join('')}</tbody></table></div></div>`:''}`})():''}
  ${ed&&RECON_ON?`<details data-dt="recon"${openDet.has('recon')?' open':''} style="border:1.5px solid var(--ink);border-radius:10px;padding:6px 12px"><summary><b>🔍 전산 엑셀과 대조</b>&nbsp;<span class="muted">원장 전용 · 사이트에 잘못 잡힌 건을 찾아요</span></summary>
    <p class="muted" style="margin:6px 0">전산 프로그램에서 받은 <b>${mo}월</b> 결제 엑셀 파일(.xlsx · .csv)을 고르거나, 엑셀에서 <b>회원명 · 결제금액 · 환불</b> 칸을 머리줄째 복사해 아래에 붙여 넣으세요. 회원별로 사이트 ${mo}월 결제 내역과 비교해요.</p>
    <div class="grp" style="margin-bottom:6px"><input type="file" accept=".xlsx,.csv,.txt,.xls" data-rfile aria-label="전산 엑셀 파일" style="max-width:100%"><button class="b sm pri" type="button" data-rrun>대조하기</button>${reconText?'<button class="b sm" type="button" data-rclear>지우기</button>':''}</div>
    <textarea data-rtext rows="4" style="width:100%;font:13px/1.4 ui-monospace,monospace;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--bg);color:var(--ink)" placeholder="회원명&#9;결제금액&#9;환불&#10;정민철&#9;660000&#9;0&#10;김슬기&#9;0&#9;-660000">${esc(reconText)}</textarea>
    <div data-rout>${reconHTML}</div></details>`:''}
  ${ed?`<div class="grp"><button class="b sm" type="button" data-ledger title="이름 · 횟수 · 결제 금액(부가세 포함) · 트레이너 · 결제일 · 비고 순서로 복사돼요">📋 ${mo}월 결제 내역 복사 (엑셀·대조용)</button></div>`:''}
  ${c.pkOffList.length?`<div><b>트레이너 매출에 안 들어간 패키지 ${c.pkOffList.length}건</b>
  <table class="ledger stack" style="margin-top:6px"><thead><tr><th>회원</th><th>트레이너</th><th>결제일</th><th class="n">결제 금액</th>${ed?'<th></th>':''}</tr></thead><tbody>${c.pkOffList.map(m=>`<tr><td><b>${esc(m.name)}</b> <span class="tag pk">패키지</span></td><td>${esc(tName(m.tid))}</td><td>${esc(m.start)}</td><td class="n">${m.total?won(m.total):ed?`<input type="number" min="0" step="any" inputmode="numeric" data-pkamt="${esc(m.id)}" placeholder="결제 금액" style="width:8em;min-height:36px" aria-label="${esc(m.name)} 패키지 결제 금액">`:'<span class="muted">금액 미입력</span>'}</td>${ed?`<td><button class="b sm pri" type="button" data-pkon="${esc(m.id)}">매출 적용</button></td>`:''}</tr>`).join('')}</tbody></table></div>`:''}</div>`}
function autoSales(tid,ym){return salesLines(tid,ym).reduce((a,x)=>a+x.amt,0)}
let adjs={};
function saveAdj(tid,val,memo){const id=payYm+'_'+tid,v=Math.round(num(val));if(!v){delete adjs[id];writeDoc('adj/'+id,null,true)}else{const d={tid,ym:payYm,amt:v,memo:memo||''};adjs[id]=d;writeDoc('adj/'+id,d)}changed()}
function supFor(tid,ym){const l=linkOf(tid);const v=l&&l[1].sup&&l[1].sup[ym];if(v!=null)return Math.max(0,num(v));const m=pays['t-'+tid];return m&&m.sup&&m.sup[ym]!=null?Math.max(0,num(m.sup[ym])):0}
function salesFor(tid,ym){
  const l=linkOf(tid);const v=l&&l[1].sales&&l[1].sales[ym];
  if(v!=null)return v;const m=pays['t-'+tid];return m&&m.sales&&m.sales[ym]!=null?m.sales[ym]:null;
}

// ---------- routing ----------
const VIEWS=['mine','board','pay'];let payMode='';
const isNarrow=()=>matchMedia('(max-width:600px)').matches;
let claims={},pendingWho=null;
const lockedTid=()=>{if(isAdmin||!uid)return null;const c=claims[uid];const t=c&&c.tid||(pays[uid]&&pays[uid].tid)||'';return cfg.trainers.some(x=>x.id===t)?t:null};
const takenBy=tid=>{const e=Object.entries(claims).find(([u,c])=>c&&c.tid===tid&&u!==uid);return e?e[0]:null};
function claimTrainer(tid){if(!uid||!live||!canWrite)return;if(takenBy(tid)){toast('이미 다른 계정이 쓰고 있는 이름이에요. 원장님께 말씀해 주세요.');return}
  claims[uid]={tid,at:Date.now()};writeDoc('claims/'+uid,{tid,at:Date.now()});
  const data={...(pays[uid]||{}),tid,sales:(pays[uid]&&pays[uid].sales)||{}};pays[uid]=data;writeDoc('pay/'+uid,data);
  me=tid;try{localStorage.setItem('pt-me',me)}catch(_){}pendingWho=null;render();toast(`${tName(tid)}님으로 연결했어요`)}
let asTrainer=false;const adminUI=()=>isAdmin&&!asTrainer;
(function(){const tp=document.getElementById('t-pay');if(tp&&!document.getElementById('t-rates')){const a=document.createElement('a');a.className='tab';a.href='#rates';a.id='t-rates';a.hidden=true;a.textContent='비율 구간';tp.after(a);const b=document.createElement('a');b.className='tab';b.href='#payroll';b.id='t-roll';b.hidden=true;b.textContent='페이롤 생성';a.after(b)}})();
function applyRoute(raw){
  const h=String(raw==null?'':raw).replace(/^#/,'');payMode=h==='rates'?'rates':h==='payroll'?'roll':'';
  if(h==='rates'||h==='payroll'){view='pay'}else if(h==='members'){view='mine';mode='members'}else{view=VIEWS.includes(h)?h:'mine';if(view==='mine'&&mode==='members')mode='week'}
  if($('mfdet').open&&!(view==='mine'&&mode==='members'))resetMember();
  render();
}
function route(){applyRoute(location.hash)}
window.addEventListener('hashchange',route);
// 하단 탭: 해시가 이미 같거나 내부 view/mode 가 어긋나 hashchange 가 안 떠도 탭을 누르면 무조건 즉시 전환
(function(){
  const nav=document.querySelector('.tabs');if(!nav)return;
  nav.addEventListener('click',e=>{
    const a=e.target.closest('a.tab');if(!a||!nav.contains(a)||a.hidden)return;
    e.preventDefault();
    try{cancelInteraction(true)}catch(_){}
    const href=a.getAttribute('href')||'';
    if(location.hash!==href){try{history.replaceState(null,'',href)}catch(_){location.hash=href}}
    applyRoute(href);
  });
})();

function fitEvts(){document.querySelectorAll('#wk .evt .nm,#tbl .evt .nm').forEach(nm=>{const ev=nm.parentElement;nm.style.fontSize='';const max=ev.clientWidth-6;if(max<=0)return;
  let fs=parseFloat(getComputedStyle(nm).fontSize)||14,guard=0;while((nm.scrollWidth>max||nm.scrollWidth>nm.clientWidth+1||nm.scrollHeight>ev.clientHeight)&&fs>9&&guard++<14){fs-=0.75;nm.style.fontSize=fs+'px'}})}
let fitRaf=0;const queueFit=()=>{cancelAnimationFrame(fitRaf);if(matchMedia('(max-width:600px)').matches)return;fitRaf=requestAnimationFrame(fitEvts)};
window.addEventListener('resize',queueFit);
function render(){
  const lk=lockedTid();if(lk&&me!==lk){me=lk;try{localStorage.setItem('pt-me',me)}catch(_){}}
  $('gname').textContent=(cfg.name||'PT')+' 일일 스케줄';
  const opts='<option value="">선택하세요</option>'+cfg.trainers.map(t=>`<option value="${esc(t.id)}"${t.id===me?' selected':''}>${esc(t.name)}</option>`).join('');
  document.querySelectorAll('.mesel').forEach(s=>{s.innerHTML=opts;s.hidden=!!lockedTid()||(!isAdmin&&!isDesk&&live&&!!uid)});
  const A=adminUI();
  VIEWS.forEach(v=>{$('v-'+v).hidden=v!==view});
  $('t-mine').classList.toggle('on',view==='mine'&&mode!=='members');$('t-members').classList.toggle('on',view==='mine'&&mode==='members');
  const PR=adminUI()&&(payMode==='rates'||payMode==='roll');$('t-board').classList.toggle('on',view==='board');$('t-pay').classList.toggle('on',view==='pay'&&!PR);if($('t-roll')){$('t-roll').hidden=!adminUI();$('t-roll').classList.toggle('on',view==='pay'&&adminUI()&&payMode==='roll')}if($('t-rates')){$('t-rates').hidden=!adminUI();$('t-rates').classList.toggle('on',view==='pay'&&adminUI()&&payMode==='rates')}
  $('t-members').hidden=false;$('t-board').hidden=false;$('t-pay').textContent=A?'정산':isDesk?'센터 매출':'내 매출';$('t-mine').textContent=isDesk?'트레이너 일정':'내 일정';$('t-members').textContent=A?'전체 회원':isDesk?'회원':'내 회원';
  if(A&&apprCount()){const pb=document.createElement('b');pb.className='pb';pb.textContent=apprCount();pb.title='승인 대기 · 수정 요청';$('t-members').appendChild(pb)}
  $('t-as').hidden=!isAdmin;$('t-as').textContent=asTrainer?'원장 화면으로':'트레이너 화면 보기';
  $('vmem').hidden=!A;const pickT=A||isDesk;$('mf-tid').closest('label').hidden=!pickT;$('mfilter').hidden=!pickT;if($('mfilter').previousElementSibling)$('mfilter').previousElementSibling.hidden=!pickT;
  $('v-members').hidden=!(view==='mine'&&mode==='members'&&(A||isDesk||cfg.trainers.some(t=>t.id===me)));
  $('v-set').hidden=!(view==='pay'&&A);
  if(typeof updSelbar==='function')updSelbar();
  if(view==='board')renderBoard();else if(view==='mine'){renderMine();if(mode==='members')renderMembers()}else renderPay();
  if(view==='pay'&&isAdmin)renderSetup();
  queueFit();
}

const bEdit=()=>false;   /* 센터 현황 칸 편집은 쓰지 않아요 (상단 근무 기입만) */
// 주말·빨간날 근무 기입 (센터 현황 상단) — 원장·센터 공용 계정만 수정
let duty={},dutyEd='';const dutyCan=()=>canWrite&&(adminUI()||isDesk);
// 날짜별 오전·오후 근무자 (등록 트레이너 + 이름만 쓰는 FC 등)
const SH={am:'오전',pm:'오후',all:'종일'},SHK=['am','pm','all'];
function shiftOf(x){const d=duty[x]||{},ok=id=>cfg.trainers.some(t=>t.id===id),ids=v=>(Array.isArray(v)?v:(v&&v.tids)||[]).filter(ok);const r={am:ids(d.am),pm:ids(d.pm),all:ids(d.all),names:[...(d.names||[])]};
  ['am','pm'].forEach(k=>{const v=d[k];if(v&&!Array.isArray(v)&&v.names)v.names.forEach(n=>{if(!r.names.includes(n))r.names.push(n)})});return r}
const ownDuty=t=>!adminUI()&&!isDesk&&lockedTid()===t.id;
function myShift(x,tid){const v=shiftOf(x);return SHK.filter(k=>v[k].includes(tid))}
function dutyLine(x){const v=shiftOf(x),n=duty[x]&&duty[x].note;return [...SHK.map(k=>v[k].length?`<span class="sh ${k}"><b>${SH[k]}</b> ${esc(v[k].map(tName).join('·'))}</span>`:''),v.names.length?`<span class="sh nm">${esc(v.names.join('·'))}</span>`:'',n?`<span class="sh nt">${esc(n)}</span>`:''].join('')}
function dutyEditor(x){const y=fromKey(x),v=shiftOf(x);
  const row=t=>`<div class="shrow"><span class="shn" style="--k:${okColor(t.color)}">${esc(t.name)}</span><span class="shseg">${SHK.map(k=>`<label><input type="checkbox" data-st="${k}" data-tid="${esc(t.id)}" ${v[k].includes(t.id)?'checked':''}><span>${SH[k]}</span></label>`).join('')}</span></div>`;
  return `<form method="dialog" class="dutybar ed"><b>${y.getMonth()+1}월 ${y.getDate()}일 (${WD[y.getDay()]}) 근무</b><div class="shlist">${cfg.trainers.map(row).join('')}</div>
    <div class="shsec"><b>이름 추가</b><input data-shn value="${esc(v.names.join(', '))}" placeholder="등록 안 된 이름 (FC 등) · 쉼표로 여러 명" style="width:100%"></div>
    <div class="drow" style="justify-content:flex-end">${duty[x]?'<button type="button" class="b sm dan" data-dclear style="margin-right:auto">지우기</button>':''}<button type="button" class="b" data-dcancel>취소</button><button type="button" class="b pri" data-dsave>저장</button></div></form>`}
document.addEventListener('change',e=>{const i=e.target;if(!i.matches||!i.matches('#dutydlg [data-st]')||!i.checked)return;i.closest('.shseg').querySelectorAll('[data-st]').forEach(o=>{if(o!==i)o.checked=false})});
function dutyOpen(x){let dl=document.getElementById('dutydlg');if(!dl){dl=document.createElement('dialog');dl.id='dutydlg';dl.className='dutydlg';document.body.appendChild(dl)}dl.dataset.d=x;dl.innerHTML=dutyEditor(x);dl.showModal()}
function dutySave(clear){const dl=$('dutydlg'),at=dl.dataset.d;if(clear){delete duty[at];writeDoc('duty/'+at,null,true)}else{const g=k=>[...dl.querySelectorAll(`[data-st="${k}"]`)].filter(i=>i.checked).map(i=>i.dataset.tid),am=g('am'),pm=g('pm'),all=g('all'),names=dl.querySelector('[data-shn]').value.split(/[,，\/]/).map(v=>v.trim().slice(0,20)).filter(Boolean).slice(0,8);
    if(!am.length&&!pm.length&&!all.length&&!names.length){delete duty[at];writeDoc('duty/'+at,null,true)}else{const data={date:at,am,pm,all,names};duty[at]=data;writeDoc('duty/'+at,data)}}
  dl.close();render();toast(clear?'근무를 지웠어요':`${Number(at.slice(5,7))}/${Number(at.slice(8))} 근무를 저장했어요`)}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-dutyd]');if(!b||!dutyCan())return;e.preventDefault();e.stopPropagation();dutyOpen(b.dataset.dutyd)},true);
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#dutydlg [data-dsave],#dutydlg [data-dcancel],#dutydlg [data-dclear]');if(!b)return;
  if(b.dataset.dsave!=null)dutySave(false);else if(b.dataset.dclear!=null)dutySave(true);else $('dutydlg').close()});
function renderBoard(){
  const ts=cfg.trainers,d=fromKey(sel);
  $('blbl').textContent=`${d.getMonth()+1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;$('bpick').value=sel;
  const tdy=key(new Date()),wm=monday(sel);
  $('bchips').innerHTML='<button class="chip" data-bw="-7" aria-label="지난주">‹</button>'+[0,1,2,3,4,5,6].map(i=>{const x=addDays(wm,i),y=fromKey(x);return `<button class="chip${x===sel?' on':''}${x===tdy?' td':''}${y.getDay()===0||y.getDay()===6?' red':''}" data-bd="${x}">${WD[y.getDay()]}<b>${y.getDate()}</b></button>`}).join('')+'<button class="chip" data-bw="7" aria-label="다음주">›</button>';
  $('bduty').innerHTML=duty[sel]&&dutyLine(sel)?`<div class="bdl">${dutyLine(sel)}</div>`:'';
  const tbl=$('tbl');tbl.style.setProperty('--n',Math.max(ts.length,1));
  if(!ts.length){tbl.innerHTML='<tbody><tr><td style="padding:28px;color:var(--mut)">관리자가 "정산" 탭 아래 센터 설정에서 트레이너를 먼저 추가해 주세요.</td></tr></tbody>';return}
  const isToday=sel===key(new Date()),nowH=new Date().getHours(),c=compute();
  const pk={};ts.forEach(t=>(c.sessions[t.id]||[]).forEach(s=>{if(s.date===sel)pk[t.id+'|'+s.hr]=s}));
  const dd=duty[sel],dw=dd&&Array.isArray(dd.work)?dd.work:null;
  let h='<thead><tr><th class="h"></th>'+ts.map(t=>`<th style="background:${okColor(t.color)}">${esc(t.name)}</th>`).join('')+'</tr></thead><tbody>';
  HOURS.forEach((hr,i)=>{
    h+=`<tr class="${i%2?'alt':''}${isToday&&hr===nowH?' now':''}${ts.some(t=>cell(sel,t.id,hr).extra)?' tall':''}"><td class="h">${hr}:00</td>`;
    ts.forEach(t=>{const x=cell(sel,t.id,hr),s=pk[t.id+'|'+hr],nr=x.name?nearInfo(t.id,sel,hr):null;
      const ed=bEdit()?` data-d="${sel}" data-h="${hr}" data-t="${esc(t.id)}" tabindex="0"`:'';
      if(x.kind==='blocked'){h+=`<td class="c blk${ed?' bed':''}"${ed}><span class="offl">OFF</span></td>`;return}
      h+=`<td class="c${ed?' bed':''}"${ed} style="--k:${okColor(t.color)}"${nr?` title="${nr.tip}"`:''}>${x.name?`<div class="evt bd${s&&!s.pkg&&!x.type?' unreg':''}${nr?' '+nr.cls:''}${x.type?' '+(x.type==='ot'||x.type==='trial'?'svc '+x.type:x.type):''}${x.ns?' ns'+x.ns:''}" style="--off:${x.min/60}"${x.min?' data-o':''}><span class="nm">${(x.min?`<span class="mm">:${pad(x.min)}</span>`:'')+(x.ns?`<span class="pn" title="No show (수업으로 차감)">${esc(x.name)}</span>`:esc(x.name))+(s&&s.pkg?cnSup(s.pkg):'')+(x.type==='own'?'':x.type==='svc'?svcTag(t.id,sel,hr):x.type==='ot'?'<span class="ttag">OT</span>':x.type==='trial'?'<span class="ttag">체험</span>':(s&&s.pkg&&s.pkg.kind==='fixed'?'<span class="ttag">패키지</span>':'<span class="pt">pt</span>'))+(x.kind==='rep'?'<span class="rp">↻</span>':'')+ordTag(t.id,sel,hr)+nsHtml(t.id,sel,hr,x)}</span></div>`:''}</td>`});
    h+='</tr>'});
  const first=sel.slice(0,8)+'01';
  h+='</tbody><tfoot><tr><td class="h">TODAY</td>'+ts.map(t=>`<td>${count(t.id,sel,sel)}</td>`).join('');
  h+='</tr><tr><td class="h">TOTAL</td>'+ts.map(t=>`<td style="background:color-mix(in srgb,${okColor(t.color)} 22%,var(--bg))">${count(t.id,first,sel)}</td>`).join('')+'</tr></tfoot>';
  tbl.innerHTML=h;
  renderRenew();
}
function renderRenew(){
  const c=compute(),today=key(new Date()),dw=(fromKey(today).getDay()+6)%7,mon=addDays(today,-dw),sun=addDays(mon,6),by={};
  Object.values(c.groups).forEach(g=>{const m=g[g.length-1],r=remainOf(m);if(m.refund||m.xfer||m.churn)return;
    const mine=(c.sessions[m.tid]||[]).filter(s=>s.pkg&&s.pkg.id===m.id),ss=mine.filter(s=>!s.done);let end=null,done=false;
    if(r.remain<=0){end=mine.filter(s=>s.done).pop()||null;done=true}            // 이미 다 쓴 경우: 마지막 수업이 이번 주였는지
    else if(ss.length>=r.remain)end=ss[r.remain-1];                              // 남은 횟수가 모두 예약된 경우: 마지막 예약
    if(!end||end.date<mon||end.date>sun)return;
    (by[m.tid]=by[m.tid]||[]).push({m,r,end,done})});
  const fmt=s=>`${Number(s.date.slice(5,7))}/${Number(s.date.slice(8))}(${WD[fromKey(s.date).getDay()]}) ${s.hr}:${pad(s.min||0)}`;
  const mineOnly=!(adminUI()||isDesk);
  const ts=cfg.trainers.filter(t=>by[t.id]&&(!mineOnly||t.id===me)).map(t=>({t,l:by[t.id].sort((a,b)=>(a.end.date+pad(a.end.hr)).localeCompare(b.end.date+pad(b.end.hr)))}));
  const n=ts.reduce((a,x)=>a+x.l.length,0);
  const cym=curYm(),chs=Object.values(members).filter(m=>m.churn&&m.churn.at.slice(0,7)===cym),cnt={};chs.forEach(m=>cnt[m.churn.reason]=(cnt[m.churn.reason]||0)+1);
  const churnHtml=adminUI()&&chs.length?`<p class="muted" style="margin:14px 0 0;font-size:13px">${Number(cym.slice(5))}월 재등록 불가 <b style="color:var(--ink)">${chs.length}명</b> · ${Object.entries(cnt).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${esc(k)} ${v}`).join(' · ')}</p>`:'';
  if(mineOnly){const l=(ts[0]||{l:[]}).l;$('renew').innerHTML=`<h3 style="margin-top:22px">내 회원 이번 주 만기 예정 <span class="muted" style="font-weight:400">${Number(mon.slice(5,7))}/${Number(mon.slice(8))} ~ ${Number(sun.slice(5,7))}/${Number(sun.slice(8))} · ${l.length}명</span></h3>`+
    (l.length?`<table class="ledger stack"><thead><tr><th>회원</th><th class="n">잔여</th><th>마지막 수업</th><th></th></tr></thead><tbody>${l.map(({m,r,end,done})=>`<tr><td><b>${esc(m.name)}</b></td><td class="n">${Math.max(0,r.remain)}/${capOf(m)}</td><td>${fmt(end)}${end.date===today?' <span class="tag warn">오늘</span>':''}</td><td>${done?'<span class="tag end">만기됨</span>':'<span class="tag warn">만기 예정</span>'}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">이번 주 만기 예정인 내 회원이 없어요.</p>');return}
  $('renew').innerHTML=`<h3 style="margin-top:22px">이번 주 만기 예정 <span class="muted" style="font-weight:400">${Number(mon.slice(5,7))}/${Number(mon.slice(8))} ~ ${Number(sun.slice(5,7))}/${Number(sun.slice(8))} · ${n}명</span></h3>
  <p class="muted" style="margin:0 0 8px">이번 주 마지막 수업 기준</p>`+
    (ts.length?`<div class="rnw">${ts.map(({t,l})=>`<details data-dt="rnw-${esc(t.id)}"${openDet.has('rnw-'+t.id)?' open':''}><summary><span class="dot" style="background:${okColor(t.color)}"></span><b>${esc(t.name)}</b> <span class="muted">${l.length}명</span></summary>
      <table class="ledger stack"><thead><tr><th>회원</th><th class="n">잔여</th><th>마지막 수업</th><th></th></tr></thead><tbody>${l.map(({m,r,end,done})=>`<tr><td><b>${esc(m.name)}</b></td><td class="n">${Math.max(0,r.remain)}/${capOf(m)}</td><td>${fmt(end)}${end.date===today?' <span class="tag warn">오늘</span>':''}</td><td>${done?'<span class="tag end">만기됨</span>':'<span class="tag warn">만기 예정</span>'}</td></tr>`).join('')}</tbody></table></details>`).join('')}</div>`:'<p class="muted">이번 주 만기 예정 회원이 없어요.</p>')+churnHtml;
}
function renderMine(){
  const t=cfg.trainers.find(x=>x.id===me);
  if(mode==='members'&&(adminUI()||isDesk)){['who','mbar','mweek','mmonth','legend','sum'].forEach(i=>$(i).hidden=true);$('goals').innerHTML='';return}
  $('who').hidden=!!t;$('mbar').hidden=!t;
  $('vw').classList.toggle('on',mode==='week');$('vm').classList.toggle('on',mode==='month');$('vmem').classList.toggle('on',mode==='members');
  $('mweek').hidden=!t||mode!=='week';$('mmonth').hidden=!t||mode!=='month';$('legend').hidden=!t||mode!=='week';$('sum').hidden=!t||mode==='members';$('mnav').hidden=mode==='members';
  if(!t||isDesk)$('goals').innerHTML='';else if(mode==='members')$('goals').innerHTML='';else renderGoals(t);
  if(!t){$('who').innerHTML=cfg.trainers.length?`<h2 style="margin:0">누구세요?</h2><p class="muted" style="margin:0">${isDesk?'센터 공용 화면이에요. 일정을 넣을 트레이너를 고르세요. 위쪽에서 언제든 바꿀 수 있어요.':isAdmin?'원장님은 미리보기로 아무 트레이너나 골라 볼 수 있어요.':'처음 한 번만 고르면 돼요. 고른 뒤에는 내 일정만 수정할 수 있어요.'}</p>${pendingWho?`<div class="card" style="display:grid;gap:10px"><b>${esc(tName(pendingWho))}님이 맞나요?</b><span class="muted">한 번 고르면 이 계정은 ${esc(tName(pendingWho))}님 것으로 고정돼요. 다른 트레이너 일정은 수정할 수 없고, 바꾸려면 원장님께 요청해야 해요.</span><div class="grp"><button class="b pri" data-wok="${esc(pendingWho)}">네, 저예요</button><button class="b" data-wno>다시 고를게요</button></div></div>`:`<div class="grid">${cfg.trainers.map(x=>{const tk=!isAdmin&&!isDesk&&live&&uid&&takenBy(x.id);return `<button data-who="${esc(x.id)}"${tk?' disabled title="이미 다른 계정이 쓰고 있어요"':''}><i style="background:${okColor(x.color)}"></i>${esc(x.name)}${tk?' <small class="muted">사용 중</small>':''}</button>`}).join('')}</div>`}`:'<p class="muted">아직 트레이너가 없어요. 원장님이 "정산" 탭 아래 센터 설정에서 트레이너를 추가해 주세요.</p>';return}
  const d=fromKey(sel),mon=monday(sel),today=key(new Date());
  if(mode==='week'){const e=fromKey(addDays(mon,6)),s=fromKey(mon);$('mlbl').textContent=`${s.getMonth()+1}/${s.getDate()} – ${e.getMonth()+1}/${e.getDate()}`}
  else $('mlbl').textContent=`${d.getFullYear()}년 ${d.getMonth()+1}월`;
  if(!t){$('sum').innerHTML='';$('wk').innerHTML='<tbody><tr><td style="padding:28px;color:var(--mut);text-align:left">위의 "나는"에서 내 이름을 골라주세요.</td></tr></tbody>';$('cal').innerHTML='';return}
  const dm=defMin();$('defmin').value=String(dm);
  const k=okColor(t.color);document.documentElement.style.setProperty('--k',k);
  const first=sel.slice(0,8)+'01',last=lastDay(sel.slice(0,7));
  $('sum').innerHTML=`<span>이번 주<b>${count(t.id,mon,addDays(mon,6))}</b></span><span>${d.getMonth()+1}월 전체<b>${count(t.id,first,last)}</b></span>`;
  $('mlist').innerHTML=Object.values(members).filter(m=>(isDesk||m.tid===t.id)&&!m.xfer&&remainOf(m).remain>0).map(m=>`<option value="${esc(m.name)}"></option>`).join('');
  if(mode==='week'){
    const days=[0,1,2,3,4,5,6].map(i=>addDays(mon,i));
    let h='<thead><tr><th class="h"></th>'+days.map(x=>{const y=fromKey(x),dof=!!(docs[docId(x,t.id)]||{}).dayoff;return `<th class="${myShift(x,t.id).length?'myd ':''}${x===today?'td':''}${canWrite?' dh':''}${dof?' dayoff':''}" data-day="${x}" title="${canWrite?(dof?'눌러서 OFF 해제':'눌러서 이 날 전체 OFF'):''}">${WD[y.getDay()]}<small>${y.getDate()}</small>${dof?'<span class="offb">OFF</span>':''}${ownDuty(t)?(()=>{const ms=myShift(x,t.id);return ms.length?`<span class="myshift">${ms.map(k=>SH[k]).join('·')}</span>`:''})():''}${duty[x]&&!ownDuty(t)?`<span class="dmemo">${dutyLine(x)}</span>`:''}${dutyCan()?`<span class="dmed" data-dutyd="${x}" role="button" tabindex="0" title="근무 ${duty[x]?'수정':'지정'}" aria-label="${x} 근무">${duty[x]?'✏️':'+'}</span>`:''}</th>`}).join('')+'</tr></thead><tbody>';
    HOURS.forEach(hr=>{h+=`<tr${days.some(x=>cell(x,t.id,hr).extra)?' class="tall"':''}><td class="h">${hr}:${pad(dm)}</td>`+days.map(x=>{const c=cell(x,t.id,hr);
      const nr=c.name?nearInfo(t.id,x,hr):null;
      const cls=(c.kind==='one'?'fill':c.kind==='rep'?'rep':c.kind==='off'?'off':'')+(nr?' '+nr.cls:'')+(c.name&&c.type?' '+(c.type==='ot'||c.type==='trial'?'svc '+c.type:c.type):'');
      const off=((c.name?c.min:(c.kind==='off'?num(c.rep.mn):0))-dm)/60;
      const txt=c.name?(c.min!==dm?`<span class="mm">:${pad(c.min)}</span>`:'')+(c.ns?`<span class="pn" title="No show (수업으로 차감)">${esc(c.name)}</span>`:esc(c.name))+(()=>{const se=compute().byKey[t.id+'|'+x+'|'+hr];return se&&se.pkg?cnSup(se.pkg):''})()+(c.type==='svc'?svcTag(t.id,x,hr):c.type==='ot'?'<span class="ttag">OT</span>':c.type==='trial'?'<span class="ttag">체험</span>':'')+(c.kind==='rep'?'<span class="rp">↻</span>':'')+ordTag(t.id,x,hr)+nsHtml(t.id,x,hr,c):(c.kind==='off'?esc(c.rep.name):'');
      if(c.kind==='blocked')return `<td class="c blk${pick.has(x+'|'+hr)?' sel':''}" style="--k:${k}" data-d="${x}" data-h="${hr}" tabindex="0" role="button" aria-label="${x} ${hr}시 OFF">${c.day?'':'<span class="offl">OFF</span>'}</td>`;
      const nsl='';
      return `<td class="c${pick.has(x+'|'+hr)?' sel':''}" style="--k:${k}" data-d="${x}" data-h="${hr}" tabindex="0" role="button" aria-label="${x} ${hr}시${nr?' '+nr.tip:''}"${nr?` title="${nr.tip}"`:''}>${txt?`<div class="evt ${cls}${c.name&&c.ns?' ns'+c.ns:''}" style="--off:${off}"${off?' data-o':''}><span class="nm">${txt}</span>${nsl}</div>`:''}</td>`}).join('')+'</tr>'});
    $('wk').innerHTML=h+'</tbody>';
  }else{
    const start=monday(first);let h=['월','화','수','목','금','토','일'].map(w=>`<div class="wd${w==='토'||w==='일'?' we':''}">${w}</div>`).join('');
    for(let i=0;i<42;i++){const x=addDays(start,i);if(i>=35&&x.slice(0,7)!==sel.slice(0,7))break;
      const names=HOURS.map(hr=>cell(x,t.id,hr)).filter(c=>c.name&&!c.type).map(c=>c.name);
      const soon=HOURS.filter(hr=>cell(x,t.id,hr).name&&nearInfo(t.id,x,hr)).length;
      const wdN=fromKey(x).getDay(),red=wdN===0||wdN===6,dnote=duty[x]&&duty[x].note;
      h+=`<button class="dc${myShift(x,t.id).length?' myd':''}${x.slice(0,7)!==sel.slice(0,7)?' out':''}${x===today?' td':''}${red?' red':''}" data-go="${x}" style="--k:${k}"><span class="dn">${fromKey(x).getDate()}</span>${ownDuty(t)?(()=>{const ms=myShift(x,t.id);return ms.length?`<span class="myshift">${ms.map(k=>SH[k]).join('·')}</span>`:''})():''}${duty[x]&&!ownDuty(t)?`<span class="dwk">${dutyLine(x)}</span>`:''}${dutyCan()?`<span class="dadd sm" data-dutyd="${x}" role="button" tabindex="0" title="근무 ${duty[x]?'수정':'지정'}" aria-label="${x} 근무">${duty[x]?'✏️':'+'}</span>`:''}${soon?`<span class="soon">임박 ${soon}</span>`:''}${names.length?`<span class="cnt">${names.length}</span><span class="nm">${esc(names.slice(0,3).join(', '))}${names.length>3?' 외':''}</span>`:''}</button>`}
    $('cal').innerHTML=h;
  }
}

function statusOf(m){if(m.refund)return ['end','환불'];if(m.xfer&&remainOf(m).remain<=0)return ['end','인계 '+tName(m.xfer.to)];const r=remainOf(m);if(r.remain<=0)return ['end','소진'];if(r.remain===1)return ['last','종료 예정'];if(r.remain<=3)return ['warn','만기 임박'];if(r.remain<=5)return ['soon','만기 예정'];return ['go','진행 중']}
let remEdit=false;
const OPEN_AT='2026-11-30';   // 사이트 시작 전날
function editAt(){const t=key(new Date());return addDays(t.slice(0,7)+'-01',-1)}   // 지난달 말일: 이날 기준 남은 횟수를 회원권마다 넣어요
const editMo=()=>Number(editAt().slice(5,7));
function openOf(m){const c=compute();return capOf(m)-Math.min(capOf(m),(c.init[m.id]||0)+(c.pre[m.id]||0))}
function saveRemains(){const ins=[...$('mtbl').querySelectorAll('[data-rem]')],at=editAt(),val={},chg=new Set();
  ins.forEach(i=>{const m=members[i.dataset.rem];if(!m||i.value==='')return;const R=Math.min(capOf(m),Math.max(0,Math.round(num(i.value))));val[m.id]=R;if(R!==openOf(m))chg.add(m.tid+'|'+m.name)});
  if(!chg.size){remEdit=false;render();toast('바뀐 숫자가 없어요');return}
  // 한 회원의 숫자를 바꾸면 그 회원의 회원권 전부를 같은 날 기준으로 저장해요 (그래야 어느 회원권에서 빠졌는지 정확해요)
  const ms=Object.values(members).filter(m=>chg.has(m.tid+'|'+m.name)&&val[m.id]!=null);
  beginAction(`${editMo()}월 말 잔여 ${chg.size}명`,ms[0].tid);ms.forEach(m=>{const d=memData(m);d.open=val[m.id];d.openAt=at;delete d.prior;delete d.cur;putMember(m.id,d)});
  remEdit=false;changed();toast(`${chg.size}명 ${editMo()}월 말 잔여를 저장했어요 · 그 뒤 수업은 결제가 빠른 회원권부터 차감돼요`,undoLast)}
// 30일 이상 수업이 없는 회원 (남은 횟수가 있는 회원권 기준)
let msub='all',mAllList=false,ledTab='',pdOpen='';
function idleOf(m){if(m.refund||m.xfer||m.churn||remainOf(m).remain<=0)return null;const c=compute(),today=key(new Date()),g=c.groups[m.tid+'|'+m.name]||[m],ids=new Set(g.map(x=>x.id));
  const ss=(c.sessions[m.tid]||[]).filter(s=>s.pkg&&ids.has(s.pkg.id)),last=ss.filter(s=>s.done).pop(),next=ss.find(s=>!s.done);
  const b=g.map(x=>c.effB[x.id]).find(Boolean),ref=last?last.date:(b?b.at:m.start);if(!ref||ref>today)return null;
  const days=Math.round((fromKey(today)-fromKey(ref))/86400000);return days>=30?{days,last:last?last.date:null,ref,next:next?next.date:null}:null}
const baseName=s=>String(s||'').replace(/\s+/g,' ').trim().replace(/[\s_\-]*[\(\[]?\s*\d+\s*[\)\]]?$/,'').trim();
function groupDetHtml(arr){
  const ymNow=memYm;
  return `<tr class="mdet pdet"><td colspan="14"><div class="pwrap"><div class="mymbar"><b>${esc(arr[0].name)}</b> ${memMonthNav()} <span class="muted">${Number(ymNow.slice(5))}월 수업 이력</span></div>`+arr.map((m,i)=>{
    const r=remainOf(m),[cls,lab]=statusOf(m),all=(compute().sessions[m.tid]||[]).filter(x=>x.pkg&&x.pkg.id===m.id),ms=all.filter(x=>x.date.slice(0,7)===ymNow),last=all.filter(x=>x.done).pop();
    const nt=noteOf(m.tid,m.name),rs=riskOf(m),done=ms.filter(x=>x.done).length,plan=ms.filter(x=>!x.done).length;
    return `<div class="pcard${cls==='end'||m.churn?' dim':''}" data-pid="${esc(m.id)}">
      <div class="pctop"><span class="pnum">계약 ${i+1}</span><b class="pcn">${esc(m.name)}</b><span class="tag ${cls}">${lab}</span>${hasEditReq(m)?'<span class="tag pend editwait">수정 승인 대기</span>':''}${m.legacy?'<span class="tag end">기존 회원</span>':''}${m.kind==='fixed'?'<span class="tag pk">패키지</span>':''}${m.due?`<span class="tag due">미수 ${won(m.due.amt)}</span>`:''}${m.churn?`<span class="tag end">재등록 불가 · ${esc(m.churn.reason)}</span>`:''}<span class="pbtns">${canWrite?`<button class="b sm pri" type="button" data-med="${esc(m.id)}">수정</button>`:''}</span></div>
      <div class="pmeta">
        <span><em>종류</em>${m.kind==='fixed'?'패키지 수업':'일반 PT'}</span>
        <span><em>트레이너</em>${esc(tName(m.tid))}</span>
        <span><em>횟수</em>${capOf(m)}회 · 잔여 <b>${Math.max(0,r.remain)}</b>회${m.svc?` <small class="muted">+서비스 ${m.svc}</small>`:''}</span>
        <span><em>시작</em>${esc(m.start)}</span>
        <span><em>${r.remain<=0?'만료':'결제'}</em>${r.remain<=0?(last?esc(last.date):'소진'):(m.kind==='fixed'&&!m.total?'패키지':manwon(m.total))}</span>
        ${m.kind==='fixed'?'':`<span><em>1회</em>${won(unitOf(m))}</span>`}
        <span><em>${Number(ymNow.slice(5))}월</em>${done}회${plan?` +예정 ${plan}`:''}</span>
      </div>
      ${rs.length?`<div class="mnote" style="border-color:#e0a03a">⚠ ${esc(rs.join(' · '))}</div>`:''}
      ${nt?`<div class="mnote">${esc(nt)}</div>`:''}
      ${canWrite?`<div class="pacts">
        <button class="b sm" type="button" data-mre="${esc(m.id)}">재등록</button>
        ${m.refund?`<button class="b sm" type="button" data-runref="${esc(m.id)}">환불 취소</button>`:r.remain>0?`<button class="b sm" type="button" data-mxfer="${esc(m.id)}">인계</button><button class="b sm" type="button" data-mref="${esc(m.id)}">환불</button>`:''}
        ${m.kind==='fixed'?`<button class="b sm${m.pkgSales?' incart':''}" type="button" data-pks="${esc(m.id)}">${m.pkgSales?'✓ 매출 적용':'매출 미적용'}</button>`:''}
        ${inCart(m)?`<button class="b sm incart" type="button" data-poff="${esc(m.id)}">✓ 세일즈 담김</button>`:`<button class="b sm" type="button" data-pon="${esc(m.id)}">+ 세일즈 대상</button>`}
        ${m.churn?`<button class="b sm" type="button" data-cun="${esc(m.id)}">재등록 불가 취소</button>`:`<button class="b sm nore" type="button" data-cno="${esc(m.id)}">재등록 불가</button>`}
        <button class="b sm" type="button" data-note="${esc(m.tid+'|'+m.name)}">✎ 비고</button>
        <button class="b sm" type="button" data-mcopy="${esc(m.tid+'|'+m.name)}">세션지 복사</button>
        <button class="b sm dan" type="button" data-mdel="${esc(m.id)}">삭제</button>
      </div>`:''}
    </div>`}).join('')+`</div></td></tr>`;
}
function renderMembers(){
  const tOpts=cfg.trainers.filter(t=>whoKey(t.id)!==CN_TID).map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')+`<option value="${CN_TID}">센터</option>`;
  const keepTid=$('mf-tid').value;$('mf-tid').innerHTML=tOpts;$('mf-tid').value=(!adminUI()&&!isDesk&&me)||keepTid||me||(cfg.trainers.filter(t=>whoKey(t.id)!==CN_TID)[0]||{}).id||CN_TID;
  if(!editMember)$('mf-save').textContent=saveLabel(mfRenew);
  if(!$('mf-start').value)$('mf-start').value=key(new Date());
  let f=$('mfilter').value;if(!(adminUI()||isDesk))f=me;else if(!mfTouched)f='';$('mfilter').innerHTML='<option value="">전체</option>'+tOpts;$('mfilter').value=f;const fK=f?whoKey(f):'';
  const tot=fromMan($('mf-total').value),cnt=num($('mf-count').value);
  $('mf-unit').textContent=tot&&cnt?`1회 단가 ${won(netOf(tot)/cnt)}`+(vatOn()?` (결제 ${won(tot/cnt)}에서 부가세 10% 뺀 금액) · 매출 반영 ${won(netOf(tot))}`:''):'';
  const showAll=$('mshowall').checked;
  const q=$('msearch').value.trim();
  const nq=q.replace(/\s+/g,'');
  const qHit=m=>!q||m.name.includes(q)||String(m.name).replace(/\s+/g,'').includes(nq)||baseName(m.name).replace(/\s+/g,'').includes(nq);
  let list=Object.values(members).filter(m=>(!m.xfer||isCenterTid(m.tid))&&(!fK||whoKey(m.tid)===fK)&&qHit(m));
  // 만료(끝난) 회원권은 기본 '전체 회원' 목록·집계에서 뺀다 — '끝난 회원권도 보기'를 켤 때만 포함. 같은 인물(baseName)은 1명으로 센다.
  const isAct=m=>remainOf(m).remain>0&&!m.refund&&(!m.xfer||isCenterTid(m.tid));
  const baseList=list.filter(isAct);
  if(!showAll&&!remEdit)list=list.filter(isAct);
  const uniqP=arr=>new Set(arr.map(m=>baseName(m.name))).size;
  const ymNow=memYm,monN=Number(ymNow.slice(5));
  const monStat=m=>{const ss=(compute().sessions[m.tid]||[]).filter(x=>x.pkg&&x.pkg.id===m.id&&x.date.slice(0,7)===ymNow);return {done:ss.filter(x=>x.done),plan:ss.filter(x=>!x.done)}};
  // latest package per member decides renewal
  const latest=new Set();Object.values(compute().groups).forEach(g=>latest.add(g[g.length-1].id));
  const active=baseList;
  const renew=baseList.filter(m=>latest.has(m.id)&&!m.refund&&!m.xfer&&!m.churn&&remainOf(m).remain<=3);
  $('mrem').textContent=remEdit?'취소':`✏️ ${editMo()}월 말 잔여 입력`;$('mremnote').innerHTML=`회원권마다 <b>${editMo()}월 말일 기준으로 남아 있던 횟수</b>를 잔여 칸에 넣고 <b>변경 저장</b>을 누르세요. 그 뒤 수업은 <b>결제가 빠른 회원권부터</b> 자동으로 차감돼요. (${editMo()%12+1}월에 결제한 회원권은 넣을 필요 없어요)`;$('mremsave').hidden=!remEdit;$('mremnote').hidden=!remEdit;
  $('msum').innerHTML=`<span>전체 회원<b>${uniqP(baseList)}명</b></span><span>진행 중 회원권<b>${active.length}개</b></span><span>재등록 상담 대상<b>${renew.length}명</b></span>`;
  const cl=cartOf(f);$('scartn').textContent=cl.length;
  const rk=list.filter(m=>latest.has(m.id)&&riskOf(m).length).length,ch=list.filter(m=>latest.has(m.id)&&m.churn).length,idl=list.filter(m=>idleOf(m));
  $('midlen').textContent=idl.length;const exps=Object.values(compute().groups).map(g=>g[g.length-1]).filter(m=>(!fK||whoKey(m.tid)===fK)&&(!q||m.name.includes(q))&&!m.refund&&!m.xfer&&remainOf(m).remain<=0).map(m=>{const c=compute(),last=(c.sessions[m.tid]||[]).filter(s=>s.pkg&&s.pkg.id===m.id&&s.done).pop();return {m,d:last?last.date:(c.effB[m.id]?c.effB[m.id].at:'')}}).sort((a,b)=>b.d.localeCompare(a.d));
  $('mexpn').textContent=exps.length;const dues=Object.values(members).filter(m=>m.due&&(!fK||whoKey(m.tid)===fK)&&(!q||m.name.includes(q))).sort((a,b)=>(a.due.at||'').localeCompare(b.due.at||''));$('mduen').textContent=dues.length;document.querySelectorAll('[data-msub]').forEach(b=>{const on=b.dataset.msub===msub;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  const allSubBtn=document.querySelector('[data-msub="all"]');if(allSubBtn)allSubBtn.innerHTML=`전체 회원 <b class="gray">${uniqP(baseList)}명</b>`+(adminUI()&&apprCount()?` <span class="pb">${apprCount()}</span>`:'');
  $('mallview').hidden=msub!=='all';
  {let ph='';if(adminUI())ph=pendingAdminHtml()+editReqAdminHtml();else if(!isAdmin)ph=(isDesk?'':pendingMineHtml())+editReqMineHtml();$('mpend').innerHTML=ph;$('massign').innerHTML=assignBarHtml()}
  {const fold=(adminUI()||isDesk)&&!q,c=compute(),actAll=Object.values(members).filter(m=>(!m.xfer||isCenterTid(m.tid))&&remainOf(m).remain>0&&!m.refund),st=cfg.trainers.filter(t=>whoKey(t.id)!==CN_TID).map(t=>{const gs=Object.values(c.groups).filter(g=>g[0].tid===t.id&&g.some(m=>!m.xfer)),ac=actAll.filter(m=>m.tid===t.id);return {t,people:uniqP(ac),act:ac.length,idle:Object.values(members).filter(m=>m.tid===t.id&&!m.xfer&&idleOf(m)).length,exp:gs.map(g=>g[g.length-1]).filter(m=>!m.refund&&!m.xfer&&remainOf(m).remain<=0).length}});
   {const cAll=Object.values(members).filter(m=>whoKey(m.tid)===CN_TID);if(cAll.length){const cac=actAll.filter(m=>whoKey(m.tid)===CN_TID),cexp=Object.values(c.groups).filter(g=>whoKey(g[0].tid)===CN_TID).map(g=>g[g.length-1]).filter(m=>!m.refund&&!m.xfer&&remainOf(m).remain<=0).length;
     st.push({t:{id:CN_TID,name:'센터',color:'#8B95A1'},people:uniqP(cac),act:cac.length,idle:cAll.filter(m=>!m.xfer&&idleOf(m)).length,exp:cexp})}}
   const cards=fold&&!f&&!mAllList,ov=cards&&msub==='all';$('mtrtabs').hidden=!fold;$('msubtabs').hidden=fold;$('mallview').classList.toggle('ov',ov);$('mtrgrid').hidden=!ov;
   if(fold){const vb=(v,l,n,cls)=>`<button type="button" data-mview="${v}" class="view${cls?' on':''}">${l}${n!=null?` <b class="${v==='exp'?'gray':v==='due'?'red':''}">${n}</b>`:''}</button>`;
     $('mtrtabs').innerHTML=vb('cards','트레이너별',null,ov)+vb('list',`전체 회원 ${uniqP(baseList)}명${adminUI()&&apprCount()?` <span class="pb">${apprCount()}</span>`:''}`,null,msub==='all'&&!f&&mAllList)+vb('idle','장기 미진행 회원',Object.values(members).filter(m=>!m.xfer&&idleOf(m)).length,msub==='idle'&&!f)+vb('due','미수금',Object.values(members).filter(m=>m.due).length,msub==='due'&&!f)+vb('exp','만료 회원',Object.values(c.groups).map(g=>g[g.length-1]).filter(m=>!m.refund&&!m.xfer&&remainOf(m).remain<=0).length,msub==='exp'&&!f)+(ov?'':'<span class="sep"></span>'+st.map(x=>`<button type="button" data-mtr="${esc(x.t.id)}" class="${fK===x.t.id?'on':''}"><span class="dot" style="background:${okColor(x.t.color)}"></span>${esc(x.t.name)}</button>`).join(''));
     const grid=(k,lbl,unit,note)=>`<p class="muted" style="margin:4px 0 8px">${note} 합계 <b style="color:var(--ink)">${st.reduce((a,x)=>a+x[k],0)}${unit}</b> <button type="button" class="b sm" data-mlistall>전체 한 번에 보기</button></p><div class="mtrcards">${st.map(x=>`<button type="button" class="mtrcard${x[k]?'':' zero'}" data-mtr="${esc(x.t.id)}"><span class="dot" style="background:${okColor(x.t.color)}"></span><b>${esc(x.t.name)}</b><span class="lbl">${lbl}</span><span class="big2">${x[k]}<small>${unit}</small></span><small class="muted">전체 회원 ${x.people}명</small></button>`).join('')}</div>`;
     if(cards&&msub==='idle'){$('midleview').innerHTML=grid('idle','장기 미진행','명','남은 횟수가 있는데 30일 넘게 수업이 없는 회원이에요.');$('mallview').hidden=true;$('midleview').hidden=false;return}
     if(cards&&msub==='exp'){$('mexpview').innerHTML=grid('exp','만료 · 재등록 안 함','명','회원권을 다 쓰고 아직 재등록하지 않은 회원이에요.');$('mallview').hidden=true;$('mexpview').hidden=false;return}
     if(!f)$('mtrgrid').innerHTML=`<p class="muted msumline" style="margin:0 0 10px">전체 회원 <b style="color:var(--ink)">${uniqP(actAll)}명</b> · 진행 중 수강권 <b style="color:var(--ink)">${st.reduce((a,x)=>a+x.act,0)}개</b></p><div class="mtrcards">${st.map(x=>`<button type="button" class="mtrcard" data-mtr="${esc(x.t.id)}"><span class="dot" style="background:${okColor(x.t.color)}"></span><b>${esc(x.t.name)}</b><span class="lbl">진행 중 수강권</span><span class="big2">${x.act}<small>개</small></span><small class="muted">전체 회원 ${x.people}명</small></button>`).join('')}</div>`}}$('midleview').hidden=msub!=='idle';$('mexpview').hidden=msub!=='exp';$('mdueview').hidden=msub!=='due';
  if(msub==='due'){const fd=d=>d?`${Number(d.slice(5,7))}/${Number(d.slice(8))}`:'-',tot=dues.reduce((a,m)=>a+m.due.amt,0);
    $('mdueview').innerHTML=`<p class="muted" style="margin:4px 0 10px">수업 진행 중 · 아직 덜 받은 회원권 · 받으면 <b>수납 완료</b></p>`+(dues.length?`<p style="margin:0 0 8px">미수 <b>${dues.length}건</b> · 합계 <b style="color:#c2410c">${won(tot)}</b></p><table class="ledger stack"><thead><tr><th>회원</th>${f?'':'<th>트레이너</th>'}<th>회원권</th><th class="n">미수금</th><th>기록일</th><th class="n">잔여</th><th></th></tr></thead><tbody>${dues.map(m=>{const r=remainOf(m);return `<tr><td><b>${esc(m.name)}</b></td>${f?'':`<td>${esc(tName(m.tid))}</td>`}<td>${fd(m.start)} 결제 · ${m.count}회 · ${won(m.total)}</td><td class="n"><b style="color:#c2410c">${won(m.due.amt)}</b></td><td>${fd(m.due.at)}</td><td class="n">${Math.max(0,r.remain)}/${capOf(m)}</td><td>${canWrite?`<button class="b sm" data-duepaid="${esc(m.id)}">수납 완료</button> <button class="b sm" data-med="${esc(m.id)}">수정</button>`:''}</td></tr>`}).join('')}</tbody></table>`:'<p class="muted">미수금이 있는 회원이 없어요.</p>');return}
  if(msub==='exp'){const fd=d=>d?`${d.slice(2,4)}.${Number(d.slice(5,7))}.${Number(d.slice(8))}`:'<span class="muted">-</span>';
    $('mexpview').innerHTML=`<p class="muted" style="margin:4px 0 10px">회원권을 다 쓰고 재등록 전 · 최근 만료 순</p>`+(exps.length?`<table class="ledger stack"><thead><tr><th>회원</th>${f?'':'<th>트레이너</th>'}<th>만료일</th><th class="n">마지막 회원권</th><th>상태</th></tr></thead><tbody>${exps.map(({m,d})=>`<tr><td><b>${esc(m.name)}</b></td>${f?'':`<td>${esc(tName(m.tid))}</td>`}<td>${fd(d)}</td><td class="n">${m.count}회${m.kind==='fixed'?' · 패키지':''}</td><td>${m.churn?`<span class="tag end">재등록 불가 · ${esc(m.churn.reason)}</span>`:'<span class="tag warn">재등록 안 함</span>'}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">만료된 회원이 없어요.</p>');return}
  if(msub==='idle'){const today=key(new Date()),fd=d=>`${Number(d.slice(5,7))}/${Number(d.slice(8))}`,rows=idl.map(m=>({m,d:idleOf(m),r:remainOf(m)})).sort((a,b)=>b.d.days-a.d.days);
    $('midleview').innerHTML=`<p class="muted" style="margin:4px 0 10px">잔여 있음 · 30일 넘게 수업 없음 · 오래된 순</p>`+(rows.length?`<table class="ledger stack"><thead><tr><th>회원</th>${f?'':'<th>트레이너</th>'}<th class="n">미진행</th><th>마지막 수업</th><th class="n">잔여</th><th>다음 예약</th></tr></thead><tbody>${rows.map(({m,d,r})=>`<tr><td><b>${esc(m.name)}</b></td>${f?'':`<td>${esc(tName(m.tid))}</td>`}<td class="n"><span class="tag warn">${d.days}일</span></td><td>${d.last?fd(d.last):`<span class="muted">기록 없음 (${fd(d.ref)} 기준)</span>`}</td><td class="n">${r.remain}/${capOf(m)}</td><td>${d.next?fd(d.next):'<span class="muted">없음</span>'}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">30일 넘게 수업이 없는 회원이 없어요.</p>');return}
  $('msum').innerHTML+=(dues.length?`<span>미수금<b style="color:#c2410c">${dues.length}</b>건 · ${won(dues.reduce((a,m)=>a+m.due.amt,0))}</span>`:'')+(rk?`<span>이탈 주의<b>${rk}</b>명</span>`:'')+(ch?`<span>재등록 불가<b>${ch}</b>명</span>`:'');
  if(remEdit)list=list.filter(m=>!m.refund&&!m.xfer);
  const order={last:0,warn:1,soon:2,go:3,end:4};
  list.sort((a,b)=>(!!a.churn-!!b.churn)||order[statusOf(a)[0]]-order[statusOf(b)[0]]||a.name.localeCompare(b.name));
  if(!list.length){$('mtbl').innerHTML='<tbody><tr><td class="muted" style="padding:16px 0">등록된 회원권이 없어요. 위의 ＋ 회원권 등록으로 첫 회원을 등록해 보세요.</td></tr></tbody>'}
  else{
    const head=`<thead><tr><th>회원</th><th class="n">${monN}월 진행</th><th>트레이너</th><th>결제일</th><th class="n">결제</th><th class="n">횟수</th><th class="n">1회 단가</th><th class="n">소진</th><th class="n">예약</th><th class="n">잔여</th><th>상태</th><th>세일즈 대상 / 재등록 불가</th><th>비고</th><th></th></tr></thead><tbody>`;
    const mkRow=m=>{const r=remainOf(m),[cls,lab]=statusOf(m),ms=monStat(m),mk=m.tid+'|'+m.name,op=openMem===mk;
      const rs=latest.has(m.id)?riskOf(m):[];
      const det=op?`<tr class="mdet"><td colspan="14">${rs.length?`<div class="mnote" style="border-color:#e0a03a">⚠ ${esc(rs.join(' · '))}</div>`:''}${noteOf(m.tid,m.name)?`<div class="mnote">${esc(noteOf(m.tid,m.name))}</div>`:''}<b>${esc(m.name)}</b> ${memMonthNav()} · ${monN}월 진행 ${ms.done.length}회, 예정 ${ms.plan.length}회 <button class="b sm" data-mcopy="${esc(mk)}">세션지 대조용 복사</button><br>${[...ms.done,...ms.plan].map(x=>`<span class="dchip${x.done?'':' plan'}">${x.date.slice(5).replace('-','/')}(${WD[fromKey(x.date).getDay()]}) ${x.hr}:${pad(x.min||0)}${x.done?' ✓':''}</span>`).join('')||`<span class="muted">${ymEmptyMsg(memYm)}</span>`}</td></tr>`:'';
      return `<tr class="${cls==='end'||m.churn?'dim':''}${inCart(m)?' cartrow':''}" data-mk="${esc(mk)}" data-mid="${esc(m.id)}" aria-expanded="${op}"><td><b>${esc(m.name)}</b>${cnSup(m)}${hasEditReq(m)?' <span class="tag pend editwait" title="원장님 승인 후 반영돼요">수정 승인 대기</span>':''}${m.due?` <span class="tag due" title="${esc(m.due.at)} 기록">미수 ${won(m.due.amt)}</span>`:''}${rs.length?` <span class="risk" title="${esc(rs.join(' · '))}">⚠</span>`:''}${rs.length&&op?'':''}</td><td class="n mon"><span class="mw"><b>${ms.done.length}회</b>${ms.plan.length?`<small>+예정 ${ms.plan.length}</small>`:''}</span></td><td>${esc(tName(m.tid))}${needsAssign(m)?` <button type="button" class="tag warn assigntag" data-assignjump="${esc(m.id)}" title="눌러서 담당 트레이너 배정">배정 필요</button>`:''}</td><td>${esc(m.start)}</td><td class="n">${m.kind==='fixed'&&!m.total?'<span class="muted">패키지</span>':manwon(m.total)}</td><td class="n">${m.count}회${m.svc?`<br><small class="muted" title="서비스 수업은 금액 0원 · 정산에 들어가지 않아요">+서비스 ${m.svc}${(compute().stat[m.id]||{}).svc?` · ${compute().stat[m.id].svc} 사용${compute().stat[m.id].svc>m.svc?` <b style="color:#d63b2f">(${compute().stat[m.id].svc-m.svc} 초과)</b>`:''}`:''}</small>`:''}</td><td class="n">${m.kind==='fixed'?'-':won(unitOf(m))}</td><td class="n">${r.used}${(()=>{const e=compute().effB[m.id];return e?`<br><small class="muted" title="페이롤 기준 누적 (같은 회원은 먼저 결제한 회원권부터 차감)">${Number(e.at.slice(5,7))}/${Number(e.at.slice(8))}까지 ${e.used}</small>`:''})()}${m.prior?`<br><small class="muted" title="사이트 사용 전 진행 횟수 · 잔여 맞추기 보정">${m.prior>0?'이전 '+m.prior:'보정 '+m.prior}</small>`:''}</td><td class="n">${r.booked}</td><td class="n">${remEdit&&canWrite&&!m.refund&&!m.xfer?(m.start<=editAt()?`<input type="number" min="0" max="${capOf(m)}" step="1" inputmode="numeric" data-rem="${esc(m.id)}" value="${openOf(m)}" aria-label="${esc(m.name)} ${editMo()}월 말 잔여" style="width:5em;min-height:38px;text-align:right">`:`<small class="muted">${editMo()%12+1}월 결제</small>`):`<b>${r.remain}</b>`}</td><td><span class="tag ${cls}">${lab}</span>${(()=>{const ym=curYm(),g=(compute().groups[m.tid+'|'+m.name]||[]).filter(x=>!x.refund&&!x.xfer&&remainOf(x).remain>0);if(g.length<2||m.refund||m.xfer||remainOf(m).remain<=0)return '';const mo=Number(ym.slice(5));
   const set=g.find(x=>x.firstYm===ym),top=set||g.slice().sort((a,b)=>(a.kind==='fixed'?0:1)-(b.kind==='fixed'?0:1))[0];
   return top.id===m.id?` <span class="tag go" title="${mo}월 수업은 이 회원권에서 먼저 차감돼요">우선 차감${set?' (지정)':''}</span>${set&&adminUI()?` <button class="b sm" data-first="${esc(m.id)}" data-off="1">해제</button>`:''}`:adminUI()?` <button class="b sm" data-first="${esc(m.id)}" title="${mo}월에 진행한 수업을 이 회원권에서 먼저 차감해요">우선 차감</button>`:''})()}${m.legacy?' <span class="tag end" title="12월 이전 계약 · 매출에 안 들어가요">기존 회원</span>':''}${m.kind==='fixed'?` <span class="tag pk">패키지</span>${canWrite?` <button class="b sm${m.pkgSales?' incart':''}" data-pks="${esc(m.id)}" title="누르면 이 패키지 결제 금액을 내 매출에 넣거나 빼요">${m.pkgSales?'✓ 매출 적용':'매출 미적용'}</button>`:(m.pkgSales?' <span class="tag go">매출 적용</span>':'')}`:''}</td><td class="pcell">${m.churn?`<span class="tag end">재등록 불가 · ${esc(m.churn.reason)}</span>${canWrite?`<button class="b sm" data-cun="${esc(m.id)}" title="재등록 불가 표시를 지워요">취소</button>`:''}`:canWrite?(inCart(m)?`<button class="b sm incart" data-poff="${esc(m.id)}" title="누르면 목록에서 빠져요">✓ 담김</button>`:`<button class="b sm" data-pon="${esc(m.id)}">+ 세일즈 대상</button>`)+(latest.has(m.id)?`<button class="b sm nore" data-cno="${esc(m.id)}">재등록 불가</button>`:''):(inCart(m)?'담김':'<span class="muted">-</span>')}</td><td class="ncell">${(()=>{const nt=noteOf(m.tid,m.name),ln=nt?nt.split('\n').filter(x=>x.trim()).length:0;
        return `<div class="nwrap">${canWrite?`<button class="b sm nbtn${nt?' has':''}" data-note="${esc(mk)}" aria-label="${esc(m.name)} 비고 ${nt?'보기·수정':'쓰기'}" title="${nt?'눌러서 비고 보기':'비고 쓰기'}">✎${nt?`<i class="nb">${ln>1?ln:'✓'}</i>`:''}</button>`:(nt?'<span class="nb2">✓</span>':'')}</div>`})()}</td><td>${canWrite?`<button class="b sm pri" data-mre="${esc(m.id)}">재등록</button> ${m.refund?`<button class="b sm" data-runref="${esc(m.id)}">환불 취소</button>`:r.remain>0?`<button class="b sm" data-mxfer="${esc(m.id)}">인계</button> <button class="b sm" data-mref="${esc(m.id)}">환불</button>`:''} <button class="b sm" data-med="${esc(m.id)}">수정</button> <button class="b sm dan" data-mdel="${esc(m.id)}">삭제</button>`:''}</td></tr>`+det};

    let rows='';
    if(remEdit)rows=list.map(mkRow).join('');
    else{
      const gm=new Map();list.forEach(m=>{const bn=baseName(m.name);if(!gm.has(bn))gm.set(bn,[]);gm.get(bn).push(m)});
      gm.forEach((arr,bn)=>{
        if(arr.length<2){rows+=mkRow(arr[0]);return}
        const arrS=arr.slice().sort((a,b)=>a.start.localeCompare(b.start)||(a.created||0)-(b.created||0));
        const key='pg|'+bn,op=openMem===key,R=arr.map(m=>remainOf(m));
        const rem=R.reduce((a,r)=>a+Math.max(0,r.remain),0),used=R.reduce((a,r)=>a+r.used,0),booked=R.reduce((a,r)=>a+r.booked,0);
        const cnt=arr.reduce((a,m)=>a+capOf(m),0),tot=arr.reduce((a,m)=>a+(m.legacy?0:m.total),0);
        let mDone=0,mPlan=0;arr.forEach(m=>{const ms=monStat(m);mDone+=ms.done.length;mPlan+=ms.plan.length});
        const trs=[...new Set(arr.map(m=>tName(m.tid)))].map(esc).join(' · ');
        const starts=arr.map(m=>m.start).sort();
        const actN=arr.filter(m=>remainOf(m).remain>0&&!m.refund&&!m.xfer).length,endN=arr.length-actN;
        const cartN=arr.filter(inCart).length,churnN=arr.filter(m=>m.churn).length,noteN=arr.filter(m=>noteOf(m.tid,m.name)).length,dueTot=arr.reduce((a,m)=>a+(m.due?num(m.due.amt):0),0);
        const editN=arr.filter(hasEditReq).length;const stTags=(actN?`<span class="tag go">진행 중 ${actN}</span>`:'')+(endN?` <span class="tag end">종료 ${endN}</span>`:'')+(churnN?` <span class="tag end">재등록 불가 ${churnN}</span>`:'');
        rows+=`<tr class="prow" data-pg="${esc(bn)}" aria-expanded="${op}"><td class="pnamecell"><b>${esc(bn)}</b><span class="pgcnt">계약 ${arr.length}건</span>${dueTot?`<span class="tag due">미수 ${won(dueTot)}</span>`:''}<span class="pgchev" aria-hidden="true">▾</span></td><td class="n mon"><span class="mw"><b>${mDone}회</b>${mPlan?`<small>+예정 ${mPlan}</small>`:''}</span></td><td>${trs}</td><td title="시작 ${esc(starts[0])}"><span class="muted" style="font-weight:600">${esc(starts[starts.length-1].slice(5).replace('-','/'))}</span></td><td class="n">${tot?manwon(tot):'<span class="muted">-</span>'}</td><td class="n">${cnt}회</td><td class="n"><span class="muted">-</span></td><td class="n">${used}</td><td class="n">${booked}</td><td class="n"><b>${rem}</b></td><td class="stcell">${stTags}${editN?` <span class="tag pend editwait">수정 승인 대기 ${editN}</span>`:''}</td><td>${cartN?`<span class="tag pk">세일즈 ${cartN}</span>`:''}</td><td class="ncell">${noteN?`<span class="muted">비고 ${noteN}</span>`:''}</td><td class="pgmore">${op?'접기':'계약 보기'}</td></tr>`;
        if(op)rows+=groupDetHtml(arrS);
      });
    }
    $('mtbl').innerHTML=head+'<tbody>'+rows+'</tbody>';
  }
  const un=compute().unreg.filter(u=>!f||u.tid===f);
  $('unreg').innerHTML=un.length?`<h3>회원권과 연결되지 않은 수업</h3><p class="muted" style="margin:0 0 8px">정산에 금액이 안 잡히는 수업 · 회원권 이름 확인 또는 등록 필요</p><table class="ledger stack"><thead><tr><th>이름</th><th>트레이너</th><th class="n">지난 수업</th><th>이유</th></tr></thead><tbody>`+un.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(tName(u.tid))}</td><td class="n">${u.n}회</td><td><span class="tag warn">${esc(u.reason)}</span></td></tr>`).join('')+'</tbody></table>':'';
}

function payDetail(p){const c=compute(),left=b=>{if(!b.mem)return null;const m=b.mem;return Math.max(0,capOf(m)-c.stat[m.id].used)+'/'+capOf(m)};   // 그 회원권(계약) 기준
  const sh=p.rateSrc==='mine'||p.rateSrc==='center',pf=b=>b.fx?b.n*p.pkgRate:b.mem?Math.round(b.unit*b.n*p.rate/100):0;   // 비율을 직접 넣었을 때만 회원별 정산금을 보여줘요
  return p.by.length?`<table class="ledger stack"><thead><tr><th>회원</th><th class="n">1회 단가</th><th class="n">진행 횟수</th><th class="n">잔여 횟수</th>${sh?`<th class="n">정산금 <small class="muted">(${p.rate}%)</small></th>`:''}</tr></thead><tbody>${p.by.map(b=>{const l=left(b);return `<tr><td>${b.mem?mlink(b.mem,b.name):esc(b.name)}</td><td class="n">${b.fx?'패키지':b.mem?won(b.unit):'<span class="muted">-</span>'}</td><td class="n">${b.n}회</td><td class="n">${l==null?'<span class="muted">-</span>':l}</td>${sh?`<td class="n">${b.fx?`<small class="muted">${b.n}회 × ${won(p.pkgRate)}</small> `:''}${won(pf(b))}</td>`:''}</tr>`}).join('')}</tbody>${sh?`<tfoot><tr><td>합계</td><td></td><td class="n">${p.by.reduce((a,b)=>a+b.n,0)}회</td><td></td><td class="n">${won(p.by.reduce((a,b)=>a+pf(b),0))}</td></tr></tfoot>`:''}</table>${sh?'':'<p class="muted" style="margin:6px 0 0;font-size:13px">위에서 "내 비율"을 넣으면 회원별 정산금이 같이 보여요.</p>'}`:'<p class="muted">이 달 진행한 수업이 없어요.</p>'}
function goalCell(tid){const g=goalsFor(tid,payYm);if(!g.sales)return '<span class="muted">목표 없음</span>';const pr=goalProgress(tid,payYm);
  return `${manU(pr.sales)} / ${manU(g.sales)}`}
const manU=v=>(Math.round(num(v)/100)/100).toLocaleString('ko-KR',{maximumFractionDigits:2})+'만원';   /* 만원 단위 숫자 */
function goalTotal(){let a=0,g=0;cfg.trainers.forEach(t=>{const gs=goalsFor(t.id,payYm);if(gs.sales){g+=num(gs.sales);a+=num(goalProgress(t.id,payYm).sales)}});return g?`<b>${manU(a)} / ${manU(g)}</b>`:''}
function rateNote(){const t=(policy.tiers||[]).filter(x=>num(x.rate)>0).sort((a,b)=>num(a.min)-num(b.min));
  return t.length?'매출 구간: '+t.map(x=>`${manwon(x.min)} 이상 ${num(x.rate)}%${num(x.bonus)?` (+보너스 ${won(x.bonus)})`:''}`).join(' · ')+(num(policy.base)?` · 그 밖 ${num(policy.base)}%`:''):num(policy.base)?`기본 수업료 비율 ${num(policy.base)}%`:''}
function renderPay(){
  $('plbl').textContent=ymLabel(payYm);
  const el=$('pay');
  {const br=$('v-pay').querySelector('.bar');if(br)br.hidden=payMode==='rates'&&adminUI()}
  if(payMode==='rates'&&adminUI()){const dis=canWrite?'':'disabled',ts=[...(policy.tiers||[])].filter(x=>x&&num(x.rate)>0).sort((a,b)=>num(a.min)-num(b.min)),bs=num(policy.base);
    el.innerHTML=`<h2 style="margin:4px 0 6px">수업료 비율 구간</h2><div style="margin:0 0 14px"><details class="help"><summary>도움말</summary><div>트레이너 월 매출에 따라 수업료 비율이 자동으로 바뀌고, 보너스가 있는 구간에 도달하면 정산금에 더해져요. 정산 탭 "적용 비율" 칸에 숫자를 넣은 트레이너는 구간 대신 그 비율로 계산돼요 (보너스는 매출 구간대로 받아요).</div></details></div>
    <div class="tiers" id="tiers">
      <label class="chk"><input type="checkbox" id="pvat" ${policy.vat!==false?'checked':''} ${dis}> 결제 금액에서 부가세 10%를 빼고 매출·1회 단가를 계산 (132만 원 결제 → 매출 120만 원)</label>
      <div class="tr2"><span>패키지 1회 판매가 (부가세 포함)</span><input type="number" min="0" step="any" id="ppkgprice" value="${esc(pkgPrice())}" ${dis} style="width:8em"><span>원 (패키지 등록 시 횟수 × 이 금액이 결제 금액으로 자동 입력돼요)</span></div>
      <div class="tr2"><span>패키지 1회 수업료 기본</span><input type="number" min="0" step="any" id="ppkg" value="${esc(pkgBase())}" ${dis} style="width:8em"><span>원 (매출 구간을 못 채운 달에는 위 표에서 트레이너별로 낮춰 넣으세요)</span></div>
      <div class="tr2"><span>기본 비율</span><input type="number" min="0" max="100" class="pct" id="pbase" value="${num(policy.base)?esc(num(policy.base)):''}" placeholder="없음" ${dis}><span>%</span></div>
      ${(policy.tiers||[]).map((x,i)=>`<div class="tr2">월 매출<input type="number" min="0" step="any" data-tmin="${i}" value="${esc(+(num(x.min)/10000).toFixed(1))}" ${dis} style="width:7em">만원 이상이면<input type="number" min="0" max="100" data-trate="${i}" value="${esc(num(x.rate))}" style="width:5em" ${dis}>% · 보너스<input type="number" min="0" step="any" data-tbonus="${i}" value="${num(x.bonus)?+(num(x.bonus)/10000).toFixed(1):''}" placeholder="0" style="width:6em" ${dis}>만원<button class="b sm dan" data-tdel="${i}" ${dis}>삭제</button></div>`).join('')}
      <div><button class="b sm" id="tadd2" ${dis}>+ 구간 추가</button> <span class="muted" style="font-size:13px">보너스는 그 구간에 도달하면 정산금에 그대로 더해지는 금액이에요 (만원 단위 · 없으면 비워 두세요).</span></div>
    </div>
    <h3>지금 적용 중</h3><p style="margin:0">${esc(rateNote())||'아직 정한 비율이 없어요.'}</p>
    ${ts.length?`<table class="ledger" style="margin-top:10px;max-width:560px"><thead><tr><th>월 매출</th><th class="n">비율</th><th class="n">보너스</th></tr></thead><tbody><tr><td>${won(0)} ~ ${won(num(ts[0].min)-1)}</td><td class="n">${bs?bs+'%':'<span class="muted">없음</span>'}</td><td class="n muted">-</td></tr>${ts.map((x,k)=>`<tr><td>${won(x.min)} ~ ${ts[k+1]?won(num(ts[k+1].min)-1):'이상'}</td><td class="n"><b>${num(x.rate)}%</b></td><td class="n">${num(x.bonus)?'<b>+'+won(x.bonus)+'</b>':'<span class="muted">-</span>'}</td></tr>`).join('')}</tbody></table>`:''}`;
    return}
  if(!live||!uid){el.innerHTML='<p class="muted">로그인한 상태에서만 정산을 볼 수 있어요.</p>';return}
  if(payMode==='roll'&&adminUI()&&window.rollPage){el.innerHTML=rollPage();return}
  if(adminUI()){
    const rows=cfg.trainers.map(t=>({t,p:payFor(t.id,payYm),l:linkOf(t.id)}));
    const sum=k=>rows.reduce((a,r)=>a+r.p[k],0);
    const dis=canWrite?'':'disabled';
    el.innerHTML=`${centerCard(canWrite)}${pkgPanel()}<div class="paytop"><div><span class="muted">${esc(ymLabel(payYm))} 전체 정산금</span><div class="big">${won(sum('pay'))}</div></div><span class="muted">진행 수업 ${sum('n')}회</span></div>
    <div class="payhelp"><span class="muted">${esc(rateNote())}</span><details class="help"><summary>도움말</summary><div>관리자 화면이에요. 트레이너는 자기 정산만 봐요. 패키지 수업은 1회당 수업료(기본 ${won(pkgBase())})로 정산돼요. 매출 구간을 못 채운 트레이너는 "패키지 1회 수업료" 칸에 그 달 단가를 낮춰 넣으세요.</div></details></div>
    <div class="scroll"><table class="ledger stack padm"><thead><tr><th>트레이너</th><th class="n">판매 수업</th><th class="n">진행 수업</th><th class="n">신규 등록 매출<br><small class="muted">${vatOn()?'부가세 제외':''}</small></th><th class="n">월 매출<br><small class="muted">만원 · 비우면 자동</small></th><th class="n">추가 매출<br><small class="muted">원장님만</small></th><th class="n">적용 비율</th><th class="n">패키지 1회 수업료<br><small class="muted">비우면 기본값</small></th><th class="n">영업 지원금<br><small class="muted">만원</small></th><th class="n">정산금</th><th class="n">목표 매출</th><th>계정</th></tr></thead><tbody>`+
    rows.map(({t,p,l})=>`<tr><td><b>${esc(t.name)}</b></td><td class="n">${soldSessions(t.id,payYm).n}회</td><td class="n unrc">${p.n}회${p.unpaid?`<span class="unr" title="회원권과 연결 안 된 수업">미등록 ${p.unpaid}</span>`:''}</td><td class="n">${manwon(p.newSales)}</td><td class="n"><input type="number" min="0" inputmode="numeric" data-sales="${esc(t.id)}" value="${p.salesManual==null?'':esc(+(p.salesManual/10000).toFixed(1))}" placeholder="자동 ${esc(Math.round(p.newSales/10000))}" step="any" ${dis} aria-label="${esc(t.name)} 월 매출" style="width:8.5em"></td><td class="n"><input type="number" step="any" inputmode="numeric" data-adj="${esc(t.id)}" value="${(adjs[payYm+'_'+t.id]||{}).amt||''}" placeholder="0" ${dis} aria-label="${esc(t.name)} 추가 매출" style="width:7.5em"></td><td class="n"><input type="number" class="pct" min="0" max="100" step="1" inputmode="numeric" data-rate="${esc(t.id)}" value="${okRate(adminRates[t.id])?esc(adminRates[t.id]):''}" placeholder="${p.baseRate||'없음'}" ${dis} aria-label="${esc(t.name)} 적용 비율" style="width:4.8em">%<br><small class="muted ratecalc">${p.rateSrc==='center'?'개인 지정':p.noRate?'미설정':'구간 기준'}</small></td><td class="n"><input type="number" min="0" step="any" inputmode="numeric" data-pkg="${esc(t.id)}" value="${p.pkgSet?esc(p.pkgRate):''}" placeholder="${esc(pkgBase())}" ${dis} aria-label="${esc(t.name)} 패키지 1회 수업료" style="width:7em">${p.fixedN?`<br><small class="muted pkcalc">${p.fixedN}회 × ${won(p.pkgRate)}${p.pkgSet?' (조정)':''}<br>= ${won(p.fixedPay)}</small>`:p.pkgSet?'<br><small class="muted pkcalc">(조정)</small>':''}</td><td class="n"><input type="number" min="0" step="any" inputmode="numeric" data-sup="${esc(t.id)}" value="${p.sup?+(p.sup/10000).toFixed(1):''}" placeholder="0" ${dis} aria-label="${esc(t.name)} 영업 지원금 (만원)" style="width:6em"></td><td class="n" style="position:relative"><b>${won(p.pay)}</b>${p.noRate?'<br><span class="tag warn">비율 미설정</span>':''}<button type="button" class="pdbtn${pdOpen===t.id?' on':''}" data-pd="${esc(t.id)}">상세</button>${pdOpen===t.id?`<div class="pdbox"><div><span>일반 수업 ${won(p.rateRev)} × ${p.rate}%</span><b>${won(p.rateRev*p.rate/100)}</b></div><div><span>패키지 ${p.fixedN}회 × ${won(p.pkgRate)}</span><b>${won(p.fixedPay)}</b></div><div><span>구간 보너스</span><b>${won(p.bonus||0)}</b></div><div><span>영업 지원금</span><b>${won(p.sup||0)}</b></div><div class="pdsum"><span>정산금</span><b>${won(p.pay)}</b></div></div>`:''}</td><td class="n">${goalCell(t.id)}</td><td class="lnk" title="${l?'계정 연결됨':'계정 미연결'}"><span class="ldot ${l?'on':'off'}" aria-label="${l?'연결됨':'미연결'}"></span></td></tr>`).join('')+
    `</tbody><tfoot><tr><td data-l="합계">합계</td><td class="n" data-l="판매 수업">${rows.reduce((a,r)=>a+soldSessions(r.t.id,payYm).n,0)}회</td><td class="n" data-l="진행 수업">${sum('n')}회</td><td class="n" data-l="신규 등록 매출">${manwon(sum('newSales'))}</td><td class="n" data-l="월 매출 합계">${manwon(sum('sales'))}</td><td></td><td></td><td class="n" data-l="패키지 정산">${won(sum('fixedPay'))}</td><td class="n" data-l="영업 지원금">${won(sum('sup'))}</td><td class="n" data-l="정산금 합계">${won(sum('pay'))}</td><td class="n" data-l="목표 매출">${goalTotal()}</td><td></td></tr></tfoot></table></div>
    <h3>트레이너별 상세</h3><div style="margin:0 0 8px"><details class="help"><summary>도움말</summary><div>매출 내역의 "결제 인정액"을 고치면 그 트레이너 매출이 바로 바뀌어요. 원래 결제 금액으로 되돌리려면 같은 금액을 넣으세요.</div></details></div>${rows.map(({t,p})=>`<details data-dt="${esc(t.id)}"${openDet.has(t.id)?' open':''}><summary>${esc(t.name)} · ${p.n}회 · 매출 ${manwon(p.sales)} · 정산 ${won(p.pay)}</summary><h4 style="margin:10px 0 4px">매출 내역</h4>${salesList(t.id,true)}<h4 style="margin:14px 0 4px">판매 수업 내역 <span class="muted" style="font-weight:400">· 매출로 인정된 금액만큼만 세요</span></h4>${soldList(t.id)}<h4 style="margin:14px 0 4px">수업 내역</h4>${payDetail(p)}</details>`).join('')}
    <p style="margin:14px 0 0"><a href="#rates">수업료 비율 구간 · 보너스 바꾸기 →</a> <span class="muted">${esc(rateNote())}</span></p>
    <details class="help"><summary>도움말 · 계정 연결</summary><div>트레이너가 자기 계정으로 이 페이지를 열고 "정산" 탭에서 자기 이름을 연결하면, 본인이 월 매출을 입력하고 자기 정산금만 볼 수 있어요.</div></details>`;
    return;
  }
  if(isDesk){el.innerHTML=centerCard(false);return}
  const mine=pays[uid],tid=isAdmin?me:((mine&&mine.tid)||lockedTid()),t=cfg.trainers.find(x=>x.id===tid);
  if(!t&&isAdmin){el.innerHTML='<p class="muted">미리보기: "내 일정"에서 트레이너를 고르면 그 트레이너가 보는 매출 화면이 여기 나와요.</p>';return}
  if(!t){el.innerHTML=`<div class="card"><b>내 계정을 트레이너 이름과 연결해 주세요</b><p class="muted" style="margin:0">한 번만 하면 돼요. 연결하면 내 정산금은 나와 관리자만 볼 수 있어요.</p><div class="grp"><select id="linksel"><option value="">이름 선택</option>${cfg.trainers.map(x=>`<option value="${esc(x.id)}"${x.id===me?' selected':''}>${esc(x.name)}</option>`).join('')}</select><button class="b pri" id="linkbtn">연결</button></div></div>`;return}
  let p=payFor(t.id,payYm);{const ov=tcOv[t.id+'|'+payYm];if(ov)p=applyOv(p,ov)}
  el.innerHTML=`<div class="payrow"><div class="card">
    <div><span class="muted">${esc(t.name)} · ${esc(ymLabel(payYm))} 현재 매출${p.salesManual!=null?' (직접 입력)':''}</span><div class="big">${won(p.sales)}</div>${vatOn()?`<span class="muted" style="font-size:13px">부가세 포함 ${won(Math.round(p.sales*1.1))}</span>`:''}</div>
    <div class="paysub"><span class="muted">정산금</span> <b>${p.noRate?'비율을 넣고 계산을 눌러 주세요':won(p.pay)}</b><br><span class="muted" style="font-size:13px">${p.noRate?'':p.fixedN||p.pkgSet?`일반 수업 ${won(p.rateRev)} × ${p.rate}% + 패키지 ${p.fixedN}회 × ${won(p.pkgRate)} = ${won(p.fixedPay)}`:`수업 ${won(p.rateRev)} × ${p.rate}%`}${p.sup&&!p.noRate?` + 영업 지원금 ${won(p.sup)}`:''}</span></div>
    <div class="kv"><div><span>판매 수업</span><b>${(()=>{const so=soldSessions(t.id,payYm);return so.n+'회'+(so.k?` <small class="muted">(${so.k}건)</small>`:'')})()}</b></div><div><span>진행 수업</span><b>${p.n}회</b></div><div><span>신규 등록 매출${vatOn()?' (부가세 제외)':''}</span><b>${won(p.newSales)}</b></div><div><span>적용 비율 (${srcLabel[p.rateSrc]})</span><b>${p.noRate?'-':p.rate+'%'}</b></div></div>
    <label style="display:grid;gap:4px"><span class="muted">내 비율 (%)</span><span class="grp"><input type="number" min="0" max="100" step="1" inputmode="numeric" id="tc-rate" value="${tcOv[t.id+'|'+payYm]?esc(tcOv[t.id+'|'+payYm].rate):okRate((pays[uid]||{}).myRate)?esc(pays[uid].myRate):''}" placeholder="예: 45" ${canWrite?'':'disabled'} style="width:7em">%</span></label>
    <div class="salesbox"><span class="muted">이번 달 자동 매출 ${manwon(p.newSales)}</span>
    <label style="display:grid;gap:4px;margin-top:6px"><span class="muted">직접 입력 (만원 · 비우면 자동)</span><input type="number" min="0" inputmode="numeric" id="tc-sales" value="${p.salesManual==null?'':esc(+(p.salesManual/10000).toFixed(1))}" placeholder="자동 ${esc(Math.round(p.newSales/10000))}" step="any" ${canWrite?'':'disabled'} aria-label="이번 달 매출"></label></div>
    <label style="display:grid;gap:4px"><span class="muted">영업 지원금 (만원)</span><input type="number" min="0" step="any" inputmode="numeric" id="tc-sup" value="${p.sup?+(p.sup/10000).toFixed(1):''}" placeholder="0" ${canWrite?'':'disabled'} aria-label="영업 지원금" style="max-width:14em"></label>
    <div><button class="b pri" type="button" id="tc-go" data-tid="${esc(t.id)}" ${canWrite||isAdmin?'':'disabled'} style="min-width:9em">계산하기</button></div>
    ${rateNote()?`<p class="muted" style="margin:0">${esc(rateNote())}</p>`:''}
  </div>${sidePanel(t.id)}</div>${simCard(t.id,p)}<h3>이번 달 매출 내역</h3>${salesList(t.id)}<h3>회원별 수업 내역</h3>${payDetail(p)}`;
  simRun();
}
const mlink=(m,label)=>m&&m.tid?`<a href="#" class="mlink" data-gom="${esc(m.tid)}" data-gon="${esc(m.name)}" data-goid="${esc(m.id)}">${esc(label||m.name)}</a>`:esc(label||'');   // 누르면 그 회원 정보로
function salesList(tid,edit){const ed=edit&&isAdmin&&canWrite,ls=salesLines(tid,payYm),xs=Object.values(members).filter(m=>m.tid===tid&&m.start.slice(0,7)===payYm&&m.noSales&&!m.legacy);
  if(ls.length||xs.length)return `<table class="ledger stack"><thead><tr><th>날짜</th><th>회원</th><th>내용</th><th class="n">매출</th></tr></thead><tbody>${ls.map(x=>`<tr><td>${x.adj?'-':x.date.slice(5).replace('-','/')}</td><td>${x.m&&!x.adj?mlink(x.m,x.name):esc(x.name)}</td><td>${esc(x.label)}</td><td class="n"${x.amt<0?' style="color:var(--dan,#c0392b)"':''}>${won(x.amt)}${ed&&x.pay&&x.m.kind==='fixed'?`<br><button class="b sm" type="button" data-pkoff="${esc(x.m.id)}" style="margin-top:4px">매출 빼기</button>`:''}${ed&&x.pay?`<br><label class="muted" style="font-size:12px">결제 인정액 <input type="number" min="0" step="any" inputmode="numeric" data-samt="${esc(x.m.id)}" value="${esc(x.m.salesAmt!=null?x.m.salesAmt:x.m.total)}" style="width:8em;min-height:34px" aria-label="${esc(x.name)} 매출 수정"></label>`:''}</td></tr>`).join('')}${xs.map(m=>`<tr class="dim"><td>${m.start.slice(5).replace('-','/')}</td><td>${esc(m.name)}</td><td>${m.from?'인계받음 ('+esc(tName(m.from.tid))+')':m.kind==='fixed'?'패키지 · 매출 미적용':'매출 제외'} · ${m.count}회</td><td class="n">0원${ed&&m.kind!=='fixed'?`<br><button class="b sm pri" type="button" data-recog="${esc(m.id)}" style="margin-top:4px">${m.from?'매출 인계 받기':'매출 인정'} (${won(m.total)})</button>`:''}${ed&&m.kind==='fixed'?`<br><span class="grp" style="justify-content:flex-end;gap:4px;margin-top:4px">${m.total?'':`<input type="number" min="0" step="any" inputmode="numeric" data-pkamt="${esc(m.id)}" placeholder="결제 금액" style="width:8em;min-height:34px" aria-label="${esc(m.name)} 패키지 결제 금액">`}<button class="b sm pri" type="button" data-pkon="${esc(m.id)}">매출 적용${m.total?' ('+won(m.total)+')':''}</button></span>`:''}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">합계</td><td class="n">${won(ls.reduce((a,x)=>a+x.amt,0))}</td></tr></tfoot></table>`;
  const l=[];
  if(!l.length)return '<p class="muted">이 달 결제일로 등록된 회원권이 없어요. "내 회원"에서 등록하거나, 회원 줄의 "재등록"을 누르면 여기 자동으로 들어와요.</p>';
  return `<table class="ledger stack"><thead><tr><th>결제일</th><th>회원</th><th class="n">횟수</th><th class="n">금액</th></tr></thead><tbody>${l.map(m=>`<tr class="${m.noSales?'dim':''}"><td>${m.start.slice(5).replace('-','/')}</td><td>${esc(m.name)}${m.noSales?' <span class="tag end">매출 제외</span>':''}</td><td class="n">${m.count}회</td><td class="n">${manwon(m.total)}</td></tr>`).join('')}</tbody></table>`}
function soldList(tid){const so=soldSessions(tid,payYm);if(!so.lines.length)return '<p class="muted">이 달 판매로 잡힌 수업이 없어요.</p>';
  return `<table class="ledger stack"><thead><tr><th>회원</th><th>내용</th><th class="n">판매 수업</th></tr></thead><tbody>${so.lines.map(x=>{const m=x.m,parts=[];
    if(m.from)parts.push(`인계받음 (${tName(m.from.tid)})`);if(m.kind==='fixed')parts.push('패키지');parts.push(`${m.count}회 · 결제 ${won(m.total)}`);if(m.salesAmt!=null)parts.push(`인정 ${won(m.salesAmt)}`);
    if(m.refund&&m.refund.date.slice(0,7)===payYm)parts.push('환불 차감');if(m.xfer&&num(m.xfer.sales)>0&&String(m.xfer.at||'').slice(0,7)===payYm)parts.push(`${tName(m.xfer.to)}님에게 인계 차감`);
    return `<tr><td>${esc(m.name)}</td><td>${esc(parts.join(' · '))}</td><td class="n">${x.c}회</td></tr>`}).join('')}</tbody><tfoot><tr><td colspan="2">합계</td><td class="n">${so.n}회</td></tr></tfoot></table>`}

const openDet=new Set();document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.dataset&&d.dataset.dt){if(d.open)openDet.add(d.dataset.dt);else openDet.delete(d.dataset.dt)}},true);
function avgUnit(tid){const act=Object.values(members).filter(m=>m.tid===tid&&m.kind!=='fixed'&&m.count>0&&m.total>0);return act.length?Math.round(act.reduce((a,m)=>a+unitOf(m),0)/act.length):0}
function soldSessions(tid,ym){let n=0,k=0;const lines=[];
  Object.values(members).forEach(m=>{if(m.tid!==tid||m.noSales||m.legacy||!(m.count>0))return;
    const u=m.total>0?m.total/m.count:0,base=m.salesAmt!=null?num(m.salesAmt):m.total,toN=a=>u?a/u:0,rf=m.refund,xf=m.xfer;let c=0;
    if(m.start.slice(0,7)===ym){c+=u?Math.min(m.count,toN(base)):0;if(rf&&rf.date.slice(0,7)===ym)c-=toN(num(rf.amt))}
    const mo=movedOut(m,ym);if(mo>0)c-=Math.min(num(xf.n)||m.count,toN(mo));
    c=Math.round(c);if(c){n+=c;if(c>0)k++;lines.push({m,c,amt:base})}});
  lines.sort((a,b)=>b.c-a.c);return {n:Math.max(0,n),k,lines}}
// 정산 카드 오른쪽: 이번 달 OT·체험 회원 · 배정받은 패키지
function otList(tid,ym){const out=[],today=key(new Date()),nowH=new Date().getHours();for(let k=ym+'-01';k<=lastDay(ym);k=addDays(k,1))HOURS.forEach(h=>{const c=cell(k,tid,h);if(c.name&&(c.type==='ot'||c.type==='trial'))out.push({d:k,h,min:c.min||0,name:c.name.trim(),type:c.type,done:k<today||(k===today&&h<=nowH)})});return out}
// 이 달에 회원권을 다 쓰고(마지막 수업) 아직 새 회원권이 없는 회원
function expiredList(tid,ym){const c=compute(),out=[];Object.values(c.groups).forEach(g=>{const m=g[g.length-1];if(m.tid!==tid||m.refund||m.xfer)return;const r=remainOf(m);if(r.remain>0)return;
    const last=(c.sessions[tid]||[]).filter(s=>s.pkg&&s.pkg.id===m.id&&s.done).pop(),d=last?last.date:(c.effB[m.id]?c.effB[m.id].at:'');if(d&&d.slice(0,7)===ym)out.push({m,d})});
  return out.sort((a,b)=>a.d.localeCompare(b.d))}
// OT·체험 받은 사람이 회원권을 등록했는지 (같은 사람 = 이름이 같은 회원권. 띄어쓰기·괄호·끝 숫자·'ot/체험' 표기는 무시)
const pnorm=n=>String(n||'').replace(/\(.*?\)|\[.*?\]/g,'').replace(/\s+/g,'').replace(/(ot|오티|체험|체험수업|무료체험)$/i,'').replace(/[0-9]+$/,'').toLowerCase();
function otResult(x,tid){const n=pnorm(x.name),ms=Object.values(members).filter(m=>pnorm(m.name)===n&&!m.refund);
  const after=ms.filter(m=>m.start>=x.d).sort((a,b)=>(a.tid===tid?0:1)-(b.tid===tid?0:1)||a.start.localeCompare(b.start))[0];
  if(after)return {k:'ok',m:after};if(ms.some(m=>m.start<x.d&&!m.legacy||m.start<x.d))return {k:'old',m:ms[ms.length-1]};return {k:x.done?'fail':'wait'}}
function sidePanel(tid){const ym=payYm,mo=Number(ym.slice(5)),ots=otList(tid,ym),pk=pkgItems(ym).filter(x=>x.who===tid),f=x=>`${Number(x.d.slice(5,7))}/${Number(x.d.slice(8))}`;
  return `<div class="sidecol"><div class="card side"><div><b>${mo}월 OT · 체험</b> <span class="muted">${ots.length}건</span>${(()=>{const rs=ots.map(x=>otResult(x,tid)),ok=rs.filter(r=>r.k==='ok').length,fl=rs.filter(r=>r.k==='fail').length;return ots.length?` <span class="muted">· 등록 완료 ${ok} · 등록 실패 ${fl}</span>`:''})()}${ots.length?`<table class="ledger mini"><tbody>${ots.map(x=>{const r=otResult(x,tid);return `<tr class="${x.done?'':'dim'}"><td>${f(x)} ${x.h}:${pad(x.min)}</td><td><b>${r.m?mlink(r.m,x.name):esc(x.name)}</b> <span class="tag ${x.type==='ot'?'go':'pk'}">${x.type==='ot'?'OT':'체험'}</span></td><td class="n">${r.k==='ok'?`<span class="tag otok" title="${esc(r.m.start)} 결제 · ${esc(tName(r.m.tid))}">등록 완료${r.m.tid!==tid?' · '+esc(tName(r.m.tid)):''}</span>`:r.k==='old'?'<span class="tag" title="OT 전부터 회원권이 있던 회원">기존 회원</span>':r.k==='fail'?'<span class="tag otfail">등록 실패</span>':'<small class="muted">예정</small>'}</td></tr>`}).join('')}</tbody></table>`:'<p class="muted" style="margin:6px 0 0">이번 달 OT·체험이 없어요.</p>'}</div>
  <div><b>${mo}월 배정받은 패키지</b> <span class="muted">${pk.length}건 · ${pk.reduce((a,x)=>a+x.m.count,0)}회</span>${pk.length?`<table class="ledger mini"><tbody>${pk.map(x=>`<tr><td>${f({d:x.m.start})}</td><td><b>${mlink(x.m)}</b></td><td class="n">${x.m.count}회${x.on?' <span class="tag go">매출 적용</span>':''}</td></tr>`).join('')}</tbody></table>`:'<p class="muted" style="margin:6px 0 0">이번 달 배정받은 패키지가 없어요.</p>'}</div></div>
  <div class="card side exp">${(()=>{const ex=expiredList(tid,ym);return `<div><b>${mo}월 만료 · 재등록 안 함</b> <span class="muted">${ex.length}명</span>${ex.length?`<table class="ledger mini"><tbody>${ex.map(x=>`<tr><td>${Number(x.d.slice(5,7))}/${Number(x.d.slice(8))}</td><td><b>${mlink(x.m)}</b></td><td class="n">${x.m.count}회${x.m.churn?` <span class="tag end">재등록 불가</span>`:''}</td></tr>`).join('')}</tbody></table>`:'<p class="muted" style="margin:6px 0 0">이번 달 만료된 회원이 없어요.</p>'}</div>`})()}</div></div>`}
function simCard(tid,p){if(p.noRate)return `<div class="card sim" id="simc"><b>이번 달 예상 정산</b><p class="muted" style="margin:0">내 비율을 넣고 계산하기를 누르면 예약 ${p.planN}회 포함 예상 정산금이 나와요.</p></div>`;const rr=p.rateRev+p.planRate,fx=p.fixedPay+p.planFixed,pay=rr*p.rate/100+fx+p.sup;
  return `<div class="card sim" id="simc" data-tid="${esc(tid)}"><b>이번 달 예상 정산</b><p class="muted" style="margin:0">진행한 수업 <b>${p.n}회</b> + 잡혀 있는 예약 <b>${p.planN}회</b>를 모두 진행하면 · 위 비율 ${p.rate}% 기준</p>
  <div class="simout"><div class="simrow"><span>예상 정산금</span><b class="big">${won(pay)}</b></div><p class="muted" style="margin:0">수업 ${won(rr)} × ${p.rate}%${fx?` + 패키지 ${won(fx)}`:''}${p.sup?` + 영업 지원금 ${won(p.sup)}`:''}</p></div></div>`}
function simRun(){}
document.addEventListener('input',e=>{if(e.target.closest&&e.target.closest('#simc'))simRun();
  if(e.target.dataset&&e.target.dataset.rtext!=null)reconText=e.target.value;
  if(e.target.dataset&&e.target.dataset.lsearch!=null){const q=e.target.value.trim().toLowerCase(),tb=e.target.closest('details').querySelector('[data-ltable]');let sum=0;
    tb.querySelectorAll('tbody tr').forEach(r=>{const on=!q||r.dataset.q.includes(q);r.hidden=!on;if(on)sum+=Number(r.cells[4].textContent.replace(/[^\d-]/g,''))||0});tb.querySelector('[data-lsum]').textContent=won(sum)}});

function renderSetup(){
  if(document.activeElement!==$('gin'))$('gin').value=cfg.name||'';
  const dis=canWrite?'':'disabled';
  $('tlist').innerHTML=cfg.trainers.length?cfg.trainers.map((t,i)=>`<div class="tr"><button class="sw" data-col="${esc(t.id)}" style="background:${okColor(t.color)}" aria-label="색 바꾸기" ${dis}></button><span>${esc(t.name)}${Object.entries(claims).some(([u,c])=>c&&c.tid===t.id)?` <span class="lk on">계정 연결됨</span> <button class="b sm" data-unclaim="${esc(t.id)}" ${dis}>연결 해제</button>`:' <span class="lk">미연결</span>'}</span><span>${i?`<button class="b" data-up="${esc(t.id)}" aria-label="앞으로" ${dis}>↑</button>`:''}</span><button class="b dan" data-rm="${esc(t.id)}" ${dis}>삭제</button></div>`).join('')
    :'<p class="muted">아직 트레이너가 없어요.</p>';
}

// ---------- monthly goals ----------
let gEdit=null;const gOpen=new Set();
function goalDoc(tid){
  if(!live||!uid)return null;
  if(!isAdmin){const c=pays[uid];return c&&c.tid===tid?{path:'pay/'+uid,cur:c}:null}
  const l=linkOf(tid);return l?{path:'pay/'+l[0],cur:l[1]}:{path:'pay/t-'+tid,cur:pays['t-'+tid]};
}
function goalsFor(tid,ym){const g=goalDoc(tid);const v=g&&g.cur&&g.cur.goals&&g.cur.goals[ym];return (v&&typeof v==='object')?v:{}}
function saveGoal(tid,ym,field,val){
  const g=goalDoc(tid);if(!g)return;const cur=g.cur||{tid,sales:{}};
  const goals={...(cur.goals||{})},m={...(goals[ym]||{})};if(val==null)delete m[field];else m[field]=val;goals[ym]=m;
  const data={...cur,tid:cur.tid||tid,sales:cur.sales||{},goals};pays[g.path.slice(4)]=data;changed();writeDoc(g.path,data);
}
function level(p){return p>=100?['win','목표 달성']:p>=80?['hot','막판 스퍼트']:p>=50?['mid','절반 돌파']:p>0?['go','출발']:['go','시작 전']}
function daysLeft(ym){const today=key(new Date()),last=lastDay(ym);if(today>last)return 0;const from=today.slice(0,7)===ym?today:ym+'-01';return Math.round((fromKey(last)-fromKey(from))/864e5)+1}
function goalProgress(tid,ym){
  const p=payFor(tid,ym),from=ym+'-01',to=lastDay(ym);
  const planned=(compute().sessions[tid]||[]).filter(s=>s.date>=from&&s.date<=to).length;
  const salesAuto=p.salesManual==null;return {done:p.n,planned,sales:p.sales,salesAuto};
}
function gaugeHtml(o){
  const p=o.goal?Math.round(o.val/o.goal*100):0,[lc,lt]=level(p),w=Math.min(100,p),gw=o.goal?Math.min(100,Math.round(o.ghost/o.goal*100)):0;
  return `<div class="gauge${gOpen.has(o.field)?' open':''}" data-gf="${o.field}"><div class="gtop"><span class="gtitle">${o.title}</span><span class="badge ${lc}">${lt}</span></div>
  <div class="gpct">${o.amount?`${esc(o.valText)}<small>/ 목표 ${esc(o.goalText)}</small>`:`${p}%<small>${esc(o.valText)} / ${esc(o.goalText)}</small>`}</div>
  <div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${w}" aria-label="${o.title} 달성률">${gw>w?`<div class="ghost" style="width:${gw}%"></div>`:''}<div class="fill" style="width:0%" data-w="${w}"></div><span class="mk" style="left:50%"></span></div>
  <p class="gnote">${o.note}</p>${o.cmp||''}<div class="gset"><button class="b sm" data-gedit="${o.field}">목표 바꾸기</button></div></div>`;
}
function goalInput(field,label,unit,val){return `<div class="gauge"><div class="gtop"><span class="gtitle">${label} 목표</span></div><div class="gset"><input type="number" min="0" inputmode="numeric" id="g-${field}" value="${val?esc(val):''}" step="any" placeholder="${field==='classes'?'예: 120':'예: 500'}" aria-label="${label} 목표"><span>${unit}</span><button class="b sm pri" data-gsave="${field}">저장</button>${val?`<button class="b sm" data-gcancel>취소</button>`:''}</div><p class="gnote">${field==='classes'?'이번 달 진행할 수업 횟수를 정해요.':'이번 달 매출 목표예요. 매출을 직접 넣기 전에는 신규 등록 회원권 금액으로 자동 계산돼요.'}</p></div>`}
function prevYmOf(ym){const [y,m]=ym.split('-').map(Number);return m===1?`${y-1}-12`:`${y}-${pad(m-1)}`}
function cmpLine(tid,ym,field,cur){const pv=prevYmOf(ym),pp=payFor(tid,pv),pm=Number(pv.slice(5)),today=key(new Date()),isCur=today.slice(0,7)===ym;
  const cut=isCur?pv+'-'+pad(Math.min(Number(today.slice(8)),Number(lastDay(pv).slice(8)))):lastDay(pv);
  let tot,toDate;
  if(field==='classes'){tot=pp.n;toDate=(compute().sessions[tid]||[]).filter(s=>s.done&&s.pkg!==undefined&&s.date>=pv+'-01'&&s.date<=cut).length}
  else{tot=pp.sales;toDate=pp.salesManual!=null||!isCur?tot:salesLines(tid,pv).filter(x=>!x.adj&&x.date<=cut).reduce((a,x)=>a+x.amt,0)}
  if(!tot&&!toDate)return `<p class="gcmp">${pm}월 기록이 없어 비교할 게 없어요</p>`;
  const d=cur-toDate,f=v=>field==='classes'?Math.abs(Math.round(v))+'회':won(Math.abs(v)),lbl=isCur?'같은 날 대비':'지난달보다';
  return `<p class="gcmp"><span>${pm}월 전체 ${field==='classes'?tot+'회':won(tot)}</span> · ${lbl} ${Math.round(d)===0?'<b>같아요</b>':`<b class="${d>0?'up':'dn'}">${d>0?'▲':'▼'} ${f(d)} ${d>0?'많아요':'적어요'}</b>`}</p>`}
function renderGoals(t){
  const ym=sel.slice(0,7),el=$('goals');
  if(!live){el.innerHTML='';return}
  if(!goalDoc(t.id)){el.innerHTML=`<div class="linkcard"><b>이번 달 목표를 세워볼까요?</b><span class="muted">목표와 달성률은 나와 원장님만 볼 수 있어요. 먼저 이 계정을 ${esc(t.name)}(으)로 연결해 주세요.</span><div><button class="b pri" data-glink="${esc(t.id)}">${esc(t.name)}(으)로 연결</button></div></div>`;return}
  const g=goalsFor(t.id,ym),pr=goalProgress(t.id,ym),dl=daysLeft(ym),past=key(new Date())>lastDay(ym);
  let h='';
  if(!g.sales||gEdit==='sales')h+=goalInput('sales','매출','만원',g.sales?g.sales/10000:'').replace(/<\/div>$/,cmpLine(t.id,ym,'sales',pr.sales)+'</div>');
  else{const rem=g.sales-pr.sales;
    h+=gaugeHtml({amount:true,field:'sales',title:`${Number(ym.slice(5))}월 매출`,val:pr.sales,ghost:0,goal:g.sales,valText:won(pr.sales),goalText:won(g.sales),cmp:cmpLine(t.id,ym,'sales',pr.sales),
      note:(rem<=0?'목표 달성! ':`목표까지 ${won(rem)} 남았어요. `)+(pr.salesAuto?'(신규 등록 회원권 기준 자동 계산)':'(정산 탭에 입력한 매출 기준)')})}
  el.innerHTML=`<div class="goals">${h}</div>`;
  requestAnimationFrame(()=>requestAnimationFrame(()=>el.querySelectorAll('.fill[data-w]').forEach(f=>f.style.width=f.dataset.w+'%')));
}
$('goals').addEventListener('click',e=>{const b=e.target.closest('button');if(!b){const g=e.target.closest('.gauge[data-gf]');if(g&&!e.target.closest('input')){const f=g.dataset.gf;if(gOpen.has(f))gOpen.delete(f);else gOpen.add(f);g.classList.toggle('open')}return}const t=cfg.trainers.find(x=>x.id===me);if(!t)return;const ym=sel.slice(0,7);
  if(b.dataset.glink){if(!uid)return;if(!isAdmin){claimTrainer(b.dataset.glink);return}const data={...(pays[uid]||{}),tid:b.dataset.glink,sales:(pays[uid]&&pays[uid].sales)||{}};pays[uid]=data;writeDoc('pay/'+uid,data);changed()}
  if(b.dataset.gedit){gEdit=b.dataset.gedit;render();const i=$('g-'+gEdit);if(i)i.focus()}
  if(b.dataset.gcancel!=null){gEdit=null;render()}
  if(b.dataset.gsave){const f=b.dataset.gsave,v=f==='sales'?Math.round(num($('g-'+f).value)*10000):Math.round(num($('g-'+f).value));gEdit=null;saveGoal(t.id,ym,f,v>0?v:null)}
});
$('goals').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id&&e.target.id.startsWith('g-')){e.preventDefault();const b=e.target.parentElement.querySelector('[data-gsave]');if(b)b.click()}});

// ---------- writes ----------
function writeDoc(path,data,del){
  if(!live)return Promise.resolve(true);
  const col=String(path).split('/')[0];
  queues[path]=(queues[path]||Promise.resolve()).then(()=>del?db.doc(path).delete():db.doc(path).set(data)).then(()=>true).catch(err=>{
    let msg;
    if(err&&err.code==='invalid_argument'){msg='이 내용을 저장할 권한이 없어요. 원장님께 계정 권한을 확인해 달라고 해 주세요.'}
    else if(err&&err.code==='quota_exceeded')msg='저장 공간이 가득 찼어요. 지난 기록 정리가 필요해요.';
    else if(err&&err.code==='unauthenticated')msg='로그인이 풀렸어요. 페이지를 새로고침한 뒤 다시 로그인해 주세요.';
    else msg='저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
    setNote(msg);toast(msg);
    try{if(db&&typeof db.resync==='function')db.resync(col)}catch(_){}
    return false;
  });
  return queues[path];
}
let renderRaf=0;function changed(){calc=null;if(renderRaf)return;renderRaf=requestAnimationFrame(()=>{renderRaf=0;render()})}
function saveCfg(){writeDoc('gym/config',{name:cfg.name,trainers:cfg.trainers});changed()}
// ---- undo stack + change history ----
let act=null,replaying=false;const undoStack=[];let logs=[];const localLogs=[];
const fmtD=d=>`${Number(d.slice(5,7))}/${Number(d.slice(8))}`;
function beginAction(msg,tid){if(replaying)return;if(act){if(msg&&act.generic){act.msg=msg;act.generic=false}return}
  act={msg:msg||'일정 수정',generic:!msg,tid,days:{},reps:{},mems:{}};queueMicrotask(endAction)}
const memData=m=>{if(!m)return null;const {id,_auto,...r}=m;return JSON.parse(JSON.stringify(r))};
function putMember(id,m){if(!replaying){if(!act)beginAction('',m?m.tid:(members[id]||{}).tid);if(!(id in act.mems))act.mems[id]={id,before:memData(members[id])}}
  if(m){members[id]={id,...m};writeDoc('members/'+id,m)}else{delete members[id];writeDoc('members/'+id,null,true)}calc=null}
function endAction(){const a=act;act=null;if(!a)return;
  Object.values(a.days).forEach(x=>x.after=snapDay(x.date,x.tid));Object.values(a.reps).forEach(x=>x.after=[...(reps[x.tid]||[])]);Object.values(a.mems||{}).forEach(x=>x.after=memData(members[x.id]));
  const ch=Object.values(a.days).some(x=>JSON.stringify(x.before)!==JSON.stringify(x.after))||Object.values(a.reps).some(x=>JSON.stringify(x.before)!==JSON.stringify(x.after))||Object.values(a.mems||{}).some(x=>JSON.stringify(x.before)!==JSON.stringify(x.after));
  if(!ch)return;const e={at:Date.now(),by:me||'',tid:a.tid||me||'',msg:a.msg,days:Object.values(a.days),reps:Object.values(a.reps),mems:Object.values(a.mems||{})};
  undoStack.push(e);if(undoStack.length>50)undoStack.shift();updUndo();writeLog(e)}
function writeLog(e){
  if(!live){localLogs.unshift(e);logs=localLogs;return}
  const day=key(new Date()),id=day+'_'+(uid||'anon').replace(/[^A-Za-z0-9_\-.~:@+]/g,'_');const cur=(logDocs[id]&&logDocs[id].entries)||[];
  const entries=[...cur,e].slice(-200);logDocs[id]={date:day,entries};rebuildLogs();writeDoc('logs/'+id,{date:day,entries})}
let logDocs={};function rebuildLogs(){const all=[];Object.entries(logDocs).forEach(([id,d])=>(d.entries||[]).forEach((e,i)=>all.push({...e,_doc:id,_i:i})));all.sort((a,b)=>b.at-a.at);logs=all;if($('hdlg').open)renderHist()}
function applyState(e,which){(e.days||[]).forEach(x=>{if(x&&x[which])restoreDay(x.date,x.tid,x[which])});(e.reps||[]).forEach(x=>{if(x&&x[which])saveReps(x.tid,x[which])});(e.mems||[]).forEach(x=>{if(x&&x.id)putMember(x.id,x[which])});if((e.mems||[]).length)changed()}
function undoLast(){const e=undoStack.pop();if(!e){toast('되돌릴 작업이 없어요');return}
  replaying=true;try{applyState(e,'before')}finally{replaying=false}updUndo();
  writeLog({at:Date.now(),by:me||'',tid:e.tid,msg:'되돌리기: '+e.msg,days:(e.days||[]).map(x=>({date:x.date,tid:x.tid,before:x.after,after:x.before})),reps:(e.reps||[]).map(x=>({tid:x.tid,before:x.after,after:x.before})),mems:(e.mems||[]).map(x=>({id:x.id,before:x.after,after:x.before}))});
  toast('되돌렸어요: '+e.msg);if(typeof updSelbar==='function')updSelbar()}
function updUndo(){const b=$('undobtn');if(b)b.disabled=!undoStack.length}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&(e.key==='z'||e.key==='Z')){const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))return;if(document.querySelector('dialog[open]'))return;e.preventDefault();undoLast()}});
function renderHist(){const onlyMe=view==='mine'&&me;const list=(onlyMe?logs.filter(e=>e.tid===me):logs).slice(0,100);
  $('hsub').textContent=(onlyMe?tName(me)+'님의 ':'센터 전체 ')+'최근 2주 수정 내역이에요. 항목별로 되돌릴 수 있어요.';
  $('hlist').innerHTML=list.length?list.map((e,i)=>{const d=new Date(e.at);return `<li><div><div class="hm">${esc(e.msg)}</div><div class="hs">${d.getMonth()+1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())} · ${esc(e.by?tName(e.by):'관리자')}</div></div>${canWrite&&(e.days||[]).length+(e.reps||[]).length+(e.mems||[]).length?`<button class="b sm" data-hi="${i}">되돌리기</button>`:''}</li>`}).join(''):'<li><span class="muted">아직 수정 이력이 없어요.</span></li>';
  $('hlist')._list=list}
document.querySelectorAll('[data-hist]').forEach(b=>b.onclick=()=>{renderHist();try{$('hdlg').showModal()}catch(_){$('hdlg').setAttribute('open','')}});
$('hclose').onclick=()=>{try{$('hdlg').close()}catch(_){$('hdlg').removeAttribute('open')}};
$('hlist').addEventListener('click',e=>{const b=e.target.closest('[data-hi]');if(!b)return;const it=($('hlist')._list||[])[Number(b.dataset.hi)];if(!it)return;
  beginAction('이력에서 되돌리기: '+it.msg,it.tid);applyState(it,'before');toast('되돌렸어요: '+it.msg,undoLast);setTimeout(renderHist,0)});
$('undobtn').onclick=undoLast;
function mutDay(date,tid,fn){
  const id=docId(date,tid),cur=docs[id]||{};if(!replaying){if(!act)beginAction('',tid);if(!(id in act.days))act.days[id]={date,tid,before:snapDay(date,tid)}}const s={...(cur.s||{})},off={...(cur.off||{})},mn={...(cur.mn||{})},tm={...(cur.t||{})},ex={x:{...(cur.x||{})},dayoff:!!cur.dayoff,ns:{...(cur.ns||{})},s2:{...(cur.s2||{})},mn2:{...(cur.mn2||{})}};
  fn(s,off,mn,tm,ex);Object.keys(ex.ns).forEach(k=>{if(ex.ns[k]!=='c')delete ex.ns[k]});Object.keys(ex.s2).forEach(k=>{if(!ex.ns[k]||!ex.s2[k])delete ex.s2[k]});Object.keys(ex.mn2).forEach(k=>{if(!ex.s2[k]||!num(ex.mn2[k]))delete ex.mn2[k]});Object.keys(ex.x).forEach(k=>{if(!ex.x[k])delete ex.x[k]});Object.keys(mn).forEach(k=>{if(!s[k]||!num(mn[k]))delete mn[k]});Object.keys(tm).forEach(k=>{if(!s[k]||(tm[k]!=='svc'&&tm[k]!=='own'&&tm[k]!=='ot'&&tm[k]!=='trial'))delete tm[k]});const data={date,month:date.slice(0,7),tid,s,off,mn,t:tm,x:ex.x,dayoff:ex.dayoff,ns:ex.ns,s2:ex.s2,mn2:ex.mn2};
  docs[id]=data;changed();writeDoc('slots/'+id,data);
}
function saveReps(tid,list){if(!replaying){if(!act)beginAction('반복 수업 수정',tid);if(!(tid in act.reps))act.reps[tid]={tid,before:[...(reps[tid]||[])]}}reps[tid]=list;changed();writeDoc('repeats/'+tid,{items:list})}
// 같은 요일·시간에 겹치는 기존 반복 규칙은 새 규칙으로 바꿔 줍니다 (겹치면 옛 규칙이 먼저 잡혀 새 등록이 안 보이던 문제)
function mergeRep(list,nr){const out=[];(list||[]).forEach(r=>{
  if(r.wd===nr.wd&&r.hr===nr.hr){
    if(r.from<=nr.from&&(!r.until||r.until>=nr.from)){if(r.from<nr.from)out.push({...r,until:addDays(nr.from,-1)});return}
    if(r.from>nr.from&&(!nr.until||r.from<=nr.until))return
  }
  out.push(r)});out.push(nr);return out}
function saveSup(tid,val){const v=Math.max(0,Math.round(num(val)*10000));/* 만원 단위 */let path,cur;
  if(!isAdmin){path='pay/'+uid;cur=pays[uid]}else{const l=linkOf(tid);if(l){path='pay/'+l[0];cur=l[1]}else{path='pay/t-'+tid;cur=pays['t-'+tid]}}
  const sup={...((cur&&cur.sup)||{})};if(!v)delete sup[payYm];else sup[payYm]=v;const data={...(cur||{}),tid,sup};pays[path.slice(4)]=data;changed();writeDoc(path,data)}
function saveSales(tid,val){
  let v=val===''?null:Math.max(0,Math.round(num(val)*10000));if(!v)v=null;/* 입력은 만원 단위 (1 = 1만원) */
  let path,cur;
  if(!isAdmin){path='pay/'+uid;cur=pays[uid]}
  else{const l=linkOf(tid);if(l){path='pay/'+l[0];cur=l[1]}else{path='pay/t-'+tid;cur=pays['t-'+tid]}}
  const sales={...((cur&&cur.sales)||{})};if(v==null)delete sales[payYm];else sales[payYm]=v;
  const data={...(cur||{}),tid,sales};pays[path.slice(4)]=data;changed();writeDoc(path,data);
}
function savePolicy(){writeDoc('gym/policy',{base:num(policy.base)||null,baseSet:!!num(policy.base),tiers:policy.tiers||[],vat:policy.vat!==false,...(policy.pkgRate!=null?{pkgRate:policy.pkgRate}:{}),...(policy.pkgPrice!=null?{pkgPrice:policy.pkgPrice}:{})});calc=null;changed()}

// ---------- schedule dialog ----------
function hintFor(name,tid){
  if(!name)return '';const m=latestFor(tid,name);
  if(!m)return '';
  const r=remainOf(m);const nr=editing&&nearInfo(tid,editing.date,editing.hr);return `회원권 ${m.count}회 중 소진 ${r.used} · 예약 ${r.booked} · 잔여 ${r.remain}회`+(nr?` · 이 수업은 ${nr.cls==='last'?'마지막 수업이에요. 재등록 상담하기 좋은 날!':nr.tip}`:'');
}
function confirmOff(){return true}
function openCell(td,tidOv){
  if(!td||!td.dataset.d||!canWrite)return;
  const t=cfg.trainers.find(x=>x.id===(tidOv||me));if(!t)return;
  const date=td.dataset.d,hr=Number(td.dataset.h),c=cell(date,t.id,hr);
  if(c.kind==='blocked'){const lab=c.day?`${fmtD(date)} 하루 전체 OFF를 풀까요?`:`${fmtD(date)} ${hr}시 OFF를 풀까요?`;
    if(confirmOff(lab)){beginAction(`${fmtD(date)} ${c.day?'OFF 해제':hr+'시 OFF 해제'}`,t.id);mutDay(date,t.id,(s,off,mn,tm,ex)=>{if(c.day){ex.dayoff=false;ex.x={}}else delete ex.x[hr]});render();toast('OFF를 풀었어요',undoLast)}return}
  editing={date,hr,tid:t.id,c,min:c.name?c.min:(c.kind==='off'&&c.rep?num(c.rep.mn):defMin()),type:c.name?c.type:(c.kind==='off'&&c.rep&&(c.rep.t==='svc'||c.rep.t==='own'||c.rep.t==='ot'||c.rep.t==='trial')?c.rep.t:'')};
  const y=fromKey(date);
  $('dtitle').textContent=`${y.getMonth()+1}월 ${y.getDate()}일 (${WD[y.getDay()]}) ${hr}:00`;
  $('dname').value=c.name||(c.kind==='off'?c.rep.name:'');
  $('dhint').textContent=hintFor($('dname').value.trim(),t.id);$('dtotal').value='';$('dcount').value='';$('dpkg').checked=false;$('dfee').value='';$('dtotal').hidden=false;showReg();
  $('drep').checked=false;$('drepw').hidden=!!c.rep;
  let sub='',btn='';
  if(c.rep){sub=`매주 ${WD[y.getDay()]}요일 ${hr}시 반복 수업 (${esc(c.rep.name)})`+(c.kind==='off'?' · 이 날은 쉬어요':c.kind==='one'?' · 이 날만 바뀐 상태':'');
    btn=`<button class="b pri" type="submit">이 날만 이 이름으로 저장</button>`+
      (c.kind!=='off'?`<button class="b dan" type="button" data-a="skip">이 날만 삭제</button>`:'')+
      (c.kind!=='rep'?`<button class="b" type="button" data-a="restore">반복대로 되돌리기</button>`:'')+
      `<button class="b dan" type="button" data-a="stop">이 날부터 반복 끝내기</button><button class="b" type="button" data-a="x">닫기</button>`;
    $('dbtns').className='dl col';
  }else{sub='';
    btn=(c.name?`<button class="b dan" type="button" data-a="clear">삭제</button>`:'')+`<button class="b" type="button" data-a="x">취소</button><button class="b pri" type="submit">저장</button>`;
    $('dbtns').className='dl';}
  if(c.name&&!c.type)btn=(c.ns?`<div class="nsrow"><b>No show 처리됨</b><span class="muted">수업한 걸로 차감돼요</span><button class="b sm" type="button" data-a="nsoff">해제</button>
      <div class="s2row"><input id="ds2" list="mlist" placeholder="이 시간에 다른 회원 추가" value="${esc(c.extra?c.extra.name:'')}" autocomplete="off"><button class="b sm pri" type="button" data-a="s2save">${c.extra?'바꾸기':'추가'}</button>${c.extra?'<button class="b sm dan" type="button" data-a="s2del">빼기</button>':''}</div></div>`
      :`<div class="nsrow"><button class="b sm" type="button" data-a="nsc" title="수업한 걸로 쳐서 횟수 차감·정산에 넣고, 이 시간에 다른 회원을 넣을 수 있어요">No show 처리</button></div>`)+btn;
  $('dsub').innerHTML=sub;$('dbtns').innerHTML=btn;renderMins();setTimeout(renderType,0);
  const anyT=isDesk&&!c.name,seen=new Set(),act=[];Object.values(compute().groups).forEach(g=>{const m=g[g.length-1],kk=m.tid+'|'+m.name;if((!anyT&&m.tid!==t.id)||seen.has(kk)||m.xfer)return;const r=remainOf(m);if(r.remain>0){seen.add(kk);act.push({name:m.name,remain:r.remain,tid:m.tid})}});
  act.sort((a,b)=>(a.tid===t.id?0:1)-(b.tid===t.id?0:1)||a.name.localeCompare(b.name));
  $('dtrw').hidden=!anyT;if(anyT){$('dtr').innerHTML=cfg.trainers.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');$('dtr').value=t.id}
  $('dchips').innerHTML=act.map(a=>`<button type="button" data-pick="${esc(a.name)}" data-ptid="${esc(a.tid)}" class="${a.name===$('dname').value?'cur':''}">${esc(a.name)}<small>${anyT?esc(tName(a.tid))+' · ':''}${a.remain}회</small></button>`).join('');
  $('dqlbl').hidden=!act.length;
  try{$('dlg').showModal()}catch(_){$('dlg').setAttribute('open','')}
  if(act.length&&matchMedia('(pointer:coarse)').matches){const b=$('dchips').querySelector('button');if(b)b.focus()}else $('dname').focus();
}
const closeDlg=()=>{try{$('dlg').close()}catch(_){$('dlg').removeAttribute('open')}editing=null};
const effTid=()=>editing&&!$('dtrw').hidden&&$('dtr').value?$('dtr').value:editing&&editing.tid;
function showReg(){if(!editing)return;const v=$('dname').value.trim();$('dreg').hidden=!v||!!editing.type||!!latestFor(effTid(),v);const msg=$('dregmsg'),same=v===((editing.c&&editing.c.name)||'');msg.classList.remove('need');msg.querySelector('span').textContent=(same?'이미 입력된 수업이에요. 지금 회원권을 같이 등록하면 횟수 차감과 정산이 자동으로 돼요.':'PT 수업은 회원권을 같이 입력해야 저장돼요. 결제 금액과 횟수를 넣어 주세요. (OT·체험·서비스는 회원권 없이 저장돼요)')+(!isAdmin&&!isDesk?' · 트레이너가 등록한 수강권은 원장님 승인 후 반영돼요.':'')}
function renderType(){if(!editing)return;const ty=editing.type;
  $('dtypes').querySelectorAll('button').forEach(b=>{const on=b.dataset.ty===ty;b.classList.toggle('on',on);b.setAttribute('aria-checked',on)});$('dsub2').hidden=true;
  const own=ty==='own';$('downl').hidden=!own;$('downs').hidden=!own;$('dchips').hidden=own;$('dqlbl').hidden=own||!$('dchips').children.length;
  $('dname').placeholder=own?'직접 쓰기 (예: 데스크 근무)':'회원 이름';$('dname').removeAttribute('list');if(!own)$('dname').setAttribute('list','mlist');
  $('dhint').textContent=own?'개인 일정은 스케줄에만 표시되고 수업 수·정산에는 들어가지 않아요.':ty==='svc'?'서비스 수업은 회원권의 "서비스 횟수"에서만 차감돼요. 금액은 0원이라 수업 매출·정산·수업 수에는 들어가지 않아요.':ty==='ot'?'OT는 회원권에서 차감되지 않고 수업 수·정산에도 들어가지 않아요.':ty==='trial'?'체험 수업은 회원권에서 차감되지 않고 수업 수·정산에도 들어가지 않아요.':hintFor($('dname').value.trim(),editing.tid);
  showReg()}
$('dtypes').addEventListener('click',e=>{const b=e.target.closest('[data-ty]');if(!b||!editing)return;editing.type=b.dataset.ty;renderType()});
$('dsub2').addEventListener('click',e=>{const b=e.target.closest('[data-ty]');if(!b||!editing)return;editing.type=b.dataset.ty;renderType()});
$('downs').addEventListener('click',e=>{const b=e.target.closest('[data-own]');if(!b||!editing)return;$('dname').value=b.dataset.own;const f=$('dform');if(f.requestSubmit)f.requestSubmit();else f.dispatchEvent(new Event('submit',{cancelable:true}))});
$('dpkg').addEventListener('change',()=>{$('dtotal').hidden=$('dpkg').checked;if($('dpkg').checked)$('dtotal').value=''});
function pkgAutoFill(){if($('mf-kind').value!=='fixed')return;const c=Math.round(num($('mf-count').value));if(c>0&&($('mf-total').value===''||$('mf-total').dataset.auto==='1')){$('mf-total').value=Math.round(c*pkgPrice());$('mf-total').dataset.auto='1'}}
function syncKind(){const pk=$('mf-kind').value==='fixed';pkgAutoFill();$('mf-total').required=!pk;$('mf-nosw').hidden=pk;$('mf-pksw').hidden=!pk;$('mf-feew').hidden=true;$('mf-total').placeholder=pk?'매출 적용할 때만 입력':'예: 660000';$('mf-unit').textContent=pk?`패키지 결제 금액 = 횟수 × ${won(pkgPrice())}(부가세 포함) · 매출 반영은 "매출 적용" 체크 시`:''}
$('mf-kind').addEventListener('change',syncKind);
$('mf-start').addEventListener('change',legacyAuto);
$('mf-count').addEventListener('input',pkgAutoFill);$('mf-total').addEventListener('input',()=>{$('mf-total').dataset.auto='0'});
$('dname').addEventListener('input',()=>{if(!editing)return;const v=$('dname').value.trim();$('dchips').querySelectorAll('[data-pick]').forEach(x=>x.classList.toggle('cur',x.dataset.pick===v));
  if(!$('dtrw').hidden&&v){const ts=[...new Set(Object.values(members).filter(m=>m.name===v&&!m.xfer&&remainOf(m).remain>0).map(m=>m.tid))];if(ts.length===1)$('dtr').value=ts[0]}
  if(!editing.type)$('dhint').textContent=hintFor(v,effTid());showReg()});
$('dtr').addEventListener('change',()=>{if(!editing)return;if(!editing.type)$('dhint').textContent=hintFor($('dname').value.trim(),effTid());showReg()});
$('dform').addEventListener('submit',e=>{e.preventDefault();if(!editing)return;
  const {date,hr,min,type}=editing,v=$('dname').value.trim(),tid=effTid(),moved=tid!==editing.tid;let c=editing.c;let penReq=false;
  const tyl={svc:' [서비스]',ot:' [OT]',trial:' [체험]',own:' [개인 일정]'}[type]||'';
  if(moved){const busy=(editing.batch||[{d:date,h:hr}]).find(x=>{const k=cell(x.d,tid,x.h);return k.name||k.kind==='blocked'});
    if(busy){const k=cell(busy.d,tid,busy.h);$('dhint').textContent=`${tName(tid)} 선생님은 ${fmtD(busy.d)} ${busy.h}시에 ${k.kind==='blocked'?'OFF예요':'이미 '+k.name+' 수업이 있어요'}. 다른 시간이나 선생님을 골라 주세요.`;return}
    c=cell(date,tid,hr)}
  const where=moved?` → ${tName(tid)} 선생님 일정`:'';
  if(v&&!type&&!$('dreg').hidden&&v!==((editing.c&&editing.c.name)||'')){const rt0=fromMan($('dtotal').value),rc0=Math.round(num($('dcount').value));
    if(!(rc0>0&&($('dpkg').checked||rt0>0))){const msg=$('dregmsg');msg.classList.add('need');msg.querySelector('span').textContent=rc0>0?'결제 금액을 넣어 주세요. (패키지 수업이면 아래 "패키지 수업"에 체크)':'PT 수업은 회원권을 먼저 등록해야 저장돼요. 결제 금액과 횟수를 넣어 주세요. OT·체험·서비스라면 위에서 수업 종류를 바꿔 주세요.';
      ($('dpkg').checked||rt0>0?$('dcount'):$('dtotal')).focus();return}}
  if(editing.batch){if(!v){$('dname').focus();return}const em=editing.batch,wk=$('drep').checked;
    beginAction(`${v}${tyl} ${em.length}칸 한 번에 ${wk?'매주 반복 등록':'입력'}`,tid);
    const rt=fromMan($('dtotal').value),rc=Math.round(num($('dcount').value));
    if(!type&&!$('dreg').hidden&&rc>0&&($('dpkg').checked||rt>0)){const id=rid(),fee=Math.round(num($('dfee').value)),m={name:v,tid,total:$('dpkg').checked?0:rt,count:rc,start:em[0].d,created:Date.now(),...($('dpkg').checked?{kind:'fixed',noSales:true}:{}),...(em[0].d<SVC_START?{legacy:true}:{})};penReq=quickAddMember(id,m)}
    if(wk){const seen=new Set(),add=[];em.forEach(x=>{const wd=fromKey(x.d).getDay();if(seen.has(wd+'|'+x.h))return;seen.add(wd+'|'+x.h);add.push({id:rid(),wd,hr:x.h,mn:min,name:v,from:x.d,...(type?{t:type}:{})})});
      let all=[...(reps[tid]||[])];add.forEach(nr=>{all=mergeRep(all,nr)});saveReps(tid,all);
      const clears=em.filter(x=>{const d=docs[docId(x.d,tid)];return d&&((d.s&&d.s[x.h])||(d.off&&d.off[x.h])||(d.x&&d.x[x.h]))});
      if(clears.length){const by={};clears.forEach(x=>(by[x.d]=by[x.d]||[]).push((s,off,mn,tm,ex)=>{delete s[x.h];delete off[x.h];delete ex.x[x.h]}));applyDays(tid,by)}}
    else{const by={};em.forEach(x=>(by[x.d]=by[x.d]||[]).push((s,off,mn,tm)=>{s[x.h]=v;mn[x.h]=min;if(type)tm[x.h]=type;else delete tm[x.h];delete off[x.h]}));applyDays(tid,by)}
    closeDlg();setSelMode(false);toast(`${v} ${em.length}칸을 넣었어요`+(wk?' (매주 반복)':'')+where+(penReq?' · 수강권은 원장님 승인 후 반영돼요':''),undoLast);return}
  beginAction(`${fmtD(date)} ${hr}:${pad(min)} ${v?v+tyl+($('drep').checked&&!c.rep?' 매주 반복 등록':' 저장'):(c.name||'')+' 비우기'}`,tid);
  const rt=fromMan($('dtotal').value),rc=Math.round(num($('dcount').value));
  if(v&&!type&&!$('dreg').hidden&&rc>0&&($('dpkg').checked||rt>0)){const id=rid(),fee=Math.round(num($('dfee').value)),m={name:v,tid,total:$('dpkg').checked?0:rt,count:rc,start:date,created:Date.now(),...($('dpkg').checked?{kind:'fixed',noSales:true}:{}),...(date<SVC_START?{legacy:true}:{})};penReq=quickAddMember(id,m)}
  if(!c.rep&&$('drep').checked&&v){
    saveReps(tid,mergeRep(reps[tid]||[],{id:rid(),wd:fromKey(date).getDay(),hr,mn:min,name:v,from:date,...(type?{t:type}:{})}));
    const cur=docs[docId(date,tid)];
    if(cur&&((cur.s&&cur.s[hr])||(cur.off&&cur.off[hr])||(cur.x&&cur.x[hr])))mutDay(date,tid,(s,off,mn,tm,ex)=>{delete s[hr];delete off[hr];delete ex.x[hr]});
  }else if(c.rep){
    if(!v)mutDay(date,tid,(s,off)=>{delete s[hr];off[hr]=true});
    else if(v===c.rep.name&&min===num(c.rep.mn)&&type===(c.rep.t||''))mutDay(date,tid,(s,off)=>{delete s[hr];delete off[hr]});
    else mutDay(date,tid,(s,off,mn,tm)=>{s[hr]=v;mn[hr]=min;if(type)tm[hr]=type;else delete tm[hr];delete off[hr]});
  }else mutDay(date,tid,(s,off,mn,tm)=>{if(v){s[hr]=v;mn[hr]=min;if(type)tm[hr]=type;else delete tm[hr]}else delete s[hr]});
  closeDlg();if(penReq&&!(moved&&v))toast('수강권 등록을 요청했어요. 원장님 승인 후 반영돼요.');if(moved&&v)toast(`${v} ${fmtD(date)} ${hr}:${pad(min)}${where}에 넣었어요`+(penReq?' · 수강권은 원장님 승인 후 반영돼요':''),undoLast)});
$('dbtns').addEventListener('click',e=>{const a=e.target.dataset.a;if(!a||!editing)return;const {date,hr,tid,c}=editing;
  if(editing.batch){if(a==='boff'){const em=editing.batch;closeDlg();$('seloff').onclick()}else closeDlg();setSelMode(false);return}
  if(a!=='x')beginAction(`${fmtD(date)} ${hr}시 ${c.name||(c.rep&&c.rep.name)||''} ${({nsc:'노쇼 처리',nsoff:'노쇼 해제',s2save:'같은 시간 다른 회원 '+(($('ds2')||{}).value||''),s2del:'같은 시간 다른 회원 지우기',clear:'비우기',skip:'이 날 쉬기',restore:'반복대로 되돌리기',stop:'반복 끝내기'})[a]||''}`,tid);
  if(a==='clear')mutDay(date,tid,(s,off,mn,tm,ex)=>{delete s[hr];delete ex.ns[hr];delete ex.s2[hr]});
  if(a==='skip')mutDay(date,tid,(s,off,mn,tm,ex)=>{delete s[hr];off[hr]=true;delete ex.ns[hr];delete ex.s2[hr]});
  if(a==='nsc'||a==='nsoff')mutDay(date,tid,(s,off,mn,tm,ex)=>{if(a==='nsoff'){delete ex.ns[hr];delete ex.s2[hr]}else ex.ns[hr]='c'});
  if(a==='s2save'){const v=$('ds2').value.trim();mutDay(date,tid,(s,off,mn,tm,ex)=>{if(v){ex.s2[hr]=v;ex.mn2[hr]=editing.min}else delete ex.s2[hr]})}
  if(a==='s2del')mutDay(date,tid,(s,off,mn,tm,ex)=>{delete ex.s2[hr]});
  if(a==='restore')mutDay(date,tid,(s,off)=>{delete s[hr];delete off[hr]});
  if(a==='stop'){const r=c.rep;const list=(reps[tid]||[]).map(x=>x.id===r.id?{...x,until:addDays(date,-1)}:x).filter(x=>!x.until||x.until>=x.from);saveReps(tid,list);
    const cur=docs[docId(date,tid)];if(cur&&(cur.off||{})[hr])mutDay(date,tid,(s,off)=>{delete off[hr]})}
  closeDlg()});

// ---------- events ----------
document.querySelectorAll('[data-mv]').forEach(b=>b.onclick=()=>{const n=Number(b.dataset.mv);
  if(view==='board')sel=addDays(sel,n);else if(mode==='week')sel=addDays(sel,7*n);else{const d=fromKey(sel);sel=key(new Date(d.getFullYear(),d.getMonth()+n,1))}
  render()});
document.querySelectorAll('[data-today]').forEach(b=>b.onclick=()=>{sel=key(new Date());render()});
document.querySelectorAll('[data-pm]').forEach(b=>b.onclick=()=>{payYm=shiftYm(payYm,Number(b.dataset.pm));memYm=payYm;render()});
$('bpick').onchange=e=>{if(e.target.value){sel=e.target.value;render()}};
$('vw').onclick=()=>{mode='week';if(location.hash==='#members')location.hash='#mine';else render()};
$('t-as').onclick=()=>{asTrainer=!asTrainer;render();toast(asTrainer?'트레이너가 보는 화면이에요':'원장 화면으로 돌아왔어요')};
// ---- multi-select: drag a range, move together, bulk delete ----
let selMode=false;const pick=new Set();let sg=null;
function setSelMode(on){selMode=on;pick.clear();document.body.classList.toggle('selmode',on);$('vsel').classList.toggle('on',on);$('vsel').setAttribute('aria-pressed',on);if(on&&mode!=='week'){mode='week'}updSelbar();render()}
function updSelbar(){$('selbar').hidden=!selMode||view!=='mine';const t=cfg.trainers.find(x=>x.id===me);const n=t?[...pick].filter(k=>{const [d,h]=k.split('|');return cell(d,t.id,Number(h)).name}).length:0;
  const allN=pick.size,blkN=t?[...pick].filter(k=>{const [d,h]=k.split('|');return cell(d,t.id,Number(h)).kind==='blocked'}).length:0;
  const emN=t?[...pick].filter(k=>{const [d,h]=k.split('|'),c=cell(d,t.id,Number(h));return !c.name&&c.kind!=='blocked'}).length:0;
  $('seladd').disabled=!emN;$('seladd').textContent=emN?`빈칸 ${emN}개 입력`:'입력';
  $('seloff').disabled=!allN;$('seloff').textContent=allN&&blkN===allN?'OFF 풀기':'OFF';
  $('selcount').textContent=allN?`${allN}칸 선택`+(n?` · 수업 ${n}개`:''):'선택 없음';$('seldel').disabled=!n;$('seldel').textContent='삭제';delete $('seldel').dataset.sure;$('selhint').hidden=!!pick.size}
function toggleDayOff(date){const t=cfg.trainers.find(x=>x.id===me);if(!t||!canWrite)return;const was=!!(docs[docId(date,t.id)]||{}).dayoff;
  beginAction(`${fmtD(date)} ${was?'OFF 해제':'하루 전체 OFF'}`,t.id);mutDay(date,t.id,(s,off,mn,tm,ex)=>{ex.dayoff=!was;if(was)ex.x={}});render();
  const hid=HOURS.filter(h=>{const d=docs[docId(date,t.id)]||{};return (d.s||{})[h]||(repAt(date,t.id,h)&&!(d.off||{})[h])}).length;
  toast(was?`${fmtD(date)} OFF를 풀었어요`:`${fmtD(date)}을 OFF로 바꿨어요`+(!was&&hid?` (적어 둔 ${hid}개는 숨겨 두고, 풀면 다시 보여요)`:''),undoLast)}
document.addEventListener('click',e=>{const th=e.target.closest('#wk th[data-day]');if(th&&view==='mine'&&!selMode)toggleDayOff(th.dataset.day)});
$('vsel').onclick=()=>setSelMode(!selMode);
$('seldone').onclick=()=>setSelMode(false);
$('selclear').onclick=()=>setSelMode(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selMode&&!document.querySelector('dialog[open]'))setSelMode(false)});
function filledSel(tid){return [...pick].map(k=>{const [d,h]=k.split('|');return {d,h:Number(h),c:cell(d,tid,Number(h))}}).filter(x=>x.c.name)}
function applyDays(tid,fnByDay){Object.entries(fnByDay).forEach(([d,fns])=>mutDay(d,tid,(s,off,mn,tm,ex)=>fns.forEach(f=>f(s,off,mn,tm,ex))))}
function emptyPicked(tid){return [...pick].map(k=>{const [d,h]=k.split('|');return {d,h:Number(h)}}).filter(x=>{const c=cell(x.d,tid,x.h);return !c.name&&c.kind!=='blocked'}).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:a.h-b.h)}
$('seladd').onclick=()=>{const t=cfg.trainers.find(x=>x.id===me);if(!t||!canWrite)return;const em=emptyPicked(t.id);if(!em.length)return;
  openCell({dataset:{d:em[0].d,h:String(em[0].h)}});if(!editing)return;editing.batch=em;
  const days=[...new Set(em.map(x=>x.d))];
  $('dtitle').textContent=`빈칸 ${em.length}개에 한 번에 넣기`;
  $('dsub').textContent=days.map(d=>{const y=fromKey(d),hs=em.filter(x=>x.d===d).map(x=>x.h);return `${y.getMonth()+1}/${y.getDate()}(${WD[y.getDay()]}) ${hs.length>1?hs[0]+'~'+(hs.at(-1)+1)+'시':hs[0]+'시'}`}).join(' · ');
  $('drepw').hidden=false;$('drep').checked=false;$('dbtns').className='dl';
  $('dbtns').innerHTML=`<button class="b" type="button" data-a="x">취소</button><button class="b" type="button" data-a="boff">OFF로 막기</button><button class="b pri" type="submit">${em.length}칸에 넣기</button>`};
$('dlg').addEventListener('close',()=>{if(selMode&&!document.querySelector('dialog[open]')&&emptyPicked((cfg.trainers.find(x=>x.id===me)||{}).id).length===pick.size)setSelMode(false)});
$('seloff').onclick=()=>{const t=cfg.trainers.find(x=>x.id===me);if(!t||!canWrite||!pick.size)return;
  const keys=[...pick].map(k=>{const [d,h]=k.split('|');return {d,h:Number(h)}});const allBlk=keys.every(x=>cell(x.d,t.id,x.h).kind==='blocked');
  beginAction(`${keys.length}칸 ${allBlk?'OFF 풀기':'OFF'}`,t.id);
  const by={};keys.forEach(x=>(by[x.d]=by[x.d]||[]).push((s,off,mn,tm,ex)=>{if(allBlk){if(ex.dayoff){ex.dayoff=false;HOURS.forEach(h=>ex.x[h]=true)}delete ex.x[x.h]}else ex.x[x.h]=true}));
  applyDays(t.id,by);pick.clear();updSelbar();render();toast(`${keys.length}칸을 ${allBlk?'다시 열었어요':'OFF로 바꿨어요'}`,undoLast)};
$('seldel').onclick=()=>{const t=cfg.trainers.find(x=>x.id===me);if(!t||!canWrite)return;const items=filledSel(t.id);if(!items.length)return;
  beginAction(`${items.length}개 수업 삭제 (${[...new Set(items.map(x=>x.c.name))].slice(0,3).join(', ')}${items.length>3?' 등':''})`,t.id);
  const by={};items.forEach(x=>{(by[x.d]=by[x.d]||[]).push((s,off)=>{if(x.c.kind==='rep')off[x.h]=true;else delete s[x.h]})});applyDays(t.id,by);
  const reps=items.filter(x=>x.c.kind==='rep').length;pick.clear();updSelbar();render();
  toast(`${items.length}개 수업을 지웠어요`+(reps?` (반복 ${reps}개는 이 날만)`:''),undoLast)};
function groupMove(tid,dd,dh){const items=filledSel(tid);if(!items.length)return;const moving=new Set(items.map(x=>x.d+'|'+x.h));
  const tg=items.map(x=>({...x,td:addDays(x.d,dd),th:x.h+dh}));
  if(tg.some(x=>x.th<HOURS[0]||x.th>HOURS.at(-1))){toast('운영 시간(6~23시) 밖으로는 옮길 수 없어요');return}
  if(tg.some(x=>cell(x.td,tid,x.th).kind==='blocked')){toast('OFF로 막아 둔 시간이 있어요');return}
  const clash=tg.find(x=>cell(x.td,tid,x.th).name&&!moving.has(x.td+'|'+x.th));if(clash){toast(`${clash.td.slice(5).replace('-','/')} ${clash.th}시에 이미 수업이 있어요`);return}
  beginAction(`${items.length}개 수업 함께 옮기기`,tid);
  const by={};const add=(d,f)=>(by[d]=by[d]||[]).push(f);
  tg.forEach(x=>add(x.d,(s,off)=>{if(x.c.kind==='rep')off[x.h]=true;else delete s[x.h]}));
  tg.forEach(x=>add(x.td,(s,off,mn,tm)=>{s[x.th]=x.c.name;mn[x.th]=x.c.min;if(x.c.type)tm[x.th]=x.c.type;else delete tm[x.th];delete off[x.th]}));
  applyDays(tid,by);pick.clear();tg.forEach(x=>pick.add(x.td+'|'+x.th));updSelbar();render();
  const lab=[dd?`${Math.abs(dd)}일 ${dd>0?'뒤':'앞'}`:'',dh?`${Math.abs(dh)}시간 ${dh>0?'뒤':'앞'}`:''].filter(Boolean).join(' ');
  toast(`${items.length}개 수업을 ${lab}로 옮겼어요`,()=>{undoLast();pick.clear();items.forEach(x=>pick.add(x.d+'|'+x.h));updSelbar();render()})}
const tdAt=(x,y)=>{const el=document.elementFromPoint(x,y);return el&&el.closest?el.closest('#wk td.c'):null};
const dayDiff=(a,b)=>Math.round((fromKey(b)-fromKey(a))/864e5);
function rectKeys(a,b,tid){const d0=a.dataset.d<b.dataset.d?a.dataset.d:b.dataset.d,d1=a.dataset.d<b.dataset.d?b.dataset.d:a.dataset.d,h0=Math.min(+a.dataset.h,+b.dataset.h),h1=Math.max(+a.dataset.h,+b.dataset.h),out=[];
  for(let d=d0;d<=d1;d=addDays(d,1))for(let h=h0;h<=h1;h++)out.push(d+'|'+h);return out}
$('wk').addEventListener('pointerdown',e=>{if(!selMode||e.button>0)return;const td=e.target.closest('td.c');if(!td||!td.dataset.d)return;const t=cfg.trainers.find(x=>x.id===me);if(!t)return;
  e.preventDefault();const k=td.dataset.d+'|'+td.dataset.h,filled=!!cell(td.dataset.d,t.id,+td.dataset.h).name;
  sg={tid:t.id,start:td,cur:td,moved:false,kind:pick.has(k)&&filled&&canWrite?'move':'select',base:new Set(pick)};try{td.releasePointerCapture&&td.releasePointerCapture(e.pointerId)}catch(_){}});
window.addEventListener('pointermove',e=>{if(!sg)return;const td=tdAt(e.clientX,e.clientY);if(!td||td===sg.cur)return;sg.cur=td;sg.moved=true;e.preventDefault();
  document.querySelectorAll('#wk td.drop').forEach(n=>n.classList.remove('drop'));
  if(sg.kind==='select'){pick.clear();sg.base.forEach(k=>pick.add(k));rectKeys(sg.start,td,sg.tid).forEach(k=>pick.add(k));
    document.querySelectorAll('#wk td.c').forEach(c=>c.classList.toggle('sel',pick.has(c.dataset.d+'|'+c.dataset.h)));updSelbar()}
  else{const dd=dayDiff(sg.start.dataset.d,td.dataset.d),dh=td.dataset.h-sg.start.dataset.h;
    filledSel(sg.tid).forEach(x=>{const c=document.querySelector(`#wk td.c[data-d="${addDays(x.d,dd)}"][data-h="${x.h+dh}"]`);if(c)c.classList.add('drop')})}});
window.addEventListener('pointerup',()=>{if(!sg)return;const g=sg;sg=null;document.querySelectorAll('#wk td.drop').forEach(n=>n.classList.remove('drop'));
  const k=g.start.dataset.d+'|'+g.start.dataset.h;
  if(!g.moved){if(pick.has(k))pick.delete(k);else pick.add(k);updSelbar();render();return}
  if(g.kind==='move'){const dd=dayDiff(g.start.dataset.d,g.cur.dataset.d),dh=g.cur.dataset.h-g.start.dataset.h;if(dd||dh)groupMove(g.tid,dd,dh)}
  else{render();if(pick.size&&canWrite&&emptyPicked(g.tid).length===pick.size)setTimeout(()=>$('seladd').onclick(),0)}});
window.addEventListener('pointercancel',()=>{sg=null});$('vm').onclick=()=>{mode='month';if(location.hash==='#members')location.hash='#mine';else render()};$('vmem').onclick=()=>{location.hash='#members'};
$('who').addEventListener('click',e=>{const ok=e.target.closest('[data-wok]');if(ok){claimTrainer(ok.dataset.wok);return}if(e.target.closest('[data-wno]')){pendingWho=null;render();return}
  const b=e.target.closest('[data-who]');if(!b||b.disabled)return;
  if(!isAdmin&&!isDesk&&live&&uid){pendingWho=b.dataset.who;render();return}
  me=b.dataset.who;try{localStorage.setItem('pt-me',me)}catch(_){}render()});
$('bchips').addEventListener('click',e=>{const b=e.target.closest('[data-bd],[data-bw]');if(!b)return;sel=b.dataset.bd||addDays(sel,Number(b.dataset.bw));render()});
document.addEventListener('change',e=>{if(e.target.classList.contains('mesel')){if(lockedTid())return;me=e.target.value;try{localStorage.setItem('pt-me',me)}catch(_){}render()}});
function defMin(){let v=0;try{v=Number(localStorage.getItem('pt-defmin-'+me))||0}catch(_){}return [0,10,20,30,40,50].includes(v)?v:0}
$('defmin').onchange=e=>{try{localStorage.setItem('pt-defmin-'+me,e.target.value)}catch(_){}render();toast(`기본 시작 시간을 ${e.target.value==='0'?'정각':':'+pad(Number(e.target.value))}으로 바꿨어요`)};
function renderMins(){if(!editing)return;const y=fromKey(editing.date);$('dtitle').textContent=`${view==='board'?tName(editing.tid)+' · ':''}${y.getMonth()+1}월 ${y.getDate()}일 (${WD[y.getDay()]}) ${editing.hr}:${pad(editing.min)}`;
  $('dmins').innerHTML=[0,10,20,30,40,50].map(m=>`<button type="button" data-min="${m}" class="${m===editing.min?'on':''}">${m?':'+pad(m):'정각'}</button>`).join('')}
$('dmins').addEventListener('click',e=>{const b=e.target.closest('[data-min]');if(!b||!editing)return;editing.min=Number(b.dataset.min);renderMins()});
let suppressClick=false;
$('wk').addEventListener('click',e=>{if(suppressClick||selMode)return;openCell(e.target.closest('td.c'))});
$('tbl').addEventListener('click',e=>{if(!bEdit())return;const td=e.target.closest('td.c[data-t]');if(td)openCell(td,td.dataset.t)});
$('tbl').addEventListener('keydown',e=>{if(!bEdit()||(e.key!=='Enter'&&e.key!==' '))return;const td=e.target.closest('td.c[data-t]');if(td){e.preventDefault();openCell(td,td.dataset.t)}});
$('wk').addEventListener('contextmenu',e=>{if(e.target.closest('td.c'))e.preventDefault()});
$('dchips').addEventListener('click',e=>{const b=e.target.closest('[data-pick]');if(!b||!editing)return;if(!$('dtrw').hidden&&b.dataset.ptid)$('dtr').value=b.dataset.ptid;$('dname').value=b.dataset.pick;
  $('dchips').querySelectorAll('[data-pick]').forEach(x=>x.classList.toggle('cur',x===b));
  if(!editing.type)$('dhint').textContent=hintFor(b.dataset.pick,effTid());showReg()});
// ---- toast + undo ----
let toastT=null;
(()=>{const tip=document.createElement('div');tip.className='pktip';tip.hidden=true;document.body.appendChild(tip);
  document.addEventListener('pointermove',e=>{const t=e.pointerType==='mouse'&&e.target.closest&&e.target.closest('[data-tip]');if(!t){tip.hidden=true;return}tip.textContent=t.dataset.tip;tip.hidden=false;tip.style.left=Math.min(innerWidth-tip.offsetWidth-8,e.clientX+12)+'px';tip.style.top=(e.clientY-36)+'px'});
  document.addEventListener('scroll',()=>{tip.hidden=true},{passive:true})})();
function toast(msg,undo){const el=$('toast');el.innerHTML='';const sp=document.createElement('span');sp.textContent=msg;el.appendChild(sp);
  if(undo){const b=document.createElement('button');b.type='button';b.textContent='되돌리기';b.onclick=()=>{undo();el.classList.remove('on')};el.appendChild(b)}
  el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),undo?5000:2500)}
function snapDay(date,tid){const d=docs[docId(date,tid)]||{};return {s:{...(d.s||{})},off:{...(d.off||{})},mn:{...(d.mn||{})},t:{...(d.t||{})},x:{...(d.x||{})},dayoff:!!d.dayoff,ns:{...(d.ns||{})},s2:{...(d.s2||{})},mn2:{...(d.mn2||{})}}}
function restoreDay(date,tid,sn){mutDay(date,tid,(s,off,mn,tm,ex)=>{[s,off,mn,tm].forEach(o=>Object.keys(o).forEach(k=>delete o[k]));Object.assign(s,sn.s);Object.assign(off,sn.off);Object.assign(mn,sn.mn||{});Object.assign(tm,sn.t||{});ex.x=Object.assign({},sn.x||{});ex.ns=Object.assign({},sn.ns||{});ex.s2=Object.assign({},sn.s2||{});ex.mn2=Object.assign({},sn.mn2||{});ex.dayoff=!!sn.dayoff})}
function moveSession(tid,fd,fh,td_,th){
  const src=cell(fd,tid,fh),dst=cell(td_,tid,th);if(!src.name)return;
  if(dst.name){toast(`그 시간엔 이미 ${dst.name} 수업이 있어요`);return}
  if(dst.kind==='blocked'){toast('OFF로 막아 둔 시간이에요. OFF를 먼저 풀어 주세요');return}
  const name=src.name;beginAction(`${name} ${fmtD(fd)} ${fh}시 → ${fmtD(td_)} ${th}시 옮기기`,tid);
  if(fd===td_)mutDay(fd,tid,(s,off,mn,tm)=>{if(src.kind==='rep')off[fh]=true;else delete s[fh];s[th]=name;mn[th]=src.min;if(src.type)tm[th]=src.type;else delete tm[th];delete off[th]});
  else{mutDay(fd,tid,(s,off)=>{if(src.kind==='rep')off[fh]=true;else delete s[fh]});mutDay(td_,tid,(s,off,mn,tm)=>{s[th]=name;mn[th]=src.min;if(src.type)tm[th]=src.type;else delete tm[th];delete off[th]})}
  const y=fromKey(td_);
  toast(`${name} → ${y.getMonth()+1}/${y.getDate()}(${WD[y.getDay()]}) ${th}:${pad(src.min)}`+(src.kind==='rep'?' · 이 날만':''),undoLast);
}
window.addEventListener('scroll',()=>{if(drag&&!drag.active){clearTimeout(drag.timer);drag=null}if(qs&&!qs.on){clearTimeout(qs.timer);qs=null}},{passive:true});
// ---- drag to move (mouse: drag · touch: long-press then drag) ----
let drag=null;
const stopScroll=e=>{e.preventDefault()};let scrollLocked=false;
function lockScroll(on){if(on===scrollLocked)return;scrollLocked=on;if(on)document.addEventListener('touchmove',stopScroll,{passive:false});else document.removeEventListener('touchmove',stopScroll)}
function clearSelMode(){selMode=false;pick.clear();document.body.classList.remove('selmode');$('vsel').classList.remove('on');$('vsel').setAttribute('aria-pressed','false');document.querySelectorAll('#wk td.c.sel').forEach(c=>c.classList.remove('sel'));updSelbar()}
// 터치 잠금·드래그·빠른 선택이 iOS 이벤트 유실로 남지 않게 정리 (탭 전환 시 forceReset=true)
function cancelInteraction(forceReset){
  lockScroll(false);
  if(drag){clearTimeout(drag.timer);if(drag.active)endDrag();drag=null}
  if(qs){clearTimeout(qs.timer);if(qs.on)clearSelMode();qs=null}
  sg=null;
  if(forceReset&&selMode)clearSelMode();
  document.querySelectorAll('#wk td.drop').forEach(n=>n.classList.remove('drop'));
}
let touchGen=0;
window.addEventListener('touchstart',()=>{touchGen++},{passive:true});
window.addEventListener('touchend',()=>{const g=++touchGen;setTimeout(()=>{if(g!==touchGen)return;if(drag||qs||sg)cancelInteraction(false);else lockScroll(false)},70)},{passive:true});
window.addEventListener('touchcancel',()=>{touchGen++;cancelInteraction(false)},{passive:true});
window.addEventListener('blur',()=>{cancelInteraction(false)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')cancelInteraction(false)});
window.addEventListener('pointercancel',()=>{cancelInteraction(false)});
let scrollRaf=null;
function autoScroll(){if(!drag||!drag.active){scrollRaf=null;return}const y=drag.ly,h=innerHeight,edge=110;let v=0;if(y>h-edge)v=Math.min(18,(y-(h-edge))/4);else if(y<edge)v=-Math.min(18,(edge-y)/4);
  if(v){window.scrollBy(0,v);moveGhost(drag.lx,drag.ly)}scrollRaf=requestAnimationFrame(autoScroll)}
function endDrag(){lockScroll(false);if(!drag)return;clearTimeout(drag.timer);drag.td.classList.remove('dragsrc');if(drag.g)drag.g.remove();document.querySelectorAll('#wk td.drop').forEach(n=>n.classList.remove('drop'))}
function startDrag(x,y){drag.active=true;lockScroll(true);drag.td.classList.add('dragsrc');const g=document.createElement('div');g.className='ghostcell';g.textContent=drag.name;
  g.style.setProperty('--k',okColor((cfg.trainers.find(t=>t.id===drag.tid)||{}).color));document.body.appendChild(g);drag.g=g;moveGhost(x,y);if(!scrollRaf)scrollRaf=requestAnimationFrame(autoScroll);try{navigator.vibrate&&navigator.vibrate(15)}catch(_){}}
function moveGhost(x,y){drag.g.style.left=x+'px';drag.g.style.top=y+'px';const el=document.elementFromPoint(x,y);const td=el&&el.closest?el.closest('#wk td.c'):null;
  document.querySelectorAll('#wk td.drop').forEach(n=>n.classList.remove('drop'));if(td&&td!==drag.td&&td.dataset.d)td.classList.add('drop');drag.over=td}
$('wk').addEventListener('pointerdown',e=>{if(e.button>0||selMode)return;const td=e.target.closest('td.c');if(!td||!canWrite||!td.dataset.d)return;const t=cfg.trainers.find(x=>x.id===me);if(!t)return;
  const c=cell(td.dataset.d,t.id,Number(td.dataset.h));if(!c.name)return;
  drag={td,fd:td.dataset.d,fh:Number(td.dataset.h),name:c.name,x:e.clientX,y:e.clientY,active:false,touch:e.pointerType!=='mouse',tid:t.id,lx:e.clientX,ly:e.clientY};
  if(drag.touch)drag.timer=setTimeout(()=>{if(drag&&!drag.active)startDrag(drag.lx,drag.ly)},550)});
window.addEventListener('pointermove',e=>{if(!drag)return;drag.lx=e.clientX;drag.ly=e.clientY;const d=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
  if(!drag.active){if(drag.touch){if(d>10){clearTimeout(drag.timer);drag=null}return}if(d<6)return;startDrag(e.clientX,e.clientY)}
  e.preventDefault();moveGhost(e.clientX,e.clientY)});

window.addEventListener('pointerup',()=>{if(!drag)return;const was=drag.active,to=drag.over,dd=drag;endDrag();drag=null;
  if(was){suppressClick=true;setTimeout(()=>suppressClick=false,60);if(to&&to!==dd.td&&to.dataset.d)moveSession(dd.tid,dd.fd,dd.fh,to.dataset.d,Number(to.dataset.h))}});
window.addEventListener('pointercancel',()=>{endDrag();drag=null});
// ---- quick range select without the button: mouse = drag across empty cells, touch = long-press an empty cell then slide ----
let qs=null;
function qsStart(){if(!qs||qs.on)return;qs.on=true;lockScroll(true);const st=qs.start;selMode=true;pick.clear();document.body.classList.add('selmode');pick.add(st.dataset.d+'|'+st.dataset.h);
  sg={tid:qs.tid,start:st,cur:st,moved:true,kind:'select',base:new Set()};updSelbar();
  document.querySelectorAll('#wk td.c').forEach(c=>c.classList.toggle('sel',pick.has(c.dataset.d+'|'+c.dataset.h)));try{navigator.vibrate&&navigator.vibrate(15)}catch(_){}}
$('wk').addEventListener('pointerdown',e=>{if(e.button>0||selMode||!canWrite)return;const td=e.target.closest('td.c');if(!td||!td.dataset.d)return;const t=cfg.trainers.find(x=>x.id===me);if(!t)return;
  if(cell(td.dataset.d,t.id,Number(td.dataset.h)).name)return;
  qs={tid:t.id,start:td,x:e.clientX,y:e.clientY,touch:e.pointerType!=='mouse',on:false};
  if(qs.touch){try{td.releasePointerCapture&&td.releasePointerCapture(e.pointerId)}catch(_){}qs.timer=setTimeout(qsStart,600)}});
window.addEventListener('pointermove',e=>{if(!qs||qs.on)return;const d=Math.hypot(e.clientX-qs.x,e.clientY-qs.y);
  if(qs.touch){if(d>10){clearTimeout(qs.timer);qs=null}return}
  const td=tdAt(e.clientX,e.clientY);if(td&&(td.dataset.d!==qs.start.dataset.d||td.dataset.h!==qs.start.dataset.h)){qsStart();
    pick.clear();rectKeys(qs.start,td,qs.tid).forEach(k=>pick.add(k));sg.cur=td;document.querySelectorAll('#wk td.c').forEach(c=>c.classList.toggle('sel',pick.has(c.dataset.d+'|'+c.dataset.h)));updSelbar()}},true);

window.addEventListener('pointerup',()=>{if(!qs)return;clearTimeout(qs.timer);lockScroll(false);if(qs.on){suppressClick=true;setTimeout(()=>suppressClick=false,60)}qs=null},true);
window.addEventListener('pointercancel',()=>{lockScroll(false);if(qs){clearTimeout(qs.timer);qs=null}});
$('wk').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openCell(e.target.closest('td.c'))}});
$('cal').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;sel=b.dataset.go;mode='week';render()});
$('gsave').onclick=()=>{if(!canWrite)return;cfg.name=$('gin').value.trim();saveCfg()};
$('tadd').onclick=()=>{if(!canWrite)return;const n=$('tnew').value.trim();if(!n)return;
  cfg.trainers=[...cfg.trainers,{id:'t'+rid().slice(0,6),name:n,color:COLORS[cfg.trainers.length%COLORS.length]}];$('tnew').value='';saveCfg()};
$('tnew').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('tadd').click()}});
$('tlist').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!canWrite)return;
  if(b.dataset.unclaim){Object.entries(claims).filter(([u,c])=>c&&c.tid===b.dataset.unclaim).forEach(([u])=>{delete claims[u];writeDoc('claims/'+u,null,true);if(pays[u]){const d={...pays[u],tid:''};pays[u]=d;writeDoc('pay/'+u,d)}});renderSetup();toast('연결을 풀었어요. 그 트레이너가 다시 이름을 고를 수 있어요.');return}
  if(b.dataset.rm){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='정말 삭제?';return}cfg.trainers=cfg.trainers.filter(x=>x.id!==b.dataset.rm);saveCfg()}
  if(b.dataset.col){cfg.trainers=cfg.trainers.map(x=>x.id===b.dataset.col?{...x,color:COLORS[(COLORS.indexOf(okColor(x.color))+1)%COLORS.length]}:x);saveCfg()}
  if(b.dataset.up){const i=cfg.trainers.findIndex(x=>x.id===b.dataset.up);if(i>0){const a=[...cfg.trainers];[a[i-1],a[i]]=[a[i],a[i-1]];cfg.trainers=a;saveCfg()}}
});
// members
['mf-total','mf-count'].forEach(id=>$(id).addEventListener('input',()=>{const t=fromMan($('mf-total').value),c=num($('mf-count').value);$('mf-unit').textContent=t&&c?`1회 단가 ${won(netOf(t)/c)}`+(vatOn()?` (결제 ${won(t/c)}에서 부가세 10% 뺀 금액) · 매출 반영 ${won(netOf(t))}`:''):''}));
$('mfilter').onchange=()=>{mfTouched=true;render()};$('mshowall').onchange=render;$('scart').onclick=openCart;$('sclose').onclick=()=>{try{$('sdlg').close()}catch(_){$('sdlg').removeAttribute('open')}};
$('sdlg').addEventListener('change',e=>{const i=e.target.closest('[data-ccnt],[data-camt]');if(!i||!canWrite)return;const id=i.dataset.ccnt||i.dataset.camt,m=members[id];if(!m||!m.pros)return;const d=memData(m);
  if(i.dataset.ccnt)d.pros.cnt=Math.max(0,Math.round(num(i.value)));else d.pros.amt=Math.max(0,Math.round(num(i.value)));beginAction(`${m.name} 세일즈 예상 수정`,m.tid);putMember(id,d);changed();cartTot()});
$('sdlg').addEventListener('click',e=>{const b=e.target.closest('[data-cdel]');if(!b||!canWrite)return;const m=members[b.dataset.cdel];if(!m)return;const d=memData(m);delete d.pros;beginAction(`${m.name} 세일즈에서 빼기`,m.tid);putMember(m.id,d);changed();renderCart();toast(`${m.name}님을 세일즈 대상에서 뺐어요`,undoLast)});
document.addEventListener('keydown',e=>{if((e.key==='Delete'||e.key==='Backspace')&&selMode&&!document.querySelector('dialog[open]')){const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))return;if(!$('seldel').disabled){e.preventDefault();$('seldel').onclick()}}});
function renderMembersSafe(){if(view==='mine'&&mode==='members')render()}
$('mf-del').onclick=()=>{if(!editMember||!canWrite)return;delMember(editMember)};
const SVC_START='2026-12-01';
function legacyAuto(){if(editMember)return;const v=$('mf-start').value;$('mf-legacy').checked=!!v&&v<SVC_START}
function resetMember(){editMember=null;peditId=null;$('mf-total').dataset.auto='';$('mfdet').open=false;$('mform').reset();syncKind();$('mf-start').value=key(new Date());$('mf-tid').value=me||(cfg.trainers[0]||{}).id||'';$('mftitle').textContent='회원권 등록';mfRenew=false;$('mf-save').textContent=saveLabel(false);$('mf-cancel').hidden=true;$('mf-del').hidden=true;$('mf-del').textContent='이 회원권 삭제';delSure=null;$('mf-unit').textContent=''}
$('mfdet').addEventListener('toggle',()=>{const on=$('mfdet').open,sw=on?Math.max(0,window.innerWidth-document.documentElement.clientWidth):0;document.body.classList.toggle('mf-open',on);document.body.style.paddingRight=sw?sw+'px':'';if(!on){if(editMember)resetMember();return}const pn=document.querySelector('.mfpanel');if(!isNarrow()&&!(pn&&pn.contains(document.activeElement)))setTimeout(()=>{if($('mfdet').open&&!(pn&&pn.contains(document.activeElement)))$('mf-name').focus()},40)});
$('mfback').addEventListener('click',()=>resetMember());
$('mfclose').addEventListener('click',()=>resetMember());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('mfdet').open&&!document.querySelector('dialog[open]')){e.preventDefault();resetMember()}});
let delSure=null;
// ---------- 수강권 승인 대기 (트레이너 등록 요청 → 원장 승인) ----------
let prejSure=null,mfRenew=false,assignOpen=false;
const saveLabel=renew=>isAdmin||isDesk?(renew?'재등록':'등록'):(renew?'재등록 요청':'승인 요청');
const pendingCount=()=>Object.keys(pendingMembers).length;

const pendKind=m=>[m.legacy?'기존 회원':'',m.kind==='fixed'?`패키지${m.pkgSales?' · 매출 적용':' · 매출 미적용'}`:(m.noSales?'일반 PT · 매출 제외':'일반 PT'),m.due?`미수 ${won(m.due.amt)}`:''].filter(Boolean).join(' · ');
const pendAt=ts=>{if(!(ts>1e12))return '-';const x=new Date(ts);return `${x.getMonth()+1}/${x.getDate()} ${pad(x.getHours())}:${pad(x.getMinutes())}`};
function pendingAdminHtml(){const list=Object.values(pendingMembers).sort((a,b)=>(b.pendingAt||0)-(a.pendingAt||0));if(!list.length)return '';
  return `<div class="card pendcard" id="pendcard"><div class="pendhead"><b>승인 대기 수강권 ${list.length}건</b> <span class="muted">트레이너가 요청한 수강권이에요. 승인하면 매출·잔여에 반영돼요.</span></div>
  <div class="scroll"><table class="ledger stack pendtbl"><thead><tr><th>회원</th><th>담당</th><th class="n">결제 금액</th><th class="n">횟수</th><th>종류</th><th>결제일</th><th>요청 시각</th><th></th></tr></thead><tbody>${list.map(m=>`<tr data-pid="${esc(m.id)}"><td><b>${esc(m.name)}</b></td><td>${esc(tName(m.tid))}</td><td class="n">${won(m.total)}</td><td class="n">${m.count}회${m.svc?` +서비스 ${m.svc}`:''}</td><td>${esc(pendKind(m))}</td><td>${esc(m.start)}</td><td>${pendAt(m.pendingAt)}</td><td class="pact"><button class="b sm pri" type="button" data-papprove="${esc(m.id)}">승인</button> <button class="b sm dan" type="button" data-preject="${esc(m.id)}">${prejSure===m.id?'정말 반려?':'반려'}</button></td></tr>`).join('')}</tbody></table></div></div>`}
function pendingMineHtml(){const mine=Object.values(pendingMembers).filter(m=>m.pendingBy===uid||(me&&m.pendingTid===me)).sort((a,b)=>(b.pendingAt||0)-(a.pendingAt||0));if(!mine.length)return '';
  return `<div class="card pendcard" id="pendmine"><div class="pendhead"><b>승인 대기 수강권 ${mine.length}건</b> <span class="muted">원장님 승인 후 매출·잔여에 반영돼요.</span></div>
  <div class="scroll"><table class="ledger stack pendtbl"><thead><tr><th>회원</th><th>담당</th><th class="n">결제 금액</th><th class="n">횟수</th><th>종류</th><th>결제일</th><th>요청 시각</th><th>상태</th><th></th></tr></thead><tbody>${mine.map(m=>`<tr data-pid="${esc(m.id)}"><td><b>${esc(m.name)}</b></td><td>${esc(tName(m.tid))}</td><td class="n">${won(m.total)}</td><td class="n">${m.count}회${m.svc?` +서비스 ${m.svc}`:''}</td><td>${esc(pendKind(m))}</td><td>${esc(m.start)}</td><td>${pendAt(m.pendingAt)}</td><td><span class="tag pend">승인 대기</span></td><td><button class="b sm dan" type="button" data-pcancel="${esc(m.id)}">요청 취소</button></td></tr>`).join('')}</tbody></table></div></div>`}
function quickAddMember(id,m){if(!isAdmin&&!isDesk){const ts=Date.now(),pm={...m,pending:true,pendingBy:uid||'',pendingAt:ts,pendingTid:me||m.tid};pendingMembers[id]={id,...JSON.parse(JSON.stringify(pm))};writeDoc('members/'+id,pm);return true}putMember(id,m);return false}
function approvePending(id){const p=pendingMembers[id];if(!p||!adminUI()||!canWrite)return;const d=memData(p);delete d.pending;delete d.pendingBy;delete d.pendingAt;delete d.pendingTid;delete pendingMembers[id];members[id]={id,...d};calc=null;prejSure=null;changed();writeDoc('members/'+id,d);toast(`${d.name} 수강권을 승인했어요. 매출·잔여에 바로 반영돼요`)}
function askRejectPending(id){const p=pendingMembers[id];if(!p||!adminUI()||!canWrite)return;if(prejSure!==id){prejSure=id;render();toast('한 번 더 누르면 반려돼요');return}prejSure=null;delete pendingMembers[id];calc=null;changed();writeDoc('members/'+id,null,true);toast(`${p.name} 수강권 요청을 반려했어요`)}
function cancelPending(id){const p=pendingMembers[id];if(!p||!canWrite)return;if(!(isAdmin||isDesk)&&!(p.pendingBy===uid||(me&&p.pendingTid===me)))return;delete pendingMembers[id];calc=null;changed();writeDoc('members/'+id,null,true);toast('승인 요청을 취소했어요')}
// ---------- 기존 확정 회원권 수정 승인 요청 (트레이너·센터 공용 수정 → 원장 승인) ----------
let erejSure=null;
function editReqCount(){return Object.values(members).filter(hasEditReq).length}
function apprCount(){return pendingCount()+editReqCount()}
const editReqList=()=>Object.values(members).filter(hasEditReq).sort((a,b)=>(b.editReq.at||0)-(a.editReq.at||0));
const EDIT_KEEP=['pros','churn','refund','xfer','from','salesAmt','base','cur','open','openAt','duePaid','firstYm'];
function editReqDiffHtml(old,nd){const out=[],add=(label,a,b)=>{if(String(a)!==String(b))out.push(`<span class="ediff"><b>${esc(label)}</b> ${esc(a)} <i>→</i> ${esc(b)}</span>`)};
  const kLbl=k=>k==='fixed'?'패키지':'일반 PT';
  if(old.name!==nd.name)add('회원명',old.name,nd.name);
  if(tName(old.tid)!==tName(nd.tid))add('담당 트레이너',tName(old.tid),tName(nd.tid));
  if(old.kind!==nd.kind)add('종류',kLbl(old.kind),kLbl(nd.kind));
  const os=!old.noSales,ns=!nd.noSales;if(os!==ns)add('매출',os?'적용':'미적용',ns?'적용':'미적용');
  if(num(old.total)!==num(nd.total))add('결제 금액',won(old.total),won(nd.total));
  if(old.count!==nd.count)add('횟수',old.count+'회',nd.count+'회');
  if(old.start!==nd.start)add('시작/결제일',old.start,nd.start);
  if(num(old.svc)!==num(nd.svc))add('서비스',old.svc?old.svc+'회':'없음',nd.svc?nd.svc+'회':'없음');
  if(!!old.legacy!==!!nd.legacy)add('기존 회원 여부',old.legacy?'기존 회원':'일반',nd.legacy?'기존 회원':'일반');
  const od=old.due?num(old.due.amt):0,ndue=nd.due?num(nd.due.amt):0;if(od!==ndue)add('미수금',od?won(od):'없음',ndue?won(ndue):'없음');
  if(num(old.prior)!==num(nd.prior))add('사이트 사용 전 진행 횟수',(num(old.prior)||0)+'회',(num(nd.prior)||0)+'회');
  return out.length?`<div class="ediffs">${out.join('')}</div>`:'<span class="muted">변경된 항목 없음</span>'}
const editRoleLabel=r=>r.byRole==='desk'?'센터 공용':'트레이너';
function editReqAdminHtml(){const list=editReqList();if(!list.length){erejSure=null;return ''}
  return `<div class="card pendcard editcard" id="editreqcard"><div class="pendhead"><b>수정 승인 요청 ${list.length}건</b> <span class="muted">기존 회원권을 고쳐 달라는 요청이에요. 승인 전까지 원래 회원권 값 그대로예요.</span></div>
  <div class="scroll"><table class="ledger stack pendtbl editreqtbl"><thead><tr><th>회원</th><th>요청자</th><th>요청 시각</th><th>변경 내용 (변경 전 → 변경 후)</th><th></th></tr></thead><tbody>${list.map(m=>`<tr data-eid="${esc(m.id)}"><td><b>${esc(m.name)}</b></td><td>${editRoleLabel(m.editReq)}</td><td>${pendAt(m.editReq.at)}</td><td>${editReqDiffHtml(m,m.editReq.data)}</td><td class="pact"><button class="b sm pri" type="button" data-eapprove="${esc(m.id)}">승인</button> <button class="b sm dan" type="button" data-ereject="${esc(m.id)}">${erejSure===m.id?'정말 반려?':'반려'}</button></td></tr>`).join('')}</tbody></table></div></div>`}
function editReqMineHtml(){if(adminUI())return '';const mine=editReqList().filter(m=>m.editReq.by===uid||(isDesk&&m.editReq.byRole==='desk'));if(!mine.length)return '';
  return `<div class="card pendcard editcard" id="editmine"><div class="pendhead"><b>수정 승인 요청 ${mine.length}건</b> <span class="muted">원장님 승인 후 반영돼요. 승인 전까지는 원래 회원권 그대로예요.</span></div>
  <div class="scroll"><table class="ledger stack pendtbl editreqtbl"><thead><tr><th>회원</th><th>요청 시각</th><th>변경 내용 (변경 전 → 변경 후)</th><th>상태</th><th></th></tr></thead><tbody>${mine.map(m=>`<tr data-eid="${esc(m.id)}"><td><b>${esc(m.name)}</b></td><td>${pendAt(m.editReq.at)}</td><td>${editReqDiffHtml(m,m.editReq.data)}</td><td><span class="tag pend">수정 승인 대기</span></td><td><button class="b sm dan" type="button" data-ecancel="${esc(m.id)}">요청 취소</button></td></tr>`).join('')}</tbody></table></div></div>`}
function mergeEditData(cur,req){const cd=memData(cur),rd=memData(req),out={...rd};EDIT_KEEP.forEach(k=>{if(k in cd)out[k]=JSON.parse(JSON.stringify(cd[k]));else delete out[k]});out.created=cd.created||rd.created||Date.now();delete out.editReq;delete out.pending;delete out.pendingBy;delete out.pendingAt;delete out.pendingTid;return out}
function approveEditReq(id){const cur=members[id];if(!cur||!hasEditReq(cur)||!adminUI()||!canWrite)return;const nd=mergeEditData(cur,cur.editReq.data);beginAction(`${cur.name} 회원권 수정 승인`,nd.tid);putMember(id,nd);erejSure=null;changed();toast('수정 요청을 승인했어요.')}
function askRejectEditReq(id){const cur=members[id];if(!cur||!hasEditReq(cur)||!adminUI()||!canWrite)return;if(erejSure!==id){erejSure=id;render();toast('한 번 더 누르면 반려돼요');return}erejSure=null;const d=memData(cur);delete d.editReq;beginAction(`${cur.name} 회원권 수정 요청 반려`,cur.tid);putMember(id,d);changed();toast('수정 요청을 반려했어요.')}
function cancelEditReq(id){const cur=members[id];if(!cur||!hasEditReq(cur)||!canWrite)return;const r=cur.editReq;if(!(isAdmin||isDesk)&&r.by!==uid)return;const d=memData(cur);delete d.editReq;beginAction(`${cur.name} 수정 요청 취소`,cur.tid);putMember(id,d);changed();toast('수정 요청을 취소했어요.')}
// ---------- 센터 담당(트레이너 미배정) 수강권 — 배정 필요 알림 · 빠른 배정 ----------
const needsAssign=m=>!!m&&isCenterTid(m.tid)&&!isPending(m)&&!m.refund&&!m.xfer&&capOf(m)>0&&remainOf(m).remain>0;
const assignList=()=>Object.values(members).filter(needsAssign).sort((a,b)=>b.start.localeCompare(a.start)||a.name.localeCompare(b.name));
function assignBarHtml(){if(!(adminUI()||isDesk))return '';const l=assignList();if(!l.length){assignOpen=false;return ''}
  const opts=cfg.trainers.filter(t=>whoKey(t.id)!==CN_TID).map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
  return `<div class="assignbar"><button type="button" class="assignchip${assignOpen?' on':''}" data-assign-toggle aria-expanded="${assignOpen}">배정 필요 <b>${l.length}</b>건${assignOpen?' ▲':' ▼'}</button>${assignOpen?`<div class="card assigncard"><div class="pendhead"><b>센터 담당 수강권 ${l.length}건</b> <span class="muted">아직 담당 트레이너를 정하지 않은 수강권이에요. 트레이너를 골라 배정하면 그 선생님 매출·잔여에 들어가요.</span></div>${opts?`<div class="scroll"><table class="ledger stack assigntbl"><thead><tr><th>회원</th><th>결제일</th><th class="n">횟수</th><th class="n">결제 금액</th><th class="n">잔여</th><th>배정할 트레이너</th><th></th></tr></thead><tbody>${l.map(m=>`<tr data-aid="${esc(m.id)}"><td><b>${esc(m.name)}</b>${m.kind==='fixed'?' <span class="tag pk">패키지</span>':''}</td><td>${esc(m.start)}</td><td class="n">${m.count}회${m.svc?` +서비스 ${m.svc}`:''}</td><td class="n">${won(m.total)}</td><td class="n">${remainOf(m).remain}회</td><td><select data-assignsel="${esc(m.id)}" aria-label="${esc(m.name)} 배정할 트레이너">${opts}</select></td><td class="pact"><button class="b sm pri" type="button" data-assign="${esc(m.id)}">배정</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="muted" style="margin:0">센터 설정에서 트레이너를 먼저 추가해 주세요.</p>'}</div>`:''}</div>`}
function assignMember(id){const m=members[id];if(!m||!canWrite)return;const sel=document.querySelector(`[data-assignsel="${(window.CSS&&CSS.escape)?CSS.escape(id):id}"]`),to=sel?sel.value:'';if(!to)return;const td=cfg.trainers.find(t=>t.id===to&&whoKey(t.id)!==CN_TID);if(!td)return;if(m.tid===td.id)return;const d=memData(m);d.tid=td.id;beginAction(`${m.name} ${td.name}님께 배정`,td.id);putMember(id,d);changed();toast(`${m.name}님을 ${td.name}님께 배정했어요`,undoLast)}
const curYm=()=>key(new Date()).slice(0,7);
const CHURN=['비용','이사','목표 달성','부상·건강','다른 센터','연락 안 됨','기타'];
function riskOf(m){return [];if(!m||m.churn||m.refund||m.xfer)return [];const r=remainOf(m);if(r.remain<=0)return [];
  const today=key(new Date()),ss=(compute().sessions[m.tid]||[]).filter(s=>s.pkg&&s.pkg.id===m.id),done=ss.filter(s=>s.done),out=[];
  if(!r.booked)out.push('앞으로 잡힌 수업이 없어요');
  const last=done.length?done[done.length-1].date:m.start;if(last<addDays(today,-14))out.push(`마지막 수업 뒤 ${Math.round((fromKey(today)-fromKey(last))/864e5)}일째 수업이 없어요`);
  let skip=0;for(let k=addDays(today,-21);k<=today;k=addDays(k,1)){const d=docs[docId(k,m.tid)];if(!d||!d.off)continue;Object.keys(d.off).forEach(h=>{const rp=repAt(k,m.tid,Number(h));if(d.off[h]&&rp&&rp.name===m.name&&!(d.s||{})[h])skip++})}
  if(skip>=2)out.push(`최근 3주 동안 반복 수업을 ${skip}번 빠졌어요`);
  return out}
const inCart=m=>!!(m&&m.pros&&m.pros.ym===curYm());
const cartOf=tid=>Object.values(members).filter(m=>inCart(m)&&(!tid||whoKey(m.tid)===whoKey(tid))).sort((a,b)=>a.name.localeCompare(b.name));
function openCart(){renderCart();try{$('sdlg').showModal()}catch(_){$('sdlg').setAttribute('open','')}}
function renderCart(){const tid=(adminUI()||isDesk)?($('mfilter').value||''):me,l=cartOf(tid),ym=curYm();
  const ta=l.reduce((a,m)=>a+m.pros.amt,0),tc=l.reduce((a,m)=>a+m.pros.cnt,0);
  $('stitle').textContent=`${Number(ym.slice(5))}월 세일즈 대상`+(tid?` · ${tName(tid)}`:' · 전체');
  $('sbody').innerHTML=l.length?`<table class="ledger stack"><thead><tr><th>회원</th>${tid?'':'<th>트레이너</th>'}<th class="n">지금 잔여</th><th class="n">가정 횟수</th><th class="n">가정 결제 금액 (원)</th><th></th></tr></thead><tbody>${l.map(m=>`<tr><td><b>${esc(m.name)}</b>${m.kind==='fixed'?' <span class="tag pk">패키지</span>':''}</td>${tid?'':`<td>${esc(tName(m.tid))}</td>`}<td class="n">${remainOf(m).remain}회</td><td class="n"><input type="number" min="0" step="1" inputmode="numeric" data-ccnt="${esc(m.id)}" value="${m.pros.cnt||''}" ${canWrite?'':'disabled'} aria-label="${esc(m.name)} 가정 횟수"></td><td class="n"><input type="number" min="0" step="any" inputmode="numeric" data-camt="${esc(m.id)}" value="${m.pros.amt||''}" ${canWrite?'':'disabled'} aria-label="${esc(m.name)} 가정 금액"></td><td>${canWrite?`<button class="b sm" data-cdel="${esc(m.id)}" type="button">빼기</button>`:''}</td></tr>`).join('')}</tbody></table>`
    :'<p class="muted">아직 담은 회원이 없어요. 내 회원 목록에서 "+ 세일즈 대상"을 누르면 여기 담겨요.</p>';
  cartTot(l)}
function cartTot(l){l=l||cartOf((adminUI()||isDesk)?($('mfilter').value||''):me);const ta=l.reduce((a,m)=>a+m.pros.amt,0),tc=l.reduce((a,m)=>a+m.pros.cnt,0);
  $('stot').innerHTML=`<span>대상 <b>${l.length}</b>명</span><span>가정 횟수 <b>${tc}</b>회</span><span>가정 결제 <b>${won(ta)}</b></span>${vatOn()?`<span>매출 반영 <b>${won(netOf(ta))}</b> <small class="muted">(부가세 제외)</small></span>`:''}`}
let xmode=null;
const xopen=()=>{try{$('xdlg').showModal()}catch(_){$('xdlg').setAttribute('open','')}},xclose=()=>{try{$('xdlg').close()}catch(_){$('xdlg').removeAttribute('open')}xmode=null};
function openXfer(id){const m=members[id];if(!m||!canWrite)return;const r=remainOf(m),n=capOf(m)-r.used,unit=m.count?m.total/m.count:0;
  const others=cfg.trainers.filter(t=>t.id!==m.tid);xmode={k:'xfer',id,n,unit};$('xbody').oninput=null;
  $('xtitle').textContent=`${m.name} 회원 인계`;$('xsub').textContent=`남은 ${n}회를 그대로 넘겨요${m.kind==='fixed'?' (패키지 수업)':` · 1회 단가 ${won(unit)} 유지`}`;
  $('xbody').innerHTML=`<label style="display:grid;gap:4px"><span class="muted">받을 트레이너</span><select id="xto">${others.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>`;
  const canMove=!m.noSales&&!m.legacy,defAmt=Math.round(r.used===0?(m.salesAmt!=null?num(m.salesAmt):m.total):unit*n);
  if(canMove)$('xbody').insertAdjacentHTML('beforeend',`<label class="chk" style="margin:0"><input type="checkbox" id="xsales"> 매출도 함께 인계</label><label style="display:grid;gap:4px" id="xsalesw"><span class="muted">넘길 매출 (결제 금액 기준, 원)</span><input type="number" id="xsamt" min="0" step="any" inputmode="numeric" value="${defAmt}"></label>`);
  const upd=()=>{const mv=canMove&&$('xsales').checked;if(canMove)$('xsalesw').hidden=!mv;const amt=mv?Math.max(0,Math.round(num($('xsamt').value))):0;
    $('xprev').textContent=`넘긴 뒤 내 쪽은 진행한 ${r.used}회까지만 남고, 받는 트레이너에게 ${n}회 회원권이 새로 생겨요. `+(mv&&amt?`매출 ${won(amt)}(부가세 빼면 ${won(netOf(amt))})이 내 매출에서 빠지고 받는 트레이너의 이번 달 매출로 들어가요.`:'매출은 그대로 내 쪽에 남아요.')+(r.booked?` 내 스케줄에 잡혀 있던 예약 ${r.booked}회는 지우거나 받는 트레이너가 새로 잡아 주세요.`:'')};
  $('xbody').oninput=upd;upd();
  $('xok').textContent='인계하기';xopen()}
function openChurn(id){const m=members[id];if(!m||!canWrite)return;xmode={k:'churn',id,reason:''};$('xbody').oninput=null;
  $('xtitle').textContent=`${m.name} · 재등록 불가`;$('xsub').textContent='이유를 하나 골라 주세요. 곧 만기 목록에서 빠지고, 이유는 원장님 통계에만 쓰여요.';
  $('xbody').innerHTML=`<div class="qchips" id="xreasons">${CHURN.map(r=>`<button type="button" data-rsn="${esc(r)}">${esc(r)}</button>`).join('')}</div>`;
  $('xprev').textContent='나중에 마음이 바뀌면 "취소"로 언제든 되돌릴 수 있어요.';$('xok').textContent='표시하기';xopen()}
$('xbody').addEventListener('click',e=>{const b=e.target.closest('[data-rsn]');if(!b||!xmode||xmode.k!=='churn')return;xmode.reason=b.dataset.rsn;$('xbody').querySelectorAll('[data-rsn]').forEach(x=>x.classList.toggle('cur',x===b))});
function refundEffect(m,amt,pen,date){const pym=m.start.slice(0,7),rym=date.slice(0,7);
  if(m.noSales)return '이 회원권은 내 매출에 들어가지 않는 회원권이라 매출 변화는 없어요.';
  if(pym===rym)return `결제한 달(${Number(pym.slice(5))}월) 안의 환불이라 ${Number(pym.slice(5))}월 매출에서 ${won(amt)}을 빼요. (남는 매출 ${won(m.total-amt)})`;
  if(pen>0)return `지난달 결제분이라 ${Number(pym.slice(5))}월 매출은 그대로예요. 위약금 ${won(pen)}은 ${Number(rym.slice(5))}월 매출로 넣고, 환불액 ${won(amt)}은 ${Number(rym.slice(5))}월 매출에서 빼요.`;
  return `지난달 결제분이고 위약금이 없어서 매출은 바뀌지 않아요.`}
function openRefund(id){const m=members[id];if(!m||!canWrite)return;const r=remainOf(m),unit=m.count?m.total/m.count:0,left=Math.max(0,capOf(m)-r.used);xmode={k:'ref',id};
  $('xtitle').textContent=`${m.name} 환불`;$('xsub').textContent=`결제 ${won(m.total)} · ${m.count}회 중 진행 ${r.used}회 · 남은 ${left}회 (남은 가치 ${won(left*unit)})`;
  $('xbody').innerHTML=`<label style="display:grid;gap:4px"><span class="muted">환불 금액 (원)</span><input type="number" id="xamt" min="0" step="any" inputmode="numeric" value="${Math.round(left*unit)}"></label>
   <label style="display:grid;gap:4px"><span class="muted">위약금 (원, 없으면 비워 두세요)</span><input type="number" id="xpen" min="0" step="any" inputmode="numeric" placeholder="0"></label>
   <label style="display:grid;gap:4px"><span class="muted">환불한 날</span><input type="date" id="xdate" value="${key(new Date())}"></label>`;
  const upd=()=>{$('xprev').textContent='환불하면 남은 수업은 없어져요. '+refundEffect(m,Math.max(0,num($('xamt').value)),Math.max(0,num($('xpen').value)),$('xdate').value||key(new Date()))};
  $('xbody').oninput=upd;upd();$('xok').textContent='환불 처리';xopen()}
$('xcancel').onclick=xclose;
$('xform').addEventListener('submit',e=>{e.preventDefault();if(!xmode)return;const m=members[xmode.id];if(!m){xclose();return}
  if(xmode.k==='xfer'){const to=$('xto').value;if(!to)return;const n=xmode.n,today=key(new Date());
    beginAction(`${m.name} ${n}회 → ${tName(to)} 인계`,m.tid);
    const mv=$('xsales')&&$('xsales').checked,amt=mv?Math.max(0,Math.round(num($('xsamt').value))):0,fx=m.kind==='fixed',moved=num(m.xfer&&m.xfer.sales)+amt;
    const d=memData(m);d.xfer={n:num(m.xfer&&m.xfer.n)+n,to,at:today,...(moved>0?{sales:moved}:{})};putMember(m.id,d);
    const nid=rid();putMember(nid,{name:m.name,tid:to,total:fx?amt:Math.round(xmode.unit*n),count:n,start:today,created:Date.now(),...(fx?{kind:'fixed'}:{}),...(amt>0?{salesAmt:amt,...(fx?{pkgSales:true}:{})}:{noSales:true}),...(m.legacy?{legacy:true}:{}),from:{tid:m.tid}});
    xclose();changed();toast(`${m.name} ${n}회를 ${tName(to)}님에게 넘겼어요`+(amt?` (매출 ${won(amt)} 포함)`:''),undoLast);return}
  if(xmode.k==='churn'){if(!xmode.reason){$('xprev').textContent='이유를 하나 골라 주세요.';return}const d=memData(m);delete d.pros;d.churn={reason:xmode.reason,at:key(new Date())};beginAction(`${m.name} 재등록 불가 (${xmode.reason})`,m.tid);putMember(m.id,d);xclose();changed();toast(`${m.name}님을 재등록 불가으로 표시했어요`,undoLast);return}
  if(xmode.k==='ref'){const amt=Math.max(0,Math.round(num($('xamt').value))),pen=Math.max(0,Math.round(num($('xpen').value))),date=$('xdate').value||key(new Date());
    const used=(compute().sessions[m.tid]||[]).filter(s=>s.pkg&&s.pkg.id===m.id&&s.date<=date&&s.done).length;
    beginAction(`${m.name} 환불 ${won(amt)}`,m.tid);const d=memData(m);d.refund={amt,pen,date,keep:used};putMember(m.id,d);xclose();changed();toast(`${m.name} 환불 처리했어요`,undoLast)}});
function setPkgSales(id,on,amt){const m=members[id];if(!m||!canWrite)return;const d=memData(m);
  if(on){if(amt>0)d.total=amt;d.pkgSales=true;delete d.noSales}else{delete d.pkgSales;d.noSales=true}
  beginAction(`${m.name} 패키지 매출 ${on?'적용':'미적용'}`,m.tid);putMember(id,d);changed();toast(on?`${m.name} 패키지 ${won(d.total)}을 ${tName(m.tid)}님 매출에 넣었어요`:`${m.name} 패키지를 매출에서 뺐어요`,undoLast)}
function delMember(id){const m=members[id];if(!m)return;beginAction(`${m.name} 회원권 삭제`,m.tid);putMember(id,null);delSure=null;if(editMember===id)resetMember();changed();toast(`${m.name} 회원권을 삭제했어요`,undoLast)}
$('mf-cancel').onclick=resetMember;
$('mform').addEventListener('submit',e=>{e.preventDefault();if(!canWrite)return;
  const name=$('mf-name').value.trim(),tid=$('mf-tid').value,total=Math.max(0,fromMan($('mf-total').value)),cnt=Math.max(1,Math.round(num($('mf-count').value))),start=$('mf-start').value;
  if(!name||!tid||!start)return;
  const kind=$('mf-kind').value==='fixed'?'fixed':'',fee=Math.max(0,Math.round(num($('mf-fee').value)));
  const id=editMember||rid();const old=members[id]||{};const svc=Math.max(0,Math.round(num($('mf-svc').value)));const ptot=kind&&!(total>0)?Math.round(cnt*pkgPrice()):total;
  const m0=kind?{name,tid,total:ptot,count:cnt,start,created:old.created||Date.now(),kind:'fixed',...(old.fee?{fee:old.fee}:{}),...($('mf-pkgsales').checked?{pkgSales:true}:{noSales:true})}:{name,tid,total,count:cnt,start,created:old.created||Date.now(),...($('mf-nosales').checked?{noSales:true}:{})};
  const keep=['pros','churn','refund','xfer','from','salesAmt','base','cur','open','openAt','duePaid','firstYm'];keep.forEach(k=>{if(old[k])m0[k]=JSON.parse(JSON.stringify(old[k]))});let prior=Math.min(cnt,Math.max(-cnt,Math.round(num($('mf-prior').value))));{const bg=(compute().groups[tid+'|'+name]||[]).find(x=>x.base&&x.id!==editMember&&start<=x.base.at);if(bg&&prior>0&&!(old.prior>0&&old.prior===prior)){prior=0;toast('같은 회원에 11/30 페이롤 기준이 있어서 "사이트 사용 전 진행 횟수"는 넣지 않았어요. 남은 횟수는 페이롤로 맞춰져요.')}}delete m0.prior;if(prior)m0.prior=prior;delete m0.legacy;if($('mf-legacy').checked)m0.legacy=true;
  {const due=Math.max(0,Math.round(num($('mf-due').value)));delete m0.due;if(due>0)m0.due={amt:due,at:old.due&&old.due.amt===due?old.due.at:key(new Date())}}const m=svc?{...m0,svc}:m0;
  if(!isAdmin&&!isDesk&&!editMember){const ts=Date.now(),pm={...m,pending:true,pendingBy:uid||'',pendingAt:ts,pendingTid:me||m.tid};pendingMembers[id]={id,...JSON.parse(JSON.stringify(pm))};writeDoc('members/'+id,pm);resetMember();changed();toast('수강권 등록을 요청했어요. 원장님 승인 후 반영돼요.');return}
  if(!isAdmin&&editMember&&members[editMember]&&!isPending(members[editMember])){const cur=members[id],er={data:JSON.parse(JSON.stringify(m)),by:uid||'',byRole:isDesk?'desk':'trainer',at:Date.now(),tid:m.tid||cur.tid};const d=memData(cur);d.editReq=er;beginAction(`${cur.name} 회원권 수정 요청`,cur.tid);putMember(id,d);resetMember();changed();toast('회원권 수정 요청을 보냈어요. 원장님 승인 후 반영돼요.');return}
  const backPay=peditId;beginAction(`${m.name} 회원권 ${members[id]?'수정':'등록'}`,m.tid);putMember(id,m);resetMember();changed();if(backPay&&location.hash!=='#pay')location.hash='#pay'});
$('msearch').addEventListener('input',render);
$('mrem').onclick=()=>{remEdit=!remEdit;render();if(remEdit){const i=$('mtbl').querySelector('[data-rem]');if(i)i.focus()}};
$('mremsave').onclick=saveRemains;
const closeNote=()=>{try{$('ndlg').close()}catch(_){$('ndlg').removeAttribute('open')}noteKey=null};
function saveNote(text){if(!noteKey)return;const {tid,name}=noteKey,id=noteId(tid,name);text=text.trim();
  if(text){notes[id]={tid,name,text,at:Date.now()};writeDoc('notes/'+id,notes[id])}else{delete notes[id];writeDoc('notes/'+id,null,true)}
  closeNote();render();toast(text?'비고를 저장했어요':'비고를 지웠어요')}
$('ntext').addEventListener('input',()=>{$('ncount').textContent=`${$('ntext').value.length}/300`});
$('nform').addEventListener('submit',e=>{e.preventDefault();saveNote($('ntext').value)});
$('ndel').onclick=()=>saveNote('');$('ncancel').onclick=closeNote;
function openMemberEdit(id){const m=members[id];if(!m||!canWrite)return;editMember=id;$('mf-name').value=m.name;$('mf-tid').value=isCenterTid(m.tid)?CN_TID:m.tid;$('mf-total').value=toMan(m.total);$('mf-count').value=m.count;$('mf-kind').value=m.kind||'';$('mf-fee').value=m.fee||'';$('mf-start').value=m.start;$('mf-svc').value=m.svc||'';$('mf-prior').value=m.prior||'';$('mf-legacy').checked=!!m.legacy;$('mf-due').value=m.due?m.due.amt:'';$('mf-nosales').checked=!!m.noSales&&m.kind!=='fixed';$('mf-pkgsales').checked=!!m.pkgSales;$('mf-total').dataset.auto=m._auto?'1':'0';$('mf-total').value=m.total?toMan(m.total):'';syncKind();
  $('mfdet').open=true;$('mftitle').textContent='회원권 수정';$('mf-save').textContent=(!isAdmin&&!isPending(m))?'수정 승인 요청':'저장';$('mf-cancel').hidden=false;$('mf-del').hidden=false;$('mf-unit').textContent=`1회 단가 ${won(m.total/m.count)}`;$('mf-name').focus()}
$('mtbl').addEventListener('click',e=>{const b=e.target.closest('button');
  if(e.target.closest('input'))return;
  if(b&&(b.dataset.pon||b.dataset.poff)){const m=members[b.dataset.pon||b.dataset.poff];if(!m||!canWrite)return;const d=memData(m);
    if(b.dataset.pon){delete d.churn;d.pros={ym:curYm(),amt:m.kind==='fixed'?0:(m.total||0),cnt:m.count||0};beginAction(`${m.name} 이번 달 세일즈에 담기`,m.tid)}else{delete d.pros;beginAction(`${m.name} 세일즈에서 빼기`,m.tid)}
    putMember(m.id,d);changed();toast(b.dataset.pon?`${m.name}님을 이번 달 세일즈 대상에 담았어요 (${cartOf($('mfilter').value||me).length}명)`:`${m.name}님을 세일즈 대상에서 뺐어요`,undoLast);return}
  if(!b){const tr=e.target.closest('tr[data-mk],tr[data-pg]');if(tr){const k=tr.dataset.pg?'pg|'+tr.dataset.pg:tr.dataset.mk;openMem=openMem===k?null:k;render()}return}
  if(b.dataset.mym!=null){const n=Number(b.dataset.mym);memYm=n?shiftYm(memYm,n):curYm();render();return}
  if(b.dataset.note&&canWrite){const [tid,...rest]=b.dataset.note.split('|'),name=rest.join('|');noteKey={tid,name};$('nsub').textContent=`${name} · ${tName(tid)}`;$('ntext').value=noteOf(tid,name);$('ncount').textContent=`${$('ntext').value.length}/300`;
    try{$('ndlg').showModal()}catch(_){$('ndlg').setAttribute('open','')}$('ntext').focus();return}
  if(b.dataset.mcopy){const [tid,...rest]=b.dataset.mcopy.split('|'),name=rest.join('|'),ym=memYm;
    const ss=(compute().sessions[tid]||[]).filter(x=>x.name===name&&x.date.slice(0,7)===ym&&x.done);
    const txt=`${name} ${Number(ym.slice(5))}월 진행 ${ss.length}회 (트레이너 ${tName(tid)})\n`+ss.map((x,i)=>`${i+1}. ${x.date} (${WD[fromKey(x.date).getDay()]}) ${x.hr}:${pad(x.min||0)}`).join('\n');
    navigator.clipboard.writeText(txt).then(()=>toast('복사했어요. 세션지와 대조해 보세요')).catch(()=>toast('복사가 안 됐어요. 목록을 직접 확인해 주세요'));return}
  if(!canWrite)return;
  if(b.dataset.cur||b.dataset.curx){const m=members[b.dataset.cur||b.dataset.curx];if(!m)return;const on=!!b.dataset.cur,g=(compute().groups[m.tid+'|'+m.name]||[]);
    beginAction(`${m.name} 차감 회원권 ${on?'지정':'해제'}`,m.tid);g.forEach(x=>{const want=on&&x.id===m.id;if(!!x.cur===want)return;const d=memData(x);if(want)d.cur=true;else delete d.cur;putMember(x.id,d)});
    changed();toast(on?`${m.name} ${m.start} 결제 회원권부터 차감해요`:`${m.name} 지정을 풀었어요 · 결제가 빠른 회원권부터 차감해요`,undoLast);return}
  if(b.dataset.pks){const m=members[b.dataset.pks];if(!m)return;
    if(!m.pkgSales&&!(m.total>0)){const eb=document.createElement('button');eb.dataset.med=m.id;$('mtbl').appendChild(eb);eb.click();eb.remove();$('mf-pkgsales').checked=true;syncKind();$('mf-unit').textContent='결제 금액을 넣고 저장하면 이 패키지가 매출에 들어가요.';$('mf-total').focus();return}
    setPkgSales(m.id,!m.pkgSales);return}
  if(b.dataset.med){openMemberEdit(b.dataset.med);return}
  if(b.dataset.mre){const m=members[b.dataset.mre];if(!m)return;resetMember();$('mf-name').value=m.name;$('mf-tid').value=isCenterTid(m.tid)?CN_TID:m.tid;$('mf-kind').value=m.kind||'';$('mf-fee').value=m.fee||'';$('mf-pkgsales').checked=!!m.pkgSales;syncKind();
    $('mfdet').open=true;$('mf-legacy').checked=false;$('mf-due').value='';$('mf-start').value=key(new Date());$('mftitle').textContent=`${m.name} 재등록 (새 회원권)`;mfRenew=true;$('mf-save').textContent=saveLabel(true);$('mf-cancel').hidden=false;
    setTimeout(()=>$(m.kind==='fixed'?'mf-count':'mf-total').focus(),300);return}
  if(b.dataset.mdel){delMember(b.dataset.mdel)}
  if(b.dataset.mxfer)openXfer(b.dataset.mxfer);
  if(b.dataset.cno)openChurn(b.dataset.cno);
  if(b.dataset.cun){const m=members[b.dataset.cun];if(!m)return;const d=memData(m);delete d.churn;beginAction(`${m.name} 재등록 불가 취소`,m.tid);putMember(m.id,d);changed();toast(`${m.name} 표시를 지웠어요`,undoLast)}
  if(b.dataset.mref)openRefund(b.dataset.mref);
  if(b.dataset.runref){const m=members[b.dataset.runref];if(!m)return;const d=memData(m);delete d.refund;beginAction(`${m.name} 환불 취소`,m.tid);putMember(m.id,d);changed();toast(`${m.name} 환불을 취소했어요`,undoLast)}
});
// pay
$('pay').addEventListener('change',async e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.rfile!=null&&isAdmin&&t.files&&t.files[0]){const f=t.files[0];try{reconText=await readReconFile(f);reconHTML=runRecon(reconText);openDet.add('recon');render();toast(`${f.name} 읽었어요`)}catch(err){toast(err.message||'파일을 읽지 못했어요. 칸을 복사해 붙여 넣어 주세요.')}return}
  if(t.dataset&&t.dataset.rtext!=null){reconText=t.value;return}
  if(!canWrite)return;
  if(t.dataset.sales)saveSales(t.dataset.sales,t.value);
  if(t.dataset.rate)saveAdminRate(t.dataset.rate,t.value);
  if(t.dataset.pkg)saveAdminPkg(t.dataset.pkg,t.value);
  if(t.dataset.adj!=null&&isAdmin)saveAdj(t.dataset.adj,t.value);
  if(t.dataset.myrate!=null)saveMyRate(t.value);
  if(t.dataset.sup)saveSup(t.dataset.sup,t.value);
  if(t.dataset.tbonus!=null){const i=Number(t.dataset.tbonus),a=[...(policy.tiers||[])];a[i]={...a[i],bonus:Math.max(0,Math.round(num(t.value)*10000))};policy.tiers=a;savePolicy()}
  if(t.dataset.samt&&isAdmin){const m=members[t.dataset.samt];if(m){const v=Math.max(0,Math.round(num(t.value))),d=memData(m);if(t.value===''||v===m.total)delete d.salesAmt;else d.salesAmt=v;beginAction(`${m.name} 매출 수정 → ${won(d.salesAmt!=null?d.salesAmt:m.total)}`,m.tid);putMember(m.id,d);changed();toast(`${m.name} 매출을 고쳤어요`,undoLast)}}
  if(t.id==='pvat'){policy.vat=t.checked;savePolicy()}
  if(t.id==='ppkgprice'){policy.pkgPrice=Math.max(0,Math.round(num(t.value)));Object.values(members).forEach(m=>{if(m._auto)m.total=Math.round(m.count*pkgPrice())});savePolicy()}
  if(t.id==='ppkg'){policy.pkgRate=Math.max(0,Math.round(num(t.value)));savePolicy()}
  if(t.id==='pbase'){policy.base=t.value===''?0:Math.min(100,Math.max(0,num(t.value)));savePolicy()}
  if(t.dataset.tmin!=null||t.dataset.trate!=null){const i=Number(t.dataset.tmin??t.dataset.trate),a=[...(policy.tiers||[])];a[i]={...a[i],[t.dataset.tmin!=null?'min':'rate']:Math.max(0,t.dataset.tmin!=null?Math.round(num(t.value)*10000):num(t.value))};policy.tiers=a;savePolicy()}
});
$('pay').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.pktab!=null){pkgTab=b.dataset.pktab;render();return}
  if(b.dataset.xs&&isAdmin){const o=members[b.dataset.xs];moveSalesRetro(o,receiverOf(o));return}
  if(b.dataset.xsall!=null&&isAdmin){const u=unsoldXfers();if(!u.length)return;beginAction(`인계 매출 ${u.length}건 한 번에 옮기기`,u[0].o.tid);let t=0;u.forEach(x=>t+=moveSalesRetro(x.o,x.r,true));changed();toast(`${u.length}건 · 매출 ${won(t)}을 받은 선생님에게 옮겼어요`,undoLast);return}
  if(b.dataset.recog&&isAdmin){recognize(b.dataset.recog);return}
  if(b.dataset.rrun!=null&&isAdmin){reconText=$('pay').querySelector('[data-rtext]').value;reconHTML=runRecon(reconText);openDet.add('recon');render();return}
  if(b.dataset.rclear!=null&&isAdmin){reconText='';reconHTML='';render();return}
  if(b.dataset.ledger!=null){const l=payLedger(payYm),txt=l.map(x=>[x.name,x.cnt,(x.amt<0?'-₩':'₩')+Math.abs(x.amt).toLocaleString('ko-KR'),tName(x.t),x.d.endsWith('-99')?'':x.d,x.note].join('\t')).join('\n'),sum=l.reduce((a,x)=>a+x.amt,0);
    const done=()=>toast(`${l.length}줄 복사했어요 · 합계 ${won(sum)} (부가세 포함)`);navigator.clipboard.writeText(txt).then(done).catch(()=>{const ta=document.createElement('textarea');ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');done()}catch(_){toast('복사가 안 됐어요')}ta.remove()});return}
  if(b.dataset.pkon&&isAdmin){const m=members[b.dataset.pkon];if(!m)return;const i=(b.closest('tr')||b.parentElement).querySelector('[data-pkamt]'),amt=i?Math.round(num(i.value)):m.total;if(!(amt>0)){toast('결제 금액을 먼저 넣어 주세요');if(i)i.focus();return}setPkgSales(m.id,true,amt);return}
  if(b.dataset.pkoff&&isAdmin){setPkgSales(b.dataset.pkoff,false);return}
  if(b.id==='tadd2'){policy.tiers=[...(policy.tiers||[]),{min:0,rate:num(policy.base)||''}];savePolicy()}
  if(b.dataset.tdel!=null){policy.tiers=(policy.tiers||[]).filter((_,i)=>i!==Number(b.dataset.tdel));savePolicy()}
  if(b.id==='linkbtn'){const tid=$('linksel').value;if(!tid||!uid)return;if(!isAdmin){claimTrainer(tid);return}const data={...(pays[uid]||{}),tid,sales:(pays[uid]&&pays[uid].sales)||{}};pays[uid]=data;writeDoc('pay/'+uid,data);changed()}
});

document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-msub]');if(!b)return;msub=b.dataset.msub;render()});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-mview]');if(!b)return;const v=b.dataset.mview;$('mfilter').value='';mfTouched=true;mAllList=v==='list';msub=v==='idle'||v==='exp'||v==='due'?v:'all';render()});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-duepaid]');if(!b||!canWrite)return;const m=members[b.dataset.duepaid];if(!m||!m.due)return;const d=memData(m),amt=d.due.amt;d.duePaid=[...(d.duePaid||[]),{amt,at:key(new Date())}].slice(-20);delete d.due;
  beginAction(`${m.name} 미수금 수납`,m.tid);putMember(m.id,d);changed();toast(`${m.name} 미수금 ${won(amt)} 수납 완료로 기록했어요`,undoLast)});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#mdueview [data-med]');if(!b)return;const id=b.dataset.med;msub='all';if(adminUI()||isDesk)mAllList=true;render();
  const x=document.createElement('button');x.dataset.med=id;x.hidden=true;$('mtbl').appendChild(x);x.click();x.remove()});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pd]');if(!b)return;pdOpen=pdOpen===b.dataset.pd?'':b.dataset.pd;render()});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-ltab]');if(!b)return;ledTab=ledTab===b.dataset.ltab?'':b.dataset.ltab;render()});
// 최근 결제 내역의 건 → 기존 회원권 수정 화면 열기
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pedit]');if(!b||!canWrite||e.target.closest('[data-gom]'))return;const id=b.dataset.pedit;if(!members[id])return;peditId=id;msub='all';if(adminUI()||isDesk)mAllList=true;if(location.hash!=='#members')location.hash='#members';applyRoute('#members');const x=document.createElement('button');x.dataset.med=id;x.hidden=true;$('mtbl').appendChild(x);x.click();x.remove()});
// 회원 이름 → 담당 선생님 회원 목록으로 가서 그 회원을 보여줘요
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-gom]');if(!a)return;e.preventDefault();goMember(a.dataset.gom,a.dataset.gon,a.dataset.goid)});
function goMember(tid,name,id){if(view==='pay')memYm=payYm;const ft=whoKey(tid);msub='all';mAllList=false;$('msearch').value='';$('mshowall').checked=!!(id&&members[id]&&remainOf(members[id]).remain<=0);
  $('mfilter').innerHTML+=`<option value="${esc(ft)}"></option>`;$('mfilter').value=ft;mfTouched=true;if(location.hash!=='#members')location.hash='#members';render();
  setTimeout(()=>{const rows=[...document.querySelectorAll('#mtbl tr[data-mk]')],r=(id&&rows.find(x=>x.dataset.mid===id))||rows.find(x=>x.querySelector('td b')&&x.querySelector('td b').textContent===name);
    if(r){if(r.getAttribute('aria-expanded')!=='true')r.click();const r2=(id&&document.querySelector(`#mtbl tr[data-mid="${CSS.escape(id)}"]`))||[...document.querySelectorAll('#mtbl tr[data-mk]')].find(x=>x.querySelector('td b')&&x.querySelector('td b').textContent===name)||r;r2.scrollIntoView({block:'center'});r2.classList.add('flash');setTimeout(()=>r2.classList.remove('flash'),2500);return}
    const bn=baseName(name),g=[...document.querySelectorAll('#mtbl tr[data-pg]')].find(x=>x.dataset.pg===bn);
    if(g){if(g.getAttribute('aria-expanded')!=='true')g.click();setTimeout(()=>{const g2=[...document.querySelectorAll('#mtbl tr[data-pg]')].find(x=>x.dataset.pg===bn)||g;g2.scrollIntoView({block:'center'});g2.classList.add('flash');setTimeout(()=>g2.classList.remove('flash'),2500);const card=id&&document.querySelector(`#mtbl .pcard[data-pid="${CSS.escape(id)}"]`);if(card){card.scrollIntoView({block:'center'});card.classList.add('flash');setTimeout(()=>card.classList.remove('flash'),2500)}},120)}},400)}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-first]');if(!b||!adminUI())return;const m=members[b.dataset.first];if(!m)return;const ym=curYm(),mo=Number(ym.slice(5)),off=!!b.dataset.off,g=compute().groups[m.tid+'|'+m.name]||[];
  beginAction(`${m.name} 우선 차감 ${off?'해제':''}`,m.tid);g.forEach(x=>{const want=!off&&x.id===m.id;if((x.firstYm===ym)===want)return;const d=memData(x);if(want)d.firstYm=ym;else if(d.firstYm===ym)delete d.firstYm;putMember(x.id,d)});
  changed();toast(off?`${m.name} 기본 순서(패키지 → 먼저 결제한 회원권)로 돌렸어요`:`${m.name} ${mo}월 수업을 이 회원권에서 우선 차감해요`,undoLast)});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-mlistall]');if(!b)return;mAllList=true;render()});
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-papprove]');if(a){approvePending(a.dataset.papprove);return}const r=e.target.closest&&e.target.closest('[data-preject]');if(r){askRejectPending(r.dataset.preject);return}const c=e.target.closest&&e.target.closest('[data-pcancel]');if(c){cancelPending(c.dataset.pcancel);return}const ea=e.target.closest&&e.target.closest('[data-eapprove]');if(ea){approveEditReq(ea.dataset.eapprove);return}const erj=e.target.closest&&e.target.closest('[data-ereject]');if(erj){askRejectEditReq(erj.dataset.ereject);return}const ec=e.target.closest&&e.target.closest('[data-ecancel]');if(ec){cancelEditReq(ec.dataset.ecancel);return}
  const tg=e.target.closest&&e.target.closest('[data-assign-toggle]');if(tg){assignOpen=!assignOpen;render();return}const ab=e.target.closest&&e.target.closest('[data-assign]');if(ab){assignMember(ab.dataset.assign);return}
  const aj=e.target.closest&&e.target.closest('[data-assignjump]');if(aj){assignOpen=true;render();setTimeout(()=>{const s=document.querySelector(`[data-assignsel="${(window.CSS&&CSS.escape)?CSS.escape(aj.dataset.assignjump):aj.dataset.assignjump}"]`);if(s){s.scrollIntoView({block:'center'});s.focus()}},60);return}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-mtr]');if(!b)return;mAllList=false;$('mfilter').innerHTML+=`<option value="${esc(b.dataset.mtr)}"></option>`;$('mfilter').value=b.dataset.mtr;mfTouched=true;render()});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#tc-go');if(!b||(!canWrite&&!isAdmin))return;const tid=b.dataset.tid,rv=$('tc-rate').value;
  if(rv===''){$('tc-rate').focus();toast('내 비율(%)을 넣어 주세요');return}
  const sv=$('tc-sales').value,ov={rate:Math.min(100,Math.max(0,num(rv))),sup:Math.max(0,Math.round(num($('tc-sup').value)*10000)),sales:sv===''?null:Math.max(0,Math.round(num(sv)*10000))||null};tcOv[tid+'|'+payYm]=ov;
  if(!isAdmin){saveMyRate(rv,tid);saveSales(tid,sv);saveSup(tid,$('tc-sup').value);toast('계산했어요')}else{changed();toast('미리보기로 계산했어요 (원장님 화면에서는 저장되지 않아요)')}});
// ---------- data ----------
$('mfdet').open=false;
route();
(async()=>{
  try{db=await claude.use('db')}catch(_){db=null}
  if(!db){setNote('미리보기 모드예요. 여기서 넣은 내용은 저장되지 않아요.');return}
  live=true;
  try{const u=await claude.use('user');if(u){const w=await u.can('data.write');if(w===false)canWrite=false;isAdmin=!!(await u.canEdit());isDesk=!isAdmin&&u.role&&(await u.role())==='desk';uid=await u.id();if(isDesk)route()}}catch(_){}
  const timer=setTimeout(()=>setNote('스케줄을 아직 불러오지 못했어요. 연결을 확인해 주세요.'),10000);
  const ready=()=>{clearTimeout(timer);setNote(canWrite?'':'보기 전용이에요. 입력하려면 원장님께 계정 승인을 받아주세요.')};
  const fail=()=>{clearTimeout(timer);setNote('일부 데이터를 불러오지 못했어요. 페이지를 다시 열어주세요.')};
  db.doc('gym/config').onSnapshot(snap=>{const v=snap.exists?snap.data()||{}:{};
    cfg={name:typeof v.name==='string'?v.name:'',trainers:Array.isArray(v.trainers)?v.trainers.filter(t=>t&&typeof t.id==='string'&&typeof t.name==='string'):[]};
    if(!snap.metadata.fromCache)ready();changed()},fail);
  db.doc('gym/policy').onSnapshot(snap=>{const v=snap.exists?snap.data()||{}:{};policy={base:v.baseSet===true?num(v.base)||0:0,tiers:Array.isArray(v.tiers)?v.tiers.filter(x=>x&&typeof x==='object'):[],vat:v.vat!==false,...(v.pkgRate!=null&&Number.isFinite(Number(v.pkgRate))?{pkgRate:Number(v.pkgRate)}:{}),...(v.pkgPrice!=null&&Number.isFinite(Number(v.pkgPrice))?{pkgPrice:Number(v.pkgPrice)}:{})};Object.values(members).forEach(m=>{if(m._auto)m.total=Math.round(m.count*pkgPrice())});calc=null;changed()},()=>{});
  db.collection('slots').onSnapshot(snap=>{const m={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};
    if(typeof v.date==='string'&&typeof v.tid==='string')m[d.id]={date:v.date,tid:v.tid,s:(v.s&&typeof v.s==='object')?v.s:{},off:(v.off&&typeof v.off==='object')?v.off:{},mn:(v.mn&&typeof v.mn==='object')?v.mn:{},t:(v.t&&typeof v.t==='object')?v.t:{},x:(v.x&&typeof v.x==='object')?v.x:{},ns:(v.ns&&typeof v.ns==='object')?v.ns:{},s2:(v.s2&&typeof v.s2==='object')?v.s2:{},mn2:(v.mn2&&typeof v.mn2==='object')?v.mn2:{},dayoff:v.dayoff===true}});docs=m;changed()},fail);
  db.collection('repeats').onSnapshot(snap=>{const r={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};
    r[d.id]=(Array.isArray(v.items)?v.items:[]).filter(x=>x&&typeof x.id==='string'&&Number.isInteger(x.wd)&&Number.isInteger(x.hr)&&typeof x.name==='string'&&typeof x.from==='string')});reps=r;changed()},()=>{});
  db.collection('logs').where('date','>=',addDays(key(new Date()),-14)).onSnapshot(snap=>{const m={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};m[d.id]={date:v.date,entries:Array.isArray(v.entries)?v.entries.filter(x=>x&&typeof x.msg==='string'&&typeof x.at==='number'):[]}});logDocs=m;rebuildLogs()},()=>{});
  db.collection('notes').onSnapshot(snap=>{const m={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};if(typeof v.text==='string'&&typeof v.name==='string')m[d.id]={tid:v.tid,name:v.name,text:v.text.slice(0,300),at:num(v.at)}});notes=m;changed()},()=>{});
function parseMem(v,id,depth){if(!v||typeof v.name!=='string'||typeof v.tid!=='string'||typeof v.start!=='string'||!(num(v.count)>0))return null;
  const autoT=v.kind==='fixed'&&!(num(v.total)>0);
  const rec={id,name:v.name.trim(),tid:v.tid,total:autoT?Math.round(Math.round(num(v.count))*pkgPrice()):Math.max(0,num(v.total)),...(autoT?{_auto:true}:{}),count:Math.round(num(v.count)),start:v.start,created:num(v.created),kind:v.kind==='fixed'?'fixed':'',fee:Math.max(0,num(v.fee)),svc:Math.max(0,Math.round(num(v.svc))),...(Math.round(num(v.prior))!==0?{prior:Math.round(num(v.prior))}:{}),...(v.legacy===true?{legacy:true}:{}),...(v.cur===true?{cur:true}:{}),...(typeof v.firstYm==='string'&&/^\d{4}-\d{2}$/.test(v.firstYm)?{firstYm:v.firstYm}:{}),...(v.due&&num(v.due.amt)>0?{due:{amt:Math.round(num(v.due.amt)),at:typeof v.due.at==='string'?v.due.at:''}}:{}),...(Array.isArray(v.duePaid)?{duePaid:v.duePaid.filter(x=>x&&num(x.amt)>0).slice(-20)}:{}),...(v.open!=null&&v.open!==''&&isFinite(Number(v.open))?{open:Math.max(0,Math.round(Number(v.open))),...(typeof v.openAt==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.openAt)?{openAt:v.openAt}:{})}:{}),...(v.base&&typeof v.base==='object'&&typeof v.base.at==='string'&&num(v.base.used)>=0?{base:{at:v.base.at,used:Math.round(num(v.base.used))}}:{}),noSales:v.noSales===true||(v.kind==='fixed'&&v.pkgSales!==true),...(v.kind==='fixed'&&v.pkgSales===true?{pkgSales:true}:{}),...(v.salesAmt!=null&&v.salesAmt!==''&&Number.isFinite(Number(v.salesAmt))?{salesAmt:Math.max(0,Math.round(num(v.salesAmt)))}:{}),...(v.pros&&typeof v.pros==='object'?{pros:{amt:Math.max(0,num(v.pros.amt)),cnt:Math.max(0,Math.round(num(v.pros.cnt))),ym:typeof v.pros.ym==='string'?v.pros.ym:key(new Date()).slice(0,7)}}:{}),
    ...(v.refund&&typeof v.refund==='object'&&typeof v.refund.date==='string'?{refund:{amt:Math.max(0,num(v.refund.amt)),pen:Math.max(0,num(v.refund.pen)),date:v.refund.date,keep:Math.max(0,num(v.refund.keep))}}:{}),
    ...(v.xfer&&typeof v.xfer==='object'&&typeof v.xfer.to==='string'?{xfer:{n:Math.max(0,num(v.xfer.n)),to:v.xfer.to,at:String(v.xfer.at||''),...(num(v.xfer.sales)>0?{sales:num(v.xfer.sales)}:{})}}:{}),
    ...(v.from&&typeof v.from==='object'&&typeof v.from.tid==='string'?{from:{tid:v.from.tid}}:{}),
    ...(v.churn&&typeof v.churn==='object'?{churn:{reason:typeof v.churn.reason==='string'?v.churn.reason:'기타',at:typeof v.churn.at==='string'?v.churn.at:''}}:{})};
  if(v.pending===true){rec.pending=true;rec.pendingBy=typeof v.pendingBy==='string'?v.pendingBy:'';rec.pendingAt=num(v.pendingAt);rec.pendingTid=typeof v.pendingTid==='string'?v.pendingTid:'';return rec}
  if(!depth&&v.editReq&&typeof v.editReq==='object'&&v.editReq.data&&typeof v.editReq.data==='object'){
    const ed=parseMem(v.editReq.data,undefined,1);
    if(ed){delete ed.editReq;rec.editReq={data:ed,by:typeof v.editReq.by==='string'?v.editReq.by:'',byRole:v.editReq.byRole==='desk'?'desk':'trainer',at:num(v.editReq.at),tid:typeof v.editReq.tid==='string'?v.editReq.tid:ed.tid}}
  }
  return rec;
}
  db.collection('members').onSnapshot(snap=>{const m={},pm={};snap.docs.forEach(d=>{if(!d.exists)return;const rec=parseMem(d.data()||{},d.id,0);if(!rec)return;if(rec.pending===true)pm[d.id]=rec;else m[d.id]=rec;});members=m;pendingMembers=pm;changed()},()=>{});
  db.collection('duty').onSnapshot(snap=>{const m={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};if(!/^\d{4}-\d{2}-\d{2}$/.test(d.id))return;const arr=o=>Array.isArray(o)?o.filter(x=>typeof x==='string').slice(0,10):o&&typeof o==='object'?{tids:Array.isArray(o.tids)?o.tids.filter(x=>typeof x==='string').slice(0,10):[],names:Array.isArray(o.names)?o.names.filter(x=>typeof x==='string').map(x=>x.slice(0,20)).slice(0,6):[]}:[];m[d.id]={am:arr(v.am),pm:arr(v.pm),all:arr(v.all),names:Array.isArray(v.names)?v.names.filter(x=>typeof x==='string').map(x=>x.slice(0,20)).slice(0,8):[],note:typeof v.note==='string'?v.note.slice(0,120):''}});duty=m;changed()});
  db.collection('adj').onSnapshot(snap=>{const m={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};if(typeof v.tid==='string'&&typeof v.ym==='string')m[d.id]={tid:v.tid,ym:v.ym,amt:num(v.amt),memo:typeof v.memo==='string'?v.memo:''}});adjs=m;changed()},()=>{});
  db.collection('claims').onSnapshot(snap=>{const c={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};if(typeof v.tid==='string')c[d.id]={tid:v.tid,at:num(v.at)}});claims=c;changed()},()=>{});
  if(uid)db.collection('pay').onSnapshot(snap=>{const p={};let ar={},ap={};snap.docs.forEach(d=>{if(!d.exists)return;const v=d.data()||{};if(d.id==='_roll'){window.roll=(v.ym&&typeof v.ym==='object')?v.ym:{};return}if(d.id==='_rates'){ar=(v.rates&&typeof v.rates==='object')?v.rates:{};ap=(v.pkgRate&&typeof v.pkgRate==='object')?v.pkgRate:{};return}p[d.id]={tid:typeof v.tid==='string'?v.tid:'',sales:(v.sales&&typeof v.sales==='object')?v.sales:{},goals:(v.goals&&typeof v.goals==='object')?v.goals:{},sup:(v.sup&&typeof v.sup==='object')?v.sup:{},officialRate:v.officialRate,myRate:v.myRate}});pays=p;adminRates=ar;adminPkg=ap;changed()},()=>{});
})();

/* ===== 페이롤 생성 ===== */
/* 페이롤 생성 (원장 전용) — 그 달 스케줄에서 완료된 수업이 있는 회원권만 모아 11월 PT 페이롤 양식 그대로 엑셀을 만들어요. */
(function(){
'use strict';
const CATS=['리뉴','패키지','BR','체험PT','OT/플로팅'];
window.roll={};   /* roll[ym] = {bonus:{tid:원}, } — pay/_roll 문서 */
const R=()=>window.roll||{};
const rym=ym=>R()[ym]||{};
window.rollBonus=(tid,ym)=>{const b=(rym(ym).bonus||{})[tid];return b==null||b===''?null:Math.max(0,num(b))};
function saveRoll(fn){const r=JSON.parse(JSON.stringify(R()));r[payYm]=r[payYm]||{};fn(r[payYm]);window.roll=r;writeDoc('pay/_roll',{ym:r});changed()}

/* ---------- 데이터 ---------- */
function usedThrough(m,tid,ym,c){const end=lastDay(ym);const after=(c.sessions[tid]||[]).filter(s=>s.done&&s.pkg&&s.pkg.id===m.id&&s.date>end).length;return Math.max(0,c.stat[m.id].used-after)}
/* 아래 개수 표 = 실제 매출로 이어진 개수 (정산과 무관)
   패키지: 이 달 배정·등록 건수 · BR: 등록 기준(직접 입력) · 체험PT: 체험 후 등록 · OT/플로팅: OT 후 등록 · 리뉴: 그 밖의 재등록 */
function convOf(tid,ym){const out={},ots=otList(tid,ym);ots.forEach(x=>{const r=otResult(x,tid);if(r.k==='ok'&&r.m&&String(r.m.start).slice(0,7)===ym&&!out[r.m.id])out[r.m.id]=x.type==='trial'?'체험PT':'OT/플로팅'});return out}
function catOf(line,conv){if(!line.m||line.adj)return '';if(line.m.kind==='fixed')return '패키지';return conv[line.m.id]||'리뉴'}
const labelOf=l=>l.neg?'환불':l.fx?'패키지':l.cat?'리뉴':'';
function countsOf(tid,ym,ls){const cnt={패키지:pkgItems(ym).filter(x=>x.who===tid).length,BR:0,체험PT:0,'OT/플로팅':0,리뉴:0};ls.forEach(l=>{if(l.pay&&l.cat&&l.cat!=='패키지')cnt[l.cat]++});return cnt}
function rollData(tid,ym){
  const c=compute(),p=payFor(tid,ym),pt=[],pk=[],from=ym+'-01',to=lastDay(ym);
  p.by.forEach(b=>{if(!b.mem)return;const m=b.mem,row={name:b.pn+(b.ord?b.ord:''),cnt:m.count,n:b.n,amt:num(m.total),used:usedThrough(m,tid,ym,c),start:m.start};(b.fx?pk:pt).push(row)});
  const unregMap={};
  (c.sessions[tid]||[]).filter(s=>s.done&&!s.pkg&&s.date>=from&&s.date<=to).forEach(s=>{
    const hasMem=!!(c.groups[tid+'|'+s.name]||[]).length;
    const u=unregMap[s.name]=unregMap[s.name]||{name:s.name,n:0,hasMem,reason:hasMem?'횟수 초과 · 재등록 필요':'회원권 미등록',sessions:[]};
    u.n++;u.sessions.push({date:s.date,hr:s.hr,min:s.min||0,ns:s.ns||''});
  });
  const unregList=Object.values(unregMap).map(u=>{u.sessions.sort((a,b)=>a.date.localeCompare(b.date)||a.hr-b.hr||a.min-b.min);return u}).sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name));
  const conv=convOf(tid,ym),gr=v=>Math.round(vatOn()?v*1.1:v),ls=salesLines(tid,ym).map(x=>({date:x.date,cat:catOf(x,conv),name:x.adj?'원장님 추가 매출':x.name,n:x.pay&&x.m?x.m.count:(x.neg&&x.m?-Math.round(Math.abs(x.amt)/(unitOf(x.m)||1)):''),gross:x.adj?num(x.amt):gr(x.amt),net:Math.round(x.amt),id:x.m&&!x.adj?x.m.id:'',fx:!!(x.m&&x.m.kind==='fixed'),pay:!!x.pay,neg:x.amt<0,sales:true}));
  /* 매출에 안 잡히는 등록·배정도 등록표에는 적어요 (매출합계에는 들어가고 페이롤 적용매출에는 안 들어가요) */
  const seen=new Set(ls.filter(l=>l.pay).map(l=>l.id)),extra=[];
  pkgItems(ym).filter(x=>x.who===tid&&!seen.has(x.m.id)).forEach(x=>{seen.add(x.m.id);extra.push(x.m)});
  Object.values(members).forEach(m=>{if(m.tid===tid&&!m.legacy&&m.kind!=='fixed'&&m.noSales&&String(m.start).slice(0,7)===ym&&!seen.has(m.id)){seen.add(m.id);extra.push(m)}});
  extra.forEach(m=>{const g=num(m.salesAmt!=null?m.salesAmt:m.total)||(m.kind==='fixed'?m.count*pkgPrice():0);ls.push({date:m.start,cat:m.kind==='fixed'?'패키지':(conv[m.id]||'리뉴'),name:m.name,n:m.count,gross:g,net:Math.round(vatOn()?g/1.1:g),id:m.id,fx:m.kind==='fixed',pay:true,neg:false,sales:false})});
  ls.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  const cnt=countsOf(tid,ym,ls);
  const ob=rollBonus(tid,ym),bonus=ob!=null?ob:bonusFor(p.sales);
  const ptFee=pt.reduce((a,r)=>a+(r.amt/(vatOn()?1.1:1)/r.cnt)*(p.rate/100)*r.n,0),pkFee=pk.reduce((a,r)=>a+p.pkgRate*r.n,0);
  return {p,pt,pk,ls,cnt,sup:p.sup,bonus,ptFee,pkFee,total:ptFee+pkFee+p.sup+bonus,unreg:p.by.filter(b=>!b.mem).reduce((a,b)=>a+b.n,0),unregList};
}

/* ---------- 화면 ---------- */
const openRollUnreg=new Set();
function rollUnregHtml(t,d){
  const rows=d.unregList.map(u=>{
    const chips=u.sessions.map(s=>`<span class="dchip">${s.date.slice(5).replace('-','/')}(${WD[fromKey(s.date).getDay()]}) ${s.hr}:${pad(s.min)}${s.ns?' <b>NS</b>':''}</span>`).join('');
    return `<div class="runreg-item"><div class="runreg-top"><b>${esc(u.name)}</b> <span class="runreg-cnt">${u.n}회</span> <span class="tag warn">${esc(u.reason)}</span>${u.hasMem?`<button type="button" class="b sm runreg-go" data-runreg-tid="${esc(t.id)}" data-runreg-mem="${esc(u.name)}">회원 보기 →</button>`:`<button type="button" class="b sm runreg-go" data-runreg-tid="${esc(t.id)}" data-runreg-mem="${esc(u.name)}">회원 탭 →</button>`}</div><div class="runreg-chips">${chips}</div></div>`;
  }).join('');
  return `<tr class="runreg-det"><td colspan="13"><div class="runreg-head"><span><b>${esc(t.name)}</b> · 미등록 수업 상세 (${d.unreg}회 · ${d.unregList.length}명)</span><button type="button" class="b sm" data-runreg="${esc(t.id)}">닫기</button></div><div class="runreg-list">${rows}</div></td></tr>`;
}
window.rollPage=function(){
  const dis=canWrite?'':'disabled',ts=cfg.trainers.map(t=>({t,d:rollData(t.id,payYm)})),act=ts.filter(x=>x.d.pt.length||x.d.pk.length);
  const tot=k=>ts.reduce((a,x)=>a+x.d[k],0),man=v=>v?+(v/10000).toFixed(1):'';
  return `<div class="rollhd"><div><h2 style="margin:0">${esc(ymLabel(payYm))} 페이롤</h2><p class="muted" style="margin:4px 0 0">이 달 스케줄에서 <b>완료된 수업이 있는 회원권</b>만 들어가요. 수업 기록이 없는 회원은 빠져요. 비율·영업지원금·보너스를 넣으면 엑셀에 그대로 계산돼요.</p></div>
    <button class="b pri" id="rollxl" ${act.length?'':'disabled'}>엑셀 다운로드</button></div>
  <div class="scroll"><table class="ledger stack padm roll"><thead><tr><th>트레이너</th><th class="n">일반 수업</th><th class="n">패키지 수업</th><th class="n">페이롤 적용 매출</th><th class="n">비율 %</th><th class="n">영업지원금<br><small class="muted">만원 · OT 인센티브 칸</small></th><th class="n">보너스<br><small class="muted">만원 · 타겟보너스 칸</small></th><th class="n">총수업료</th><th class="n">합계</th><th class="n">패키지<br><small class="muted">배정·등록</small></th><th class="n">체험PT<br><small class="muted">등록</small></th><th class="n">OT/플로팅<br><small class="muted">등록</small></th><th class="n">리뉴<br><small class="muted">등록</small></th></tr></thead><tbody>${ts.map(({t,d})=>{const nP=d.pt.reduce((a,r)=>a+r.n,0),nK=d.pk.reduce((a,r)=>a+r.n,0),ob=rollBonus(t.id,payYm),op=d.unreg&&openRollUnreg.has(t.id);
    return `<tr class="${nP+nK?'':'dim'}"><td><b>${esc(t.name)}</b>${d.unreg?`<br><button type="button" class="tag warn runreg-btn" data-runreg="${esc(t.id)}" aria-expanded="${op}" title="눌러서 미등록 수업 상세 내역 보기">미등록 수업 ${d.unreg}회 제외 ${op?'▴':'▾'}</button>`:''}</td><td class="n">${nP}회 <small class="muted">${d.pt.length}명</small></td><td class="n">${nK}회 <small class="muted">${d.pk.length}명</small></td><td class="n">${manwon(d.p.sales)}</td>
    <td class="n"><input type="number" class="pct" min="0" max="100" step="1" inputmode="numeric" data-rate="${esc(t.id)}" value="${okRate(adminRates[t.id])?esc(adminRates[t.id]):''}" placeholder="${d.p.noRate?'입력':esc(d.p.rate)}" ${dis} aria-label="${esc(t.name)} 비율"></td>
    <td class="n"><input type="number" min="0" step="any" inputmode="decimal" data-sup="${esc(t.id)}" value="${esc(man(d.sup))}" placeholder="0" ${dis} style="width:6.5em" aria-label="${esc(t.name)} 영업지원금"></td>
    <td class="n"><input type="number" min="0" step="any" inputmode="decimal" data-rbonus="${esc(t.id)}" value="${ob!=null?esc(man(ob)||0):''}" placeholder="${esc(man(bonusFor(d.p.sales))||0)}" ${dis} style="width:6.5em" aria-label="${esc(t.name)} 보너스"></td>
    <td class="n">${won(d.ptFee+d.pkFee)}</td><td class="n"><b>${won(d.total)}</b></td><td class="n">${d.cnt['패키지']}</td><td class="n">${d.cnt['체험PT']}</td><td class="n">${d.cnt['OT/플로팅']}</td><td class="n">${d.cnt['리뉴']}</td></tr>${op&&d.unregList.length?rollUnregHtml(t,d):''}`}).join('')}</tbody>
  <tfoot><tr><td>합계</td><td></td><td></td><td class="n">${manwon(ts.reduce((a,x)=>a+x.d.p.sales,0))}</td><td></td><td class="n">${won(tot('sup'))}</td><td class="n">${won(tot('bonus'))}</td><td class="n">${won(ts.reduce((a,x)=>a+x.d.ptFee+x.d.pkFee,0))}</td><td class="n"><b>${won(tot('total'))}</b></td><td class="n">${ts.reduce((a,x)=>a+x.d.cnt['패키지'],0)}</td><td class="n">${ts.reduce((a,x)=>a+x.d.cnt['체험PT'],0)}</td><td class="n">${ts.reduce((a,x)=>a+x.d.cnt['OT/플로팅'],0)}</td><td class="n">${ts.reduce((a,x)=>a+x.d.cnt['리뉴'],0)}</td></tr></tfoot></table></div>
  <p class="muted" style="margin:6px 0 14px">비율은 정산 탭 "적용 비율"과 같은 값이에요 (비우면 매출 구간 비율). 보너스는 비우면 매출 구간 보너스가 들어가요. 패키지 수업은 1회 ${won(pkgBase())} (트레이너별로 바꾼 값이 있으면 그 값)으로 계산해요.</p>
  <p class="muted" style="margin:0 0 14px">엑셀 맨 아래 개수 표(패키지 · BR · 체험PT · OT/플로팅 · 리뉴 · 도합)는 정산과 상관없이 <b>실제 매출로 이어진 개수</b>예요. 패키지 = 이 달 등록·배정 건수 합계 · 체험PT = 이 달 체험을 받고 등록한 건수 · OT/플로팅 = 이 달 OT를 받고 등록한 건수 · 리뉴 = 그 밖의 재등록 건수. BR(등록 기준)은 사이트에서 알 수 없어서 0으로 넣어 두니 엑셀에서 직접 고치세요.</p>`;
};
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!isAdmin||!canWrite)return;
  if(t.dataset.rbonus!=null&&t.closest('.roll')){const tid=t.dataset.rbonus;saveRoll(r=>{r.bonus=r.bonus||{};if(t.value==='')delete r.bonus[tid];else r.bonus[tid]=Math.max(0,Math.round(num(t.value)*10000))});toast('보너스를 저장했어요')}});
document.addEventListener('click',e=>{
  const ub=e.target.closest&&e.target.closest('[data-runreg]');
  if(ub){const tid=ub.dataset.runreg;openRollUnreg.has(tid)?openRollUnreg.delete(tid):openRollUnreg.add(tid);render();return}
  const mb=e.target.closest&&e.target.closest('[data-runreg-mem]');
  if(mb){const ft=whoKey(mb.dataset.runregTid||''),nm=mb.dataset.runregMem||'';msub='all';mAllList=false;$('msearch').value=nm;if($('mfilter')){if(![...$('mfilter').options].some(o=>o.value===ft))$('mfilter').innerHTML+=`<option value="${esc(ft)}"></option>`;$('mfilter').value=ft;mfTouched=true}if(location.hash!=='#members')location.hash='#members';render();return}
  const b=e.target.closest&&e.target.closest('#rollxl');if(!b)return;try{downloadRoll()}catch(err){console.error(err);toast('엑셀을 만들지 못했어요')}});

/* ---------- 엑셀 (xlsx 직접 작성 · 외부 라이브러리 없음) ---------- */
const xe=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
const col=i=>{let s='';i++;while(i){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=(i-m-1)/26}return s};
const ci=c=>c.split('').reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1;
/* 스타일 번호 */
const S={n:0,title:1,rate:2,secPT:3,secPK:4,hd:5,name:6,int:7,won:8,sumI:9,sumW:10,date:11,lbl:12,lblY:13,chd:14,cname:15,cval:16,ctot:17,cwon:18,ctxt:19,hdR:20,green:21,dateR:22,txtR:23,wonR:24,greenR:25,valR:26,lblO:27,lblG:28};
const STYLES=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;₩&quot;#,##0;[Red]\\-&quot;₩&quot;#,##0;&quot;-&quot;"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="166" formatCode="#,##0"/></numFmts>
<fonts count="7"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="22"/><name val="맑은 고딕"/></font><font><b/><sz val="26"/><name val="맑은 고딕"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/></font><font><strike/><sz val="11"/><color rgb="FFFF0000"/><name val="맑은 고딕"/></font></fonts>
<fills count="12"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0070C0"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFC000"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFDE9D9"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDAEEF3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF00FF00"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFED7D31"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF70AD47"/></patternFill></fill></fills>
<borders count="4"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>
<border><left style="medium"><color auto="1"/></left><right style="medium"><color auto="1"/></right><top style="medium"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border>
<border><left style="thick"><color auto="1"/></left><right style="thick"><color auto="1"/></right><top style="thick"><color auto="1"/></top><bottom style="thick"><color auto="1"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="29">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="5" fillId="8" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="5" fillId="6" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="9" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="165" fontId="6" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="6" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="164" fontId="6" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="0" fontId="6" fillId="9" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="6" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="4" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="4" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function Sheet(name){this.name=name;this.cells={};this.merges=[];this.cols={};this.rows={}}
Sheet.prototype.set=function(ref,v,s,f){this.cells[ref]={v,s:s||0,f}};
Sheet.prototype.merge=function(a,b,s){this.merges.push(a+':'+b);if(s!=null){const c0=ci(a.match(/[A-Z]+/)[0]),c1=ci(b.match(/[A-Z]+/)[0]),r0=+a.match(/\d+/)[0],r1=+b.match(/\d+/)[0];for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){const k=col(c)+r;if(!this.cells[k])this.set(k,null,s)}}};
Sheet.prototype.xml=function(){const byRow={};Object.entries(this.cells).forEach(([k,c])=>{const r=+k.match(/\d+/)[0];(byRow[r]=byRow[r]||[]).push([k,c])});
  const rows=Object.keys(byRow).map(Number).sort((a,b)=>a-b).map(r=>{const cs=byRow[r].sort((a,b)=>ci(a[0].match(/[A-Z]+/)[0])-ci(b[0].match(/[A-Z]+/)[0])).map(([k,c])=>{const s=c.s?` s="${c.s}"`:'';
      if(c.f!=null)return `<c r="${k}"${s}${typeof c.v==='string'?' t="str"':''}><f>${xe(c.f)}</f>${c.v==null||c.v===''?'':`<v>${xe(typeof c.v==='number'?(+c.v.toFixed(6)):c.v)}</v>`}</c>`;
      if(c.v==null||c.v==='')return `<c r="${k}"${s}/>`;
      if(typeof c.v==='number')return `<c r="${k}"${s}><v>${+c.v.toFixed(6)}</v></c>`;
      return `<c r="${k}"${s} t="inlineStr"><is><t xml:space="preserve">${xe(c.v)}</t></is></c>`}).join('');
    const h=this.rows[r]?` ht="${this.rows[r]}" customHeight="1"`:'';return `<row r="${r}"${h}>${cs}</row>`}).join('');
  const cols=Object.keys(this.cols).length?'<cols>'+Object.entries(this.cols).sort((a,b)=>ci(a[0])-ci(b[0])).map(([c,w])=>`<col min="${ci(c)+1}" max="${ci(c)+1}" width="${w}" customWidth="1"/>`).join('')+'</cols>':'';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0" zoomScale="85" zoomScaleNormal="85"/></sheetViews><sheetFormatPr defaultRowHeight="16.5"/>${cols}<sheetData>${rows}</sheetData>${this.merges.length?`<mergeCells count="${this.merges.length}">${this.merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`};

const serial=d=>{const [y,m,dd]=d.split('-').map(Number);return (Date.UTC(y,m-1,dd)-Date.UTC(1899,11,30))/864e5};

function trainerSheet(t,ym,d){
  const sh=new Sheet(t.name),mo=+ym.slice(5),yr=ym.slice(0,4),vat=vatOn(),rate=d.p.rate;
  Object.assign(sh.cols,{A:15.2,B:11.7,C:9.5,D:13.5,E:13.1,F:13.5,G:15.2,H:9.5,I:9.5,J:3,K:3,L:14.6,M:14.1,N:12.7,O:13.9,P:19.7,Q:17.7,R:17});
  sh.rows[1]=49.5;
  sh.set('A1',`${yr}년 (${mo})월 PT PAYROLL`,S.title);sh.merge('A1','I1',S.title);
  sh.set('L1',`${rate}%(${Math.round(d.p.sales/10000)})`,S.rate);sh.merge('L1','R3',S.rate);
  sh.set('A2','PT',S.secPT);sh.merge('A2','I3',S.secPT);
  const HD=['회원명','계약세션','진행세션','등록금액','Session 단가','수업단가','Total 수업료','누적세션','남은세션'];
  const header=r=>HD.forEach((h,i)=>sh.set(col(i)+r,h,S.hd));
  const div=vat?'/1.1':'';
  const body=(rows,r0,extra,pk)=>{let r=r0;const fill=(x)=>{const E=x?(x.cnt?x.amt/(vat?1.1:1)/x.cnt:0):0,F=pk?d.p.pkgRate:E*rate/100;
      sh.set('A'+r,x?x.name:'',S.name);sh.set('B'+r,x?x.cnt:'',S.int);sh.set('C'+r,x?x.n:'',S.int);sh.set('D'+r,x?x.amt:'',S.won);
      sh.set('E'+r,x?E:0,S.won,`IFERROR((D${r}${div})/B${r},0)`);
      if(pk)sh.set('F'+r,x?F:'',S.won);else sh.set('F'+r,x?F:0,S.won,`IFERROR(E${r}*${rate/100},0)`);
      sh.set('G'+r,x?x.n*F:0,S.won,`C${r}*F${r}`);sh.set('H'+r,x?x.used:'',S.int);sh.set('I'+r,x?x.cnt-x.used:0,S.int,`B${r}-H${r}`);r++};
    rows.forEach(fill);for(let i=0;i<extra;i++)fill(null);return r};
  header(4);let r=body(d.pt,5,3,false);const ptSum=r;
  sh.set('A'+r,'합계',S.sumI);['B','D','H','I'].forEach(c=>sh.set(c+r,'',S.sumI));
  sh.set('C'+r,d.pt.reduce((a,x)=>a+x.n,0),S.sumI,`SUM(C5:C${r-1})`);sh.set('E'+r,'',S.sumW);sh.set('F'+r,'',S.sumW);
  sh.set('G'+r,d.ptFee,S.sumW,`SUM(G5:G${r-1})`);
  r+=1;sh.set('A'+r,'Package',S.secPK);sh.merge('A'+r,'I'+(r+1),S.secPK);r+=2;header(r);const pk0=r+1;r=body(d.pk,pk0,3,true);const pkSum=r;
  sh.set('A'+r,'합계',S.sumI);['B','D','H','I'].forEach(c=>sh.set(c+r,'',S.sumI));
  sh.set('C'+r,d.pk.reduce((a,x)=>a+x.n,0),S.sumI,`SUM(C${pk0}:C${r-1})`);sh.set('E'+r,'',S.sumW);sh.set('F'+r,'',S.sumW);
  sh.set('G'+r,d.pkFee,S.sumW,`SUM(G${pk0}:G${r-1})`);
  /* 오른쪽: 이 달 등록·결제 목록 (양식처럼 L4부터) */
  let q=4;d.ls.forEach(l=>{const dt=/^\d{4}-\d{2}-\d{2}$/.test(l.date)?l.date:'',R=l.neg,lb=labelOf(l),cs=lb==='리뉴'?S.green:(R?S.txtR:S.ctxt);
    sh.set('L'+q,dt?serial(dt):'-',dt?(R?S.dateR:S.date):(R?S.txtR:S.ctxt));sh.set('M'+q,lb,cs);sh.set('N'+q,'',R?S.txtR:S.ctxt);sh.set('O'+q,l.name,R?S.txtR:S.ctxt);sh.set('P'+q,l.n,R?S.valR:S.cval);sh.set('Q'+q,l.gross,R?S.wonR:S.cwon);sh.set('R'+q,l.net,R?S.wonR:S.cwon);q++});
  const lsEnd=q-1;const net=d.ls.reduce((a,l)=>a+l.net,0),gross=d.ls.reduce((a,l)=>a+l.gross,0);
  sh.set('P'+q,'합계',S.lbl);sh.set('Q'+q,gross,S.cwon,d.ls.length?`SUM(Q4:Q${lsEnd})`:null);sh.set('R'+q,net,S.cwon,d.ls.length?`SUM(R4:R${lsEnd})`:null);
  /* 요약 칸 */
  let s=Math.max(q+3,12);
  sh.set('L'+s,'매출합계',S.lblO);sh.merge('L'+s,'O'+s,S.lblO);sh.set('P'+s,net,S.won,d.ls.length?`R${q}`:null);
  s++;sh.set('L'+s,'페이롤 적용매출',S.lblY);sh.merge('L'+s,'O'+s,S.lblY);sh.set('P'+s,Math.round(d.p.sales),S.won);
  s++;sh.set('L'+s,'총 진행세션',S.lblY);sh.merge('L'+s,'P'+s,S.lblY);
  s++;sh.set('L'+s,'일반',S.lblG);sh.merge('L'+s,'M'+s,S.lblG);sh.set('N'+s,'패키지',S.lblG);sh.merge('N'+s,'O'+s,S.lblG);sh.set('P'+s,'TOTAL SESSIONS',S.lblG);
  s++;const nP=d.pt.reduce((a,x)=>a+x.n,0),nK=d.pk.reduce((a,x)=>a+x.n,0);
  sh.set('L'+s,nP,S.int,`C${ptSum}`);sh.merge('L'+s,'M'+s,S.int);sh.set('N'+s,nK,S.int,`C${pkSum}`);sh.merge('N'+s,'O'+s,S.int);sh.set('P'+s,nP+nK,S.int,`L${s}+N${s}`);
  s+=2;['OT 인센티브','타겟보너스','총수업료','합계'].forEach((h,i)=>sh.set(col(11+i)+s,h,S.lbl));
  s++;sh.set('L'+s,d.sup,S.won);sh.set('M'+s,d.bonus,S.won);sh.set('N'+s,d.ptFee+d.pkFee,S.won,`G${ptSum}+G${pkSum}`);sh.set('O'+s,d.total,S.won,`SUM(L${s},M${s},N${s})`);const totCell='O'+s;
  s+=2;sh.set('L'+s,'',S.chd);['패키지','BR','체험PT','OT/플로팅','리뉴','도합'].forEach((h,i)=>sh.set(col(12+i)+s,h,S.chd));
  s++;sh.set('L'+s,t.name,S.cname);['패키지','BR','체험PT','OT/플로팅','리뉴'].forEach((k,i)=>sh.set(col(12+i)+s,d.cnt[k],S.cval));
  sh.set('R'+s,CATS.reduce((a,k)=>a+d.cnt[k],0),S.ctot,`SUM(M${s}:Q${s})`);
  return {sh,totCell,ptSum,pkSum};
}
function summarySheet(ym,list){const sh=new Sheet('요약'),mo=+ym.slice(5);
  Object.assign(sh.cols,{A:14,B:9,C:16,D:11,E:11,F:16,G:15,H:15,I:17});sh.rows[1]=40;
  sh.set('A1',`${ym.slice(0,4)}년 (${mo})월 PT PAYROLL 요약`,S.title);sh.merge('A1','I1',S.title);
  const H=['트레이너','비율','페이롤 적용매출','일반 세션','패키지 세션','총수업료','OT 인센티브','타겟보너스','합계'];H.forEach((h,i)=>sh.set(col(i)+3,h,S.hd));
  let r=4;list.forEach(({t,d,ref})=>{const q=`'${ref.sh.name.replace(/'/g,"''")}'!`,nP=d.pt.reduce((a,x)=>a+x.n,0),nK=d.pk.reduce((a,x)=>a+x.n,0);
    sh.set('A'+r,t.name,S.name);sh.set('B'+r,d.p.rate+'%',S.int);sh.set('C'+r,Math.round(d.p.sales),S.won);sh.set('D'+r,nP,S.int,`${q}C${ref.ptSum}`);sh.set('E'+r,nK,S.int,`${q}C${ref.pkSum}`);
    sh.set('F'+r,d.ptFee+d.pkFee,S.won,`${q}G${ref.ptSum}+${q}G${ref.pkSum}`);sh.set('G'+r,d.sup,S.won);sh.set('H'+r,d.bonus,S.won);sh.set('I'+r,d.total,S.won,`${q}${ref.totCell}`);r++});
  sh.set('A'+r,'합계',S.sumI);sh.set('B'+r,'',S.sumI);
  [['C',x=>x.d.p.sales],['D',x=>x.d.pt.reduce((a,y)=>a+y.n,0)],['E',x=>x.d.pk.reduce((a,y)=>a+y.n,0)],['F',x=>x.d.ptFee+x.d.pkFee],['G',x=>x.d.sup],['H',x=>x.d.bonus],['I',x=>x.d.total]].forEach(([c,g])=>sh.set(c+r,list.reduce((a,x)=>a+g(x),0),c==='D'||c==='E'?S.sumI:S.sumW,`SUM(${c}4:${c}${r-1})`));
  return sh}

/* zip (무압축 STORE) */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0};
function zip(files){const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  files.forEach(([name,str])=>{const nb=enc.encode(name),data=enc.encode(str),crc=crc32(data),h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint16(10,0,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,nb.length,true);h.setUint16(28,0,true);
    parts.push(new Uint8Array(h.buffer),nb,data);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);c.setUint16(12,0,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,nb.length,true);c.setUint32(42,off,true);
    cen.push(new Uint8Array(c.buffer),nb);off+=30+nb.length+data.length});
  const cs=cen.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}

function safeName(n,used){let s=String(n).replace(/[\[\]:*?\/\\]/g,' ').trim().slice(0,31)||'시트';let k=s,i=2;while(used.has(k)){k=s.slice(0,28)+' '+i++}used.add(k);return k}
window.buildRoll=function(ym){
  const used=new Set(['요약']),list=cfg.trainers.map(t=>({t,d:rollData(t.id,ym)})).filter(x=>x.d.pt.length||x.d.pk.length);
  list.forEach(x=>{x.ref=trainerSheet({...x.t,name:safeName(x.t.name,used)},ym,x.d);x.ref.sh.name=x.ref.sh.name});
  const sheets=[summarySheet(ym,list),...list.map(x=>x.ref.sh)];
  const wb=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s,i)=>`<sheet name="${xe(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
  const rels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const ct=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  const root=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  return {blob:zip([['[Content_Types].xml',ct],['_rels/.rels',root],['xl/workbook.xml',wb],['xl/_rels/workbook.xml.rels',rels],['xl/styles.xml',STYLES],...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,s.xml()])]),count:list.length,name:`${ym.slice(0,4)}_${+ym.slice(5)}월_PT페이롤.xlsx`}};
function downloadRoll(){const r=buildRoll(payYm);if(!r.count){toast('이 달 수업 기록이 있는 트레이너가 없어요');return}
  const a=document.createElement('a');a.href=URL.createObjectURL(r.blob);a.download=r.name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);toast(`${r.name} 을 만들었어요 (${r.count}명)`)}
})();
}
