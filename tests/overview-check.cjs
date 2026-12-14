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
const groups=unify([manual,imported,{...base,id:'blank',ads:{enabled:true,approved:200},organic:{views:null}},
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
