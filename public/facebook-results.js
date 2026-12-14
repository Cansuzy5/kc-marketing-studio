'use strict';
// Page and post IDs are opaque strings. A Reel URL can contain a different video ID.
const FacebookResults=(()=>{
 const labels={views:'ยอดดู',viewers:'ผู้ชม',reactions:'ความรู้สึก',comments:'ความคิดเห็น',shares:'การแชร์',clicks:'การคลิกทั้งหมด',seconds:'จำนวนวินาทีที่รับชม',average:'จำนวนวินาทีที่รับชมโดยเฉลี่ย'};
 const keys=Object.keys(labels);
 const latest=t=>t?.facebook?.history?.at(-1);
 const key=r=>r.pageId+'_'+r.postId;
 const norm=v=>String(v||'').normalize('NFC').toLowerCase().replace(/\s+/g,'').trim();
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('th-TH',{maximumFractionDigits:3}):'—';
 function csv(source){
  const rows=[];
  let row=[],cell='',quoted=false,closed=false;
  source=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  for(let i=0;i<=source.length;i++){
   const ch=source[i]??'\n';
   if(quoted){
    if(ch!=='"')cell+=ch;
    else if(source[i+1]==='"'){cell+='"';i++;}
    else{quoted=false;closed=true;}
   }else if(ch===','||ch==='\n'){
    row.push(cell.trim());cell='';closed=false;
    if(ch==='\n'){
     if(row.some(Boolean))rows.push(row);
     row=[];
     if(rows.length>1001)throw Error('แบ่งไฟล์ให้เหลือไม่เกิน 1,000 โพสต์ต่อครั้ง');
    }else if(row.length>300)throw Error('จำนวนคอลัมน์เกินกำหนด');
   }else if(ch==='"'&&!cell&&!closed)quoted=true;
   else if(closed||ch==='"')throw Error('ตรวจรูปแบบ CSV และเครื่องหมายคำพูดในไฟล์');
   else cell+=ch;
  }
  if(quoted)throw Error('ไฟล์ CSV ไม่สมบูรณ์');
  return rows;
 }
 function canonical(url){
  try{
   const u=new URL(url);
   if(!/^https?:$/.test(u.protocol)||!/^((www|m|mbasic|web)\.)?facebook\.com$/i.test(u.hostname)||u.username||u.password||u.port)return '';
   const path=u.pathname.replace(/\/+$/,'');
   if(/^\/(story|permalink)\.php$/.test(path)){
    const id=u.searchParams.get('id'),post=u.searchParams.get('story_fbid');
    return /^\d+$/.test(id||'')&&/^[\w-]+$/.test(post||'')?'/'+id+'/posts/'+post:'';
   }
   if(/^\/(?:photo(?:\.php)?|watch)$/.test(path)){
    const v=u.searchParams.get(path==='/watch'?'v':'fbid');
    return /^\d+$/.test(v||'')?path.replace('.php','')+'/'+v:'';
   }
   if(/^\/(?:[\w.-]+\/(?:posts|videos)|reel|share\/[prv])\/[\w-]+$/.test(path))return path;
   return '';
  }catch{return '';}
 }
 function published(value){
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: \d{1,2}:\d{2}(?::\d{2})?(?: [AP]M)?)?$/i.exec(value);
  const date=m?[m[3],m[1].padStart(2,'0'),m[2].padStart(2,'0')].join('-'):value.split(/[T ]/)[0];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('ตรวจวันที่เผยแพร่ในไฟล์ Facebook');
  return date;
 }
 function parse(source){
  const [header,...rows]=csv(source);
  const required=['ID โพสต์','ID เพจ','ชื่อเพจ','เวลาที่เผยแพร่','ลิงก์ถาวร','วันที่','เป็นโพสต์ที่แชร์หรือไม่',...keys.slice(0,6).map(k=>labels[k])];
  if(!header||required.some(h=>header.filter(v=>v===h).length!==1))throw Error('เลือกไฟล์เนื้อหา Facebook ภาษาไทย แบบยอดสะสมตลอดอายุโพสต์ (UTF-8)');
  if(!rows.length)throw Error('ไม่พบโพสต์ในไฟล์');
  const ids=new Set(),urls=new Set();
  return rows.map((cells,i)=>{
   const get=h=>cells[header.indexOf(h)]||'';
   const fail=msg=>{throw Error('รายการ '+(i+1)+' · '+msg);};
   if(cells.length!==header.length)fail('คอลัมน์ไม่ครบ');
   if(!/^(อายุการใช้งาน|lifetime)$/i.test(get('วันที่')))fail('เลือกยอดสะสมตลอดอายุโพสต์เท่านั้น');
   const r={pageId:get('ID เพจ'),postId:get('ID โพสต์'),page:get('ชื่อเพจ'),url:get('ลิงก์ถาวร'),time:get('เวลาที่เผยแพร่'),title:get('ชื่อ')||get('คำอธิบาย'),caption:get('คำอธิบาย'),format:get('ประเภทโพสต์'),metrics:{}};
   if(!/^\d{1,32}$/.test(r.pageId)||!/^\d{1,32}$/.test(r.postId)||!r.page)fail('รหัสเพจหรือโพสต์ไม่ครบ กรุณาใช้ CSV ต้นฉบับ');
   if(!canonical(r.url)||r.url.length>2048)fail('ตรวจลิงก์ถาวร Facebook');
   if(ids.has(key(r))||urls.has(canonical(r.url)))fail('มีโพสต์ซ้ำในไฟล์ กรุณาตรวจสอบ');
   ids.add(key(r));urls.add(canonical(r.url));
   r.date=published(r.time);
   r.shared=!/^(0|false|ไม่|ไม่ใช่|no)$/i.test(get('เป็นโพสต์ที่แชร์หรือไม่'))||!!get('เป็นโพสต์ข้าม')&&!/^(0|false|ไม่|ไม่ใช่|no)$/i.test(get('เป็นโพสต์ข้าม'));
   for(const k of keys){
    const raw=get(labels[k]);
    if(!raw||/^(N\/A|—|-)$/i.test(raw))continue;
    const n=Number(raw.replaceAll(',',''));
    if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)||!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER||(!['seconds','average'].includes(k)&&!Number.isInteger(n)))fail('ตรวจตัวเลข '+labels[k]);
    r.metrics[k]=n;
   }
   if(!Object.keys(r.metrics).length)fail('ไม่พบตัวเลขผลลัพธ์');
   return r;
  });
 }
 // Compare Thai text without depending on word boundaries. Use the opening lines
 // separately so a repeated address, phone number or hashtag block cannot win alone.
 const clean=v=>norm(String(v||'').replace(/https?:\/\/\S+/gi,' ').replace(/#[^\s#]+/g,' ')).replace(/[^\p{L}\p{M}\p{N}]/gu,'');
 function profile(value){
  const text=clean(value).slice(0,450),start=text.slice(0,96),grams=new Set();
  for(let i=2;i<start.length;i++)grams.add(start.slice(i-2,i+1));
  return {text,grams};
 }
 function similarity(a,b){
  const short=a.text.length<=b.text.length?a:b,long=short===a?b:a;
  if(short.text.length<6)return 0;
  if(short.text===long.text)return 1;
  if(long.text.startsWith(short.text))return .94;
  if(long.text.slice(0,160).includes(short.text))return .86;
  let overlap=0;
  for(const gram of short.grams)if(long.grams.has(gram))overlap++;
  return 2*overlap/(short.grams.size+long.grams.size);
 }
 function evidence(row,item,pageBu){
  const {r,body}=row,{t,caption,title}=item;
  const gap=Math.abs(row.day-item.day);
  const same=gap===0,near=gap<=2,bu=pageBu.has(t.bu);
  const cap=similarity(body,caption),hook=similarity(body,title);
  const strongCaption=cap>=.90&&Math.min(body.text.length,caption.text.length)>=16;
  const strongTitle=hook>=.86&&title.text.length>=13&&body.text.length>=13;
  const textScore=Math.max(cap,hook*.94);
  const score=Math.round(textScore*65)+(same?26:near?10:0)+(bu?12:0);
  const reasons=[];
  if(bu)reasons.push('เพจตรงกับ BU');
  if(same)reasons.push(t.publishedDate?'วันโพสต์ตรงกัน':'ตรงวันตามแผน');
  else if(near)reasons.push('วันใกล้กัน');
  if(cap>=.4||hook>=.4)reasons.push(cap>=hook?(cap===1?'แคปชันตรงกัน':'แคปชันคล้ายกัน'):'หัวข้อตรงกับข้อความ');
  if(t.postUrl)reasons.push('ตรวจลิงก์เดิม');
  const plausible=(bu||!pageBu.size)&&(same||textScore>=.4||near&&textScore>=.24);
  const strong=same&&bu&&pageBu.size===1&&(strongCaption||strongTitle)
   &&!r.shared&&!t.postUrl&&(t.status===3||t.status===4||cap===1&&body.text.length>=28);
  return {t,day:item.day,score,strong,plausible,why:reasons.join(' · ')};
 }
 // A page has its own publishing window, independent of the date the CSV was downloaded.
 function pageScopes(rows,all,businesses){
  const pages=new Map();
  for(const r of rows){
   if(!pages.has(r.pageId))pages.set(r.pageId,{id:r.pageId,name:r.page,from:r.date,to:r.date,bu:null,planned:false});
   const page=pages.get(r.pageId);
   if(r.date<page.from)page.from=r.date;
   if(r.date>page.to)page.to=r.date;
  }
  for(const page of pages.values()){
   const name=clean(page.name);
   const owners=new Set(all.filter(t=>!t.deleted_at&&t.channel==='Facebook'&&t.facebook?.pageId===page.id&&businesses[t.bu]).map(t=>t.bu));
   businesses.forEach((b,i)=>{
    if([b.name,b.short].some(v=>clean(v).length>=3&&name.includes(clean(v))))owners.add(i);
   });
   if(owners.size===1)page.bu=[...owners][0];
  }
  return pages;
 }
 const actual=t=>t.facebook?.published||t.publishedDate||'';
 const inWindow=(date,page)=>!!date&&date>=page.from&&date<=page.to;
 const taskDate=t=>actual(t)||t.date||'';
 function dateLabel(t,rowDate){
  if(actual(t))return actual(t);
  return rowDate?rowDate+' (จากไฟล์)':t.date+' (ตามแผน)';
 }
 function visibleChoices(p){
  return p.exact||p.expanded?p.choices:p.choices.filter(t=>taskDate(t)===p.r.date);
 }
 function match(rows,all,pool,businesses,pages=pageScopes(rows,all,businesses)){
  const known=new Map(),links=new Map();
  const add=(map,k,t)=>{if(!k)return;if(!map.has(k))map.set(k,new Set());map.get(k).add(t);};
  for(const t of all){
   if(t.facebook){
    add(known,key(t.facebook),t);
    add(links,canonical(t.facebook.url),t);
   }
   add(links,canonical(t.postUrl),t);
  }
  const available=pool.filter(t=>t.channel==='Facebook'&&!t.deleted_at&&t.status!==5);
  const allowed=new Set(available),reserved=new Set(),assigned=new Map();
  // Resolve explicit identities across the entire file before considering any text match.
  const plans=rows.map(r=>{
   const byId=known.get(key(r)),url=canonical(r.url);
   const numeric='/'+r.pageId+'/posts/'+r.postId;
   const exact=[...new Set([...(byId||[]),...(links.get(url)||[]),...(links.get(numeric)||[])])];
   const p={r,choices:[],id:'',checked:false,suggestions:[]};
   const scope=pages.get(r.pageId);
   for(const t of exact)reserved.add(t.id);
   if(!Number.isInteger(scope?.bu))return {...p,blocked:'เลือก BU ของเพจด้านบนก่อนจับคู่'};
   if(!exact.length&&all.some(t=>t.postCode===postCode(r)))return {...p,blocked:'รหัสงานนี้มีอยู่แล้ว กรุณาตรวจสอบลิงก์ก่อนจับคู่'};
   if(!exact.length)return p;
   if(exact.some(t=>!allowed.has(t)||t.facebook&&key(t.facebook)!==key(r)))return {...p,blocked:'รหัสหรือลิงก์ขัดกัน หรืออยู่นอกตัวกรอง'};
   if(exact.some(t=>t.bu!==scope.bu))return {...p,blocked:'ลิงก์หรือรหัสตรงกับงานของ BU อื่น'};
   // An exact identity provides the CSV publication date if the task has no actual date yet.
   if(exact.some(t=>!inWindow(actual(t)||r.date,scope)))return {...p,blocked:'วันโพสต์จริงของงานอยู่นอกช่วงในไฟล์'};
   p.exact=true;
   p.choices=exact;
   if(exact.length===1){
    const t=exact[0],existing=canonical(t.postUrl);
    p.id=t.id;
    add(assigned,t.id,p);
    p.reason=byId?'ID เพจและ ID โพสต์ตรงกัน':existing===numeric?'รหัสเพจและโพสต์ตรงกัน':'ลิงก์ตรงกัน';
    const remembered=byId&&t.facebook.published===r.date&&t.facebook.pairedDate===(t.publishedDate||'')
     &&t.facebook.pairedLink===(t.postUrl?existing:'')&&(!t.postUrl||!!existing);
    p.auto=!!remembered||(!r.shared||!!byId)&&(!t.publishedDate||t.publishedDate===r.date)
     &&(!t.postUrl||!!existing&&(existing===url||existing===numeric||!!byId&&existing===canonical(t.facebook.url)));
   }else{
    p.reason='ลิงก์ซ้ำในระบบ';
    p.suggestions=exact.slice(0,3).map(t=>({t,why:'ลิงก์ตรงกันหลายงาน'}));
   }
   return p;
  });
  const free=available.filter(t=>!t.facebook&&!reserved.has(t.id)).map(t=>({
   t,day:Date.parse(taskDate(t))/86400000,caption:profile(t.caption),title:profile(t.title)
  }));
  const contenders=new Map();
  for(const p of plans){
   if(p.id&&assigned.get(p.id).size>1)p.blocked='พบหลายโพสต์ตรงกับงานเดียวกัน';
   if(p.blocked||p.choices.length)continue;
   const r=p.r,page=pages.get(r.pageId);
   const owners=new Set([page.bu]);
   const row={r,body:profile(r.title),day:Date.parse(r.date)/86400000};
   // Require ownership, not just a mention of the BU in a shared campaign.
   const candidates=free.filter(({t})=>t.bu===page.bu&&inWindow(actual(t)||(page.planned?t.date:''),page))
    .map(item=>evidence(row,item,owners))
    .sort((a,b)=>Math.abs(a.day-row.day)-Math.abs(b.day-row.day)||b.score-a.score);
   p.choices=candidates.map(c=>c.t);
   const ranked=candidates.filter(c=>c.plausible);
   p.suggestions=ranked.slice(0,3);
   const first=ranked[0];
   p.reason=first?'แนะนำจากข้อมูลในงาน':'ไม่พบคู่ชัดเจน';
   if(!first)continue;
   // Only same-day actual publications can be preselected from text alone.
   const today=ranked.filter(c=>c.day===row.day);
   for(const candidate of today){
    if(candidate.score<first.score-12)break;
    add(contenders,candidate.t.id,p);
   }
   if(first.strong&&actual(first.t)&&(!today[1]||first.score-today[1].score>=12)){
    p.proposed=first;
   }
  }
  for(const p of plans){
   if(!p.proposed)continue;
   const {t,why}=p.proposed;
   if(contenders.get(t.id).size!==1){p.reason='หลายโพสต์คล้ายงานเดียวกัน';continue;}
   p.id=t.id;p.auto=true;p.inferred=true;p.reason=why;
  }
  return plans;
 }
 function evaluate(p,day){
  const t=p.choices.find(x=>x.id===p.id),r=p.r,old=latest(t);
  if(p.blocked)return {stop:p.blocked};
  if(!t)return {stop:p.choices.length?'เลือกงานเพื่อจับคู่':'ไม่พบงานที่เข้าเงื่อนไข'};
  if(!day||day<r.date)return {stop:'วันที่เก็บยอดอยู่ก่อนวันโพสต์'};
  if(old&&day<old.asOf)return {stop:'ไฟล์เก่ากว่าผลล่าสุด '+old.asOf};
  const entries=Object.entries(r.metrics);
  if(old?.asOf===day&&entries.every(([k,n])=>old.metrics[k]===n))return {stop:'ยอดเท่าเดิม'};
  const decrease=old&&entries.some(([k,n])=>n<old.metrics[k]);
  const caution=decrease?'ยอดลดลง':old?.asOf===day?'ผลเปลี่ยนในวันเดียวกัน':r.shared&&!p.auto?'โพสต์แชร์ / ข้ามเพจ':!p.auto?'โปรดตรวจคู่โพสต์':'';
  return {t,caution};
 }
 function update(t,r,day){
  const history=t.facebook?.history||[];
  const metrics={...latest(t)?.metrics,...r.metrics};
  const snapshot={asOf:day,recordedAt:new Date().toISOString(),metrics,reported:Object.keys(r.metrics)};
  return {pageId:r.pageId,postId:r.postId,page:r.page,url:r.url,published:r.date,shared:r.shared,pairedLink:canonical(t.postUrl),pairedDate:t.publishedDate||'',history:[...history,snapshot]};
 }

 const postCode=r=>'FB-'+key(r);
 const clip=(s,n)=>String(s||'').slice(0,n).replace(/[\uD800-\uDBFF]$/,'');
 function defaultTitle(r){
  const line=(r.title||'').trim().split(/\r?\n/)[0].replace(/\s+/g,' ');
  return clip(line||r.page+' · '+r.date+' · '+r.postId,140);
 }
 // Same ID across users, imports and branches of the business. Concurrent inserts
 // are resolved by the existing content_items primary key, never an upsert.
 async function taskId(r){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kc-facebook-post-v1:'+key(r)));
  const h=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-8'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);
 }
 function samePost(t,r){
  if(t.facebook&&key(t.facebook)===key(r)||t.postCode===postCode(r))return true;
  const url=canonical(r.url),numeric='/'+r.pageId+'/posts/'+r.postId;
  return [t.postUrl,t.facebook?.url].some(u=>{
   const path=canonical(u);
   return !!path&&(path===url||path===numeric);
  });
 }
 const canCreate=p=>!p.done&&!p.blocked&&!p.exact;
 const newUnit=(p,scope)=>p.unitOverride||scope?.defaultUnit||'';
 function creationError(p,scope,day){
  if(!canCreate(p)||!Number.isInteger(scope?.bu)||scope.id!==p.r.pageId)return 'ตรวจ BU และรหัสโพสต์ก่อนสร้างงาน';
  if(!day||day<p.r.date)return 'วันที่เก็บยอดอยู่ก่อนวันโพสต์';
  if(!scope.units.includes(newUnit(p,scope)))return 'เลือกหน่วยงานสำหรับโพสต์ใหม่';
  if(!p.newTitle?.trim()||p.newTitle.length>140)return 'กรอกชื่องานไม่เกิน 140 ตัวอักษร';
  return '';
 }
 async function createTask(p,scope,day,current){
  const error=creationError(p,scope,day);
  if(error)throw Error(error);
  const r=p.r,id=await taskId(r);
  if(current.some(t=>t.id===id||samePost(t,r)))throw Error('พบโพสต์นี้ในระบบแล้ว กรุณาโหลดข้อมูลล่าสุด');
  const task={
   id,bu:scope.bu,unit:newUnit(p,scope),title:p.newTitle.trim(),caption:clip(r.caption||r.title,8000),
   date:r.date,publishedDate:r.date,status:3,channel:'Facebook',postUrl:r.url,
   postCode:postCode(r),contentCode:'KC-'+postCode(r),format:clip(r.format,80),owner:'',campaign:'',
   relatedBus:[scope.bu],relatedUnits:'',files:[],art:'new',sample:false,organic:{},ads:{enabled:false,phase:'วางแผน'},
   facebookImport:{unplanned:true,time:r.time,sourceTitle:r.title,description:r.caption||''}
  };
  task.facebook=update(task,r,day);
  return task;
 }
 const compact={...labels,seconds:'ดูรวม (วิ.)',average:'เฉลี่ย (วิ.)',clicks:'คลิก',comments:'คอมเมนต์'};
 function grid(metrics,old){
  return '<div class="fb-grid">'+keys.filter(k=>k in metrics||old&&k in old).map(k=>
   `<div>${compact[k]}<strong>${old&&k in old?'<small>'+fmt(old[k])+' → </small>':''}${k in metrics?fmt(metrics[k]):'คงเดิม'}</strong></div>`).join('')+'</div>';
 }
 function editor(t){
  document.getElementById('fb-history')?.remove();
  if(!latest(t))return;
  const f=t.facebook;
  const html=`<section id="fb-history" class="fb-box"><h3>Facebook · ยอดสะสม${t.facebookImport?.unplanned?' · โพสต์นอกแผน':''}</h3>
   <a href="${esc(canonical(f.url)?f.url:'#')}" target="_blank" rel="noopener noreferrer">${esc(f.page)} ↗</a> · ${esc(f.postId)}
   <p>เผยแพร่ ${esc(f.published)} · เก็บยอดล่าสุด ${esc(latest(t).asOf)}</p>
   ${grid(latest(t).metrics)}
   <details><summary>ประวัตินำเข้า · ${f.history.length} ครั้ง</summary>${f.history.slice().reverse().map(h=>`<p>${esc(h.asOf)} · ${esc(new Date(h.recordedAt).toLocaleString('th-TH'))}</p>${grid(Object.fromEntries(h.reported.map(k=>[k,h.metrics[k]])))}`).join('')}</details>
   <small>ช่องที่ว่างคงค่าครั้งก่อน · รวมผลจากโฆษณาที่อาจมีอยู่ในโพสต์</small></section>`;
  document.querySelector('#editor .editor-main').insertAdjacentHTML('beforeend',html);
 }
 function posts(list){
  return [...new Map(list.filter(t=>t.channel==='Facebook'&&latest(t)&&!t.deleted_at).map(t=>[key(t.facebook),t])).values()];
 }
 function totals(list){
  const out={};
  for(const t of list)for(const k of keys.slice(0,6)){
   const n=latest(t).metrics[k];
   if(Number.isFinite(n))out[k]=(out[k]||0)+n;
  }
  return out;
 }
 function panel(data){
  const period=view==='ads'&&typeof adSelectedPeriod==='function'?adSelectedPeriod(calendarToday()):null;
  const list=posts(period?adPublishedIn(data,period):data);
  if(!list.length)return;
  const dates=list.map(t=>latest(t).asOf).sort();
  const range=dates[0]===dates.at(-1)?dates[0]:dates[0]+' ถึง '+dates.at(-1);
  const box=document.createElement('section');
  box.className='fb-box';
  box.innerHTML=`<h3>Facebook · ยอดสะสมจาก ${list.length} โพสต์${period?` · เผยแพร่ ${formatDate(period.from,true)} – ${formatDate(period.to,true)}`:""}</h3>
   <p>วันที่เก็บยอด ${esc(range)} · อาจรวม Ads · ผู้ชมอาจซ้ำระหว่างโพสต์</p>${grid(totals(list))}
   <details><summary>ดูผลรายโพสต์และประวัติ</summary><div class="fb-items">${list.sort((a,b)=>b.facebook.published.localeCompare(a.facebook.published)).map(t=>
    `<button type="button" data-fb-task="${esc(t.id)}">${esc(t.facebook.published)} · ${esc(t.title)} <b>${fmt(latest(t).metrics.views)} ดู ↗</b></button>`).join('')}</div></details>`;
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>openEditor(b.dataset.fbTask));
  const container=document.querySelector('#view');
  container.append(box);
 }
 function parseExcel(bytes){
  const book=XLSX.read(bytes,{type:'array',sheets:0,sheetRows:10002,cellFormula:false});
  const sheet=book.Sheets[book.SheetNames[0]];
  if(!sheet||!sheet['!ref'])throw Error('ไม่มีข้อมูลในชีตแรก');
  const range=XLSX.utils.decode_range(sheet['!fullref']||sheet['!ref']);
  if(range.e.r>10000||range.e.c>200)throw Error('แบ่งไฟล์ให้เหลือไม่เกิน 10,000 โพสต์และ 201 คอลัมน์');
  const data=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:'',blankrows:false});
  const header=data[0]||[],ids=['ID โพสต์','ID เพจ'].map(k=>header.indexOf(k)),time=header.indexOf('เวลาที่เผยแพร่');
  for(const row of data.slice(1)){
   if(ids.some(i=>typeof row[i]==='number'&&(!Number.isSafeInteger(row[i])||row[i]>=1e15)))throw Error('ID ใน Excel อาจถูกปัดเศษ ใช้ CSV ต้นฉบับหรือเก็บ ID เป็นข้อความ');
   if(typeof row[time]==='number'){
    const d=XLSX.SSF.parse_date_code(row[time],{date1904:!!book.Workbook?.WBProps?.date1904});
    if(d)row[time]=[d.y,String(d.m).padStart(2,'0'),String(d.d).padStart(2,'0')].join('-');
   }
  }
  return parse(data.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n'));
 }
 function setup(){
  const anchor=document.getElementById('import-plan');
  if(!anchor)return;
  const button=document.createElement('button');
  button.id='import-facebook';button.className='secondary';button.textContent='↑ นำเข้าผล Facebook';
  anchor.after(button);
  const d=document.createElement('dialog');
  d.id='fb-import';d.setAttribute('aria-labelledby','fb-heading');
  d.innerHTML=`<div class="dialog-head"><div><div class="eyebrow">FACEBOOK • CSV / EXCEL</div><h2 id="fb-heading">นำเข้าผล Facebook</h2></div><button class="icon-button" aria-label="ปิด" data-close>×</button></div>
   <div class="fb-tools">
    <label>ไฟล์เนื้อหา Facebook ภาษาไทย · CSV หรือ XLSX ชีตแรก · ไม่เกิน 5 MB<input type="file" accept=".csv,.xlsx,text/csv"></label>
    <label>วันที่เก็บยอดในไฟล์<input type="date" required></label>
    <label>วิธีนำเข้า<select data-import-mode>
     <option value="mixed">อัปเดตและสร้างใหม่ในไฟล์เดียว</option>
     <option value="update">อัปเดตยอดงานเดิมเท่านั้น</option>
     <option value="new">สร้างใหม่เฉพาะโพสต์ที่ยังไม่มีคู่</option>
    </select></label>
   </div>
   <div class="fb-scopes"></div><div class="fb-hint">เลือกอัปเดตงานเดิมหรือสร้างโพสต์นอกแผนได้ในไฟล์เดียว · สร้างเฉพาะในระบบ ไม่มีการโพสต์ซ้ำบน Facebook</div>
   <div data-summary aria-live="polite"></div>
   <div class="fb-nav" hidden><select aria-label="กรองผลการจับคู่" data-filter><option value="all">ทุกรายการ</option><option value="ready">เลือกแล้ว</option><option value="previous">เคยนำเข้าแล้ว</option><option value="updates">อัปเดตงานเดิม</option><option value="unmatched">ยังไม่มีคู่</option><option value="create">สร้างโพสต์ใหม่</option><option value="inferred">จับคู่จากข้อความ</option><option value="review">รอตรวจ / ยังไม่เลือก</option><option value="shared">โพสต์แชร์</option><option value="skip">ข้าม</option></select><button class="secondary" type="button" data-bulk hidden></button><button class="secondary" data-prev>‹ ก่อนหน้า</button><span></span><button class="secondary" data-next>ถัดไป ›</button></div>
   <div class="fb-list"></div>
   <div class="dialog-foot"><span role="status" data-note></span><button class="primary" data-save disabled>ยืนยันอัปเดต</button></div>`;
  document.body.append(d);
  const q=s=>d.querySelector(s),file=q('[type=file]'),day=q('[type=date]'),scope=q('.fb-scopes'),mode=q('[data-import-mode]'),note=q('[data-note]'),save=q('[data-save]'),list=q('.fb-list'),filter=q('[data-filter]'),nav=q('.fb-nav');
  let rows=[],plans=[],pages=new Map(),page=0,busy=false,token=0;
  const size=10;
  function lock(active){
   busy=active;
   d.querySelectorAll('input,button,select').forEach(el=>el.disabled=active);
   save.disabled=true;
  }
  // The import mode restricts writes as well as the preview. The list filter only changes visibility.
  function inMode(p){
   if(mode.value==='new')return p.creating||(!p.id&&!p.exact&&!p.blocked&&!p.done);
   if(mode.value==='update')return !p.creating;
   return true;
  }
  function chosen(){return plans.filter(p=>inMode(p)&&p.checked);}
  function group(p){
   if(p.done||p.blocked||!p.creating&&p.id&&evaluate(p,day.value).stop)return 'skip';
   return p.checked?'ready':'review';
  }
  function eligible(p){
   return mode.value!=='update'&&canCreate(p)&&!p.creating&&!p.id&&!p.r.shared&&!p.suggestions.length&&!p.excluded
    &&!p.possiblePlan&&p.r.date<=day.value;
  }
  function startCreate(p){
   p.creating=true;p.checked=true;p.excluded=false;
   p.newTitle??=defaultTitle(p.r);
  }
  function summary(){
   const selected=chosen(),creating=selected.filter(p=>p.creating);
   const updates=selected.filter(p=>!p.creating);
   const conflict=new Set(updates.map(p=>p.id)).size!==updates.length;
   const error=creating.map(p=>creationError(p,pages.get(p.r.pageId),day.value)).find(Boolean);
   const count=k=>plans.filter(p=>inMode(p)&&group(p)===k).length;
   q('[data-summary]').textContent=plans.length?`${plans.filter(inMode).length} / ${plans.length} โพสต์  ·  อัปเดต ${updates.length}  ·  สร้างใหม่ ${creating.length}  ·  รอตรวจ ${count('review')}  ·  ข้าม/เสร็จ ${count('skip')}`:'';
   const bulk=q('[data-bulk]'),n=plans.filter(eligible).length;
   bulk.hidden=!n||filter.value!=='all';bulk.textContent='＋ เลือกเก็บผลนอกแผน '+n+' โพสต์';
   save.disabled=busy||!selected.length||conflict||!!error||!day.value||!day.validity.valid||updates.some(p=>evaluate(p,day.value).stop);
   save.textContent='ยืนยันบันทึก '+selected.length+' โพสต์'+(selected.length?' · '+day.value:'');
   if(conflict)note.textContent='เลือกงานเดิมซ้ำ กรุณาเลือกเพียงหนึ่งโพสต์ต่องาน';
   else if(error)note.textContent=error;
   else if(!day.validity.valid&&plans.length)note.textContent='ตรวจวันที่เก็บยอด ต้องไม่เกินวันนี้';
  }
  function unitOptions(group,selected,placeholder){
   return `<option value="">${esc(placeholder)}</option>`+group.units.map(u=>`<option value="${esc(u)}" ${selected===u?'selected':''}>${esc(u)}</option>`).join('');
  }
  function creationPanel(p){
   const group=pages.get(p.r.pageId);
   return `<div class="fb-create-fields">
    <strong>เก็บผลนอกแผน · ไม่เพิ่มในปฏิทิน</strong>
    <small>${esc(BUS[group.bu].short)} · ${esc(p.r.date)} · บันทึกแคปชัน ลิงก์ และยอดสะสม</small>
    ${p.id||p.suggestions.length||p.possiblePlan?'<p>มีงานใกล้เคียง กรุณาตรวจว่าคนละโพสต์ก่อนสร้าง</p>':''}
    <label>ชื่องาน<input data-new-title type="text" maxlength="140" value="${esc(p.newTitle)}"></label>
    <label>หน่วยงาน<select data-new-unit>${unitOptions(group,p.unitOverride,group.defaultUnit?'ตามเพจ · '+group.defaultUnit:'เลือกหน่วยงาน')}</select></label>
    <button class="secondary" type="button" data-back>ยกเลิกการสร้างงานนี้</button>
   </div>`;
  }
  function options(p,query=''){
   const search=norm(query);
   const matches=visibleChoices(p).filter(t=>!search||norm([t.title,t.caption,t.postCode,t.date,t.publishedDate,t.postUrl,t.unit].join(' ')).includes(search));
   const selected=p.choices.find(t=>t.id===p.id);
   const visible=[...new Set([...(selected?[selected]:[]),...matches.slice(0,80)])];
   return '<option value="">เลือกงานที่ตรงกัน ('+matches.length+')</option>'+visible.map(t=>
    `<option value="${esc(t.id)}" ${t.id===p.id?'selected':''}>${esc([dateLabel(t,p.exact?p.r.date:''),t.unit,t.title,t.postCode].filter(Boolean).join(' · '))}</option>`).join('');
  }
  function candidate(t,why,action='',csvDate=''){
   const file=t.files?.find(f=>f.type?.startsWith('image/')&&(f.thumbUrl||f.url));
   const img=file?.thumbUrl||file?.url;
   const preview=img&&/^(https:\/\/|blob:|data:image\/(?:jpeg|png|webp|gif);)/i.test(img)
    ?`<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'';
   return `<div class="fb-candidate">${preview}<div>
    <strong>${esc(t.title)}</strong>
    <small>${esc([BUS[t.bu]?.short,t.unit,dateLabel(t,csvDate),t.postCode].filter(Boolean).join(' · '))}</small>
    ${why?`<small class="fb-why">${esc(why)}</small>`:''}
    ${t.caption?`<details><summary>${esc(t.caption.slice(0,82))}</summary>${esc(t.caption)}</details>`:''}
    ${canonical(t.postUrl)?`<a target="_blank" rel="noopener noreferrer" href="${esc(t.postUrl)}">ลิงก์เดิม ↗</a>`:''}
    ${action}</div></div>`;
  }
  function card(p){
   const r=p.r,t=p.creating?null:p.choices.find(x=>x.id===p.id);
   const {stop,caution}=p.creating?{}:mode.value==='new'?{stop:'กดสร้างโพสต์นอกแผนเพื่อเลือกงานนี้'}:evaluate(p,day.value);
   const box=document.createElement('article');
   box.className='fb-row';
   const choices=visibleChoices(p);
   const selectable=mode.value!=='new'&&!p.done&&!p.blocked&&choices.length>0;
   const canExpand=mode.value!=='new'&&!p.done&&!p.blocked&&!p.exact&&(p.expanded||choices.length<p.choices.length);
   const status=p.done?'บันทึกแล้ว':p.blocked||(!choices.length?(p.choices.length?'ไม่มีงานวันเดียวกัน':'ไม่พบงานใน BU และช่วงนี้'):p.reason||'ตรวจสอบ');
   const suggestions=selectable&&!t?p.suggestions.filter(s=>choices.includes(s.t)):[];
   const old=latest(t);
   const matchLabel=p.inferred?'แนะนำจากข้อความและวันที่ · ตรวจสอบก่อนยืนยัน':old?'เคยนำเข้าแล้ว · '+(t.facebookImport?.unplanned?'นอกแผน':'ตามแผน'):p.exact&&t?'ตรงกับงานในระบบ · ยังไม่เคยนำเข้ายอด':'';
   box.innerHTML=`<div class="fb-pair"><div>
    <div class="fb-identity"><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">เปิดโพสต์ต้นฉบับ ↗</a><span>ID โพสต์ ${esc(r.postId)}</span></div>
    <div class="fb-identity">${esc(r.page)} · ID เพจ ${esc(r.pageId)}</div>
    เผยแพร่ ${esc(r.time)} ${r.shared?'· แชร์':''}
    <p class="fb-source">${esc(r.title.slice(0,220)||r.postId)}</p>
    <details><summary>ดูข้อความเต็ม</summary>${esc(r.title)}</details></div>
    <div>${matchLabel&&!p.done?`<div class="fb-match-info ${p.inferred||caution?'review':''}">${esc(matchLabel)}</div>`:''}
     ${p.creating&&!p.done?creationPanel(p):`<b>${esc(p.done&&p.creating?'สร้างงานแล้ว · '+p.newTitle:status)}</b>
    ${t?candidate(t,'','',p.exact?r.date:''):suggestions.map(({t,why})=>candidate(t,why,`<button type="button" class="secondary" data-pick="${esc(t.id)}">จับคู่กับงานนี้</button>`,p.exact?r.date:'')).join('')}
    ${selectable?`<details class="fb-search" ${!t&&!suggestions.length?'open':''}><summary>${t?'เปลี่ยนคู่ / ยกเลิก':'ค้นหางานเอง'} · ${choices.length} งาน${p.exact?'':p.expanded?' ในช่วงไฟล์':' วันเดียวกัน'}</summary>${choices.length>1?'<input type="search" placeholder="ชื่อ รหัส วันที่ หรือลิงก์" aria-label="ค้นหางาน">':''}<select aria-label="จับคู่กับงาน">${options(p)}</select></details>`:''}
    ${canExpand?`<button type="button" class="secondary fb-widen" data-widen>${p.expanded?'ดูเฉพาะวันเดียวกัน':'ดูทั้งช่วงในไฟล์ · '+p.choices.length+' งาน'}</button>`:''}
    ${mode.value!=='update'&&canCreate(p)?'<button type="button" class="secondary fb-new" data-create>＋ เก็บผลนอกแผน</button>':''}`}
    </div></div>
    ${old?`<div class="fb-prior">ยอดเดิม (${esc(old.asOf)}) → ยอดในไฟล์ (${esc(day.value||'เลือกวันที่เก็บยอด')})</div>`:''}
    ${grid(r.metrics,old?.metrics)}
    <label class="fb-check"><input type="checkbox" ${p.checked?'checked':''} ${stop||p.done?'disabled':''}>${esc(p.done?'บันทึกแล้ว':p.creating?'สร้างโพสต์นี้พร้อมยอด Facebook':stop||(caution?caution+' · ตรวจแล้ว ยืนยันคู่นี้':p.inferred?'ระบบจับคู่ให้แล้ว · ตรวจสอบก่อนยืนยัน':'อัปเดตโพสต์นี้'))}</label>`;
   const sel=box.querySelector('.fb-search select'),input=box.querySelector('[type=search]');
   const change=()=>{note.textContent='';box.replaceWith(card(p));summary();};
   const create=box.querySelector('[data-create]'),back=box.querySelector('[data-back]');
   if(create)create.onclick=()=>{startCreate(p);change();};
   if(back){
    back.onclick=()=>{p.creating=false;p.checked=false;p.excluded=true;change();};
    box.querySelector('[data-new-title]').oninput=e=>{p.newTitle=e.target.value;note.textContent='';summary();};
    box.querySelector('[data-new-unit]').onchange=e=>{p.unitOverride=e.target.value;note.textContent='';summary();};
   }
   function pick(id){
    p.id=id;p.checked=false;p.auto=false;p.inferred=false;
    p.reason=id?'เลือกคู่เอง':'เลือกงานที่ตรงกัน';
    note.textContent='';box.replaceWith(card(p));summary();
   }
   const widen=box.querySelector('[data-widen]');
   if(widen)widen.onclick=()=>{
    p.expanded=!p.expanded;
    if(!p.expanded&&t&&taskDate(t)!==r.date)pick('');
    else box.replaceWith(card(p));
   };
   if(input)input.oninput=()=>sel.innerHTML=options(p,input.value);
   if(sel)sel.onchange=()=>pick(sel.value);
   box.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>pick(b.dataset.pick));
   box.querySelector('[type=checkbox]').onchange=e=>{p.checked=e.target.checked;p.excluded=!p.checked;note.textContent='';summary();};
   return box;
  }
  function draw(){
   const visible=plans.filter(p=>{
    if(!inMode(p))return false;
    switch(filter.value){
     case 'all':return true;
     case 'shared':return p.r.shared;
     case 'inferred':return p.inferred&&!p.creating;
     case 'previous':return !p.creating&&!!latest(p.choices.find(t=>t.id===p.id));
     case 'updates':return !!p.id&&!p.creating&&!p.done&&!p.blocked;
     case 'unmatched':return !p.id&&!p.creating&&canCreate(p);
     case 'create':return p.creating;
     default:return group(p)===filter.value;
    }
   });
   const pages=Math.max(1,Math.ceil(visible.length/size));
   page=Math.min(pages-1,Math.max(0,page));
   nav.hidden=!plans.length;
   q('[data-prev]').disabled=!page;
   q('[data-next]').disabled=page+1>=pages;
   nav.querySelector('span').textContent=(page+1)+' / '+pages;
   list.replaceChildren(...visible.slice(page*size,(page+1)*size).map(card));
   list.scrollTop=0;
   if(plans.length&&!visible.length)list.textContent=mode.value==='new'&&plans.some(p=>p.blocked)?'ไม่มีรายการสร้างใหม่ที่พร้อมใช้ กรุณาตรวจ BU และรายการที่ติดปัญหาในโหมดรวม':'ไม่มีรายการในกลุ่มนี้';
   summary();
  }
  function buildScopes(){
   pages=pageScopes(rows,tasks,BUS);
   scope.replaceChildren();
   const allowed=typeof KC!=='undefined'&&!KC.demo?new Set(KC.units().map(u=>u.bu_id)):new Set(BUS.map((_,i)=>i));
   const displayDate=date=>new Date(date+'T12:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'});
   for(const group of pages.values()){
    if(group.bu===null&&pages.size===1&&bu!=='all')group.bu=Number(bu);
    if(!allowed.has(group.bu))group.bu=null;
    const line=document.createElement('div');
    line.className='fb-page';
    line.innerHTML=`<div><strong>${esc(group.name)}</strong><br>วันโพสต์ในไฟล์ · ${displayDate(group.from)}${group.to===group.from?'':' – '+displayDate(group.to)}</div>
     <label>จับคู่ใน BU เจ้าของงาน<select data-scope><option value="">เลือก BU ของเพจนี้</option>${BUS.map((b,i)=>allowed.has(i)?`<option value="${i}">${esc(b.name)}</option>`:'').join('')}</select></label>
     <label>หน่วยงานสำหรับผลนอกแผน<select data-default-unit></select></label>
     <label class="fb-planned"><input type="checkbox" data-planned> รวมงานที่ยังไม่มีวันโพสต์จริง<br><small>ใช้วันตามแผนในช่วงนี้</small></label>`;
    const select=line.querySelector('select'),planned=line.querySelector('input');
    const defaultUnit=line.querySelector('[data-default-unit]');
    function syncUnits(){
     const b=BUS[group.bu];
     group.units=!b?[]:typeof KC!=='undefined'&&!KC.demo?KC.units().filter(u=>u.bu_id===group.bu).map(u=>u.name):(b.units.length?b.units:['ระดับ BU']);
     group.defaultUnit=group.units.length===1?group.units[0]:'';
     defaultUnit.innerHTML=unitOptions(group,group.defaultUnit,'เลือกเมื่อเก็บผลนอกแผน');
    }
    defaultUnit.onchange=()=>{group.defaultUnit=defaultUnit.value;note.textContent='';draw();};
    select.value=group.bu??'';syncUnits();
    select.onchange=planned.onchange=e=>{
     group.bu=select.value===''?null:Number(select.value);
     if(e.target===select)syncUnits();
     group.planned=planned.checked;
     note.textContent='ตรวจคู่โพสต์อีกครั้งหลังเปลี่ยนตัวกรอง';
     preview(e.target===select?group.id:null);
    };
    scope.append(line);
   }
  }
  function preview(changedPage){
   const previous=new Map(plans.map(p=>[key(p.r),p]));
   plans=match(rows,tasks,tasks,BUS,pages);
   for(const p of plans){
    const old=previous.get(key(p.r));
    const owner=pages.get(p.r.pageId)?.bu;
    p.possiblePlan=tasks.some(t=>t.bu===owner&&t.channel==='Facebook'&&!t.deleted_at&&t.status!==5&&!t.facebook&&!actual(t)&&t.date===p.r.date);
    if(old?.creating&&old.r.pageId!==changedPage&&canCreate(p)){
     Object.assign(p,{creating:true,checked:old.checked,newTitle:old.newTitle,unitOverride:old.unitOverride,excluded:old.excluded});
     continue;
    }
    if(old&&old.r.pageId!==changedPage&&old.expanded)p.expanded=true;
    if(old&&old.r.pageId!==changedPage&&old.id&&p.choices.some(t=>t.id===old.id)&&!p.blocked){
     Object.assign(p,{id:old.id,auto:old.auto,inferred:old.inferred,checked:old.checked,expanded:old.expanded,reason:old.reason,excluded:old.excluded});
     continue;
    }
    const {stop,caution}=evaluate(p,day.value);
    p.checked=!!(p.auto&&!stop&&!caution);
   }
   page=0;filter.value='all';draw();
  }
  button.onclick=()=>{
   if(saving||readingFiles||busy)return;
   mode.value='mixed';file.value='';rows=[];plans=[];day.max=day.value=calendarToday();
   scope.replaceChildren();
   note.textContent='เลือก CSV หรือ XLSX เพื่อดูผลจับคู่ก่อนบันทึก';
   draw();d.showModal();
  };
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  q('[data-close]').onclick=()=>{if(!busy)d.close();};
  d.onclose=()=>{token++;rows=[];plans=[];file.value='';list.replaceChildren();scope.replaceChildren();pages.clear();};
  q('[data-prev]').onclick=()=>{page--;draw();};
  q('[data-next]').onclick=()=>{page++;draw();};
  mode.onchange=()=>{
   page=0;filter.value='all';
   note.textContent=mode.value==='new'?'รอบนี้บันทึกเฉพาะงานใหม่ที่เลือก':mode.value==='update'?'รอบนี้อัปเดตเฉพาะงานเดิม':'ตรวจยอดอัปเดตและจำนวนงานใหม่ก่อนยืนยัน';
   draw();
  };
  filter.onchange=()=>{page=0;draw();};
  q('[data-bulk]').onclick=()=>{
   if(busy)return;
   const group=plans.filter(eligible);
   for(const p of group)startCreate(p);
   page=0;filter.value='create';
   note.textContent='ตรวจรายการสร้างใหม่และหน่วยงานก่อนยืนยัน · เว้นโพสต์แชร์และงานใกล้เคียงไว้ให้ตรวจเอง';
   draw();
  };
  day.onchange=()=>{
   note.textContent='';
   for(const p of plans){
    const {stop,caution}=evaluate(p,day.value);
    if(!p.done&&p.creating)continue;
    p.checked=!!(!p.done&&!p.excluded&&p.auto&&!stop&&!caution);
   }
   draw();
  };
  file.onchange=async()=>{
   const f=file.files[0],run=++token;
   rows=[];plans=[];pages.clear();scope.replaceChildren();draw();note.textContent='';
   if(!f)return;
   lock(true);
   try{
    if(!/\.(csv|xlsx)$/i.test(f.name)||f.size>5*1024*1024)throw Error('เลือกไฟล์ .csv หรือ .xlsx ไม่เกิน 5 MB');
    note.textContent='กำลังตรวจไฟล์…';
    const bytes=await f.arrayBuffer();
    const parsed=/\.xlsx$/i.test(f.name)?parseExcel(bytes):parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(run!==token||!d.open)return;
    rows=parsed;buildScopes();
    note.textContent=[...pages.values()].some(g=>g.bu===null)?'กรุณาเลือก BU ให้เพจที่ยังจับคู่ไม่ได้':'ตรวจวันที่เก็บยอดและงานที่เลือกไว้ก่อนยืนยัน';
   }catch(e){note.textContent=e instanceof TypeError?'ใช้ CSV ต้นฉบับที่เข้ารหัส UTF-8':e.message;}
   finally{lock(false);preview();}
  };
  save.onclick=async()=>{
   if(busy||saving||save.disabled)return;
   const selected=chosen();
   const updates=selected.filter(p=>!p.creating);
   if(!selected.length||new Set(updates.map(p=>p.id)).size!==updates.length)return;
   const run=token,date=day.value;
   saving=true;lock(true);
   let success=0,created=0,problem='';
   try{
    for(const p of selected){
     if(!d.open||run!==token)break;
     if(p.creating){
      note.textContent='กำลังสร้างโพสต์ '+(success+1)+' / '+selected.length;
      const fresh=await createTask(p,pages.get(p.r.pageId),date,tasks);
      if(!d.open||run!==token)break;
      if(typeof KC!=='undefined'&&!KC.demo)await KC.insertFacebook(fresh);
      else{
       const next=[fresh,...tasks];
       await persist(next);tasks=next;
      }
      p.checked=false;p.done=true;p.id=fresh.id;success++;created++;
      continue;
     }
     const {t,stop}=evaluate(p,date);
     if(stop||!t||tasks.find(x=>x.id===p.id)!==t)throw Error('งานเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด');
     note.textContent=`กำลังบันทึก ${success+1} / ${selected.length}`;
     const facebook=update(t,p.r,date);
     if(typeof KC!=='undefined'&&!KC.demo){
      await KC.saveFacebook(t,facebook);
     }else{
      const next=tasks.map(x=>x===t?{...t,facebook}:x);
      await persist(next);tasks=next;
     }
     p.checked=false;p.done=true;success++;
     // A manual link now belongs to this post. Remove it from the remaining choices.
     for(const other of plans)if(!other.done){
      other.choices=other.choices.filter(x=>x.id!==t.id);
      if(other.id===t.id){other.id='';other.auto=false;other.inferred=false;other.reason='งานนี้จับคู่ไปแล้ว';}
     }
    }
   }catch(e){problem=e.message;}
   finally{
    saving=false;lock(false);
    if(d.open&&run===token){
     if(success)render();
     if(success&&!problem){filter.value='all';page=0;}
     draw();
     note.textContent=`อัปเดต ${success-created} · สร้างใหม่ ${created} · สำเร็จ ${success} จาก ${selected.length} โพสต์${problem?' · หยุดที่ '+selected[success]?.r.postId+' · '+problem+' · โหลดข้อมูลล่าสุดก่อนนำเข้าอีกครั้ง':' · ดูผลที่ Performance'}`;
    }
   }
  };
 }
 return {parse,parseExcel,canonical,createTask,creationError,defaultTitle,samePost,canCreate,pageScopes,visibleChoices,match,evaluate,update,latest,posts,totals,setup,editor,panel};
})();
