const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ctx={URL,crypto:require('node:crypto').webcrypto,TextEncoder};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('public/facebook-results.js','utf8')+'\nthis.fb=FacebookResults;',ctx);
const fb=ctx.fb;
const header='ID โพสต์,ID เพจ,ชื่อเพจ,ชื่อ,เวลาที่เผยแพร่,ลิงก์ถาวร,เป็นโพสต์ที่แชร์หรือไม่,วันที่,ยอดดู,ผู้ชม,ความรู้สึก,ความคิดเห็น,การแชร์,การคลิกทั้งหมด,จำนวนวินาทีที่รับชม';
const row='90071992547409931,123,ร้านตัวอย่าง,"ข้อความ, ""ไทย""\nบรรทัดสอง",11/30/2026 22:40,https://www.facebook.com/reel/42/,0,อายุการใช้งาน,100,80,9,0,2,3,43.7';
const parse=s=>fb.parse('\uFEFF'+header+'\r\n'+s+'\r\n')[0];
const r=parse(row);
assert.equal(r.postId,'90071992547409931');
assert.equal(r.date,'2026-11-30');
assert.equal(r.title,'ข้อความ, "ไทย"\nบรรทัดสอง');
assert.equal(r.metrics.seconds,43.7);
assert.equal(r.metrics.comments,0);
assert.throws(()=>parse(row+'\n'+row),/ซ้ำ/);
assert.throws(()=>parse(row.replace('อายุการใช้งาน','2026-11-30')),/สะสม/);
assert.throws(()=>parse(row.replace('100,80','-1,80')),/ตัวเลข/);
assert.throws(()=>parse(row.replace('facebook.com','facebook.com.fake.test')),/ลิงก์/);
assert.throws(()=>parse(row.replace('11/30','11/31')),/วันที่/);
assert.equal(fb.canonical('https://facebook.com/story.php?id=12&story_fbid=77&ref=abc'),'/12/posts/77');
assert.equal(fb.canonical('https://facebook.com/profile.php?id=45'),'');
const t={id:'task',bu:0,channel:'Facebook',date:r.date,postUrl:'https://m.facebook.com/reel/42?ref=a',ads:{spent:65},organic:{views:10}};
const day='2026-12-12';
const plan=(list,record=r,pool=list)=>fb.match([record],list,pool,[{short:'ร้าน'}])[0];
assert.equal(plan([t]).auto,true);
assert.ok(plan([t],r,[]).blocked);
assert.equal(plan([t],{...r,shared:true}).auto,false);
assert.equal(plan([{...t,postUrl:'',caption:r.title}]).id,'');
assert.equal(plan([t,{...t,id:'copy'}]).id,'');
assert.ok(plan([{...t,channel:'TikTok'}]).blocked);
assert.ok(fb.evaluate(plan([t]),'2026-11-29').stop);
const saved={...t,postUrl:'',facebook:fb.update(t,r,day)};
assert.equal(plan([saved]).auto,true);
assert.ok(fb.evaluate(plan([saved]),day).stop);
assert.ok(fb.evaluate(plan([saved]),'2026-12-11').stop);
assert.ok(plan([saved],{...r,pageId:'567'}).blocked);
const lower=parse(row.replace('100,80','0,'));
assert.ok(fb.evaluate(plan([saved],lower),'2026-12-13').caution);
const next={...saved,facebook:fb.update(saved,lower,'2026-12-13')};
assert.equal(fb.latest(next).metrics.views,0);
assert.equal(fb.latest(next).metrics.viewers,80);
assert.equal(next.facebook.history.length,2);
assert.equal(saved.facebook.history.length,1);
assert.equal(fb.totals(fb.posts([next,next])).views,0);
assert.equal(fb.totals(fb.posts([saved,saved])).views,100);
assert.equal(next.ads.spent,65);
assert.equal(next.organic.views,10);
console.log('PASS Facebook CSV, opaque IDs, cautious matching, duplicate and stale imports, blanks, history and totals');

