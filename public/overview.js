'use strict';
// One measured post per channel and identity. Never use a title as an identity.
const MarketingOverview=(()=>{
 const num=Number.isFinite;
 const fields=['views','viewers','reach','impressions','replies','clicks','comments','shares','reactions','spent','seconds','average'];
 const has=m=>fields.some(k=>num(m?.[k]));
 function sum(values){
  const valid=values.filter(num);
  return valid.length?valid.reduce((a,b)=>a+b,0):null;
 }
 function ratio(rows,n,d,factor=1){
  const paired=rows.filter(r=>num(r[n])&&num(r[d]));
  const denominator=sum(paired.map(r=>r[d]));
  return denominator>0?factor*sum(paired.map(r=>r[n]))/denominator:null;
 }
 function identities(t){
  const f=t.facebook,keys=['id:'+t.id],ch=t.channel;
  if(f?.pageId&&f.postId)keys.push('Facebook:FB-'+f.pageId+'_'+f.postId);
  if(t.postCode)keys.push(ch+':'+t.postCode);
  for(const url of [t.postUrl,f?.url]){
   if(!url)continue;
   const canonical=ch==='Facebook'?FacebookResults.canonical(url):/^https?:\/\//i.test(url)?url.trim():'';
   if(canonical)keys.push(ch+':url:'+canonical);
  }
  // Standalone imports must not mark plans complete, even with a matching URL.
  if(t.facebookImport?.unplanned&&f?.pageId&&f.postId)return [keys[0],'import:'+f.pageId+'_'+f.postId];
  return keys.map(k=>t.bu+':'+k);
 }
 function unify(list){
  const map=new Map(),groups=new Set();
  for(const t of list){
   if(t.deleted_at||t.status===5)continue;
   const keys=identities(t),hits=[...new Set(keys.map(k=>map.get(k)).filter(Boolean))];
   const g=hits.shift()||{items:[],keys:[]};
   for(const other of hits){groups.delete(other);g.items.push(...other.items);g.keys.push(...other.keys);}
   g.items.push(t);g.keys.push(...keys);groups.add(g);
   for(const k of g.keys)map.set(k,g);
  }
  return [...groups].map(({items})=>{
   const t=items.find(i=>!i.facebookImport?.unplanned)||items[0];
   const latest=i=>i?.facebook?.history?.at(-1);
   const source=items.filter(latest).sort((a,b)=>latest(b).asOf.localeCompare(latest(a).asOf)||String(latest(b).recordedAt).localeCompare(String(latest(a).recordedAt)))[0];
   function manual(kind){
    const data=items.map(i=>i[kind]).filter(m=>m&&(kind!=='ads'||m.enabled)&&has(m))
     .sort((a,b)=>String(b.updated||'').localeCompare(String(a.updated||'')));
    const out={...data[0]};
    for(const k of fields)out[k]=data.find(m=>num(m[k]))?.[k]??null;
    return out;
   }
   const adTask=items.filter(i=>i.ads?.enabled).sort((a,b)=>String(b.ads.updated||'').localeCompare(String(a.ads.updated||'')))[0];
   return {t,adTask,ids:items.map(i=>i.id),organic:manual('organic'),paid:adTask&&adTask.ads.phase!=='วางแผน'?adTask.ads:{},source,fb:latest(source)?.metrics||{}};
  });
 }
 // Assign lifetime results to a publication cohort, never add successive snapshots.
 function project(groups,mode='all',channel='all',leads=null){
  const rows=[];
  for(const {t,ids,source,organic,paid,fb} of groups){
   if(channel!=='all'&&t.channel!==channel)continue;
   const o=['all','organic'].includes(mode)?organic:{};
   const a=['all','ads'].includes(mode)?paid:{};
   const f=['all','file'].includes(mode)?fb:{};
   if(!has(o)&&!has(a)&&!has(f))continue;
   const date=source?.facebook.published||t.publishedDate||t.date||a.startDate||o.updated||a.updated;
   if(!/^\d{4}-\d\d-\d\d$/.test(date))continue;
   const m={};
   for(const k of fields)m[k]=num(f[k])?f[k]:sum([o[k],a[k]]);
   // Lifetime Facebook already includes paid activity. Cost ratios always use paid inputs.
   const engagement=['reactions','comments','shares','clicks'].every(k=>num(m[k]))
    ?sum([m.reactions,m.comments,m.shares,m.clicks]):null;
   rows.push({...m,engagement,date,t,source,channel:t.channel,bu:t.bu,group:{t,ids,source,organic,paid,fb},
    label:[has(o)&&'Organic',has(a)&&'Ads',has(f)&&'Facebook'].filter(Boolean).join(' + '),
    adViews:a.views,adReplies:a.replies,adClicks:a.clicks,adImpressions:a.impressions,orgViews:o.views,
    leads:leads?ids.reduce((n,id)=>n+(leads.get(id)||0),0):null,
    cpr:ratio([a],'spent','replies'),asOf:has(f)?source.facebook.history.at(-1).asOf:''});
  }
  return rows.sort((x,y)=>y.date.localeCompare(x.date));
 }
 function sourceTotals(rows){
  const files=rows.filter(r=>num(r.group.fb.views));
  const remaining=rows.filter(r=>!num(r.group.fb.views));
  const dates=rows.map(r=>r.asOf).filter(Boolean).sort();
  return {file:sum(files.map(r=>r.group.fb.views)),manual:sum(remaining.map(r=>r.orgViews)),
   ads:sum(remaining.map(r=>r.adViews)),first:dates[0],last:dates.at(-1)};
 }
 function summary(rows){
  const result={posts:rows.length,contents:new Set(rows.map(r=>r.t.contentCode||r.t.id)).size};
  for(const k of [...fields,'adViews','orgViews','adReplies','adClicks','engagement','leads'])result[k]=sum(rows.map(r=>r[k]));
  return {...result,cpr:ratio(rows,'spent','adReplies'),cpc:ratio(rows,'spent','adClicks'),ctr:ratio(rows,'adClicks','adImpressions',100)};
 }
 const iso=n=>new Date(n).toISOString().slice(0,10);
 const day=86400000;
 function period(month,from,to){
  if(from&&to){
   const span=(Date.parse(to)-Date.parse(from))/day+1;
   return {from,to,prevStart:iso(Date.parse(from)-span*day),prevEnd:iso(Date.parse(from)-day),span};
  }
  const [y,m]=month.split('-').map(Number);
  const start=Date.UTC(y,m-1,1),end=Date.UTC(y,m,1),prev=Date.UTC(y,m-2,1);
  return {from:iso(start),to:iso(end-day),prevStart:iso(prev),prevEnd:iso(start-day),span:(end-start)/day};
 }
 const between=(list,start,end)=>list.filter(r=>r.date>=start&&r.date<=end);
 const state={month:'',from:'',to:'',channel:'all',mode:'all',metric:'views',rank:'views',page:0};
 const fmt=(n,currency=false)=>num(n)?(currency?'฿':'')+n.toLocaleString('th-TH',{maximumFractionDigits:2,minimumFractionDigits:currency?2:0}):'—';
 const money=['spent','cpr','cpc'];
 const value=(k,n)=>fmt(n,money.includes(k))+(k==='ctr'&&num(n)?'%':'');
 const label={views:'ยอดดู',adViews:'ยอดดู Ads',orgViews:'ยอดดู Organic',spent:'ค่าโฆษณา',clicks:'คลิก',replies:'ตอบกลับ',adReplies:'ตอบกลับ Ads',adClicks:'คลิก Ads',cpr:'ต้นทุนต่อการตอบกลับ Ads',cpc:'CPC',ctr:'CTR',engagement:'การมีส่วนร่วม',posts:'โพสต์',contents:'คอนเทนต์',viewers:'ผู้ชมรายโพสต์',reach:'การเข้าถึง',impressions:'การแสดงผล',leads:'Leads ที่เชื่อมโยง',comments:'คอมเมนต์',shares:'แชร์',reactions:'ความรู้สึก',seconds:'เวลารับชม (วิ.)',average:'ดูเฉลี่ย (วิ.)'};
 const options=(entries,selected)=>entries.map(([id,title])=>`<option value="${esc(id)}" ${selected===id?'selected':''}>${esc(title)}</option>`).join('');
 const choices=(keys,sel)=>options(keys.map(k=>[k,label[k]]),sel);
 const selectable=['views','clicks','replies','engagement','leads','comments','shares','reactions'];
 const colors=['#ee886d','#2d9c82','#87d8af','#efbd57'];
 const dateText=d=>new Date(d+'T12:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit'});
 function change(k,x,y){
  if(y===undefined)return '<small>รอครบช่วงก่อนเปรียบเทียบ</small>';
  if(!num(x)||!num(y)||y===0)return '<small>ไม่มีฐานเปรียบเทียบ</small>';
  const delta=(x-y)*100/y;
  const tone=delta===0||k==='spent'?'':(delta>0)!==money.includes(k)?'gain':'loss';
  return `<small class="${tone}">${delta>0?'↑ +':delta<0?'↓ ':''}${delta.toFixed(1)}% <span>เทียบช่วงก่อน</span></small>`;
 }
 function kpis(now,prior){
  const main=state.mode==='file'?['posts','views','engagement','clicks','viewers']:['posts','views','engagement','clicks','replies'];
  const more=['contents','posts','reach','impressions','engagement','leads','comments','shares','reactions','viewers'].filter(k=>!main.includes(k)&&(!['file','organic'].includes(state.mode)||!['adViews','adReplies','ctr','cpc'].includes(k)));
  return `<div class="mk-kpis">${main.map(k=>`<article><button data-stat="${k}"><span>${label[k]}</span><strong>${value(k,now[k])}</strong>${change(k,now[k],prior[k])}</button></article>`).join('')}</div>
  <details class="mk-more"><summary>ตัวชี้วัดเพิ่มเติม · ${now.posts} โพสต์ที่มีผล · ${fmt(now.engagement)} การมีส่วนร่วม · ${fmt(now.leads)} Leads</summary><div>${more.map(k=>`<button data-stat="${k}">${label[k]}<b>${value(k,now[k])}</b>${change(k,now[k],prior[k])}</button>`).join('')}</div></details>`;
 }
 function trend(current,prior,p){
  const k=state.metric,wide=p.span>62,step=wide?Math.ceil(p.span/31):1;
  const size=Math.max(p.span,1+(Date.parse(p.prevEnd)-Date.parse(p.prevStart))/day);
  function series(rows,start,end){
   const points=[];
   for(let i=0;i<size;i+=step){
    const date=iso(Date.parse(start)+i*day);
    if(date>end)break;
    const last=iso(Math.min(Date.parse(end),Date.parse(date)+(step-1)*day));
    points.push({date,last,n:sum(between(rows,date,last).map(r=>r[k])),i});
   }
   return points;
  }
  const sets=[prior.length?series(prior,p.prevStart,p.prevEnd):[],series(current,p.from,p.to)];
  const peak=Math.max(1,...sets.flat().map(pt=>pt.n||0));
  const scale=10**Math.max(0,Math.floor(Math.log10(peak))-1);
  const max=Math.ceil(peak/(4*scale))*4*scale,x=i=>62+595*i/Math.max(1,size-1),y=n=>166-144*n/max;
  const axis=Array.from({length:5},(_,i)=>`<line x1="62" x2="657" y1="${22+i*36}" y2="${22+i*36}" stroke="#e5eee9"/><text x="55" y="${27+i*36}" text-anchor="end">${new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(max*(4-i)/4)}</text>`).join('');
  const ticks=sets[1].filter((pt,i,a)=>i%Math.max(1,Math.ceil(a.length/6))===0).map(pt=>`<text x="${x(pt.i)}" y="193" text-anchor="middle">${pt.date.slice(8)}/${pt.date.slice(5,7)}</text>`).join('');
  const lines=sets.map((set,j)=>{
   const pts=set.filter(pt=>num(pt.n)),color=j?'#147866':'#e98769';
   const area=j&&pts.length>1?`<polygon fill="url(#mk-area)" points="${x(pts[0].i)},166 ${pts.map(pt=>x(pt.i)+','+y(pt.n)).join(' ')} ${x(pts.at(-1).i)},166"/>`:'';
   return area+`<polyline pointer-events="none" fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" ${j?'':'stroke-dasharray="5 6"'} points="${pts.map(pt=>x(pt.i)+','+y(pt.n)).join(' ')}"/>${pts.map(pt=>{
    const title=dateText(pt.date)+' · '+label[k]+' '+value(k,pt.n);
    return `<g role="button" tabindex="0" aria-label="${title}" data-stat="${k}" data-before="${j?'':'1'}" data-start="${pt.date}" data-end="${pt.last}" transform="translate(${x(pt.i)} ${y(pt.n)})"><title>${title}</title><circle r="10" fill="transparent"/><circle r="4" fill="${color}" stroke="#fff"/></g>`;
   }).join('')}`;
  }).join('');
  return `<section class="mk-box mk-trend"><header><h2>แนวโน้มผลการตลาด</h2><select data-mk="metric" aria-label="ตัวชี้วัดกราฟ">${choices(selectable,state.metric)}</select></header>
   <div class="mk-key"><span>● ช่วงที่เลือก</span>${prior.length?'<span>┄ ช่วงก่อน</span>':''} · ${step===1?'ตามวันที่โพสต์':'ทุก '+step+' วัน'}</div>
   ${sets.flat().some(p=>num(p.n))?`<svg viewBox="0 0 690 204" role="group" aria-label="${label[k]}ตามวันเผยแพร่"><defs><linearGradient id="mk-area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#40b894" stop-opacity=".23"/><stop offset="1" stop-color="#40b894" stop-opacity=".02"/></linearGradient></defs>${axis}${ticks}${lines}</svg>`:'<p class="mk-empty">ยังไม่มีข้อมูลตัวชี้วัดนี้</p>'}</section>`;
 }

 function groupBy(rows,key){
  return [...new Set(rows.map(r=>r[key]))].map(id=>({id,title:key==='bu'?BUS[id]?.short:id,...summary(rows.filter(r=>r[key]===id))}));
 }
 function bars(groups,k,title,field='channel'){
  const max=Math.max(1,...groups.map(g=>g[k]||0));
  return `<section class="mk-box mk-bars"><h2>${title}</h2>${groups.slice().sort((a,b)=>(b[k]??-1)-(a[k]??-1)).map(g=>`<button data-stat="${k}" data-${field}="${esc(String(g.id))}"><span>${esc(g.title)}</span><i><b style="width:${100*(g[k]||0)/max}%"></b></i><strong>${value(k,g[k])} ›</strong></button>`).join('')||'<p class="mk-empty">ไม่มีผลในช่วงนี้</p>'}</section>`;
 }
 function donut(groups){
  let angle=0;
  const total=sum(groups.map(g=>g.spent));
  const stops=groups.map(g=>{
   const start=angle;angle+=100*(g.spent||0)/(total||1);
   return `${colors[g.id]} ${start}% ${angle}%`;
  });
  return `<section class="mk-box"><h2>สัดส่วนงบโฆษณาที่ใช้จริง</h2>${total>0?`<div class="mk-share"><button data-stat="spent" class="mk-ring" style="background:conic-gradient(${stops.join(',')})"><b>งบรวม<strong>${fmt(total,true)}</strong></b></button><div>${groups.map(g=>`<button data-stat="spent" data-unit="${g.id}"><i style="background:${colors[g.id]}"></i>${esc(g.title)}<b>${num(g.spent)?(100*g.spent/total).toFixed(1)+'%':'—'}</b></button>`).join('')}</div></div>`:'<p class="mk-empty">ยังไม่มีค่าโฆษณาที่ใช้จริงมากกว่า 0 บาท</p>'}</section>`;
 }
 function comparison(groups,key){
  const cols=state.mode==='ads'?['posts','spent','views','clicks','replies','cpr','cpc','ctr']:['posts','views','clicks','replies','engagement','leads'];
  const best=Math.min(...groups.map(g=>g.cpr??Infinity));
  return `<div class="mk-scroll"><table><thead><tr><th>${key}</th>${cols.map(k=>`<th>${label[k]}</th>`).join('')}</tr></thead><tbody>${groups.map((g,i)=>`<tr><td><b>${esc(g.title)}</b></td>${cols.map(k=>{
   const max=Math.max(1,...groups.map(row=>row[k]||0));
   const pct=['spent','replies'].includes(k)?100*(g[k]||0)/max:0;
   const attr=key==='ธุรกิจ'?'data-unit="'+g.id+'"':key==='ช่องทาง'?'data-channel="'+esc(g.id)+'"':'data-origin="'+['organic','ads','file'][i]+'"';
   return `<td><button data-stat="${k}" ${attr} class="mk-cell"><span class="${k==='cpr'&&g.cpr===best?'mk-best':''}" style="--bar:${pct}%">${value(k,g[k])}</span></button></td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>`;
 }
 function groupPanels(rows){
  const byBu=groupBy(rows,'bu').sort((a,b)=>a.id-b.id),channels=groupBy(rows,'channel');
  const key=byBu.some(g=>num(g.replies))?'replies':'views';
  const a=state.mode==='ads'?donut(byBu):'';
  return `${a?`<div class="mk-pair">${bars(byBu,key,label[key]+' แยกตาม BU','unit')}${a}</div>`:''}
  <section class="mk-box"><header><h2>เปรียบเทียบผลราย BU</h2><span>ตามธุรกิจเจ้าของโพสต์</span></header>
  ${comparison(byBu,'ธุรกิจ')}
  <details><summary>เปรียบเทียบตามช่องทางและประเภทผลลัพธ์</summary>${comparison(channels,'ช่องทาง')}
  ${state.mode==='all'?comparison(['organic','ads','file'].map((mode,i)=>({title:['Organic','Ads ของโพสต์ในช่วงเผยแพร่','Facebook นำเข้า'][i],...summary(project(rows.map(r=>r.group),mode))})),'แหล่งข้อมูล'):''}
  <small>Facebook นำเข้าอาจรวม Ads แล้ว จึงไม่ควรบวกยอดระหว่างแหล่ง</small></details></section>`;
 }
 const columns=['views','clicks','replies','spent','cpr','orgViews','adViews','adReplies','engagement','viewers','reach','impressions','comments','shares','reactions','leads','seconds','average'];
 function ranking(rows,range){
  const k=state.rank,paid=state.mode==='ads';
  const filters=[...new Set(rows.map(r=>r.bu))].sort((a,b)=>a-b);
  if(!filters.some(id=>String(id)===state.rankBU))state.rankBU='all';
  const entries=rows.map((r,index)=>({r,index})).filter(({r})=>num(r[k])&&(state.rankBU==='all'||String(r.bu)===state.rankBU))
    .sort((a,b)=>k==='cpr'?a.r[k]-b.r[k]:b.r[k]-a.r[k]);
  const top=entries.slice(0,10),max=Math.max(0,...top.map(({r})=>r[k]));
  const cards=top.map(({r,index},i)=>{
   const score=value(k,r[k]),title=esc(r.t.title||'ไม่มีชื่อโพสต์');
   const badge=`<span class="kr-bu" data-unit-id="${r.bu}">${esc(BUS[r.bu].short)}</span>`;
   const bar=`<span class="kr-bar" aria-hidden="true"><i style="--w:${max?Math.max(0,100*r[k]/max):0}%"></i></span>`;
   const date=r.date?dateText(r.date):'';
   const start=`<button type="button" data-post="${index}" data-num="${i+1}" title="${title} · ${esc(r.channel)} · ${date}"`;
   if(i<3)return `${start} class="kr-card"><span class="kr-line"><span class="kr-rank"><span class="kr-medal" aria-hidden="true">${i+1}</span>อันดับ ${i+1}</span><span class="kr-meta">${badge} ${date} ↗</span></span>
    <span class="kr-title">${title}</span><span class="kr-val"><b>${score}</b>${label[k]}</span>${bar}</button>`;
   return `${start} class="kr-row"><span class="kr-num">${i+1}</span>${badge}<span class="kr-name">${title}</span>${bar}<span class="kr-score">${score}</span><span class="kr-arrow">›</span></button>`;
  });
  const channels=[...new Set(rows.map(r=>r.channel))];
  return `<section class="mk-box kc-rank">
   <header><div><div class="kr-over">KC MARKETING &nbsp; / &nbsp; ${channels.length===1?esc(String(channels[0]).toUpperCase()):'CONTENT'}</div>
   <h2>Top 10 คอนเทนต์</h2><small>${esc(range)} · จัดอันดับจาก ${fmt(entries.length)} โพสต์</small></div>
   <div class="kr-controls"><select data-mk="rankBU" aria-label="BU เฉพาะ Top 10">${options([['all',bu==='all'?'ทุก BU':'ทุก BU ในผลลัพธ์'],...filters.map(i=>[String(i),BUS[i].short])],state.rankBU)}</select>
   <select aria-label="จัดอันดับตาม" data-mk="rank">${choices(paid?['views','replies','clicks','spent','impressions','comments','cpr']:selectable,k)}</select></div></header>
   <div class="kr-podium">${cards.slice(0,3).join('')}</div>
   <div class="kr-legend"><b>${top.length>3?'อันดับ 4'+(top.length>4?'–'+top.length:'')+' · '+label[k]:top.length?'':'ยังไม่มีข้อมูลสำหรับจัดอันดับนี้'}</b>${top.length?'<small>กดที่โพสต์เพื่อดูรายละเอียด ↗</small>':''}</div>
   ${cards.slice(3).join('')}
   ${top.length?`<div class="kr-foot">${k==='cpr'?'เรียงจากต้นทุนต่ำไปสูง · ความยาวแถบเทียบกับต้นทุนสูงสุดในรายการ':'ความยาวแถบเทียบกับอันดับ 1'} · ตัวกรองในส่วนนี้ใช้เฉพาะ Top 10</div>`:''}</section>`;
 }
 function postRef(f){
  if(!f?.postId)return '';
  const link=FacebookResults.canonical(f.url)?`<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">เปิดโพสต์ ↗</a>`:'';
  return `<small class="mk-post-ref"><span>ID ${esc(f.postId)}</span>${link}</small>`;
 }
 function details(rows,page,performance){
  const per=20,max=Math.max(1,Math.ceil(rows.length/per));
  page=Math.min(max-1,Math.max(0,page));
  const cols=performance?['views','viewers','reactions','comments','shares','clicks','seconds','average']:state.mode==='ads'?['spent','views','replies','clicks','cpr','comments','reach','impressions']:columns.filter(k=>!['spent','cpr','adViews','adReplies'].includes(k));
  return `<section class="mk-box mk-detail"><header><h2>รายละเอียดรายโพสต์ · ${rows.length}</h2><button class="secondary" data-xlsx>↓ ส่งออกผล Excel</button></header>
  <div class="mk-scroll"><table><thead><tr><th>โพสต์ / ${!performance&&state.mode==='ads'?'ช่วงยิง':'วันที่'}</th><th>BU / ช่องทาง</th><th>${performance?'ที่มา':'ผลลัพธ์'}</th>${cols.map(k=>`<th>${label[k]}</th>`).join('')}<th>เก็บยอด Facebook</th></tr></thead>
  <tbody>${rows.slice(page*per,page*per+per).map((r,i)=>`<tr><td><button data-post="${i+page*per}">${esc(r.t.title)}</button><small>${!performance&&state.mode==='ads'?esc(adPeriodText(r.t.ads)):dateText(r.date)}</small>${performance?postRef(r.source.facebook):""}</td><td>${esc(BUS[r.bu].short)}<small>${esc(r.channel)}</small></td><td>${performance?r.t.facebookImport?.unplanned?'นอกแผน':'ตามแผน':esc(r.label)}</td>${cols.map(k=>`<td>${value(k,r[k])}</td>`).join('')}<td>${esc(r.asOf||'—')}</td></tr>`).join('')}</tbody></table></div>
  ${max>1?`<div class="mk-pages"><button data-page="${page-1}" ${!page?'disabled':''}>‹ ก่อนหน้า</button> ${page+1} / ${max} <button data-page="${page+1}" ${page+1===max?'disabled':''}>ถัดไป ›</button></div>`:''}</section>`;
 }
 function exportRows(rows,performance,model=null){
  if(typeof XLSX==='undefined')return toast('โหลดเครื่องมือ Excel ไม่สำเร็จ กรุณาโหลดหน้าใหม่');
  const book=XLSX.utils.book_new();
  function sheet(name,values){
   const ws=XLSX.utils.aoa_to_sheet(values);
   ws['!cols']=values[0].map((_,i)=>({wch:i===0?45:21}));
   ws['!autofilter']={ref:ws['!ref']};XLSX.utils.book_append_sheet(book,ws,name);
  }
  const keys=model&&state.mode!=='ads'?['posts','views','clicks','replies','engagement','leads']:['posts','spent','views','clicks','replies','engagement','cpr','ctr','cpc','leads'];
  const groups=[{title:'รวม',...summary(rows)},...groupBy(rows,'bu')];
  sheet('สรุป',[['ธุรกิจ',...keys.map(k=>label[k]+(k==='ctr'?' (%)':''))],...groups.map(g=>[g.title,...keys.map(k=>g[k]??null)])]);
  sheet('ผลรายโพสต์',[['ชื่อโพสต์','วันที่โพสต์','ธุรกิจ','หน่วยย่อย','ช่องทาง','แหล่งข้อมูล','ที่มา','เก็บยอด Facebook','ID โพสต์','ลิงก์',...columns.map(k=>model&&state.mode==='all'&&k==='spent'?'ค่าโฆษณาตามวันโพสต์':label[k])],
   ...rows.map(r=>[r.t.title,r.date,BUS[r.bu].short,r.t.unit,r.channel,r.label,r.t.facebookImport?.unplanned?'นอกแผน':'ตามแผน',r.asOf,r.source?.facebook.postId,r.source?.facebook.url||r.t.postUrl,...columns.map(k=>r[k]??null)])]);
  if(model){
   const a=model.ads;
   sheet('สรุปงบตามช่วงยิง',[['ช่วงรายงาน',model.period.from,model.period.to],['ยอดสะสมทั้งโพสต์ ห้ามบวกข้ามเดือน'],
    ['ธุรกิจ','โพสต์','มีผล','ข้ามช่วง','อนุมัติ','ใช้จริง','คงเหลือ','ยอดดู','ตอบกลับ','คลิก','บาท/ตอบกลับ'],
    ...[-1,...new Set(a.counted.map(t=>t.bu))].map(i=>{
     const g=i===-1?a:adScope(a.counted.filter(t=>t.bu===i),model.period,calendarToday());
     return [i===-1?'รวม':BUS[i].short,g.counted.length,g.measured.length,g.cross.length,g.approved,g.spent,g.balance,adTotal(g.measured,'views'),adTotal(g.measured,'replies'),adTotal(g.measured,'clicks'),g.cost];
    })]);
   sheet('โฆษณาตามช่วงยิง',[['ชื่อโพสต์','ธุรกิจ','เริ่มยิง','สิ้นสุด','งบอนุมัติ','ใช้จริงสะสม','ยอดดู','ตอบกลับ','คลิก','ข้ามช่วง'],
    ...a.counted.map(t=>[t.title,BUS[t.bu].short,t.ads.startDate,t.ads.endDate,t.ads.approved,t.ads.spent,t.ads.views,t.ads.replies,t.ads.clicks,a.cross.includes(t)?'ใช่':'']),
    ['รวมทั้งโพสต์','','','',a.approved,a.spent,adTotal(a.measured,'views'),adTotal(a.measured,'replies'),adTotal(a.measured,'clicks')] ]);
  }
  const from=model?.period?.from||rows.at(-1)?.date,to=model?.period?.to||rows[0]?.date;
  XLSX.writeFile(book,'KC_'+(performance?'Performance':'Overview')+'_'+from+'_'+to+'.xlsx');
 }
 function history(r){
  const f=r.source.facebook,d=document.createElement('dialog');
  d.className='mk-history';
  d.innerHTML=`<div class="dialog-head"><h2>ประวัติผล Facebook</h2><button class="icon-button" aria-label="ปิด">×</button></div>
  <div class="mk-box"><h3>${esc(r.source.title)}</h3><p>${esc(f.page)} · ID เพจ ${esc(f.pageId)}<br>ID โพสต์ ${esc(f.postId)} · เผยแพร่ ${esc(f.published)}</p>
  ${FacebookResults.canonical(f.url)?`<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">เปิดโพสต์ ↗</a>`:''}
  ${f.history.slice().reverse().map(h=>`<h4>ยอดสะสม ณ ${esc(h.asOf)}</h4><div class="mk-numbers">${Object.entries(h.metrics).filter(([k])=>Object.hasOwn(label,k)).map(([k,v])=>`<div>${label[k]}<b>${fmt(v)}</b>${h.reported&&!h.reported.includes(k)?'<small>คงค่าครั้งก่อน</small>':''}</div>`).join('')}</div>`).join('')}</div>`;
  d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal();
 }
 function bind(root,rows,performance,pageChanged,model=null){
  root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>pageChanged(+b.dataset.page));
  root.querySelectorAll('[data-post]').forEach(b=>b.onclick=()=>{
   const r=rows[+b.dataset.post];
   if(r.source&&(performance||r.t.facebookImport?.unplanned))history(r);else openEditor(r.t.id);
  });
  root.querySelectorAll('[data-xlsx]').forEach(excel=>excel.onclick=()=>{try{exportRows(rows,performance,model);}catch{toast('ส่งออก Excel ไม่สำเร็จ กรุณาลองอีกครั้ง');}});
  root.querySelectorAll('[data-import-fb]').forEach(b=>b.onclick=()=>$('#import-facebook').click());
  root.querySelectorAll('img').forEach(img=>img.onerror=()=>img.hidden=true);
 }

 function usePeriod(p){
  if(!p)return;
  state.month=p.from.slice(0,7);
  const m=period(state.month);
  const full=m.from===p.from&&m.to===p.to;
  state.from=full?'':p.from;state.to=full?'':p.to;state.page=0;
 }
 function dashboard(data,p,today,channel='all',counts=null){
  const scoped=channel==='all'?data:data.filter(t=>t.channel===channel);
  const groups=unify(scoped),ads=adScope(scoped,p,today);
  const inside=d=>d>=p.from&&d<=p.to;
  const posts=between(project(groups,'all','all',counts),p.from,p.to);
  const planned=groups.filter(g=>!g.t.facebookImport?.unplanned&&inside(g.t.date));
  const isLive=g=>!!g.source||g.t.status===3;
  const published=groups.filter(g=>isLive(g)&&inside(g.source?.facebook.published||g.t.publishedDate||g.t.date));
  const known=new Set(posts.map(r=>r.t.id));
  const waiting=published.filter(g=>!known.has(g.t.id));
  const pending=planned.filter(g=>!isLive(g));
  const adRows=project(unify(ads.measured),'ads','all',counts);
  return {groups,ads,adRows,posts,planned,published,waiting,pending,period:p};
 }
 // The drawer receives the exact set behind the selected value. Filtering it never changes the dashboard.
 function showPosts(trigger,title,context,entries,note=''){
  const dialog=document.createElement('dialog');
  dialog.className='mk-drill';
  dialog.setAttribute('aria-labelledby','mk-drill-title');
  const businesses=[...new Set(entries.map(e=>e.t.bu))].sort();
  dialog.innerHTML=`<header><div><small>${esc(context)}</small><h2 id="mk-drill-title">${esc(title)}</h2></div><button type="button" aria-label="ปิดรายละเอียด" autofocus>×</button></header>
   <div class="mk-find"><input type="search" aria-label="ค้นหาในรายการ" placeholder="ค้นหาชื่อโพสต์ เพจ หรือ ID">
    <select aria-label="กรองตามธุรกิจ" ${businesses.length<2?'hidden':''}>${options([['','ทุกธุรกิจ'],...businesses.map(i=>[String(i),BUS[i]?.short||'—'])],'')}</select></div>
   <div class="mk-found"><strong role="status"></strong><span>${esc(note)}</span></div>
   <div class="mk-drill-list"></div>`;
  const input=dialog.querySelector('input'),filter=dialog.querySelector('select'),list=dialog.querySelector('.mk-drill-list');
  function refresh(){
   const query=input.value.trim().toLowerCase();
   const matches=entries.map((e,i)=>[e,i]).filter(([{t,source}])=>{
    const f=source?.facebook||t.facebook;
    return (!filter.value||String(t.bu)===filter.value)&&(!query||[t.title,t.channel,t.postCode,t.postUrl,f?.page,f?.postId,f?.url,BUS[t.bu]?.short].join(' ').toLowerCase().includes(query));
   });
   dialog.querySelector('[role=status]').textContent=`${matches.length} จาก ${entries.length} โพสต์`;
   list.innerHTML=matches.map(([{t,source,sub,result},i])=>`<button type="button" data-index="${i}"><span><small>${esc(BUS[t.bu]?.short)} · ${esc(t.channel)}${source?.facebook?.postId?' · ID '+esc(source.facebook.postId):''}</small>
    <strong>${esc(t.title||'ยังไม่ระบุชื่อ')}</strong><small>${esc(sub)}</small></span><b>${esc(result)}<small>${source&&(t.facebookImport?.unplanned||state.mode==='file')?'ดูประวัติ':'เปิดโพสต์ในระบบ'} ↗</small></b></button>`).join('')||`<p>${entries.length?'ไม่พบโพสต์ที่ค้นหา':'ยังไม่มีโพสต์ในกลุ่มนี้'}</p>`;
   list.scrollTop=0;
  }
  list.onclick=e=>{
   const b=e.target.closest('button[data-index]');if(!b)return;
   const r=entries[+b.dataset.index];dialog.close();
   if(r.source&&(r.t.facebookImport?.unplanned||state.mode==='file'))history(r);else openEditor(r.t.id);
  };
  input.oninput=filter.onchange=refresh;
  dialog.querySelector('header button').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)dialog.close();};
  dialog.onclose=()=>{dialog.remove();if(trigger.isConnected&&!document.querySelector('dialog[open]'))trigger.focus({preventScroll:true});};
  document.body.append(dialog);refresh();dialog.showModal();
 }
 const adNames={approved:'งบอนุมัติ',spent:'ใช้จริง',balance:'คงเหลือ',views:'ยอดดู',replies:'ตอบกลับ',clicks:'คลิก',cost:'บาท/ตอบกลับ',all:'โฆษณาทั้งหมด',waiting:'รอผล Ads',measured:'มีผล Ads แล้ว',missing:'ช่วงยิงไม่ครบ',cross:'ยิงข้ามช่วง'};
 function bindDrill(root,model,rows,prev,range){
  const slices=workSlices(model),a=model.ads;
  const dateOf=g=>g.source?.facebook.published||g.t.publishedDate||g.t.date;
  root.querySelectorAll('[data-work]').forEach(b=>b.onclick=()=>{
   const k=+b.dataset.work,[title,group]=slices[k],id=b.dataset.unit;
   const entries=group.filter(g=>id===undefined||g.t.bu===+id).map(g=>{
    const date=k<3||k===8?g.t.date:dateOf(g);
    const result=model.pending.includes(g)?'ยังไม่โพสต์':model.waiting.includes(g)?'รอผล':model.published.includes(g)?'มีผลแล้ว':'โพสต์แล้ว';
    return {...g,result,sub:(k<3||k===8?'กำหนด ':'เผยแพร่ ')+(date?dateText(date):'—')+(g.t.facebookImport?.unplanned?' · นอกแผน':'')};
   });
   showPosts(b,title+(id!==undefined?' · '+BUS[id].short:''),range,entries,k<3||k===8?'ตามกำหนดงาน':'ตามวันเผยแพร่');
  });
  root.querySelectorAll('[data-ad]').forEach(b=>b.onclick=()=>{
   const k=b.dataset.ad,id=b.dataset.unit;
   const sets={waiting:a.counted.filter(t=>!a.measured.includes(t)),measured:a.measured,cost:a.paired,cross:a.cross,missing:a.missing};
   const all=(sets[k]||a.counted).filter(t=>id===undefined||+id===t.bu);
   const key=['all','cross','missing','waiting','measured'].includes(k)?'spent':k;
   const entries=all.map(t=>{
    const v=t.ads,n=key==='cost'?adCost(v):key==='balance'?num(v.approved)&&num(v.spent)?v.approved-v.spent:null:v[key];
    const result=num(n)?fmt(n,['spent','approved','balance','cost'].includes(key)):a.measured.includes(t)?'—':'รอข้อมูล';
    const sub=adPeriodText(v)+(a.cross.includes(t)?' · ข้ามช่วง':'')+(k==='cost'?' · '+fmt(v.spent,true)+' / '+fmt(v.replies)+' ตอบกลับ':'');
    return {t,sub,result};
   });
   const note=k==='missing'?'ไม่นับในยอดรายเดือน':k==='cost'?'ใช้เฉพาะคู่ข้อมูลที่ครบ':k==='balance'&&a.balance===null?'ยังขาดข้อมูลค่าใช้จ่ายหรืองบอนุมัติ':'ยอดสะสมทั้งโพสต์ · ช่องว่างไม่นับเป็นศูนย์';
   const amount=id!==undefined?adTotal(all,'spent'):['approved','spent','balance','cost'].includes(k)?a[k]:['views','clicks','replies'].includes(k)?adTotal(a.measured,k):null;
   const heading=[adNames[k],id!==undefined?BUS[id].short:'',num(amount)?fmt(amount,!['views','clicks','replies'].includes(k)):''].filter(Boolean).join(' · ');
   showPosts(b,heading,k==='missing'?'ทุกช่วงเวลา':'โฆษณา · '+range,entries,note);
  });
  root.querySelectorAll('[data-stat]').forEach(b=>{
   b.onclick=()=>{
    const {stat:k,unit:id,channel:ch,start,end,before,origin}=b.dataset;
    let list=before?prev:rows;
    if(origin)list=project(rows.map(r=>r.group),origin);
    if(start)list=between(list,start,end);
    if(id!==undefined)list=list.filter(r=>r.bu===+id);
    if(ch!==undefined)list=list.filter(r=>r.channel===ch);
    const pair={cpr:['spent','adReplies'],ctr:['adClicks','adImpressions'],cpc:['spent','adClicks']}[k];
    if(pair)list=list.filter(r=>pair.every(key=>num(r[key])));
    else if(k!=='posts'&&k!=='contents')list=list.filter(r=>num(r[k]));
    const total=summary(list)[k];
    const entries=list.slice().sort((x,y)=>(y[k]??0)-(x[k]??0)).map(r=>({...r,
     sub:(state.mode==='ads'?adPeriodText(r.t.ads):dateText(r.date))+' · '+r.label,
     result:k==='posts'||k==='contents'?fmt(r.views)+' ดู':pair?fmt(r[pair[0]])+' / '+fmt(r[pair[1]]):value(k,r[k])}));
    const date=start?dateText(start)+(end===start?'':' – '+dateText(end)):range;
    const context=[date,id!==undefined&&BUS[id].short,ch,origin&&({file:'Facebook',organic:'Organic',ads:'Ads'})[origin]].filter(Boolean).join(' · ');
    showPosts(b,label[k]+' · '+value(k,total),context,entries,pair?label[pair[0]]+' / '+label[pair[1]]:k==='contents'?'หนึ่งคอนเทนต์อาจมีหลายโพสต์':'เรียงตามยอดที่รายงาน');
   };
   if(b.tagName.toLowerCase()==='g')b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.onclick();}};
  });
 }
 function workSlices(m){
  const {planned,published,pending,waiting}=m;
  const plan=new Set(planned),live=new Set(published),done=planned.filter(g=>!pending.includes(g));
  return [
   ['ตามแผน',planned],['โพสต์แล้ว',done],['ยังไม่โพสต์',pending],
   ['เผยแพร่จริง',published],['มีผลแล้ว',published.filter(g=>!waiting.includes(g))],['รอผล',waiting],
   ['นอกแผน',published.filter(g=>g.t.facebookImport?.unplanned)],
   ['กำหนดเดิมอยู่นอกช่วงหรือไม่ระบุ',published.filter(g=>!plan.has(g)&&!g.t.facebookImport?.unplanned)],
   ['โพสต์นอกช่วง',done.filter(g=>!live.has(g))]
  ];
 }
 function progressRing(part,total,caption){
  const pct=total>0&&num(part)?Math.round(100*part/total):null;
  return `<span class="mk-gauge" aria-hidden="true"><svg viewBox="0 0 82 82"><circle cx="41" cy="41" r="36"/><circle cx="41" cy="41" r="36" pathLength="100" stroke-dasharray="${Math.min(100,pct||0)} 100"/></svg><b>${num(pct)?pct+'%':'—'}</b><small>${caption}</small></span>`;
 }
 function workBlock(m){
  const items=workSlices(m),a=m.ads;
  const reasons=items.slice(6).map(([title,list],i)=>list.length?`<button data-work="${6+i}">${title} ${list.length} ↗</button>`:'').join('');
  function card(i,title,caption){
   const n=items[i][1].length,part=items[i+1][1].length;
   return `<section class="mk-progress"><button data-work="${i}" class="mk-gauge-head">
    <span>${title} ↗<strong>${fmt(n)} <small>โพสต์</small></strong></span>
    ${progressRing(part,n,caption)}</button>
    <div>${[i+1,i+2].map(k=>`<button data-work="${k}">${items[k][0]}<b>${fmt(items[k][1].length)}</b></button>`).join('')}</div></section>`;
  }
  return `<section class="mk-work" id="mk-work">
   <div class="mk-work-grid">${card(0,'ตามแผน','โพสต์แล้ว')}${card(3,'เผยแพร่จริง','มีผลแล้ว')}
   <section class="mk-progress"><button class="mk-gauge-head" data-ad="spent">
    <span>ค่าโฆษณาตามช่วงยิง ↗<strong>${fmt(a.spent,true)}</strong></span>
    ${progressRing(a.spent,a.approved,'ใช้งบ')}</button>
    <div><button data-ad="approved">อนุมัติ<b>${fmt(a.approved,true)}</b></button><button data-ad="balance">คงเหลือ<b>${fmt(a.balance,true)}</b></button></div></section>
   </div>
   <div class="mk-reasons">${reasons?'ส่วนต่างของโพสต์ '+reasons:''}<details><summary>ดูงานแยกธุรกิจ</summary>
   <div class="mk-scroll"><table><thead><tr><th>ธุรกิจ</th>${items.slice(0,6).map(([title])=>`<th>${title}</th>`).join('')}</tr></thead><tbody>
   ${BUS.map((b,i)=>{const counts=items.slice(0,6).map(([,list])=>list.filter(g=>g.t.bu===i).length);
    return counts.some(Boolean)?`<tr><td>${esc(b.short)}</td>${counts.map((x,k)=>`<td><button class="mk-cell" data-work="${k}" data-unit="${i}">${x}</button></td>`).join('')}</tr>`:'';}).join('')}</tbody></table></div>
   <p>สามช่องแรกนับตามกำหนดงาน อีกสามช่องนับตามวันเผยแพร่ รวมโพสต์นอกแผนที่นำเข้าแล้ว</p></details></div></section>`;
 }
 function adsBlock(m,p,today,full){
  const {ads:a}=m;
  const metrics=[['approved',a.approved,true],['spent',a.spent,true],['balance',a.balance,true],['views',adTotal(a.measured,'views')],['replies',adTotal(a.measured,'replies')],['clicks',adTotal(a.measured,'clicks')],['cost',a.cost,true]];
  const waiting=a.counted.length-a.measured.length;
  const business=BUS.map((b,i)=>{
   const all=a.counted.filter(t=>t.bu===i),r=a.measured.filter(t=>t.bu===i);
   if(!all.length)return '';
   const spend=adTotal(r,'spent'),budget=adTotal(all,'approved');
   return `<button class="mk-budget-line" data-ad="all" data-unit="${i}"><b>${esc(b.short)}</b><span>${all.length} โพสต์</span><i><em style="width:${budget&&spend?Math.min(100,100*spend/budget):0}%"></em></i><strong>${fmt(spend,true)} <small>/ ${fmt(budget,true)}</small> ›</strong></button>`;
  }).join('');
  return `<section class="mk-box mk-ads" id="mk-ads"><header><h2>โฆษณา <small>ตามช่วงยิง</small></h2>
  <span class="mk-inline"><button data-ad="all">${a.counted.length} โพสต์</button><button data-ad="measured">มีผล ${a.measured.length}</button>${waiting?`<button data-ad="waiting">รอผล ${waiting}</button>`:''}</span>
  ${full?'<button class="secondary" data-zoom="all">กลับภาพรวม</button>':'<button class="secondary" data-zoom="ads">ดูผล Ads รายโพสต์ ↗</button>'}</header>
  <div class="mk-ad-grid ${full?'':'mk-compact'}">${metrics.slice(full?0:3).map(([k,n,c])=>`<button data-ad="${k}"><span>${adNames[k]}</span><b>${fmt(n,c)}</b></button>`).join('')}</div>
  ${business}
  <div class="mk-ad-foot">${a.cross.length?`<button data-ad="cross">ยิงข้ามช่วง ${a.cross.length} โพสต์ ↗</button> รวมยอดสะสม${num(a.crossSpent)?` ${fmt(a.crossSpent,true)} บาทจากรายการข้ามช่วงแล้ว`:"ทั้งโพสต์"} ห้ามบวกข้ามเดือน`:'ยอดสะสมทั้งโพสต์'}${a.counted.length&&a.balance===null?' · งบคงเหลือรอข้อมูลครบ':''}
  ${a.undated?`<button data-ad="missing">ช่วงยิงไม่ครบ ${a.undated} โพสต์ ↗</button>`:''}
  ${a.counted.length?'<button data-xlsx>↓ Excel</button>':''}</div></section>`;
 }
 function render(data){
  const groups=unify(data);
  const all=project(groups),dayNow=calendarToday(),today=dayNow.slice(0,7);
  if(!state.month)state.month=today;
  const channels=[...new Set(data.map(t=>t.channel).concat(state.channel).filter(x=>x&&x!=='all'))];
  const root=document.createElement('div');root.className='mk mk-overview';
  $('#view').replaceChildren(root);
  let counts=null,leadError=false;
  state.page=0;
  function draw(){
   const p=period(state.month,state.from,state.to);
   const previousForm=root.querySelector('[data-custom]');
   const restoreForm=previousForm&&!previousForm.hidden?[previousForm.elements.from.value,previousForm.elements.to.value]:null;
   adSetRange(p,dayNow);
   const mode=state.mode,paid=mode==='ads',combined=mode==='all';
   const model=dashboard(data,p,dayNow,state.channel,counts);
   const allRows=project(model.groups,mode,'all',counts);
   const rows=paid?model.adRows:combined?model.posts:between(allRows,p.from,p.to);
   const incomplete=p.to>=dayNow;
   const prev=paid||incomplete?[]:between(allRows,p.prevStart,p.prevEnd);
   const allowed=paid?['views','replies','clicks','spent','impressions','comments']:selectable;
   if(!allowed.includes(state.metric))state.metric='views';
   if(![...allowed,...(paid?['cpr']:[])].includes(state.rank))state.rank='views';
   const now=summary(rows),prior=incomplete?{}:summary(prev),sources=sourceTotals(rows);
   const scope=bu==='all'?'ทุก BU ของ KC':BUS[bu].short;
   const range=state.from?dateText(p.from)+' – '+dateText(p.to):new Date(p.from+'T12:00:00').toLocaleDateString('th-TH',{month:'long',year:'numeric'});
   const modeName={all:'ทั้งหมด',ads:'Ads',organic:'Organic',file:'Facebook นำเข้า'};
   const opened=new Set([...root.querySelectorAll('details[open]')].map(d=>d.parentElement.className+'|'+d.className));
   const expanded=root.querySelector('[data-filter-toggle]')?.getAttribute('aria-expanded')==='true'||!!restoreForm;
   root.innerHTML=`<button class="mk-filter-toggle" data-filter-toggle aria-controls="mk-filter-row" aria-expanded="${expanded}">วันที่และตัวกรอง · ${esc(state.channel==='all'?'ทุกช่องทาง':state.channel)} · ${modeName[state.mode]}</button>
   <div class="mk-tools" id="mk-filter-row">
    <label>เดือน<input id="market-month" type="month" value="${state.month}" min="2000-01" max="2100-12"></label>
    <label>ช่องทาง<select data-mk="channel">${options([['all','ทุกช่องทาง'],...channels.map(c=>[c,c])],state.channel)}</select></label>
    <label>ประเภทผล<select data-mk="mode">${options(Object.entries(modeName),state.mode)}</select></label>
    <button class="secondary" data-range>${state.from?'แก้ไขช่วงวันที่':'เลือกช่วงวันที่'}</button>
    <button class="secondary" data-clear>ล้างตัวกรอง</button></div>
    <form class="mk-tools" data-custom hidden><label>ตั้งแต่<input type="date" name="from" required value="${p.from}" min="2000-01-01" max="2100-12-31"></label><label>ถึง<input type="date" name="to" required value="${p.to}" min="2000-01-01" max="2100-12-31"></label><button class="primary">ใช้ช่วงนี้</button><button type="button" class="secondary" data-month>กลับไปรายเดือน</button></form>
    <div class="mk-banner"><div class="mk-pager">
    <button data-step="-1" aria-label="ช่วงก่อนหน้า" ${p.prevStart<'2000-01-01'?'disabled':''}>‹</button>
    <div><h2>${esc(range)}</h2><small>${esc(scope)} · ${esc(unit==='all'?'ทุกหน่วยย่อย':unit)} · ${modeName[state.mode]}</small></div>
    <button data-step="1" aria-label="ช่วงถัดไป" ${(state.from?iso(Date.parse(p.to)+p.span*day)>'2100-12-31':p.to>='2100-12-31')?'disabled':''}>›</button></div>
    <div class="mk-shortcuts" role="navigation" aria-label="ไปยังส่วนต่าง ๆ">${combined?'<button data-jump=".mk-work">งาน</button><button data-jump=".mk-ads">โฆษณา</button>':'<button data-zoom="all">กลับภาพรวม</button>'}
    ${paid?'':'<button data-jump=".mk-content-head">ผลคอนเทนต์</button>'}${rows.length?'<button data-jump=".kc-rank">Top 10</button><button data-jump=".mk-detail">รายโพสต์</button>':''}</div>
    </div>
    <div class="mk-guide"><span>กดตัวเลขหรือกราฟเพื่อดูโพสต์</span><span>${paid?'ยอดสะสมตามช่วงยิง':incomplete?'ยังไม่ครบช่วง · งดเทียบช่วงก่อน':'เทียบกับ '+dateText(p.prevStart)+' – '+dateText(p.prevEnd)}</span></div>
    ${combined?workBlock(model):''}
    ${combined||paid?adsBlock(model,p,dayNow,paid):''}
    ${paid?'':`<div class="mk-content-head"><h2>ผลคอนเทนต์${combined?'':' · '+modeName[mode]}</h2><span>ยอดสะสมตามวันเผยแพร่ · ${combined?'อาจรวม Ads อยู่แล้ว':'เฉพาะโพสต์ที่มีตัวเลข'}</span></div>${combined&&rows.length?`<div class="mk-ad-foot">ยอดดูที่นำมารวม · Facebook นำเข้า ${fmt(sources.file)} · กรอกมือ ${fmt(sources.manual)} · Ads ${fmt(sources.ads)}<br>แผนกับไฟล์แยกกัน อาจมีโพสต์ซ้ำข้ามแหล่ง · การมีส่วนร่วมรวมคลิก</div>`:''}
    ${sources.first?`<div class="mk-ad-foot">Facebook เก็บยอด ${dateText(sources.first)}${sources.last!==sources.first?' – '+dateText(sources.last):''} · ยอดสะสมรายโพสต์ ผู้ชมอาจซ้ำคน</div>`:''}
    ${kpis(now,prior)}`}
    ${rows.length?`${paid?'':`<div class="mk-split">${trend(rows,prev,p)}${bars(groupBy(rows,'channel'),state.metric,label[state.metric]+' ตามช่องทาง')}</div>`}
    ${groupPanels(rows)}${ranking(rows,range)}${details(rows,state.page,false)}`:
    `<section class="mk-box mk-empty"><h2>ยังไม่มีผลลัพธ์ตามตัวกรองนี้</h2><p>${paid?'ตรวจวันที่เริ่มยิง วันที่สิ้นสุด และผลที่กรอกไว้':'กรอกผลในคอนเทนต์และงาน หรือนำเข้าไฟล์ที่ Performance'}</p>
    ${paid?'<button class="primary" data-open-ads>ตรวจช่วงยิงและกรอกผล</button>':'<button class="primary" data-performance>เปิด Performance ↗</button>'}</section>`}
    <details class="mk-note"><summary>วิธีอ่านและคำนวณตัวเลข</summary>นับเฉพาะโพสต์ที่มีตัวเลข · 0 คือผลจริง · — คือไม่มีข้อมูลหรือคำนวณไม่ได้ · ใช้วันเผยแพร่จริงก่อนวันตามแผน
    <br>ยอด Facebook ล่าสุดอาจรวม Ads จึงใช้แทนยอดกรอกเองในช่องที่ตรงกัน การมีส่วนร่วมรวมความรู้สึก คลิก คอมเมนต์ และแชร์เมื่อครบทั้ง 4 ช่อง
    <br>CTR, CPC และต้นทุนต่อการตอบกลับใช้เฉพาะคู่ข้อมูล Ads ที่ครบ ยอดเข้าถึงรวมรายโพสต์อาจซ้ำคน Leads นับจากรายการที่เชื่อมกับโพสต์${leadError?' · โหลด Leads ไม่สำเร็จ':''}
    <br>Excel แสดงตามตัวกรองนี้ ส่วนรายงานประจำเดือนเลือกประเภทและเดือนแยกได้ในหน้าส่งออก</details>`;
   root.querySelectorAll('details').forEach(d=>d.open=opened.has(d.parentElement.className+'|'+d.className));
   root.querySelectorAll('[data-mk]').forEach(s=>s.onchange=()=>{
    const k=s.dataset.mk;
    state[k]=s.value;state.page=0;draw();root.querySelector('[data-mk="'+k+'"]').focus({preventScroll:true});
   });
   const custom=root.querySelector('[data-custom]'),month=root.querySelector('#market-month');
   const toggle=root.querySelector('[data-filter-toggle]');
   toggle.onclick=()=>{
    const expanded=toggle.getAttribute('aria-expanded')==='true';
    toggle.setAttribute('aria-expanded',String(!expanded));
    if(expanded)custom.hidden=true;
   };
   if(restoreForm){custom.hidden=false;custom.elements.from.value=restoreForm[0];custom.elements.to.value=restoreForm[1];}
   month.onchange=()=>{
    if(!month.value||!month.checkValidity())return;
    custom.hidden=true;state.month=month.value;state.from=state.to='';state.page=0;draw();
   };
   root.querySelector('[data-range]').onclick=()=>custom.hidden=!custom.hidden;
   root.querySelector('[data-month]').onclick=()=>{custom.hidden=true;state.from=state.to='';state.page=0;draw();};
   custom.onsubmit=e=>{
    e.preventDefault();const a=custom.elements.from.value,b=custom.elements.to.value;
    if(a>b)return toast('เลือกวันสิ้นสุดหลังวันเริ่มต้น');
    custom.hidden=true;state.from=a;state.to=b;state.page=0;draw();
   };
   root.querySelector('[data-clear]').onclick=()=>{
    Object.assign(state,{from:'',to:'',month:'',mode:'all',channel:'all'});
    query='';$('#search').value='';selectBu('all');
   };
   const open=root.querySelector('[data-performance]');if(open)open.onclick=()=>go('performance');
   const scrollToSection=target=>{
    if(!target)return;
    target.setAttribute('tabindex','-1');target.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
   };
   root.querySelectorAll('[data-jump]').forEach(b=>b.onclick=()=>{
    const t=root.querySelector(b.dataset.jump);
    scrollToSection(t?.closest('.mk-box')||t);
   });
   root.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{
    const step=Number(b.dataset.step);
    if(state.from)usePeriod(step<0?{from:p.prevStart,to:p.prevEnd}:{from:iso(Date.parse(p.to)+day),to:iso(Date.parse(p.to)+day*p.span)});
    else state.month=(step<0?p.prevStart:iso(Date.parse(p.to)+day)).slice(0,7);
    state.page=0;custom.hidden=true;draw();
    root.querySelector('[data-step="'+step+'"]').focus({preventScroll:true});
   });
   bindDrill(root,model,rows,prev,range);
   root.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>{state.mode=b.dataset.zoom;state.page=0;draw();scrollToSection(root);});
   const adButton=root.querySelector('[data-open-ads]');if(adButton)adButton.onclick=()=>go('ads');
   bind(root,rows,false,page=>{state.page=page;draw();scrollToSection(root.querySelector('.mk-detail'));},combined||paid?model:null);
  }
  draw();
  if(typeof LeadUI!=='undefined'&&LeadUI.countsByPost&&all.length){
   LeadUI.countsByPost().then(c=>{counts=c;},()=>{leadError=true;}).then(()=>{
    if(root.isConnected)draw();
   });
  }
 }
 // Local digit recognition for LINE's desktop 1 / 3 / 3 insight cards.
 function readLineImage(canvas){
  function components(c){
   const w=c.width,h=c.height,rgba=c.getContext('2d').getImageData(0,0,w,h).data;
   const mask=new Uint8Array(w*h),boxes=[];
   for(let i=0;i<mask.length;i++){
    const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2];
    if(g<158&&Math.max(r,g,b)-Math.min(r,g,b)<55&&rgba[4*i+3]>180)mask[i]=1;
   }
   const queue=[];
   for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    let x=w,y=h,right=0,bottom=0;
    queue.push(i);mask[i]=0;
    while(queue.length){
     const p=queue.pop(),a=p%w,b=Math.floor(p/w);
     x=Math.min(x,a);y=Math.min(y,b);right=Math.max(right,a);bottom=Math.max(bottom,b);
     for(let j=p-w;j<=p+w;j+=w)for(let k=j-1;k<=j+1;k++){
      if(mask[k]&&Math.abs(k%w-a)<=1){mask[k]=0;queue.push(k);}
     }
    }
    const height=bottom-y+1,width=right-x+1;
    if(height<7||height>96||width<height*.22||width>height*.96)continue;
    boxes.push({x,y,h:height,w:width});
   }
   function shape(box){
    const v=[];
    for(let j=0;j<18;j++)for(let i=0;i<12;i++){
     const a=box.x+Math.floor((i+.5)*box.w/12),b=box.y+Math.floor((j+.5)*box.h/18);
     v.push(Math.max(0,Math.min(1,(230-rgba[(b*w+a)*4+1])/145)));
    }
    return v;
   }
   return {boxes,shape};
  }
  const data=components(canvas),boxes=data.boxes.sort((a,b)=>a.x-b.x);
  const fail=()=>{throw Error('หาแผงตัวเลขไม่ครบ ลองใช้ภาพคมชัดที่เห็นทั้ง 7 การ์ดแบบ 3 คอลัมน์');};
  if(boxes.length<7||boxes.length>6500)fail();
  // Find three vertically aligned amounts, then verify the other four positions.
  let best=null;
  const near=(x,y,h,dx,dy)=>boxes.filter(b=>Math.abs(b.x-x)<=dx&&Math.abs(b.y-y)<=dy&&Math.abs(b.h-h)<=Math.max(1.5,h*.19));
  for(const a of boxes){
   const h=a.h;
   if(a.y+24*h>canvas.height||a.x+21*h>canvas.width)continue;
   for(const b of near(a.x,a.y+14.7*h,h*.95,h*.24,2.4*h)){
    const step=b.y-a.y,c=near(a.x,b.y+step,h,h*.24,h*.33)[0];
    if(!c)continue;
    for(const d of near(a.x+step*1.5,b.y,h,step*.82,h*.24)){
     const col=d.x-a.x;
     if(col<10*h)continue;
     const arr=[a,b,d,near(a.x+2*col,b.y,h,h*.36,h*.24)[0],c,
      near(d.x,c.y,h,h*.24,h*.24)[0],near(a.x+2*col,c.y,h,h*.36,h*.24)[0]];
     if(arr.some(v=>!v))continue;
     const score=arr.reduce((s,v)=>s+Math.abs(v.h-h),0)+a.x*.01-Math.min(h,20);
     if(!best||score<best.score)best={arr,score};
    }
   }
  }
  if(!best)fail();
  const samples=[],tmp=document.createElement('canvas');tmp.width=64;tmp.height=64;
  const ctx=tmp.getContext('2d',{willReadFrequently:true});
  for(const font of ['Segoe UI','Arial','Roboto','Tahoma','system-ui']){
   for(const size of [16,19,22,30])for(const weight of [600,700]){
    ctx.font=weight+' '+size+'px '+(font==='system-ui'?font:'"'+font+'"');
    for(let n=0;n<10;n++){
     ctx.fillStyle='#fff';ctx.fillRect(0,0,64,64);ctx.fillStyle='#343b40';ctx.fillText(String(n),5,45);
     const t=components(tmp),box=t.boxes[0];
     if(box)samples.push({n,v:t.shape(box),ratio:box.w/box.h});
    }
   }
  }
  function digit(b){
   const v=data.shape(b),scores=Array(10).fill(Infinity);
   for(const s of samples){
    let err=0;
    for(let i=0;i<v.length;i++)err+=(s.v[i]-v[i])**2;
    scores[s.n]=Math.min(scores[s.n],err/v.length+.3*(b.w/b.h-s.ratio)**2);
   }
   const n=scores.indexOf(Math.min(...scores));scores.sort((a,b)=>a-b);
   return {n,ok:scores[0]<.16&&scores[1]-scores[0]>.008};
  }
  return best.arr.map(first=>{
   const {x,y,h}=first;
   const line=near(x+5*h,y,h,5*h+.01,h*.23).filter(b=>b.x>=x);
   let end=x,value='',ok=true;
   for(const b of line){
    if(b.x-end>h*.98)break;
    const d=digit(b);
    value+=d.n;ok=ok&&d.ok;end=b.x+b.w;
   }
   // Reject partial reads when joined or clipped digits remain before/after the recognized run.
   const strip=canvas.getContext('2d').getImageData(x-Math.ceil(h*1.3),y,Math.ceil(end-x+2.65*h),Math.ceil(h*.52));
   let previous=0,following=0;
   for(let i=0;i<strip.data.length;i+=4){
    const pos=x-Math.ceil(h*1.3)+(i/4)%strip.width;
    if(strip.data[i+3]>180&&strip.data[i+1]<145&&Math.abs(strip.data[i]-strip.data[i+2])<48){
     if(pos<x-1)previous++;
     if(pos>end)following++;
    }
   }
   if(previous>h*.28||following>h*.28)ok=false;
   return {value:ok&&/^([1-9]\d*|0)$/.test(value)?Number(value):null,x,y,h,w:Math.max(end-x,h*3)};
  });
 }
 let linePaste=null;
 let lineActive=false,lineEnd='',preferredBU=2;
 const demoReports=[];
 const shiftDay=(end,n)=>new Date(Date.parse(end+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
 function linePanel(root){
  const today=calendarToday(),cloud=typeof KC!=='undefined'&&!KC.demo;
  const units=cloud?KC.units():[2,0,1].map(i=>({bu_id:i,id:'demo'+i,name:'ตัวอย่าง'}));
  const allowed=[2,0,1].filter(i=>units.some(u=>u.bu_id===i)&&(bu==='all'||Number(bu)===i));
  if(!allowed.length){root.innerHTML='<section class="mk-box">LINE OA มีเฉพาะบ้านโฮม โฮมมาร์ท และปิโตรเลียม · เลือก BU ที่มีสิทธิ์</section>';return;}
  const labels=['ส่ง (ข้อความ)','เพิ่มเพื่อน','ทาร์เก็ตรีช','บล็อค','แอคทีฟแชท','ข้อความที่ได้รับ','ข้อความที่ส่ง'];
  const reports=()=>cloud?KC.lineReports():demoReports;
  let b=allowed.includes(preferredBU)?preferredBU:allowed[0];
  const dates=()=>[...new Set(reports().filter(r=>r.bu===b).map(r=>r.end))].sort().reverse();
  let end=lineEnd||dates()[0]||today;
  function range(d){return dateText(shiftDay(d,-29))+' – '+dateText(d);}
  function draw(message=''){
   const rows=reports().filter(r=>r.bu===b),old=rows.find(r=>r.end===end);
   const last=rows.find(r=>r.end===shiftDay(end,-30));
   const choices=units.filter(u=>u.bu_id===b);
   const unit=old?.unit||rows.find(r=>r.end===dates()[0])?.unit||(choices.length===1?choices[0].id:'');
   const input=(k)=>{
    const n=old?.metrics[k],p=last?.metrics[k];
    return `<label style="display:grid;gap:5px;font-size:14px">${labels[k]}
     <input type="number" min="0" step="1" max="9007199254740991" inputmode="numeric" data-metric="${k}" placeholder="—" value="${n??''}" style="min-width:0;width:100%;padding:10px;border:1px solid #c6dcd1;border-radius:10px;font:inherit;font-size:20px">
     <small>รอบก่อน ${fmt(p)} ${num(p)&&num(n)?' · '+(n>p?'+':'')+fmt(n-p):''}</small></label>`;
   };
   root.innerHTML=`<div class="mk-banner"><div><small>LINE OFFICIAL ACCOUNT</small><h2>${BUS[b].short} · 30 วัน</h2><div>${range(end)} · ${old?'บันทึกแล้ว':'ยังไม่มีข้อมูล'}</div></div></div>
    <div class="mk-tools"><label>ธุรกิจ<select data-biz>${allowed.map(i=>`<option value="${i}" ${b===i?'selected':''}>${BUS[i].name}</option>`).join('')}</select></label>
    <label>วันสิ้นสุดรอบ<input type="date" required data-end value="${end}" max="${today}" min="2000-01-30"></label>
    <label>รอบที่บันทึก<select data-period><option value="">เลือกดูย้อนหลัง</option>${dates().map(d=>`<option value="${d}">${range(d)}</option>`).join('')}</select></label>
    <button type="button" class="secondary" data-next-period ${shiftDay(end,30)>today?'disabled':''}>รอบถัดไป +30 วัน</button></div>
    <form class="mk-box" style="display:grid;gap:16px">
     <section style="background:#eef9f3;border:1px solid #cde8d8;border-radius:14px;padding:16px">
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px">
       <input data-oa-file type="file" accept="image/png,image/jpeg,image/webp" hidden>
       <button data-oa-pick type="button" class="primary">เลือกรูป LINE OA</button>
       <span>หรือวางภาพด้วย Ctrl + V · PNG, JPG, WebP</span>
      </div>
      <p style="margin:10px 0 0">ใช้ภาพหน้า 30 วันที่เห็นครบ 7 การ์ดแบบ 3 คอลัมน์ · อ่านเฉพาะยอดหลักในเครื่อง ไม่จัดเก็บรูป</p>
      <strong data-oa-note aria-live="polite"></strong>
     </section>
     <div>กรอกยอดตามหน้า 30 วันของ LINE OA · เว้นว่างหากไม่มีข้อมูล · เทียบกับ ${range(shiftDay(end,-30))}</div>
     ${[['ข้อความ',[0]],['เพื่อน',[1,2,3]],['แชท',[4,5,6]]].map(([name,keys])=>`<section><h3>${name}</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:14px;max-width:${keys.length===1?'340px':'100%'}">${keys.map(input).join('')}</div></section>`).join('')}
     <div data-review hidden><label><input style="width:auto" type="checkbox"> ตรวจยอดจากภาพแล้ว · ${BUS[b].name} · ${range(end)}</label></div>
     <div class="mk-tools"><label>หน่วยงานที่มีสิทธิ์ดูและแก้ไขร่วมกับทีมกลาง<select required data-unit ${old?'disabled':''}><option value="">เลือกหน่วยงานจัดเก็บ</option>${choices.map(u=>`<option value="${esc(u.id)}" ${unit===u.id?'selected':''}>${esc(u.name)}</option>`).join('')}</select></label>
      <button class="primary" type="submit">${old?'อัปเดตรอบเดิม':'บันทึก 30 วัน'}</button><span role="status">${esc(message)}</span></div>
     <small>เก็บแยกตาม BU และวันสิ้นสุดรอบ · รอบที่ทับกันจะแสดงแยกกันโดยไม่รวมยอด${cloud?'':' · โหมดทดลอง เก็บเฉพาะหน้านี้'}</small>
    </form>`;
   const q=s=>root.querySelector(s),date=q('[data-end]'),form=q('form');
   let dirty=false;
   const picker=q('[data-oa-file]'),pick=q('[data-oa-pick]'),feedback=q('[data-oa-note]');
   const fields=[...form.querySelectorAll('[data-metric]')],review=q('[data-review]');
   let scanning=false;
   async function scan(file){
    if(scanning||saving||!file||!root.isConnected)return;
    if(!/^image\/(png|jpeg|webp)$/i.test(file.type)||file.size>12*1024*1024){
     feedback.textContent='ใช้ PNG, JPG หรือ WebP ไม่เกิน 12 MB';return;
    }
    let image;
    scanning=true;pick.disabled=true;feedback.textContent='กำลังอ่านยอดทั้ง 7 ช่อง…';
    try{
     image=await createImageBitmap(file);
     if(!form.isConnected)return;
     const canvas=document.createElement('canvas');
     const scale=Math.min(1,3000/image.width,3000/image.height);
     canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
     const ctx=canvas.getContext('2d',{willReadFrequently:true});
     ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(image,0,0,canvas.width,canvas.height);
     const readings=readLineImage(canvas),count=readings.filter(d=>num(d.value)).length;
     if(!count)throw Error('อ่านยอดไม่ชัด กรุณาใช้รูปต้นฉบับหรือกรอกเอง');
     if(fields.some(f=>f.value!=='')&&!confirm('แทนยอดในแบบฟอร์มด้วยค่าจากภาพ? ช่องที่อ่านไม่ชัดจะคงค่าเดิมให้ตรวจสอบ ข้อมูลในระบบจะเปลี่ยนเมื่อกดบันทึก')){
      feedback.textContent='คงยอดเดิมไว้';return;
     }
     readings.forEach(({value,x,y,h,w},i)=>{
      const el=fields[i],preview=document.createElement('canvas');
      const width=Math.min(11*h,Math.max(w+3*h,6*h));
      preview.width=Math.round(width*34/h);preview.height=60;
      preview.style.cssText='max-width:100%;height:auto;border-radius:6px;border:1px solid #dbe4de';
      preview.getContext('2d').drawImage(canvas,x-.45*h,y-.36*h,width,h*1.76,0,0,preview.width,60);
      const group=el.parentElement;
      group.querySelector('canvas')?.remove();el.before(preview);
      if(num(value))el.value=value;
      el.style.borderColor=num(value)?'#489975':'#cf7408';
      const info=group.querySelector('small');
      if(!info.dataset.original)info.dataset.original=info.textContent;
      info.textContent=num(value)?'ยอดจากภาพ · ตรวจเทียบก่อนบันทึก':'อ่านไม่ชัด · ตรวจหรือกรอกเอง';
     });
     dirty=true;review.hidden=false;review.querySelector('input').required=true;review.querySelector('input').checked=false;
     feedback.textContent='อ่านได้ '+count+' / 7 ช่อง · ตรวจ BU และวันสิ้นสุดรอบก่อนบันทึก';
     q('[role=status]').textContent='ยังไม่ได้บันทึก';
    }catch(e){if(form.isConnected)feedback.textContent=e.name==='Error'?e.message:'เปิดรูปไม่ได้ ลองเปลี่ยนภาพหรือกรอกเอง';}
    finally{image?.close();pick.disabled=false;scanning=false;}
   }
   pick.onclick=()=>picker.click();
   picker.onchange=()=>{const f=picker.files[0];picker.value='';scan(f);};
   if(linePaste)document.removeEventListener('paste',linePaste);
   linePaste=e=>{
    if(!form.isConnected||document.querySelector('dialog[open]')||e.defaultPrevented)return;
    const f=Array.from(e.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));
    if(f){e.preventDefault();scan(f);}
   };
   document.addEventListener('paste',linePaste);

   form.oninput=()=>{dirty=true;q('[role=status]').textContent='ยังไม่ได้บันทึก';};
   const change=(d,i=b)=>{
    if(dirty&&!confirm('ออกจากรอบนี้โดยไม่บันทึก?')){date.value=end;q('[data-biz]').value=b;q('[data-period]').value='';return;}
    preferredBU=b=i;lineEnd=end=d;draw();
   };
   q('[data-biz]').onchange=e=>change(end,Number(e.target.value));
   date.onchange=()=>{if(date.checkValidity())change(date.value);else date.reportValidity();};
   q('[data-period]').onchange=e=>{if(e.target.value)change(e.target.value);};
   q('[data-next-period]').onclick=()=>change(shiftDay(end,30));
   form.onsubmit=async e=>{
    e.preventDefault();
    if(scanning||!date.reportValidity()||date.value!==end||saving)return;
    const metrics=[...form.querySelectorAll('[data-metric]')].map(el=>el.value===''?null:el.valueAsNumber);
    const status=q('[role=status]'),unit=q('[data-unit]').value;
    if(!metrics.some(num)){status.textContent='กรอกอย่างน้อยหนึ่งช่อง';return;}
    saving=true;status.textContent='กำลังบันทึก…';
    const controls=[...root.querySelectorAll('input,select,button')].filter(el=>!el.disabled);
    controls.forEach(el=>el.disabled=true);
    try{
     if(cloud)await KC.saveLineReport(b,end,metrics,unit,old);
     else if(old)old.metrics=metrics;
     else demoReports.push({bu:b,end,metrics,unit});
     lineEnd=end;preferredBU=b;draw('บันทึกแล้ว');
    }catch(err){status.textContent=err.message;}
    finally{saving=false;controls.forEach(el=>el.disabled=false);}
   };
  }
  draw();
 }
 function performance(data){
  if(linePaste){document.removeEventListener('paste',linePaste);linePaste=null;}
  const viewRoot=$('#view');
  viewRoot.innerHTML=`<div class="mk"><div class="mk-tools"><button type="button" data-fb-tab class="${lineActive?'secondary':'primary'}">Facebook</button><button type="button" data-line-tab class="${lineActive?'primary':'secondary'}">LINE OA · 30 วัน</button></div><div class="mk" data-channel-panel></div></div>`;
  const root=viewRoot.querySelector('[data-channel-panel]');
  viewRoot.querySelector('[data-line-tab]').onclick=()=>{if(!lineActive&&!saving){lineActive=true;performance(data);}};
  viewRoot.querySelector('[data-fb-tab]').onclick=()=>{if(lineActive&&!saving){lineActive=false;performance(data);}};
  if(lineActive)linePanel(root);else facebookPanel(data,root);
 }
 function facebookPanel(data,panelRoot){
  const rows=project(unify(data.filter(t=>t.facebook?.history?.length)),'file');
  const months=[...new Set(rows.map(r=>r.date.slice(0,7)))];
  panelRoot.innerHTML=`<div class="mk"><div class="mk-banner"><div><small>FACEBOOK PERFORMANCE</small><h2>ผลลัพธ์จากไฟล์นำเข้า</h2>
   <div>CSV / Excel (.xlsx) · รายงานเนื้อหา Facebook ภาษาไทยแบบยอดสะสม · ไม่เกิน 5 MB</div></div>
   <button type="button" class="mk-import" data-import-fb>
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>
    นำเข้าไฟล์ CSV / Excel</button></div>
   <div class="mk-tools"><label>เดือนเผยแพร่<select id="performance-month">${options([['','ทุกเดือน'],...months.map(m=>[m,new Date(m+'-01T12:00:00').toLocaleDateString('th-TH',{month:'long',year:'numeric'})])],'')}</select></label>
   <label>ที่มา<select id="performance-source"><option value="all">ทุกโพสต์</option><option value="plan">ตามแผน</option><option value="other">นอกแผน</option></select></label>
   <span>กดชื่อโพสต์เพื่อดูยอดแต่ละรอบ หรือกด “เปิดโพสต์” เพื่อดูบน Facebook</span></div><div class="mk" data-results></div></div>`;
  const month=$('#performance-month'),kind=$('#performance-source'),root=$('[data-results]');
  const update=(page=0)=>{
   const selected=rows.filter(r=>r.date.startsWith(month.value)&&(kind.value==='all'||!!r.t.facebookImport?.unplanned===(kind.value==='other')));
   const m=summary(selected),other=selected.filter(r=>r.t.facebookImport?.unplanned).length;
   const stats=[['ตามแผน',selected.length-other],['นอกแผน',other],['ยอดดู',m.views],['การมีส่วนร่วม',m.engagement],['คลิก',m.clicks]];
   root.innerHTML=`<div class="mk-kpis">${stats.map(([k,n])=>`<article><span>${k}</span><strong>${fmt(n)}</strong></article>`).join('')}</div>
    ${selected.length?details(selected,page,true):'<section class="mk-box mk-empty">ยังไม่มีผลจากไฟล์ตามตัวกรองนี้</section>'}
    <p class="mk-note">รายงานเฉพาะข้อมูลนำเข้า ใช้ยอดสะสมล่าสุดต่อโพสต์ · ไฟล์ใหม่ที่เว้นช่องว่างจะคงยอดเดิม · โพสต์นอกแผนไม่เพิ่มในตารางงาน</p>`;
   bind(root,selected,true,update);
  };
  month.onchange=kind.onchange=()=>update();
  $('[data-import-fb]').onclick=()=>$('#import-facebook').click();
  update();
 }
 return {sourceTotals,dashboard,usePeriod,unify,project,summary,period,between,render,performance,exportRows};
})();


