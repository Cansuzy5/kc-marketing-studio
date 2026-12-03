const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const BUS=[{short:'KCH',units:['?????']},{short:'KCP',units:['????']}];
const tasks=[
 {id:'1',title:'?????',bu:0,unit:'?????',status:3,date:'2026-11-01',publishedDate:'2026-11-04',channel:'Facebook',organic:{views:100,replies:0,comments:null,clicks:4},ads:{enabled:true,views:50,replies:2,spent:25,clicks:null}},
 {id:'2',title:'???',bu:1,unit:'????',status:3,date:'2026-11-08',publishedDate:'2026-11-09',channel:'TikTok',organic:{views:null,replies:null},ads:{enabled:false}},
 {id:'3',title:'?????????????',bu:0,unit:'?????',status:3,date:'2026-11-10',channel:'Facebook',organic:{views:99}},
 {id:'4',title:'?????????',bu:0,unit:'?????',status:3,date:'2026-10-01',publishedDate:'2026-10-12',channel:'Facebook',organic:{views:300}}
];
const context={tasks,BUS,contentBus:t=>[t.bu],matchesBranch:(t,b,u)=>t.bu===b&&t.unit===u,uniqueContents:list=>list};
vm.createContext(context);vm.runInContext(fs.readFileSync('public/monthly-report.js','utf8')+'\nthis.report=MonthlyReport;',context);
const all=context.report.dataFor('2026-11','all','all');
assert.equal(all.posts.length,2);assert.equal(all.missing,1);assert.equal(all.totals.organicViews,100);assert.equal(all.totals.adsViews,50);assert.equal(all.totals.organicReplies,0);assert.equal(all.totals.spent,25);
assert.equal(all.totals.comments,null);assert.equal(all.byBu[0].count,1);
const one=context.report.dataFor('2026-11','0','?????');assert.equal(one.posts.length,1);
console.log('PASS monthly report: published month, scope, null vs zero, organic/ads separation and missing dates');

