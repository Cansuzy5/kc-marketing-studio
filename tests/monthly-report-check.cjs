const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const BUS=[{short:'KCH',units:['วัสดุ']},{short:'KCP',units:['สาขา']}];
const tasks=[
 {id:'1',title:'หนึ่ง',bu:0,unit:'วัสดุ',status:3,date:'2026-11-01',publishedDate:'2026-11-04',channel:'Facebook',organic:{views:100,replies:0,comments:null,clicks:4},ads:{enabled:true,phase:"จบแล้ว",startDate:"2026-11-04",endDate:"2026-11-06",views:50,replies:2,spent:25,clicks:null}},
 {id:'2',title:'สอง',bu:1,unit:'สาขา',status:3,date:'2026-11-08',publishedDate:'2026-11-09',channel:'TikTok',organic:{views:null,replies:null},ads:{enabled:false}},
 {id:'3',title:'ไม่มีวันโพสต์',bu:0,unit:'วัสดุ',status:3,date:'2026-11-10',channel:'Facebook',organic:{views:99}},
 {id:'4',title:'เดือนก่อน',bu:0,unit:'วัสดุ',status:3,date:'2026-10-01',publishedDate:'2026-10-12',channel:'Facebook',organic:{views:300}},
 {id:'5',title:'ยิงข้ามเดือน',bu:1,unit:'สาขา',status:3,date:'2026-10-12',publishedDate:'2026-10-12',channel:'Facebook',ads:{enabled:true,phase:'จบแล้ว',startDate:'2026-10-20',endDate:'2026-11-05',views:80,replies:4,spent:40,clicks:8}},
 {id:'6',title:'ยังไม่กรอกงบ',bu:1,unit:'สาขา',status:1,date:'2026-11-13',channel:'Facebook',ads:{enabled:true,phase:'จบแล้ว',startDate:'2026-11-13',endDate:'2026-11-20',views:120,replies:10,spent:null,clicks:3}}
];
const context={calendarToday:()=>"2026-12-14",tasks,BUS,contentBus:t=>[t.bu],matchesBranch:(t,b,u)=>t.bu===b&&t.unit===u,uniqueContents:list=>list};
vm.createContext(context);for(const name of ["ads","overview"])vm.runInContext(fs.readFileSync("public/"+name+".js","utf8"),context);vm.runInContext(fs.readFileSync('public/monthly-report.js','utf8')+'\nthis.report=MonthlyReport;',context);
const all=context.report.dataFor('2026-11','all','all');
assert.equal(all.posts.length,3);assert.equal(all.missing,2);assert.equal(all.totals.organicViews,199);assert.equal(all.totals.adsViews,250);assert.equal(all.totals.organicReplies,0);assert.equal(all.totals.spent,65);
assert.equal(all.totals.comments,null);assert.equal(all.byBu[0].count,2);
const one=context.report.dataFor('2026-11','0','วัสดุ');assert.equal(one.posts.length,2);
const slide=context.report.slideData('2026-11','all','all');assert.equal(slide.ads.length,3);assert.equal(slide.organic.length,2);assert.equal(slide.spend,65);assert.equal(slide.replies,16);assert.equal(slide.costCoverage,2);assert.equal(slide.cpr,65/6);
console.log('PASS monthly report: published month, scope, null vs zero, organic/ads separation and missing dates');