// Run the real cloud adapter against an in-memory Supabase query, including a stale version.
async function checkCloud(){
 const row={id:t.id,version:4,unit_id:'u',payload:{...t,files:[{path:'u/image'}],extra:'preserve'}};
 const state={tasks:[{...t,version:4}],URLSearchParams,location:{search:''},row};
 const calls=[];
 let stale=false;
 const query={
  from(table){assert.equal(table,'content_items');return this;},
  update(change){this.payload=change.payload;return this;},
  eq(k,v){calls.push([k,v]);return this;},
  is(k,v){calls.push([k,v]);return this;},
  select(){return this;},
  async maybeSingle(){return {data:stale?null:{...row,version:5,payload:this.payload}};}
 };
 state.query=query;
 vm.createContext(state);
 const source=fs.readFileSync('public/cloud.js','utf8').replace('return {demo,boot,save,','member={active:true,user_id:"user"};rows=[row];client=query;return {demo,boot,save,');
 vm.runInContext(source+'\nthis.cloud=KC;',state);
 await state.cloud.saveFacebook(state.tasks[0],saved.facebook);
 assert.deepEqual(calls,[['id','task'],['version',4],['deleted_at',null]]);
 assert.equal(state.tasks[0].version,5);
 assert.equal(query.payload.extra,'preserve');
 assert.equal(query.payload.files[0].path,'u/image');
 assert.equal(query.payload.organic.views,10);
 stale=true;
 await assert.rejects(state.cloud.saveFacebook(state.tasks[0],next.facebook),/แก้ไข/);
 assert.equal(fb.latest(state.tasks[0]).metrics.views,100);
 console.log('PASS cloud version conflict and attachment preservation');
}
checkCloud().catch(e=>{console.error(e);process.exitCode=1;});

// One-to-one Thai matching without Facebook links.
const promo={...r,title:'💚 มื้อพิเศษที่สวนอาหาร ริมน้ำสำหรับทุกครอบครัว! #เพจตัวอย่าง',url:'https://www.facebook.com/example/posts/pfbid123'};
const posted={...t,status:3,publishedDate:r.date,postUrl:'',caption:'มื้อพิเศษที่สวนอาหารริมน้ำ สำหรับทุกครอบครัว'};
const inferred=plan([posted],promo);
assert.equal(inferred.id,posted.id);
assert.ok(inferred.auto&&inferred.inferred);
assert.equal(plan([{...posted,title:'มื้อพิเศษที่สวนอาหารริมน้ำ',caption:''}],promo).auto,true);
assert.equal(plan([{...posted,caption:'มื้อพิเศษที่สวนอาหารริมน้ำ สำหรับทุกครอบครับ'}],promo).auto,true);
assert.equal(plan([{...posted,caption:'โปรโมชั่นอื่น'}],promo).id,'');
assert.equal(plan([posted],{...promo,page:'อีกธุรกิจ'}).id,'');
assert.equal(plan([posted],{...promo,shared:true}).id,'');
assert.equal(plan([{...posted,postUrl:'https://facebook.com/example/posts/another'}],promo).id,'');
assert.equal(plan([{...posted,postUrl:'https://facebook.com/123/posts/'+promo.postId}],promo).auto,true);
assert.equal(plan([{...posted,publishedDate:'2026-11-29'}],promo).id,'');
assert.equal(plan([{...posted,status:5}],promo).choices.length,0);
const duplicate=plan([posted,{...posted,id:'another'}],promo);
assert.equal(duplicate.id,'');
assert.equal(duplicate.suggestions.length,2);
const pair=[promo,{...promo,postId:'777',url:'https://www.facebook.com/reel/77'}];
const conflict=fb.match(pair,[posted],[posted],[{short:'ร้าน'}]);
assert.ok(conflict.every(p=>!p.id));
const linked={...posted,postUrl:pair[1].url};
const prioritized=fb.match(pair,[linked],[linked],[{short:'ร้าน'}]);
assert.equal(prioritized[0].choices.length,0);
assert.equal(prioritized[1].id,linked.id);
assert.equal(plan([{...posted,facebook:fb.update(posted,promo,day)}],promo).auto,true);
console.log('PASS matching without links, Thai copy, competing matches, page/date and explicit link precedence');

