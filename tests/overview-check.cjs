const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const ctx={URL,console};
vm.createContext(ctx);
for(const name of ['facebook-results','overview'])vm.runInContext(fs.readFileSync('public/'+name+'.js','utf8'),ctx);
const {unify,project,summary,period,between}=vm.runInContext('MarketingOverview',ctx);
const base={bu:0,status:3,date:'2026-12-01',channel:'Facebook',title:'Same title'};
const url='https://www.facebook.com/12/posts/12345';
const imported={...base,id:'file',facebookImport:{unplanned:true},facebook:{pageId:'12',postId:'12345',url,published:'2026-12-05',history:[
 {asOf:'2026-12-05',metrics:{views:50}},{asOf:'2026-12-07',metrics:{views:100,clicks:0,comments:3,shares:2,reactions:6}}
]}};
const manual={...base,id:'manual',postUrl:url+'?ref=1',organic:{views:90,clicks:2},ads:{enabled:true,views:30,spent:120,replies:6,clicks:4,impressions:80}};
assert.equal(unify([manual,imported]).length,2); // unplanned imports cannot complete a plan by URL
const linked={...imported,facebookImport:undefined}; // historical linked records still deduplicate
const groups=unify([manual,linked,{...base,id:'blank',ads:{enabled:true,approved:200},organic:{views:null}},
 {...base,id:'zero',organic:{views:0}},{...base,id:'partial',ads:{enabled:true,spent:200}},
 {...base,id:'cancelled',status:5,organic:{views:999}},{...base,id:'removed',deleted_at:'now',organic:{views:999}}]);
const rows=project(groups,'all','all',new Map([['manual',2]])),s=summary(rows);
assert.equal(rows.length,3);assert.equal(s.views,100);assert.equal(s.clicks,0);assert.equal(s.leads,2);
assert.equal(s.engagement,11);assert.equal(s.spent,320);assert.equal(s.cpr,20);assert.equal(s.ctr,5);assert.equal(s.cpc,30);
assert.equal(s.reach,null);assert.equal(rows[0].date,'2026-12-05');
assert.equal(summary(project(groups,'ads')).views,30);
assert.equal(summary(project(groups,'organic')).views,90);
assert.equal(summary(project(groups,'file')).posts,1);
assert.equal(summary(project(groups,'all','TikTok')).spent,null);
assert.equal(summary(project(unify([{...base,id:'1',ads:{enabled:true,spent:0,replies:0}}]))).cpr,null);
assert.equal(between(rows,'2026-12-05','2026-12-05').length,1);
assert.equal(period('2026-01').prevStart,'2025-12-01');
assert.equal(period('2024-02').to,'2024-02-29');
assert.equal(period('','2026-12-01','2026-12-06').prevStart,'2026-11-25');
console.log('PASS: measured posts only, dedup, attribution, blank vs zero, paired costs, channel, periods');

const sheet=[['ID โพสต์','ID เพจ','ชื่อเพจ','ชื่อ','เวลาที่เผยแพร่','ลิงก์ถาวร','เป็นโพสต์ที่แชร์หรือไม่','วันที่','ยอดดู','ผู้ชม','ความรู้สึก','ความคิดเห็น','การแชร์','การคลิกทั้งหมด'],
 ['90071992547409931','123','KC','โพสต์, ทดสอบ','2026-12-01',url,'0','อายุการใช้งาน',100,'',1,2,3,0]];
ctx.XLSX={read:()=>({Sheets:{a:{'!ref':'A1:N2'}},SheetNames:['a']}),utils:{
 decode_range:()=>({e:{r:1,c:13}}),sheet_to_json:()=>sheet,book_new:()=>({}),
 aoa_to_sheet:values=>({values}),book_append_sheet:(b,w,k)=>{b[k]=w.values;}
},writeFile:book=>ctx.output=book};
const parseExcel=vm.runInContext('FacebookResults.parseExcel',ctx);
assert.equal(parseExcel()[0].postId,'90071992547409931');
assert.equal(parseExcel()[0].metrics.clicks,0);
sheet[1][0]=90071992547409930;
assert.throws(()=>parseExcel(),/ปัดเศษ/);
ctx.BUS=[{short:'KCH'}];
vm.runInContext('MarketingOverview',ctx).exportRows(rows,false);
assert.equal(ctx.output['ผลรายโพสต์'].length,4);
assert.equal(ctx.output['สรุป'][1][3],100);
console.log('PASS Excel mapping, unsafe numeric ID rejection and output matrix');

