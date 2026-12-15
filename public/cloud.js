'use strict';
const KC = (() => {
 const demo = new URLSearchParams(location.search).get('demo') === '1';
 const url='https://rsxqdbygcbautctfuzlj.supabase.co';
 const key='sb_publishable_KAbo5KTqcPA2MbDoESvpmw_IYsDJoGQ';
 let client, member, session, units=[], rows=[], busy=false, recovery=false, people=[], fileTimer=null;
 const q=s=>document.querySelector(s);
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const check=r=>{if(r.error)throw Error(r.error.message);return r.data;};
 const roleLabel={admin:'ผู้ดูแลระบบ',marketing:'ทีมการตลาด',branch:'ประจำสาขา',pending:'รออนุมัติ'};
 function gate(message='') {q('.app').hidden=true;q('#auth-screen').hidden=false;q('#auth-message').textContent=message;}
 function clear(){if(q('#initial-password'))q('#initial-password').hidden=true;if(typeof LeadUI!=='undefined')LeadUI.reset();tasks=[];rows=[];people=[];member=null;units=[];q('#view').replaceChildren();document.querySelectorAll('dialog[open]').forEach(d=>d.close());}
 function snapshot(row){if(!row)return '<p>—</p>';if(row.customer||row.note){const labels={customer:'ลูกค้า',contact:'ช่องทางติดต่อ',need:'ความต้องการ',source:'ที่มา',attribution:'การยืนยันที่มา',status:'สถานะ',note:'ผลติดตาม',next_followup:'นัดถัดไป',sale_value:'ยอดปิดการขาย',owner:'ผู้ดูแล',consent:'ยินยอมให้ติดต่อ',deleted_at:'ย้ายลงถังขยะ'};return '<dl>'+Object.entries(labels).filter(([k])=>row[k]!==undefined).map(([k,label])=>'<dt>'+label+'</dt><dd>'+safe(row[k]??'—')+'</dd>').join('')+'</dl>';}const p=row.payload;if(!p)return '<p>หน้าที่: '+safe(roleLabel[row.role]||row.role)+' · '+(row.active?'เปิดใช้งาน':'ปิดใช้งาน')+'</p>';const fields={title:'ชื่องาน',campaign:'แคมเปญ',caption:'บรีฟ / แคปชัน',owner:'ผู้รับผิดชอบ',channel:'ช่องทาง',date:'วันเผยแพร่',productName:'สินค้าที่ปักตะกร้า',postUrl:'ลิงก์โพสต์จริง',workUrl:'ลิงก์ไฟล์งาน',dueDate:'กำหนดส่งงาน',publishedDate:'วันที่โพสต์จริง',format:'รูปแบบคอนเทนต์',audience:'กลุ่มเป้าหมาย',objective:'เป้าหมายโพสต์',cta:'CTA',relatedUnits:'สาขาที่เกี่ยวข้อง',resultNote:'หมายเหตุผลลัพธ์',contentCode:'รหัสคอนเทนต์',postCode:'รหัสรายการโพสต์'};return '<dl>'+Object.entries(fields).map(([key,label])=>'<dt>'+label+'</dt><dd>'+safe(p[key]||'—')+'</dd>').join('')+'<dt>สถานะ</dt><dd>'+safe(STATUSES[p.status]||'—')+'</dd><dt>ไฟล์แนบ</dt><dd>'+safe((p.files||[]).map(f=>f.name).join(', ')||'—')+'</dd>'+Object.entries({approved:'งบอนุมัติ',spent:'ใช้จริง',views:'ยอดดู',replies:'ตอบกลับ',comments:'คอมเมนต์',clicks:'คลิก'}).map(([key,label])=>'<dt>'+label+'</dt><dd>'+safe(p.ads?.[key]??'—')+'</dd>').join('')+'</dl>';}
 function showIdentity(user){const name=typeof user?.user_metadata?.profile_display_name==='string'?user.user_metadata.profile_display_name.trim().slice(0,200):'';const label=name||member.display_name;q('#identity').textContent=label+' · '+roleLabel[member.role];const menuName=q('#account-menu-name');if(menuName)menuName.textContent=label;}
 async function editProfile(){
  if(!member?.active)return;
  const dialog=q('#cloud-panel'),body=q('#cloud-panel-body');
  q('#cloud-panel-title').textContent='โปรไฟล์ของฉัน';body.textContent='กำลังโหลด…';dialog.showModal();
  try{
   const user=check(await client.auth.getUser()).user;if(!user||user.id!==member?.user_id)throw Error('กรุณาเข้าสู่ระบบใหม่');
   if(!dialog.open||q('#cloud-panel-title').textContent!=='โปรไฟล์ของฉัน')return;
   body.innerHTML='<form id="my-profile-form"><label class="field">ชื่อที่แสดงในโปรไฟล์<input name="profileName" required maxlength="200" autocomplete="name"></label><p class="form-hint">ใช้กับโปรไฟล์ของคุณในหน้านี้ ชื่อในรายชื่อทีมจัดการแยกต่างหาก</p><p role="status" id="my-profile-message"></p><button class="primary" type="submit">บันทึกโปรไฟล์</button></form>';
   bindProfileCredentials(body,user);
   const form=q('#my-profile-form'),input=form.elements.namedItem('profileName'),button=form.querySelector('button'),message=q('#my-profile-message');
   input.value=(typeof user.user_metadata?.profile_display_name==='string'&&user.user_metadata.profile_display_name.trim())||member.display_name;
   form.onsubmit=async e=>{e.preventDefault();if(button.disabled)return;const name=input.value.trim();if(!name){message.textContent='กรุณาระบุชื่อที่แสดง';return;}button.disabled=true;message.textContent='กำลังบันทึก…';try{const saved=check(await client.auth.updateUser({data:{profile_display_name:name}})).user;if(saved?.id===member?.user_id)showIdentity(saved);message.textContent='บันทึกโปรไฟล์แล้ว';}catch(err){message.textContent=err.message;}finally{button.disabled=false;}};
  }catch(e){if(dialog.open&&q('#cloud-panel-title').textContent==='โปรไฟล์ของฉัน')body.textContent=e.message;}
 }
 function bindProfileCredentials(body,user){
  const email=user.email||'',managed=!email||/@users\.kc\.invalid$/i.test(email);
  body.insertAdjacentHTML('beforeend',`<hr><details><summary>เปลี่ยนอีเมล</summary>${managed?'<p class="form-hint">บัญชีนี้ใช้ชื่อผู้ใช้เข้าสู่ระบบ หากต้องการเปลี่ยนเป็นบัญชีอีเมล ให้ติดต่อผู้ดูแล</p>':'<form id="profile-email-form"><p class="form-hint">ทำตามลิงก์ยืนยันที่ระบบส่งให้ก่อนใช้อีเมลใหม่เข้าสู่ระบบ</p><label class="field">อีเมลใหม่<input type="email" name="email" required maxlength="254" autocomplete="email"></label><p role="status"></p><button class="primary">ขอเปลี่ยนอีเมล</button></form>'}</details><hr><details><summary>เปลี่ยนรหัสผ่าน</summary><form id="profile-password-form"><label class="field">รหัสผ่านใหม่<input type="password" name="password" required minlength="12" maxlength="72" autocomplete="new-password"></label><label class="field">ยืนยันรหัสผ่านใหม่<input type="password" name="confirm" required minlength="12" maxlength="72" autocomplete="new-password"></label>${managed?'':'<div hidden data-password-verification><p class="form-hint">ระบบต้องยืนยันตัวตนอีกครั้ง ขอรหัสทางอีเมลแล้วกรอกก่อนบันทึก</p><button type="button" class="secondary" data-send-code>ส่งรหัสยืนยัน</button><label class="field">รหัสยืนยัน<input name="nonce" autocomplete="one-time-code" inputmode="numeric"></label></div>'}<p role="status"></p><button class="primary" type="submit">บันทึกรหัสผ่านใหม่</button></form></details>`);
  const handle=(form,button,action)=>async e=>{
   e.preventDefault();if(button.disabled)return;
   const status=form.querySelector('[role="status"]');button.disabled=true;
   try{const current=check(await client.auth.getUser()).user;if(current?.id!==user.id||member?.user_id!==user.id)throw Error('กรุณาเข้าสู่ระบบใหม่');await action(form,status);}
   catch(err){status.textContent=err.message;}
   finally{button.disabled=false;}
  };
  const ef=body.querySelector('#profile-email-form');
  if(ef)ef.onsubmit=handle(ef,ef.querySelector('button'),async(form,status)=>{
   const next=form.elements.email.value.trim().toLowerCase();
   if(next===email.toLowerCase()||/@users\.kc\.invalid$/i.test(next))throw Error('กรุณาใช้อีเมลใหม่ที่รับข้อความได้');
   check(await client.auth.updateUser({email:next},{emailRedirectTo:location.origin+'/'}));
   form.reset();status.textContent='ส่งคำขอแล้ว กรุณาตรวจอีเมลเดิมและอีเมลใหม่ แล้วทำตามลิงก์ยืนยันที่ได้รับ';
  });
  const pf=body.querySelector('#profile-password-form'),verify=pf.querySelector('[data-password-verification]'),send=pf.querySelector('[data-send-code]');
  if(send)send.onclick=handle(pf,send,async(_,status)=>{check(await client.auth.reauthenticate());status.textContent='ส่งรหัสยืนยันแล้ว กรุณาตรวจอีเมล';});
  pf.onsubmit=handle(pf,pf.querySelector('[type="submit"]'),async(form,status)=>{
   const password=form.elements.password.value,nonce=form.elements.nonce?.value.trim();
   if(password!==form.elements.confirm.value)throw Error('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
   if(password.length<12||new TextEncoder().encode(password).length>72)throw Error('ใช้รหัสผ่านอย่างน้อย 12 ตัวอักษร และไม่เกิน 72 ไบต์');
   if(verify&&!verify.hidden&&!nonce)throw Error('กรุณากรอกรหัสยืนยันก่อนบันทึก');
   const result=await client.auth.updateUser(nonce?{password,nonce}:{password});
   if(result.error&&['reauthentication_needed','reauthentication_not_valid'].includes(result.error.code)){
    if(!verify)throw Error('กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่ก่อนเปลี่ยนรหัสผ่าน');
    verify.hidden=false;throw Error('กรุณายืนยันตัวตนด้วยรหัสทางอีเมลก่อนเปลี่ยนรหัสผ่าน');
   }
   check(result);form.reset();if(verify)verify.hidden=true;status.textContent='เปลี่ยนรหัสผ่านแล้ว';
  });
 }
 function stamp(d){return new Date(d).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'});}
 async function boot(){
  if(demo){q('#auth-screen').hidden=true;q('#cloud-actions').hidden=true;return false;}
  tasks=[];gate('กำลังเชื่อมต่อ…');
  q('.prototype').textContent='KC WORKSPACE';
  q('.sidebar-bottom').innerHTML='<span class="demo-dot"></span>พื้นที่ทำงานร่วมกัน<small id="identity">ต้องเข้าสู่ระบบ</small>';
  q('footer span').textContent='ข้อมูลกลางของ KC · ยอดโฆษณาบันทึกด้วยตนเอง';
  q('#about').textContent='เกี่ยวกับระบบ';
  q('#info h2').textContent='พื้นที่ทำงานการตลาด KC';
  q('#info .info-body').innerHTML='<p>เก็บงานและไฟล์ร่วมกันใน Supabase ภายใต้สิทธิ์ของแต่ละบัญชี สมาชิกใหม่ต้องได้รับอนุมัติก่อนใช้งาน</p><p>การแก้ไข ย้ายลงถังขยะ และกู้คืนมีประวัติบันทึกอัตโนมัติ ผู้ดูแลและทีมการตลาดเปิดดูประวัติได้ ไฟล์แนบเป็นส่วนตัว</p><p>ตัวเลขโฆษณาต้องกรอกเอง ยังไม่ดึงยอดจากแพลตฟอร์มโฆษณา</p>';
  q('.form-hint').textContent='รูปแรกใช้เป็นภาพปก · ไฟล์เก็บร่วมกันตามสิทธิ์ของหน่วยงาน';
  q('#auth-form').onsubmit=authSubmit;
  q('#signup').onclick=()=>{q('#auth-name-field').hidden=false;q('#auth-title').textContent='ขอเข้าใช้งาน KC';q('#auth-submit').textContent='สมัครและยืนยันอีเมล';q('#auth-form').dataset.mode='signup';};
  q('#back-login').onclick=()=>{q('#auth-name-field').hidden=true;q('#auth-title').textContent='ยินดีต้อนรับกลับมา';q('#auth-submit').textContent='เข้าสู่ระบบ';q('#auth-form').dataset.mode='login';};
  q('#forgot').onclick=async()=>{try{const email=q('#auth-email').value.trim();if(!email.includes('@'))throw Error('บัญชีชื่อผู้ใช้ไม่มีอีเมลกู้รหัส กรุณาติดต่อผู้ดูแล');if(!email)throw Error('กรอกอีเมลก่อนครับ');check(await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'}));q('#auth-message').textContent='หากอีเมลนี้ใช้งานได้ ระบบจะส่งลิงก์ตั้งรหัสผ่านให้ กรุณาตรวจกล่องจดหมาย';}catch(e){q('#auth-message').textContent=e.message;}};
  q('#signout').onclick=async()=>{const result=await client.auth.signOut();if(result.error){toast(result.error.message);return;}clear();gate();};
  q('#refresh-cloud').onclick=async()=>{try{await enter();toast('โหลดข้อมูลล่าสุดแล้ว');}catch(e){toast(e.message);}};
  q('#history-btn').onclick=()=>panel('history');q('#trash-btn').onclick=()=>panel('trash');q('#members-btn').textContent='จัดการบัญชี';q('#members-btn').onclick=()=>panel('members');
  const avatar=q('.top-right .avatar'),menu=document.createElement('details');menu.className='account-menu';
  menu.innerHTML='<summary class="avatar" aria-label="เมนูบัญชี">KC</summary><div class="account-popover"><div class="account-menu-heading"><small>KC WORKSPACE</small><strong id="account-menu-name"></strong></div><button type="button" id="profile-btn">โปรไฟล์ของฉัน <span aria-hidden="true">↗</span></button></div>';
  avatar.replaceWith(menu);
  const membersButton=q('#members-btn');membersButton.className='';membersButton.textContent='จัดการบัญชีทีม';menu.querySelector('.account-popover').append(membersButton);
  q('#profile-btn').onclick=()=>{menu.open=false;editProfile();};membersButton.onclick=()=>{menu.open=false;panel('members');};
  document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.open=false;});
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}});
  q('#close-cloud-panel').onclick=()=>q('#cloud-panel').close();
  q('#trash-task').onclick=async()=>{if(!editing||saving)return;try{await trash(editing.id,editing.version);q('#editor').close();await load();render();toast('ย้ายลงถังขยะแล้ว · กู้คืนได้');}catch(e){q('#form-error').textContent=e.message;}};
  if(!window.supabase){gate('โหลดส่วนเชื่อมต่อไม่สำเร็จ กรุณารีเฟรชหน้า');return true;}
  client=window.supabase.createClient(url,key);if(!fileTimer){fileTimer=setInterval(()=>refreshFiles().catch(()=>{}),60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshFiles().catch(()=>{});});}
  client.auth.onAuthStateChange((event,s)=>{session=s;if(event==='PASSWORD_RECOVERY'){recovery=true;gate('ตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ');q('#auth-form').dataset.mode='recovery';q('#auth-title').textContent='ตั้งรหัสผ่านใหม่';q('#auth-submit').textContent='บันทึกรหัสผ่านใหม่';}else if(event==='SIGNED_OUT'){clear();gate();}});
  try{session=check(await client.auth.getSession()).session;if(session&&!recovery)await enter();else if(!recovery)gate();}catch(e){gate(e.message);}
  return true;
 }
 async function authSubmit(e){e.preventDefault();if(busy)return;busy=true;q('#auth-submit').disabled=true;
  try{const login=q('#auth-email').value.trim().toLowerCase(),email=login.includes('@')?login:login+'@users.kc.invalid',password=q('#auth-password').value,mode=e.target.dataset.mode;
   if(mode==='signup'){if(password.length<10)throw Error('ตั้งรหัสผ่านอย่างน้อย 10 ตัวอักษร');check(await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/',data:{display_name:q('#auth-name').value.trim()}}}));q('#auth-message').textContent='ตรวจอีเมลเพื่อยืนยันบัญชี แล้วกลับมาเข้าสู่ระบบเพื่อขอสิทธิ์ใช้งาน';}
   else if(mode==='recovery'){if(password.length<10)throw Error('ตั้งรหัสผ่านอย่างน้อย 10 ตัวอักษร');check(await client.auth.updateUser({password}));recovery=false;q('#auth-form').dataset.mode='login';await enter();}
   else {session=check(await client.auth.signInWithPassword({email,password})).session;await enter();}
   q('#auth-password').value='';
  }catch(err){q('#auth-message').textContent=err.message;}finally{busy=false;q('#auth-submit').disabled=false;}
 }
 async function enter(){
  const user=check(await client.auth.getUser()).user;if(!user)throw Error('กรุณาเข้าสู่ระบบ');
  member=check(await client.from('members').select('*').eq('user_id',user.id).maybeSingle());
  if(!member){member=check(await client.from('members').insert({user_id:user.id,display_name:user.user_metadata?.display_name||user.email}).select().single());}
  if(member.active&&member.must_change_password){await ManagedAccounts.changeInitial(client,enter);return;}
  if(!member.active||member.role==='pending'){clear();gate('ยืนยันตัวตนแล้ว บัญชีนี้กำลังรอผู้ดูแลอนุมัติสิทธิ์ กรุณาเข้าสู่ระบบอีกครั้งหลังอนุมัติ');return;}
  units=check(await client.from('units').select('*').order('bu_id'));
  try{people=check(await client.from('members').select('user_id,display_name,active').eq('active',true)).filter(p=>p.active);}catch{people=[member];}
  await load();
  q('#auth-screen').hidden=true;q('.app').hidden=false;q('#cloud-actions').hidden=false;
  showIdentity(user);
  q('#history-btn').hidden=!['admin','marketing'].includes(member.role);q('#members-btn').hidden=member.role!=='admin';
  const allowed=new Set(units.map(u=>String(u.bu_id)));
  document.querySelectorAll('[data-bu]').forEach(b=>b.hidden=!allowed.has(b.dataset.bu));
  [...q('#bu-filter').options].forEach(o=>o.hidden=o.value!=='all'&&!allowed.has(o.value));
  const hash=location.hash.slice(1);if(['overview','content','calendar','library','ads','results','leads','performance'].includes(hash))view=hash;
  fillUnitFilter();render();
 }
 async function makeThumbnail(blob){
  if(!/^image\/(jpeg|png|webp|gif)$/.test(blob.type))return null;
  const url=URL.createObjectURL(blob);
  try{
   const img=new Image();img.src=url;await img.decode();
   const scale=Math.min(1,480/Math.max(img.naturalWidth,img.naturalHeight));
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=canvas.getContext('2d');if(!ctx)return null;ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const thumb=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.74));
   return thumb&&thumb.type==='image/webp'&&thumb.size<blob.size?thumb:null;
  }finally{URL.revokeObjectURL(url);}
 }
 let backfilling=false;
 function canBackfillThumbnails(){return !demo&&member?.active&&member.role==='admin';}
 async function backfillThumbnails(onProgress=()=>{}){
  if(!canBackfillThumbnails()||backfilling)throw Error('ใช้ได้เฉพาะผู้ดูแล และทำได้ครั้งละหนึ่งชุด');
  backfilling=true;const userId=member.user_id;let made=0,small=0,failed=0,attempted=0,skipped=0;
  const seen=new Set();
  const active=()=>canBackfillThumbnails()&&member.user_id===userId;
  try{
   const bucket=client.storage.from('kc-files');
   while(active()){
   let budget=5;
   for(const row of [...rows]){
    if(!budget||!active())break;
    if(row.deleted_at)continue;
    const files=(row.payload.files||[]).map(f=>({...f}));
    let changed=0;
    for(const file of files){
     if(!budget||!active())break;
     if(seen.has(file.path)||!file.path?.startsWith(row.unit_id+'/')||file.thumbPath||file.smallPreview||file.previewSkipped||!/^image\/(jpeg|png|webp|gif)$/.test(file.type))continue;
     budget--;attempted++;seen.add(file.path);
     try{
      const blob=check(await bucket.download(file.path));
      if(!active())break;
      const thumb=await makeThumbnail(blob);
      if(!active())break;
      if(thumb){const path=file.path+'.'+crypto.randomUUID()+'.preview.webp';check(await bucket.upload(path,thumb,{contentType:'image/webp',upsert:false}));file.thumbPath=path;}
      else if(blob.size<=48*1024)file.smallPreview=true;
      else{file.previewSkipped=true;skipped++;}
      changed++;
     }catch{failed++;}
    }
    if(!changed||!active())continue;
    try{
     const saved=check(await client.from('content_items').update({payload:{...row.payload,files}}).eq('id',row.id).eq('version',row.version).is('deleted_at',null).select().maybeSingle());
     if(!saved)throw Error('งานเปลี่ยนระหว่างประมวลผล');
     rows=rows.map(r=>r.id===saved.id?saved:r);
     const old=tasks.find(t=>t.id===saved.id);
     if(old&&active())Object.assign(old,await hydrate(saved));
     made+=files.filter((f,i)=>f.thumbPath&&!row.payload.files[i].thumbPath).length;
     small+=files.filter((f,i)=>f.smallPreview&&!row.payload.files[i].smallPreview).length;
    }catch{failed+=changed;}
   }
   onProgress({made,small,failed,attempted,skipped});
   if(budget===5)break;
   await new Promise(resolve=>setTimeout(resolve,0));
   }
   return {made,small,failed,attempted,skipped};
  }finally{backfilling=false;}
 }
 async function hydrate(row){const u=units.find(x=>x.id===row.unit_id);const t={...row.payload,id:row.id,bu:u.bu_id,unit:u.name,version:row.version,sample:false,files:[]};
  for(const f of row.payload.files||[]){if(!f.path)continue;const result=await client.storage.from('kc-files').createSignedUrl(f.path,3600);const thumb=f.thumbPath?await client.storage.from('kc-files').createSignedUrl(f.thumbPath,3600):null;t.files.push({...f,url:result.data?.signedUrl||'',expiresAt:result.data?.signedUrl?Date.now()+3600000:0,thumbUrl:thumb?.data?.signedUrl||'',thumbExpiresAt:thumb?.data?.signedUrl?Date.now()+3600000:0});}
  return adDefaults(t);
 }
 // Typed LINE OA reports share unit permissions and audit history, never hydrate as tasks.
 const isOA=r=>r.payload?.recordType==='line-oa-30';
 function lineReports(){
  return rows.filter(r=>isOA(r)&&!r.deleted_at).map(r=>({
   id:r.id,unit:r.unit_id,version:r.version,bu:units.find(u=>u.id===r.unit_id)?.bu_id,
   end:r.payload.end,metrics:r.payload.metrics
  }));
 }
 async function saveLineReport(b,end,metrics,unit,previous){
  const owner=member?.user_id;
  if(!owner||!member.active||![0,1,2].includes(b)||!units.some(u=>u.id===unit&&u.bu_id===b))throw Error('ตรวจสิทธิ์หน่วยงาน');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(end)||end>calendarToday()||metrics.length!==7||!metrics.some(Number.isInteger)||!metrics.every(n=>n===null||Number.isSafeInteger(n)&&n>=0))throw Error('ตรวจวันที่และยอด LINE OA');
  const id='a82ce45d-3fb0-4a30-bc00-000'+b+end.replaceAll('-','');
  const payload={recordType:'line-oa-30',title:'LINE OA · '+BUS[b].short+' · '+end,end,metrics,files:[]};
  const request=client.from('content_items');
  if(previous&&(previous.id!==id||previous.unit!==unit))throw Error('กรุณาโหลดข้อมูลใหม่');
  const result=await (previous?request.update({payload}).eq('id',id).eq('unit_id',unit)
    .eq('payload->>recordType','line-oa-30').eq('version',previous.version).is('deleted_at',null)
    :request.insert({id,unit_id:unit,payload})).select().maybeSingle();
  if(result.error?.code==='23505'||!result.error&&!result.data)throw Error('มีข้อมูลรอบนี้แล้วหรือมีผู้แก้ไข กรุณาโหลดใหม่และตรวจสิทธิ์หน่วยงาน');
  const saved=check(result);
  if(member?.user_id!==owner)throw Error('บัญชีเปลี่ยน กรุณาโหลดใหม่');
  rows=[saved,...rows.filter(r=>r.id!==id)];
 }
 async function load(){
  const owner=member?.user_id,all=new Map();
  for(let offset=0;;offset+=500){
   const request=client.from('content_items').select('*').order('updated_at',{ascending:false});
   const paged=typeof request.range==='function';
   const part=check(await (paged?request.order('id').range(offset,offset+499):request));
   for(const row of part)all.set(row.id,row);
   if(!paged||part.length<500)break;
  }
  const next=[...all.values()],active=await Promise.all(next.filter(r=>!r.deleted_at&&!isOA(r)).map(hydrate));
  if(member?.user_id!==owner)throw Error('บัญชีเปลี่ยน กรุณาโหลดข้อมูลอีกครั้ง');
  rows=next;tasks=active;
 }
 async function save(next){
  if(!member?.active)throw Error('กรุณาเข้าสู่ระบบด้วยบัญชีที่ได้รับสิทธิ์');
  const changed=next.filter(t=>tasks.find(old=>old.id===t.id)!==t);
  if(changed.length!==1)throw Error('บันทึกได้ครั้งละหนึ่งงาน กรุณาโหลดข้อมูลใหม่');
  const t=changed[0],old=rows.find(r=>r.id===t.id),u=units.find(u=>u.bu_id===t.bu&&u.name===t.unit);
  if(!u)throw Error('บัญชีนี้ไม่มีสิทธิ์บันทึกในหน่วยงานที่เลือก');
  const files=[];
  for(const f of t.files){
   if(f.path&&f.path.startsWith(u.id+'/')){files.push({name:f.name,type:f.type,path:f.path,...(typeof f.thumbPath==='string'&&f.thumbPath.startsWith(f.path+'.')&&f.thumbPath.endsWith('.preview.webp') || f.thumbPath===f.path+'.preview.webp'?{thumbPath:f.thumbPath}:{}),...(f.smallPreview===true?{smallPreview:true}:{}),...(f.previewSkipped===true?{previewSkipped:true}:{})});continue;}
   if(f.stock)continue;
   const blob=await (await fetch(f.url)).blob();const path=u.id+'/'+t.id+'/'+crypto.randomUUID();
   check(await client.storage.from('kc-files').upload(path,blob,{contentType:f.type,upsert:false}));
   const file={name:f.name,type:f.type,path};files.push(file);
   try{const thumb=await makeThumbnail(blob);if(thumb){const thumbPath=path+'.preview.webp';check(await client.storage.from('kc-files').upload(thumbPath,thumb,{contentType:'image/webp',upsert:false}));file.thumbPath=thumbPath;}else if(f.type.startsWith('image/')&&blob.size<=48*1024)file.smallPreview=true;}catch{/* Original is still available in the gallery. */}
  }
  const payload={...t,files};delete payload.id;delete payload.version;delete payload.bu;delete payload.unit;delete payload.sample;
  let result;
  if(old)result=await client.from('content_items').update({unit_id:u.id,payload}).eq('id',t.id).eq('version',old.version).is('deleted_at',null).select().maybeSingle();
  else result=await client.from('content_items').insert({id:t.id,unit_id:u.id,payload}).select().single();
  const saved=check(result);if(!saved)throw Error('งานนี้ถูกแก้ไขโดยคนอื่นแล้ว ปิดหน้าต่างและกดโหลดข้อมูลล่าสุดก่อนแก้ไขอีกครั้ง');
  rows=rows.filter(r=>r.id!==saved.id);rows.push(saved);Object.assign(t,await hydrate(saved));
 }
 // An off-plan post and its first lifetime snapshot must be written together.
 async function insertFacebook(t){
  const owner=member?.user_id;
  const u=units.find(x=>x.bu_id===t.bu&&x.name===t.unit);
  if(!owner||!member.active||!u)throw Error('ไม่มีสิทธิ์สร้างงานในหน่วยงานนี้');
  const existing=rows.find(row=>row.id===t.id||FacebookResults.samePost(row.payload,t.facebook));
  if(existing)throw Error(existing.deleted_at?'โพสต์อยู่ในถังขยะ กรุณาตรวจสอบก่อนกู้คืน':'มีโพสต์นี้อยู่แล้ว กรุณาโหลดข้อมูลล่าสุด');
  const {id,bu,unit,sample,...payload}=t;
  const result=await client.from('content_items').insert({id,unit_id:u.id,payload}).select().single();
  if(result.error?.code==='23505')throw Error('มีโพสต์นี้อยู่แล้ว กรุณาโหลดข้อมูลล่าสุด');
  const saved=check(result);
  const item=await hydrate(saved);
  if(member?.user_id!==owner)throw Error('บัญชีเปลี่ยนระหว่างบันทึก โปรดตรวจประวัติ');
  rows=[saved,...rows.filter(row=>row.id!==id)];
  tasks=[item,...tasks.filter(x=>x.id!==id)];
  return item;
 }
 // Preserve the server payload, including attachments. Do not re-upload or re-sign media for a metrics update.
 async function saveFacebook(t,facebook){
  const old=rows.find(r=>r.id===t.id);
  if(!member?.active||!old||old.deleted_at||old.version!==t.version||old.payload.channel!=='Facebook')throw Error('งานเปลี่ยนแปลงแล้ว กรุณาโหลดข้อมูลล่าสุด');
  const owner=member.user_id;
  const saved=check(await client.from('content_items').update({payload:{...old.payload,facebook}})
   .eq('id',old.id).eq('version',old.version).is('deleted_at',null).select().maybeSingle());
  if(!saved)throw Error('มีการแก้ไขงานหรือสิทธิ์เปลี่ยนแปลง');
  if(owner!==member?.user_id||!rows.includes(old))throw Error('มีการโหลดข้อมูลใหม่ โปรดตรวจประวัติ');
  rows=rows.map(r=>r===old?saved:r);
  tasks=tasks.map(x=>x===t?{...x,facebook:saved.payload.facebook,version:saved.version}:x);
 }
 async function trash(id,version,restore=false){const result=check(await client.from('content_items').update({deleted_at:restore?null:new Date().toISOString()}).eq('id',id).eq('version',version).select().maybeSingle());if(!result)throw Error('รายการเปลี่ยนแปลงแล้ว กรุณาโหลดข้อมูลล่าสุด');}
 function editor(){if(demo)return;q('#trash-task').hidden=!editing;
  [...field('bu').options].forEach(o=>o.disabled=!units.some(u=>u.bu_id===Number(o.value)));
  if(!units.some(u=>u.bu_id===Number(field('bu').value)))field('bu').value=units[0].bu_id;
  editorUnits(editing?.unit);scopeUnits();
 }
 function scopeUnits(){if(demo||!member)return;[...field('unit').options].forEach(o=>o.disabled=!units.some(u=>u.bu_id===Number(field('bu').value)&&u.name===o.value));if(field('unit').selectedOptions[0]?.disabled)field('unit').value=[...field('unit').options].find(o=>!o.disabled)?.value||'';}
 async function panel(kind){if(kind==='members'&&member?.role!=='admin')return;if(!q('#cloud-panel').open)q('#cloud-panel').showModal();q('#cloud-panel-body').textContent='กำลังโหลด…';q('#cloud-panel-title').textContent={history:'ประวัติการเปลี่ยนแปลง',trash:'ถังขยะ · กู้คืนงาน',members:'จัดการบัญชีทีม'}[kind];
  try{let html='';
   if(kind==='history'){
    const logs=check(await client.from('audit_log').select('*').order('happened_at',{ascending:false}).limit(200));
    const names={insert:'สร้าง',update:'แก้ไข',trash:'ย้ายลงถังขยะ',restore:'กู้คืน',delete:'ลบ'};
    html='<p class="form-hint">แสดง 200 เหตุการณ์ล่าสุด · เวลาไทย · ประวัติแก้ไขหรือลบจากหน้าเว็บไม่ได้</p>'+logs.map(l=>`<details class="history-row"><summary><b>${safe(names[l.action]||l.action)} · ${safe(l.after_data?.payload?.title||l.before_data?.payload?.title||l.after_data?.customer||l.before_data?.customer||(l.entity_table==='lead_followups'?'บันทึกการติดตามลูกค้า':'สิทธิ์สมาชิก'))}</b><small>${safe(l.actor_name)} · ${stamp(l.happened_at)}</small></summary><div class="history-grid"><div>ก่อนเปลี่ยน<div class="snapshot">${snapshot(l.before_data)}</div></div><div>หลังเปลี่ยน<div class="snapshot">${snapshot(l.after_data)}</div></div></div></details>`).join('');if(!logs.length)html+='<p>ยังไม่มีประวัติ</p>';
   }else if(kind==='trash'){
    const deleted=check(await client.from('content_items').select('*').not('deleted_at','is',null).order('deleted_at',{ascending:false}));
    html=deleted.map(r=>`<div class="history-row"><b>${safe(r.payload.title)}</b><small>ลบเมื่อ ${stamp(r.deleted_at)}</small><button class="secondary" data-restore="${r.id}" data-version="${r.version}">กู้คืน</button></div>`).join('')||'<p>ถังขยะว่าง ไม่มีงานที่ถูกลบ</p>';
   }else{
    check(await client.rpc('sync_pending_members'));
    const people=check(await client.from('members').select('*').order('created_at'));
    html=ManagedAccounts.markup(units)+'<p>สมาชิกใหม่จะปรากฏหลังยืนยันอีเมลแล้ว เปิดหน้านี้อีกครั้งเพื่อโหลดรายชื่อใหม่ เลือกหน้าที่และสิทธิ์ก่อนบันทึก การปิดบัญชีจะตัดสิทธิ์ใช้งานและเก็บประวัติงานไว้ บัญชีประจำสาขาเห็นเฉพาะหน่วยย่อยที่กำหนด</p>'+people.map(m=>`<form class="member-row" data-person="${m.user_id}"><b>${safe(m.display_name)}</b><small>${safe(m.username||m.email)}${m.must_change_password?' · ต้องเปลี่ยนรหัสผ่านครั้งแรก':''}</small><label>หน้าที่<select name="role">${Object.entries(roleLabel).map(([r,label])=>`<option value="${r}" ${m.role===r?'selected':''}>${label}</option>`).join('')}</select></label><label>หน่วยย่อย<select name="unit"><option value="">ทุกหน่วย (ผู้ดูแล/การตลาด)</option>${units.map(u=>`<option value="${u.id}" ${u.id===m.unit_id?'selected':''}>${safe(BUS[u.bu_id].short+' · '+u.name)}</option>`).join('')}</select></label><label><input type="checkbox" name="active" ${m.active?'checked':''}>เปิดใช้งาน</label><button class="primary" ${m.user_id===member.user_id?'disabled':''}>บันทึกสิทธิ์</button>${m.active&&m.user_id!==member.user_id?'<button type="button" class="secondary" data-disable-account>ปิดบัญชี</button>':''}</form>`).join('');
   }
   q('#cloud-panel-body').innerHTML=html;
   if(kind==='members')ManagedAccounts.bind(client,()=>panel('members'));
   document.querySelectorAll('[data-restore]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await trash(b.dataset.restore,Number(b.dataset.version),true);await load();render();await panel('trash');toast('กู้คืนงานแล้ว');}catch(e){toast(e.message);b.disabled=false;}});
   q('#cloud-panel-body').querySelectorAll('[data-disable-account]').forEach(button=>button.onclick=async()=>{
    const form=button.closest('[data-person]'),id=form.dataset.person;
    if(member?.role!=='admin'||id===member.user_id||!confirm('ปิดบัญชี '+form.querySelector('b').textContent+'? บัญชีจะเข้าใช้งานไม่ได้ แต่ยังเก็บประวัติงานไว้'))return;
    const controls=[...form.elements].filter(el=>!el.disabled);controls.forEach(el=>el.disabled=true);
    try{const saved=check(await client.from('members').update({active:false}).eq('user_id',id).select().maybeSingle());if(!saved)throw Error('ปิดบัญชีไม่สำเร็จ');if(q('#cloud-panel').open&&q('#cloud-panel-title').textContent==='จัดการบัญชีทีม')await panel('members');toast('ปิดบัญชีแล้ว');}catch(e){toast(e.message);}finally{controls.forEach(el=>el.disabled=false);}
   });
   document.querySelectorAll('[data-person]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();if(member?.role!=='admin'||f.dataset.person===member.user_id)return;const role=f.elements.namedItem('role').value,unit=f.elements.namedItem('unit').value;if(role==='branch'&&!unit){toast('เลือกหน่วยย่อยสำหรับบัญชีประจำสาขา');return;}const button=f.querySelector('button');button.disabled=true;try{const saved=check(await client.from('members').update({role,unit_id:role==='branch'?unit:null,active:role!=='pending'&&f.elements.namedItem('active').checked}).eq('user_id',f.dataset.person).select().maybeSingle());if(!saved)throw Error('ไม่สามารถแก้สิทธิ์บัญชีนี้');toast('บันทึกสิทธิ์และประวัติแล้ว');}catch(e){toast(e.message);}finally{button.disabled=false;}});
  }catch(e){q('#cloud-panel-body').textContent=e.message;}
 }

 let refreshingFiles=null;
 async function refreshFiles(){if(demo||!member?.active||q('.app').hidden)return;if(refreshingFiles)return refreshingFiles;const uid=member.user_id;refreshingFiles=(async()=>{const all=[...tasks.flatMap(t=>t.files||[]),...(q('#editor').open?draftFiles:[])],refs=all.flatMap(f=>[{f,path:f.path,url:'url',expiry:'expiresAt'},{f,path:f.thumbPath,url:'thumbUrl',expiry:'thumbExpiresAt'}]).filter(r=>r.path),paths=[...new Set(refs.filter(r=>!r.f[r.url]||r.f[r.expiry]<Date.now()+300000).map(r=>r.path))];for(const path of paths){const r=await client.storage.from('kc-files').createSignedUrl(path,3600);if(member?.user_id!==uid)return;if(r.error||!r.data?.signedUrl)continue;for(const {f,url,expiry} of refs.filter(x=>x.path===path)){const old=f[url];f[url]=r.data.signedUrl;f[expiry]=Date.now()+3600000;if(old){document.querySelectorAll('img').forEach(img=>{if(img.getAttribute('src')===old){img.src=f[url];img.hidden=false;}});document.querySelectorAll('a').forEach(a=>{if(a.getAttribute('href')===old)a.href=f[url];});}}}})();try{await refreshingFiles;}finally{refreshingFiles=null;}}
 return {demo,boot,save,saveFacebook,insertFacebook,editor,canBackfillThumbnails,backfillThumbnails,scopeUnits,refreshFiles,reloadContent:async()=>{await load();render();},lineReports,saveLineReport,people:()=>people,api:()=>client,units:()=>units};
})();