const manual={...posted,postUrl:'https://www.facebook.com/share/p/opaque/',publishedDate:'2026-12-01'};
const remembered={...manual,facebook:fb.update(manual,promo,day)};
assert.equal(plan([remembered],promo).auto,true);
assert.equal(plan([{...remembered,postUrl:'https://www.facebook.com/share/p/new/'}],promo).auto,false);

const businesses=[{short:'ร้าน'},{short:'บ้านโฮม'}];
const nov={...promo,pageId:'21',postId:'51',page:'บ้านโฮม สวนอาหาร',date:'2026-11-15'};
const dec={...nov,postId:'52',date:'2026-12-12',url:'https://facebook.com/reel/99'};
const other={...promo,pageId:'22',postId:'53',page:'ร้านตัวอย่าง',date:'2026-11-27',url:'https://facebook.com/reel/98'};
const fileRows=[dec,other,nov];
const task=(id,bu,publishedDate)=>({...posted,id,bu,publishedDate,date:'2026-11-15',caption:''});
const tasks=[
 task('start',1,nov.date),task('end',1,dec.date),task('near',1,'2026-11-16'),
 task('before',1,'2026-11-14'),task('after',1,'2026-12-13'),
 {...task('cross',0,nov.date),relatedBus:[1],caption:nov.title},
 task('other',0,other.date),task('no-date',1,''),
 {...task('wrong-platform',1,nov.date),channel:'TikTok'},
 {...task('actual',1,nov.date),date:'2027-01-01'}
];
const pages=fb.pageScopes(fileRows,tasks,businesses);
assert.equal(pages.get('21').bu,1);
assert.equal(pages.get('21').from,nov.date);
assert.equal(pages.get('21').to,dec.date);
const scoped=()=>fb.match(fileRows,tasks,tasks,businesses,pages);
const [last,single,first]=scoped();
const ids=choices=>Array.from(choices,x=>x.id);
assert.deepEqual(ids(fb.visibleChoices(last)),['end']);
assert.deepEqual(ids(fb.visibleChoices(first)),['start','actual']);
assert.deepEqual(ids(single.choices),['other']);
first.expanded=true;
assert.deepEqual(ids(fb.visibleChoices(first)),['start','actual','near','end']);
assert.ok(first.suggestions.every(s=>s.t.bu===1));
pages.get('21').planned=true;
const withPlans=scoped()[2];
assert.ok(withPlans.choices.some(x=>x.id==='no-date'));
assert.ok(!withPlans.choices.some(x=>x.id==='before'||x.id==='after'));
const ambiguous=[{...nov,page:'ร้านบ้านโฮม'}];
assert.equal(fb.match(ambiguous,tasks,tasks,businesses)[0].choices.length,0);
const wrong=[{...tasks[3],postUrl:nov.url}];
assert.ok(fb.match([nov],wrong,wrong,businesses)[0].blocked);
const linkedElsewhere=[{...tasks[5],postUrl:nov.url}];
assert.ok(fb.match([nov],linkedElsewhere,linkedElsewhere,businesses)[0].blocked);
console.log('PASS per-page BU, inclusive published dates, day-first review, manual expansion and optional planned dates');

