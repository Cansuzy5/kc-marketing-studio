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
  if(!header||required.some(h=>header.filter(v=>v===h).length!==1))throw Error('เลือกไฟล์ CSV เนื้อหา Facebook ภาษาไทย แบบยอดสะสมตลอดอายุโพสต์ (UTF-8)');
  if(!rows.length)throw Error('ไม่พบโพสต์ในไฟล์');
  const ids=new Set(),urls=new Set();
  return rows.map((cells,i)=>{
   const get=h=>cells[header.indexOf(h)]||'';
   const fail=msg=>{throw Error('รายการ '+(i+1)+' · '+msg);};
   if(cells.length!==header.length)fail('คอลัมน์ไม่ครบ');
   if(!/^(อายุการใช้งาน|lifetime)$/i.test(get('วันที่')))fail('เลือกยอดสะสมตลอดอายุโพสต์เท่านั้น');
   const r={pageId:get('ID เพจ'),postId:get('ID โพสต์'),page:get('ชื่อเพจ'),url:get('ลิงก์ถาวร'),time:get('เวลาที่เผยแพร่'),title:get('ชื่อ')||get('คำอธิบาย'),metrics:{}};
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
 function match(rows,all,pool,businesses){
  const known=new Map(),links=new Map();
  const add=(map,k,t)=>{if(!k)return;if(!map.has(k))map.set(k,new Set());map.get(k).add(t);};
  for(const t of all){
   if(t.facebook){add(known,key(t.facebook),t);add(links,canonical(t.facebook.url),t);}
   add(links,canonical(t.postUrl),t);
  }
  const available=pool.filter(t=>t.channel==='Facebook'&&!t.deleted_at&&t.status!==5);
  const allowed=new Set(available);
  const free=available.filter(t=>!t.facebook);
  const plans=rows.map(r=>{
   const byId=known.get(key(r)),byUrl=links.get(canonical(r.url));
   const exact=[...new Set([...(byId||[]),...(byUrl||[])])];
   const plan={r,choices:[],id:'',checked:false};
   if(exact.some(t=>!allowed.has(t)||t.facebook&&key(t.facebook)!==key(r)))return {...plan,blocked:'รหัสหรือลิงก์ขัดกัน หรืออยู่นอกตัวกรอง'};
   if(exact.length){
    plan.choices=exact;
    if(exact.length===1){
     const t=exact[0];
     plan.id=t.id;
     plan.reason=byId?'รหัสโพสต์ตรงกัน':'ลิงก์ตรงกัน';
     plan.auto=!r.shared&&(!t.publishedDate||t.publishedDate===r.date)&&(!t.postUrl||canonical(t.postUrl)===canonical(r.url));
    }else plan.reason='ลิงก์ซ้ำในระบบ';
   }else{
    const title=norm(r.title);
    const ranked=free.map(t=>{
     const same=(t.publishedDate||t.date)===r.date;
     const caption=[t.caption,t.title].map(norm).some(v=>v.length>=6&&(title.includes(v)||title.length>=6&&v.includes(title)));
     const business=businesses[t.bu]?.short;
     const page=business&&norm(r.page).includes(norm(business));
     return {t,score:(same?4:0)+(caption?6:0)+(page?1:0)};
    }).sort((a,b)=>b.score-a.score);
    plan.choices=ranked.map(x=>x.t);
    plan.suggested=ranked.filter(x=>x.score>=4).length;
    plan.reason=plan.suggested?'ตรวจวันที่และแคปชัน':'ไม่พบคู่ชัดเจน';
   }
   return plan;
  });
  const reserved=new Set(plans.flatMap(p=>p.id?[p.id]:[]));
  for(const p of plans){
   if(!p.id&&!p.blocked)p.choices=p.choices.filter(t=>!reserved.has(t.id));
   if(p.id&&plans.some(x=>x!==p&&x.id===p.id))p.blocked='พบหลายโพสต์ตรงกับงานเดียวกัน';
  }
  return plans;
 }
 function evaluate(p,day){
  const t=p.choices.find(x=>x.id===p.id),r=p.r,old=latest(t);
  if(p.blocked)return {stop:p.blocked};
  if(!t)return {stop:p.choices.length?'เลือกงานเพื่อจับคู่':'ไม่มีงาน Facebook ที่จับคู่ได้'};
  if(!day||day<r.date)return {stop:'วันที่เก็บยอดอยู่ก่อนวันโพสต์'};
  if(old&&day<old.asOf)return {stop:'ไฟล์เก่ากว่าผลล่าสุด '+old.asOf};
  const entries=Object.entries(r.metrics);
  if(old?.asOf===day&&entries.every(([k,n])=>old.metrics[k]===n))return {stop:'ยอดเท่าเดิม'};
  const decrease=old&&entries.some(([k,n])=>n<old.metrics[k]);
  const caution=decrease?'ยอดลดลง':old?.asOf===day?'ผลเปลี่ยนในวันเดียวกัน':r.shared?'โพสต์แชร์ / ข้ามเพจ':!p.auto?'โปรดตรวจคู่โพสต์':'';
  return {t,caution};
 }
 function update(t,r,day){
  const history=t.facebook?.history||[];
  const metrics={...latest(t)?.metrics,...r.metrics};
  const snapshot={asOf:day,recordedAt:new Date().toISOString(),metrics,reported:Object.keys(r.metrics)};
  return {pageId:r.pageId,postId:r.postId,page:r.page,url:r.url,published:r.date,shared:r.shared,history:[...history,snapshot]};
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
  const html=`<section id="fb-history" class="fb-box"><h3>Facebook · ยอดสะสม</h3>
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
  const list=posts(data);
  if(!list.length)return;
  const dates=list.map(t=>latest(t).asOf).sort();
  const range=dates[0]===dates.at(-1)?dates[0]:dates[0]+' ถึง '+dates.at(-1);
  const box=document.createElement('section');
  box.className='fb-box';
  box.innerHTML=`<h3>Facebook · ยอดสะสมจาก ${list.length} โพสต์</h3>
   <p>วันที่เก็บยอด ${esc(range)} · อาจรวม Ads · ผู้ชมอาจซ้ำระหว่างโพสต์</p>${grid(totals(list))}
   <details><summary>ดูผลรายโพสต์และประวัติ</summary><div class="fb-items">${list.sort((a,b)=>b.facebook.published.localeCompare(a.facebook.published)).map(t=>
    `<button type="button" data-fb-task="${esc(t.id)}">${esc(t.facebook.published)} · ${esc(t.title)} <b>${fmt(latest(t).metrics.views)} ดู ↗</b></button>`).join('')}</div></details>`;
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>openEditor(b.dataset.fbTask));
  const container=document.querySelector('#view');
  if(view==='ads')container.prepend(box);else container.append(box);
 }
 function setup(){
  const anchor=document.getElementById('import-plan');
  if(!anchor)return;
  const button=document.createElement('button');
  button.id='import-facebook';button.className='secondary';button.textContent='↑ นำเข้าผล Facebook';
  anchor.after(button);
  const d=document.createElement('dialog');
  d.id='fb-import';d.setAttribute('aria-labelledby','fb-heading');
  d.innerHTML=`<div class="dialog-head"><div><div class="eyebrow">FACEBOOK • CSV</div><h2 id="fb-heading">นำเข้าผล Facebook</h2></div><button class="icon-button" aria-label="ปิด" data-close>×</button></div>
   <div class="fb-tools">
    <label>ไฟล์เนื้อหา Facebook ภาษาไทย · ไม่เกิน 5 MB<input type="file" accept=".csv,text/csv"></label>
    <label>วันที่เก็บยอดในไฟล์<input type="date" required></label>
    <label>จับคู่กับงานใน BU<select data-scope></select></label>
   </div>
   <div class="fb-hint">ใช้วันที่ดึงข้อมูลจริง · ตัวเลขเป็นยอดสะสมของโพสต์ แยกจาก Ads, Organic และรอบ 3/7 วัน ไม่มีการสร้างงานหรือแก้แผนเดิม</div>
   <div data-summary aria-live="polite"></div>
   <div class="fb-nav" hidden><select aria-label="กรองผลการจับคู่" data-filter><option value="all">ทุกรายการ</option><option value="ready">เลือกแล้ว</option><option value="review">รอตรวจ / ยังไม่เลือก</option><option value="shared">โพสต์แชร์</option><option value="skip">ข้าม</option></select><button class="secondary" data-prev>‹ ก่อนหน้า</button><span></span><button class="secondary" data-next>ถัดไป ›</button></div>
   <div class="fb-list"></div>
   <div class="dialog-foot"><span role="status" data-note></span><button class="primary" data-save disabled>ยืนยันอัปเดต</button></div>`;
  document.body.append(d);
  const q=s=>d.querySelector(s),file=q('[type=file]'),day=q('[type=date]'),scope=q('[data-scope]'),note=q('[data-note]'),save=q('[data-save]'),list=q('.fb-list'),filter=q('[data-filter]'),nav=q('.fb-nav');
  let rows=[],plans=[],page=0,busy=false,token=0;
  const size=10;
  function lock(active){
   busy=active;
   d.querySelectorAll('input,button,select').forEach(el=>el.disabled=active);
   save.disabled=true;
  }
  function group(p){
   if(p.done||p.blocked||!p.choices.length||p.id&&evaluate(p,day.value).stop)return 'skip';
   return p.checked?'ready':'review';
  }
  function summary(){
   const count=k=>plans.filter(p=>group(p)===k).length;
   const ready=count('ready');
   const conflict=new Set(plans.filter(p=>p.checked).map(p=>p.id)).size!==ready;
   q('[data-summary]').textContent=plans.length?`${plans.length} โพสต์  ·  เลือกแล้ว ${ready}  ·  รอตรวจ ${count('review')}  ·  ข้าม/เสร็จ ${count('skip')}  ·  แชร์ ${plans.filter(p=>p.r.shared).length}`:'';
   save.disabled=busy||!ready||conflict||!day.value||!day.validity.valid;
   save.textContent='ยืนยันอัปเดต '+ready+' โพสต์'+(ready&&day.value?' · '+day.value:'');
   if(conflict)note.textContent='เลือกงานเดิมซ้ำ กรุณาเลือกเพียงหนึ่งโพสต์ต่องาน';
   else if(!day.validity.valid&&plans.length)note.textContent='ตรวจวันที่เก็บยอด ต้องไม่เกินวันนี้';
  }
  function options(p,query=''){
   const search=norm(query);
   const matches=p.choices.filter(t=>!search||norm([t.title,t.caption,t.postCode,t.date,t.publishedDate,t.postUrl,t.unit].join(' ')).includes(search));
   const selected=p.choices.find(t=>t.id===p.id);
   const visible=[...new Set([...(selected?[selected]:[]),...matches.slice(0,80)])];
   return '<option value="">เลือกงานที่ตรงกัน ('+matches.length+')</option>'+visible.map(t=>
    `<option value="${esc(t.id)}" ${t.id===p.id?'selected':''}>${esc([BUS[t.bu]?.short,t.unit,t.publishedDate||t.date,t.title,t.postCode].filter(Boolean).join(' · '))}</option>`).join('');
  }
  function card(p){
   const {stop,caution}=evaluate(p,day.value),r=p.r,t=p.choices.find(x=>x.id===p.id);
   const box=document.createElement('article');
   box.className='fb-row';
   const status=p.done?'บันทึกแล้ว':p.blocked||p.reason||'ตรวจสอบ';
   box.innerHTML=`<div class="fb-pair"><div><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.page)} ↗</a> · ${esc(r.time)} ${r.shared?'· แชร์':''}
    <details><summary>${esc(r.title.slice(0,90)||r.postId)}</summary>${esc(r.title)}<br>ID ${esc(r.postId)}</details></div>
    <div><b>${esc(status)}</b>
    ${!p.done&&!p.blocked&&p.choices.length?`${p.choices.length>1?'<input type="search" placeholder="ค้นหาชื่อ รหัส วันที่ หรือลิงก์" aria-label="ค้นหางาน">':''}<select aria-label="จับคู่กับงาน">${options(p)}</select>`:''}
    ${t?`<div>${esc(t.title)} · ${esc(t.publishedDate||t.date)} ${canonical(t.postUrl)?`<a target="_blank" rel="noopener noreferrer" href="${esc(t.postUrl)}">ลิงก์เดิม ↗</a>`:''}</div>`:''}</div></div>
    ${grid(r.metrics,latest(t)?.metrics)}
    <label class="fb-check"><input type="checkbox" ${p.checked?'checked':''} ${stop||p.done?'disabled':''}>${esc(p.done?'บันทึกแล้ว':stop||(caution?caution+' · ตรวจแล้ว ยืนยันคู่นี้':'อัปเดตโพสต์นี้'))}</label>`;
   const sel=box.querySelector('select'),input=box.querySelector('[type=search]');
   if(input)input.oninput=()=>sel.innerHTML=options(p,input.value);
   if(sel)sel.onchange=()=>{p.id=sel.value;p.checked=false;note.textContent='';box.replaceWith(card(p));summary();};
   box.querySelector('[type=checkbox]').onchange=e=>{p.checked=e.target.checked;note.textContent='';summary();};
   return box;
  }
  function draw(){
   const visible=plans.filter(p=>filter.value==='all'||(filter.value==='shared'?p.r.shared:group(p)===filter.value));
   const pages=Math.max(1,Math.ceil(visible.length/size));
   page=Math.min(pages-1,Math.max(0,page));
   nav.hidden=!plans.length;
   q('[data-prev]').disabled=!page;
   q('[data-next]').disabled=page+1>=pages;
   nav.querySelector('span').textContent=(page+1)+' / '+pages;
   list.replaceChildren(...visible.slice(page*size,(page+1)*size).map(card));
   list.scrollTop=0;
   if(plans.length&&!visible.length)list.textContent='ไม่มีรายการในกลุ่มนี้';
   summary();
  }
  function preview(){
   const pool=tasks.filter(t=>scope.value==='all'||contentBus(t).includes(Number(scope.value)));
   plans=match(rows,tasks,pool,BUS);
   for(const p of plans){
    const {stop,caution}=evaluate(p,day.value);
    p.checked=!!(p.auto&&!stop&&!caution);
   }
   page=0;filter.value='all';draw();
  }
  button.onclick=()=>{
   if(saving||readingFiles||busy)return;
   file.value='';rows=[];plans=[];day.max=day.value=calendarToday();
   scope.innerHTML='<option value="all">ทุก BU ที่มีสิทธิ์</option>'+BUS.map((b,i)=>`<option value="${i}">${esc(b.name)}</option>`).join('');
   scope.value=bu;
   note.textContent='เลือกไฟล์ CSV เพื่อดูผลจับคู่ก่อนบันทึก';
   draw();d.showModal();
  };
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  q('[data-close]').onclick=()=>{if(!busy)d.close();};
  d.onclose=()=>{token++;rows=[];plans=[];file.value='';list.replaceChildren();};
  q('[data-prev]').onclick=()=>{page--;draw();};
  q('[data-next]').onclick=()=>{page++;draw();};
  filter.onchange=()=>{page=0;draw();};
  scope.onchange=()=>{note.textContent='ตรวจคู่โพสต์อีกครั้งหลังเปลี่ยน BU';preview();};
  day.onchange=()=>{
   note.textContent='';
   for(const p of plans){
    const {stop,caution}=evaluate(p,day.value);
    p.checked=!!(!p.done&&p.auto&&!stop&&!caution);
   }
   draw();
  };
  file.onchange=async()=>{
   const f=file.files[0],run=++token;
   rows=[];plans=[];draw();note.textContent='';
   if(!f)return;
   lock(true);
   try{
    if(!/\.csv$/i.test(f.name)||f.size>5*1024*1024)throw Error('เลือกไฟล์ .csv ไม่เกิน 5 MB');
    note.textContent='กำลังตรวจไฟล์…';
    const parsed=parse(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()));
    if(run!==token||!d.open)return;
    rows=parsed;
    note.textContent='ตรวจวันที่ดึงไฟล์ (เริ่มต้นวันนี้) และคู่โพสต์ · ยอดเดิม → ใหม่';
   }catch(e){note.textContent=e instanceof TypeError?'ใช้ CSV ต้นฉบับที่เข้ารหัส UTF-8':e.message;}
   finally{lock(false);preview();}
  };
  save.onclick=async()=>{
   if(busy||saving||save.disabled)return;
   const selected=plans.filter(p=>p.checked);
   if(!selected.length||new Set(selected.map(p=>p.id)).size!==selected.length)return;
   const run=token,date=day.value;
   saving=true;lock(true);
   let success=0,problem='';
   try{
    for(const p of selected){
     if(!d.open||run!==token)break;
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
      if(other.id===t.id)other.id='';
     }
    }
   }catch(e){problem=e.message;}
   finally{
    saving=false;lock(false);
    if(d.open&&run===token){
     if(success)render();
     draw();
     note.textContent=`บันทึกแล้ว ${success} จาก ${selected.length} โพสต์${problem?' · หยุดที่ '+selected[success]?.r.postId+' · '+problem+' · โหลดข้อมูลล่าสุดก่อนนำเข้าอีกครั้ง':' · ดูผลในงบและโฆษณา'}`;
    }
   }
  };
 }
 return {parse,canonical,match,evaluate,update,latest,posts,totals,setup,editor,panel};
})();