vm.runInContext(fs.readFileSync('public/ads.js','utf8'),ctx);
const {dashboard}=vm.runInContext('MarketingOverview',ctx);
const dec=period('2026-12');
const campaigns=[
 ['home',2,'12-03','12-03','12-06',165.02,5251,4,497],
 ['corp1',3,'11-27','11-28','12-02',199.76,4921,12,50],
 ['corp2',3,'11-30','11-30','12-04',199.57,6562,16,81],
 ['waitingAd',3,'11-21','11-21','',null,null,null,null]
].map(([id,bu,d,a,b,spent,views,replies,clicks])=>({...base,id,bu,date:'2026-'+d,publishedDate:'2026-'+d,
 ads:{enabled:true,phase:b?'จบแล้ว':'กำลังยิง',approved:200,startDate:'2026-'+a,endDate:b?'2026-'+b:'',spent,views,replies,clicks}}));
const input=[...campaigns,{...campaigns[1]},{...base,id:'draft',status:2},{...base,id:'blank'},{...base,id:'zero',organic:{views:0}},
 {...campaigns[0],id:'invalid',ads:{...campaigns[0].ads,startDate:''}},
 {...campaigns[0],id:'void',status:5},{...campaigns[0],id:'trash',deleted_at:'today'}];
const model=p=>dashboard(input,p,'2026-12-14'),m=model(dec);
assert.equal(m.ads.counted.length,4);assert.equal(m.ads.measured.length,3);assert.equal(m.ads.cross.length,3);
assert.equal(m.ads.approved,800);assert.equal(m.ads.balance,null);assert.equal(m.ads.undated,1);
assert.equal(m.ads.spent.toFixed(2),'564.35');assert.equal(m.ads.cost.toFixed(2),'17.64');
const x=summary(m.adRows);assert.equal(x.views,16734);assert.equal(x.replies,32);assert.equal(x.clicks,628);
assert.equal(m.waiting.length,1);assert.equal(m.pending.length,1);assert.equal(m.published.length,4);
assert.equal(m.posts.some(r=>r.t.id==='corp1'),false);
assert.equal(model(period('2026-11')).ads.spent.toFixed(2),'399.33');
assert.equal(model(period('','2026-11-01','2026-12-31')).ads.spent.toFixed(2),'564.35');
assert.equal(dashboard(input,dec,'2026-12-14','TikTok').ads.spent,null);
assert.equal(dashboard(campaigns.slice(0,3),dec,'2026-12-14').ads.balance.toFixed(2),'35.65');
console.log('PASS December: dates, partial data, shared cost, overlap counted once, publication vs ad window');

ctx.calendarToday=()=> '2026-12-14';
ctx.BUS=[{short:'A'},{short:'B'},{short:'Home'},{short:'KCC'}];
vm.runInContext('MarketingOverview',ctx).exportRows(m.posts,false,m);
const report=ctx.output['สรุปงบตามช่วงยิง'];
assert.equal(report[3][5].toFixed(2),'564.35');assert.equal(report[3][6],null);
assert.equal(report.find(row=>row[0]==='KCC')[5].toFixed(2),'399.33');
assert.equal(ctx.output['โฆษณาตามช่วงยิง'].length,6);
console.log('PASS Excel ad breakdown agrees with December totals and preserves unknown balance');

assert.equal(m.ads.crossSpent.toFixed(2),'399.33');
const manualPlan={...manual,status:1,organic:{views:90},ads:{enabled:false}};
const split=dashboard([manualPlan,imported],dec,'2026-12-14');
assert.equal(split.pending.length,1);
assert.equal(split.published.length,1);
const sources=vm.runInContext('MarketingOverview',ctx).sourceTotals(split.posts);
assert.equal(sources.file,100);
assert.equal(sources.manual,90);
assert.equal(sources.ads,null);
assert.equal(summary(split.posts).views,190);
console.log('PASS standalone Facebook and plan totals, shared link, cross-period spend');