async function checkOffPlan(){
 const scope={id:r.pageId,bu:0,units:['A','B'],defaultUnit:'A'};
 const p={r,creating:true,newTitle:fb.defaultTitle(r),unitOverride:'B'};
 const item=await fb.createTask(p,scope,day,[]);
 const batch=(row,current)=>fb.batchRows([row],current,new Map([[r.pageId,scope]]),'2026-12-14')[0];
 assert.equal(batch(r,[t]).creating,true);
 assert.ok(batch(lower,[item]).skip);
 assert.ok(batch({...r,url:r.url+'?ref=changed'},[item]).skip);
 const more={...r,metrics:{...r.metrics,views:101,average:3}};
 const timed={...item,facebook:fb.update(item,{...r,metrics:{...r.metrics,average:5}},day)};
 assert.equal(batch(more,[timed]).skip,undefined);
 assert.equal(batch(more,[timed]).id,item.id);
 assert.equal(item.title,'ข้อความ, "ไทย"');
 assert.equal(item.caption,r.title);
 assert.equal(item.unit,'B');
 assert.equal(item.status,3);
 assert.equal(item.date,r.date);
 assert.equal(item.publishedDate,r.date);
 assert.equal(item.channel,'Facebook');
 assert.equal(item.postUrl,r.url);
 assert.equal(item.facebookImport.time,r.time);
 assert.equal(item.facebook.history.length,1);
 assert.equal(fb.latest(item).metrics.views,100);
 assert.equal(item.ads.enabled,false);
 assert.equal(item.organic.views,undefined);
 assert.equal((await fb.createTask({...p,unitOverride:'A'},scope,day,[])).id,item.id);
 assert.equal(fb.canCreate(plan([item])),false);
 assert.equal(fb.canCreate(plan([t])),false);
 assert.equal(plan([item]).auto,true);
 assert.ok(fb.evaluate(plan([item]),day).stop);
 const higher=parse(row.replace('100,80','145,100'));
 const again=plan([item],higher);
 assert.equal(again.id,item.id);
 const updated=fb.update(item,higher,'2026-12-13');
 assert.equal(updated.history.length,2);
 assert.equal(updated.history[1].metrics.views,145);
 await assert.rejects(fb.createTask(p,scope,day,[item]),/พบโพสต์/);
 assert.equal((await fb.createTask(p,scope,day,[t])).id,item.id); // a URL in a plan is independent
 await assert.rejects(fb.createTask({...p,exact:true},scope,day,[]),/ตรวจ BU/);
 await assert.rejects(fb.createTask({...p,unitOverride:'C'},scope,day,[]),/หน่วยงาน/);
 await assert.rejects(fb.createTask(p,scope,'2026-11-25',[]),/วันโพสต์/);
 const state={tasks:[],URLSearchParams,location:{search:''},FacebookResults:fb,adDefaults:x=>x};
 let inserts=0,fail=false;
 state.query={
  from(table){assert.equal(table,'content_items');return this;},
  insert(value){inserts++;assert.equal(value.unit_id,'unitB');assert.equal(value.payload.facebook.postId,r.postId);this.value=value;return this;},
  select(){return this;},
  async single(){return fail?{error:{code:'23505'}}:{data:{...this.value,version:1}};}
 };
 vm.createContext(state);
 const code=fs.readFileSync('public/cloud.js','utf8').replace('return {demo,boot,save,','member={active:true,user_id:"u"};units=[{bu_id:0,name:"B",id:"unitB"}];client=query;return {demo,boot,save,');
 vm.runInContext(code+'\nthis.cloud=KC;',state);
 await assert.rejects(state.cloud.insertFacebook({...item,unit:'A'}),/สิทธิ์/);
 fail=true;
 await assert.rejects(state.cloud.insertFacebook(item),/อยู่แล้ว/);
 assert.equal(state.tasks.length,0);
 fail=false;
 await state.cloud.insertFacebook(item);
 assert.equal(state.tasks.length,1);
 assert.equal(state.tasks[0].version,1);
 await assert.rejects(state.cloud.insertFacebook(item),/อยู่แล้ว/);
 assert.equal(inserts,2);
 console.log('PASS off-plan insert, first metrics, unit checks, conflicts, re-import and subsequent update');
}
checkOffPlan().catch(e=>{console.error(e);process.exitCode=1;});
