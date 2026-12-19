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
  if(old&&entries.every(([k,n])=>old.metrics[k]===n))return {stop:'ยอดเท่าเดิม'};
  // Average duration can legitimately fall as views rise.
  const decrease=old&&entries.some(([k,n])=>k!=='average'&&Number.isFinite(n)&&n<old.metrics[k]);
  if(decrease)return {stop:'พักรายการ · ยอดสะสมลดลงจาก '+old.asOf,caution:'ยอดลดลง'};
  const caution=old?.asOf===day?'ผลเปลี่ยนในวันเดียวกัน':r.shared&&!p.auto?'โพสต์แชร์ / ข้ามเพจ':!p.auto?'โปรดตรวจคู่โพสต์':'';
  return {t,caution};
 }
 function update(t,r,day){
  const history=t.facebook?.history||[];
  const metrics={...latest(t)?.metrics,...r.metrics};
  const snapshot={asOf:day,...(r.fileName?{fileName:r.fileName}:{}),recordedAt:new Date().toISOString(),metrics,reported:Object.keys(r.metrics)};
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
  // Never use a plan URL as an import target. Preserve previously saved identities.
  return t.facebook?key(t.facebook)===key(r):!!t.facebookImport?.unplanned&&t.postCode===postCode(r);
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
 // Import by stable Facebook identity only. No caption or plan-date matching.
 function batchRows(input,all,groups,day){
  const seen=new Map(),urls=new Map(),result=[];
  const matched=new Set();
  for(const r of input){
   const prior=seen.get(key(r)),path=canonical(r.url);
   if(prior){
    if(JSON.stringify(prior.metrics)!==JSON.stringify(r.metrics)||prior.date!==r.date)
     throw Error('ไฟล์มียอดหรือข้อมูลต่างกันสำหรับโพสต์ '+r.postId+' · เลือกเฉพาะไฟล์ล่าสุดของเพจนี้');
    continue;
   }
   if(urls.has(path))throw Error('ลิงก์ซ้ำระหว่างรหัสโพสต์ '+urls.get(path)+' และ '+r.postId);
   seen.set(key(r),r);urls.set(path,r.postId);
   const scope=groups.get(r.pageId),hits=all.filter(t=>samePost(t,r)),t=hits[0];
   const p={r,choices:hits,auto:true,id:t?.id,creating:!t,newTitle:defaultTitle(r)};
   if(!Number.isInteger(scope.bu))p.error=scope.fixed?'ไม่มีสิทธิ์ใน BU ของเพจนี้':'เลือก BU ที่มีสิทธิ์';
   else if(!day||day<r.date)p.error='ตรวจวันที่เก็บยอด';
   else if(!t)p.error=creationError(p,scope,day);
   else if(hits.length!==1||t.channel!=='Facebook'||t.bu!==scope.bu||t.deleted_at||t.status===5||
     (t.facebook&&key(t.facebook)!==key(r)))p.error='รหัสหรือลิงก์ขัดกับข้อมูลเดิม';
   else if(matched.has(t.id))p.error='พบงานเดียวกันสำหรับหลายรหัสโพสต์';
   else {matched.add(t.id);p.skip=evaluate(p,day).stop;}
   result.push(p);
  }
  return result;
 }
 function setup(){
  const anchor=document.getElementById('import-plan');
  if(!anchor)return;
  const button=document.createElement('button');
  button.id='import-facebook';button.className='secondary';button.textContent='↑ นำเข้าผล Facebook';
  anchor.after(button);
  const d=document.createElement('dialog');
  d.id='fb-import';d.setAttribute('aria-labelledby','fb-heading');
  d.innerHTML=`<div class="dialog-head"><div><div class="eyebrow">FACEBOOK PERFORMANCE</div><h2 id="fb-heading">นำเข้าผลหลายเพจ</h2></div><button class="icon-button" aria-label="ปิด" data-close>×</button></div>
   <div class="fb-tools">
    <label>เลือกได้หลายไฟล์ · CSV / XLSX ภาษาไทย ไม่เกิน 5 MB ต่อไฟล์<input type="file" multiple accept=".csv,.xlsx,text/csv"></label>
    <label>วันที่เก็บยอดร่วมกันทุกไฟล์<input type="date" required></label>
   </div>
   <div class="fb-hint">เลือกวันที่เก็บยอดจริงของไฟล์ · แยกจากแผนและแอด · ข้ามยอดซ้ำและพักยอดสะสมที่ลดลง</div>
   <div class="fb-list" style="flex:1;min-height:0"></div>
   <div data-summary aria-live="polite"></div>
   <div class="dialog-foot"><span role="status" data-note></span><button class="primary" data-save disabled>ยืนยันนำเข้า</button></div>`;
  document.body.append(d);
  const q=s=>d.querySelector(s),file=q('[type=file]'),day=q('[type=date]'),note=q('[data-note]'),save=q('[data-save]'),list=q('.fb-list'),summary=q('[data-summary]');
  let skipped=0,rows=[],selected=[],pages=new Map(),busy=false,token=0;
  function lock(active){
   busy=active;
   d.querySelectorAll('input,button,select').forEach(el=>el.disabled=active||el.hasAttribute('data-fixed'));
   save.disabled=true;
  }
  function reset(){
   rows=[];selected=[];pages.clear();list.replaceChildren();summary.textContent=note.textContent='';
   save.disabled=true;save.textContent='ยืนยันนำเข้า';
  }
  button.onclick=()=>{
   if(saving||readingFiles||busy)return;
   reset();file.value='';day.max=day.value=calendarToday();d.showModal();
  };
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  q('[data-close]').onclick=()=>{if(!busy)d.close();};
  d.onclose=()=>{token++;reset();file.value='';};
  function preview(){
   save.disabled=true;selected=[];note.textContent=summary.textContent='';
   if(!rows.length)return;
   try{
    const plans=batchRows(rows,tasks,pages,day.value);
    const error=plans.find(p=>p.error);
    skipped=plans.filter(p=>p.skip).length;
    selected=plans.filter(p=>!p.error&&!p.skip);
    for(const g of pages.values()){
     const items=plans.filter(p=>p.r.pageId===g.id);
     const ready=items.filter(p=>!p.skip&&!p.error),fresh=ready.filter(p=>p.creating).length;
     g.count.textContent=items.length+' โพสต์ · ใหม่ '+fresh+' · อัปเดต '+(ready.length-fresh)+' · ข้าม '+items.filter(p=>p.skip).length;
     g.unitsLabel.style.display=!items.some(p=>p.creating)||g.units.length<=1?'none':'';
     const problems=items.filter(p=>p.error||p.skip);
     g.detail.innerHTML=problems.length?'<summary>ตรวจสอบ '+problems.length+' รายการ</summary>'+problems.map(p=>'<div>'+esc(p.r.postId+' · '+(p.error||p.skip))+'</div>').join(''):'';
     g.detail.hidden=!problems.length;
    }
    summary.textContent=(skipped?'ข้าม '+skipped+' รายการ · ดูเหตุผลใต้ชื่อเพจ · ':'')+file.files.length+' ไฟล์ · '+pages.size+' เพจ · '+plans.length+' โพสต์'+(rows.length>plans.length?' · ตัดซ้ำ '+(rows.length-plans.length):'');
    save.textContent='ยืนยันนำเข้า'+(selected.length?' '+selected.length+' โพสต์':'');
    note.textContent=error?error.r.page+' · '+error.error:!day.value||day.value>day.max?'ตรวจวันที่เก็บยอด':!selected.length?'ไม่มีรายการใหม่หรือยอดที่ต้องอัปเดต':'';
    save.disabled=busy||!!note.textContent;
   }catch(e){note.textContent=e.message;}
  }
  function buildScopes(){
   pages=pageScopes(rows,tasks,BUS);
   const byId={'100092865016634':'ปิโตรเลียม','100064071310131':'คอร์ปอเรชั่น','100063475333651':'บ้านโฮม','100063807830799':'โฮมมาร์ท'};
   const cloud=typeof KC!=='undefined'&&!KC.demo;
   const units=i=>!Number.isInteger(i)?[]:cloud?KC.units().filter(u=>u.bu_id===i).map(u=>u.name):BUS[i]?(BUS[i].units.length?BUS[i].units:['ระดับ BU']):[];
   for(const g of pages.values()){
    const known=tasks.filter(t=>!t.deleted_at&&t.facebook?.pageId===g.id);
    const owners=new Set(known.map(t=>t.bu));
    const mapped=BUS.findIndex(b=>b.short===byId[g.id]);
    if(mapped>=0)g.bu=mapped;
    else if(owners.size===1)g.bu=known[0].bu;
    if(!units(g.bu).length)g.bu=null;
    const line=document.createElement('div');
    line.className='fb-page';line.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,205px),1fr))';
    const names=[...new Set(rows.filter(r=>r.pageId===g.id).map(r=>r.fileName))];
    line.innerHTML=`<div><strong>${esc(g.name)}</strong><div data-count></div><small style="overflow-wrap:anywhere">${esc(names.join(' · '))}</small><details></details></div>
     <label>BU เจ้าของเพจ<select data-scope><option value="">เลือก BU</option>${BUS.map((b,i)=>units(i).length?`<option value="${i}">${esc(b.name)}</option>`:'').join('')}</select></label>
     <label data-units>เก็บโพสต์ใหม่ที่<select data-default-unit></select></label>`;
    const select=line.querySelector('[data-scope]'),unit=line.querySelector('[data-default-unit]');
    g.count=line.querySelector('[data-count]');g.unitsLabel=line.querySelector('[data-units]');g.detail=line.querySelector('details');
    select.value=g.bu??'';
    g.fixed=mapped>=0||owners.size===1;
    if(g.fixed)select.setAttribute('data-fixed','');
    function sync(){
     g.units=units(g.bu);
     const prior=known.filter(t=>t.bu===g.bu&&t.facebookImport?.unplanned&&g.units.includes(t.unit))
      .sort((a,b)=>String(latest(b)?.recordedAt).localeCompare(String(latest(a)?.recordedAt)));
     const saved=prior.find(t=>t.facebookImport.pageDefault);
     g.defaultUnit=g.units.length===1?g.units[0]:saved?.unit||g.units.find(u=>u==='ระดับ BU'||u==='ส่วนกลาง')||(new Set(prior.map(t=>t.unit)).size===1?prior[0].unit:'');
     unit.innerHTML='<option value="">เลือกหน่วยงานของเพจ</option>'+g.units.map(u=>`<option value="${esc(u)}">${esc(u)}</option>`).join('');
     unit.value=g.defaultUnit;
    }
    sync();
    select.onchange=()=>{g.bu=select.value===''?null:Number(select.value);sync();preview();};
    unit.onchange=()=>{g.defaultUnit=unit.value;preview();};
    list.append(line);
   }
  }
  day.onchange=preview;
  file.onchange=async()=>{
   if(busy)return;
   reset();const run=++token;
   if(!file.files.length)return;
   lock(true);
   let name='';
   try{
    const input=[];
    for(const f of file.files){
     name=f.name;
     if(!/\.(csv|xlsx)$/i.test(name)||f.size>5*1024*1024)throw Error('เลือกไฟล์ CSV หรือ XLSX ไม่เกิน 5 MB');
     note.textContent='กำลังตรวจ '+name;
     const bytes=await f.arrayBuffer();
     const parsed=/\.xlsx$/i.test(name)?parseExcel(bytes):parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
     if(run!==token||!d.open)return;
     input.push(...parsed.map(r=>({...r,fileName:name})));
    }
    rows=input;buildScopes();
   }catch(e){reset();note.textContent=name+' · '+e.message;}
   finally{lock(false);if(rows.length)preview();}
  };
  save.onclick=async()=>{
   if(busy||saving||save.disabled)return;
   const run=token,date=day.value;
   saving=true;lock(true);
   let success=0,created=0,problem='';
   try{
    for(const p of selected){
     if(!d.open||run!==token)break;
     note.textContent='กำลังบันทึก '+(success+1)+' / '+selected.length;
     if(p.creating){
      const fresh=await createTask(p,pages.get(p.r.pageId),date,tasks);
      fresh.facebookImport.pageDefault=true;
      if(!d.open||run!==token)break;
      if(typeof KC!=='undefined'&&!KC.demo)await KC.insertFacebook(fresh);
      else{const next=[fresh,...tasks];await persist(next);tasks=next;}
      created++;
     }else{
      const {t,stop}=evaluate(p,date);
      if(stop||!t||tasks.find(x=>x.id===p.id)!==t)throw Error('งานเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด');
      const facebook=update(t,p.r,date);
      if(typeof KC!=='undefined'&&!KC.demo)await KC.saveFacebook(t,facebook);
      else{const next=tasks.map(x=>x===t?{...t,facebook}:x);await persist(next);tasks=next;}
     }
     success++;
    }
   }catch(e){problem=e.message;}
   finally{
    saving=false;lock(false);
    if(d.open&&run===token){
     if(success)render();
     const total=selected.length,failed=selected[success]?.r;
     reset();file.value='';
     summary.textContent='สำเร็จ '+success+' จาก '+total+' โพสต์ · ใหม่ '+created+' · อัปเดต '+(success-created)+' · ข้าม '+skipped;
     note.textContent=problem?'หยุดที่ '+failed?.page+' '+failed?.postId+' · '+problem+' · โหลดข้อมูลล่าสุดแล้วเลือกไฟล์เดิมอีกครั้ง':'ดูผลที่ Performance';
    }
   }
  };
 }
 return {batchRows,parse,parseExcel,canonical,createTask,creationError,defaultTitle,samePost,canCreate,pageScopes,visibleChoices,match,evaluate,update,latest,posts,totals,setup,editor,panel};
})();
