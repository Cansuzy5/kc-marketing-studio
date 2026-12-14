'use strict';
const MonthlyReport=(()=>{
 const W=1400,H=1900,TH='"IBM Plex Sans Thai",Tahoma,sans-serif';
 const palette={ink:'#153e39',green:'#164e46',mint:'#e7f4ed',teal:'#33a587',coral:'#ee8b70',peach:'#fff0e8',blue:'#dceef2',paper:'#f5f8f6',muted:'#68817b',line:'#dce7e2'};
 let dialog,canvas,monthInput,buInput,unitInput,layoutInput,typeInput,message,ready=false,page=1;
 const number=v=>typeof v==='number'&&Number.isFinite(v);
 const sum=(list,key)=>{const a=list.map(t=>key(t)).filter(number);return a.length?a.reduce((x,y)=>x+y,0):null;};
 const fmt=(v,currency=false)=>v===null?'—':(currency?'฿':'')+v.toLocaleString('th-TH',{maximumFractionDigits:currency?2:0});
 const date=t=>t.publishedDate||(t.status===3?t.date||'':'');
 const periodLabel=m=>new Date(m+'-01T12:00:00').toLocaleDateString('th-TH',{month:'long',year:'numeric'});
 const previousMonth=m=>{const [y,mo]=m.split('-').map(Number);const d=new Date(Date.UTC(y,mo-2,1));return d.toISOString().slice(0,7);};
 const trend=(now,prior)=>number(now)&&number(prior)&&prior>0?`${now>=prior?'+':''}${((now-prior)/prior*100).toFixed(1)}% จากเดือนก่อน`:'ยังไม่มีฐานเปรียบเทียบ';
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const measured=m=>['views','viewers','clicks','comments','shares','reactions','replies','spent','reach','impressions'].some(k=>number(m?.[k]));
 const hasResults=t=>measured(t.organic)||(t.ads?.enabled&&measured(t.ads));
 function dataFor(month,bu,unit){
  const scoped=tasks.filter(t=>!t.deleted_at&&(bu==='all'||contentBus(t).includes(Number(bu)))&&(unit==='all'||(bu==='all'?t.unit===unit:matchesBranch(t,Number(bu),unit))));
  const posts=scoped.filter(t=>date(t).startsWith(month)&&t.status===3&&hasResults(t));
  const missing=posts.filter(t=>t.status===3&&!t.publishedDate&&t.date?.startsWith(month)).length;
  const organic=k=>sum(posts,t=>t.organic?.[k]);
  const paid=posts.filter(t=>t.ads?.enabled);
  const ads=k=>sum(paid,t=>t.ads?.[k]);
  const totals={posts:posts.length,contents:uniqueContents(posts).length,organicViews:organic('views'),organicReplies:organic('replies'),adsViews:ads('views'),adsReplies:ads('replies'),spent:ads('spent'),comments:sum(posts,t=>number(t.organic?.comments)||number(t.ads?.comments)?(t.organic?.comments||0)+(t.ads?.comments||0):null),clicks:sum(posts,t=>number(t.organic?.clicks)||number(t.ads?.clicks)?(t.organic?.clicks||0)+(t.ads?.clicks||0):null)};
  const byBu=BUS.map((b,i)=>({label:b.short,count:posts.filter(t=>t.bu===i).length,views:sum(posts.filter(t=>t.bu===i),t=>number(t.organic?.views)||number(t.ads?.views)?(t.organic?.views||0)+(t.ads?.views||0):null),spent:adsFor(posts.filter(t=>t.bu===i),'spent')}));
  const byChannel=[...new Set(posts.map(t=>t.channel))].map(channel=>({label:channel,count:posts.filter(t=>t.channel===channel).length,views:sum(posts.filter(t=>t.channel===channel),t=>number(t.organic?.views)||number(t.ads?.views)?(t.organic?.views||0)+(t.ads?.views||0):null)})).sort((a,b)=>(b.views||0)-(a.views||0));
  const top=posts.map(t=>({title:t.title,bu:BUS[t.bu]?.short||'',channel:t.channel,organic:t.organic?.views??null,ads:t.ads?.enabled?t.ads.views??null:null,views:number(t.organic?.views)||number(t.ads?.views)?(t.organic?.views||0)+(t.ads?.views||0):null})).sort((a,b)=>(b.views||-1)-(a.views||-1)).slice(0,5);
  return {posts,paid,missing,totals,byBu,byChannel,top};
 }
 function adsFor(list,k){return sum(list.filter(t=>t.ads?.enabled),t=>t.ads?.[k]);}
 function slideData(month,bu,unit){
  const scoped=tasks.filter(t=>!t.deleted_at&&(bu==='all'||contentBus(t).includes(Number(bu)))&&(unit==='all'||(bu==='all'?t.unit===unit:matchesBranch(t,Number(bu),unit))));
  const organic=scoped.filter(t=>t.status===3&&date(t).startsWith(month)&&hasResults(t));
  const end=month+'-31',today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'});
  const ads=scoped.filter(t=>{if(!t.ads?.enabled||!measured(t.ads)||t.ads.phase==='วางแผน')return false;const start=t.ads.startDate||date(t);const stop=t.ads.endDate||(t.ads.phase==='กำลังยิง'?today:t.ads.updated||start);return start&&start<=end&&stop>=month+'-01';});
  const metric=(rows,source,key)=>sum(rows,t=>t[source]?.[key]);
  const spend=metric(ads,'ads','spent'),replies=metric(ads,'ads','replies');
  const matched=ads.filter(t=>number(t.ads?.spent)&&number(t.ads?.replies));
  const matchedReplies=metric(matched,'ads','replies');
  const cost=rows=>{const paired=rows.filter(t=>number(t.ads?.spent)&&number(t.ads?.replies)),r=metric(paired,'ads','replies');return r>0?metric(paired,'ads','spent')/r:null;};
  const byBu=BUS.map((b,i)=>{const rows=ads.filter(t=>t.bu===i);return {label:b.short,spent:metric(rows,'ads','spent'),replies:metric(rows,'ads','replies'),views:metric(rows,'ads','views'),clicks:metric(rows,'ads','clicks'),cpr:cost(rows),count:rows.length};});
  const top=ads.map(t=>({title:t.title,bu:BUS[t.bu]?.short||'',channel:t.channel,replies:t.ads?.replies??null,spent:t.ads?.spent??null,views:t.ads?.views??null,clicks:t.ads?.clicks??null,cpr:number(t.ads?.spent)&&number(t.ads?.replies)&&t.ads.replies>0?t.ads.spent/t.ads.replies:null})).sort((a,b)=>(b.replies??-1)-(a.replies??-1)).slice(0,8);
  return {ads,organic,spend,replies,views:metric(ads,'ads','views'),clicks:metric(ads,'ads','clicks'),cpr:matchedReplies>0?metric(matched,'ads','spent')/matchedReplies:null,costCoverage:matched.length,organicViews:metric(organic,'organic','views'),organicReplies:metric(organic,'organic','replies'),organicClicks:metric(organic,'organic','clicks'),byBu,top,missingDates:ads.filter(t=>!t.ads.startDate).length};
 }
 function rect(ctx,x,y,w,h,color,r=0){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
 function text(ctx,value,x,y,size=24,color=palette.ink,weight=400,max){ctx.fillStyle=color;ctx.font=`${weight} ${size}px ${TH}`;ctx.fillText(String(value),x,y,max);}
 function fit(ctx,value,maxWidth,size=23){ctx.font=`500 ${size}px ${TH}`;let s=String(value);while(s.length>3&&ctx.measureText(s).width>maxWidth)s=s.slice(0,-2);return s===value?s:s+'…';}
 function card(ctx,x,y,w,label,value,note,color){rect(ctx,x,y,w,180,color,20);rect(ctx,x+20,y+26,8,48,palette.green,4);text(ctx,label,x+42,y+57,23,palette.ink,600);text(ctx,value,x+30,y+119,46,palette.ink,700);text(ctx,note,x+30,y+155,18,palette.muted);}
 function bars(ctx,items,x,y,w,title,color){rect(ctx,x,y,w,360,'#fff',18);text(ctx,title,x+28,y+50,27,palette.ink,700);const max=Math.max(...items.map(r=>r.views||0),1);items.slice(0,5).forEach((r,i)=>{let yy=y+102+i*49;text(ctx,fit(ctx,r.label,150,20),x+28,yy,20,palette.ink,500);rect(ctx,x+190,yy-24,w-330,25,palette.paper,8);if(r.views!==null)rect(ctx,x+190,yy-24,Math.max(3,(w-330)*r.views/max),25,color,8);text(ctx,fmt(r.views),x+w-128,yy,19,palette.ink,600);});if(!items.length)text(ctx,'ยังไม่มีข้อมูลในเดือนนี้',x+28,y+150,22,palette.muted);}
 function draw(model,prior,month,scope){
  const ctx=canvas.getContext('2d');canvas.width=W;canvas.height=H;ctx.fillStyle=palette.paper;ctx.fillRect(0,0,W,H);
  rect(ctx,0,0,W,240,palette.green);rect(ctx,0,226,W,14,palette.coral);text(ctx,'KC  |  MARKETING STUDIO',70,90,37,'#fff',700);text(ctx,'MONTHLY PERFORMANCE REPORT',70,157,43,'#fff',700);text(ctx,periodLabel(month)+'  ·  '+scope,70,210,25,'#d3eae0');
  const t=model.totals,p=prior.totals;card(ctx,60,282,305,'โพสต์เผยแพร่',fmt(t.posts),trend(t.posts,p.posts),palette.mint);card(ctx,385,282,305,'ยอดดู Organic',fmt(t.organicViews),trend(t.organicViews,p.organicViews),palette.blue);card(ctx,710,282,305,'ยอดดู Ads',fmt(t.adsViews),trend(t.adsViews,p.adsViews),palette.peach);card(ctx,1035,282,305,'ใช้โฆษณา',fmt(t.spent,true),trend(t.spent,p.spent),palette.mint);
  text(ctx,'ภาพรวมการตอบรับ',70,535,32,palette.ink,700);rect(ctx,60,562,1280,143,'#fff',18);
  [['Organic ตอบกลับ',t.organicReplies,palette.teal],['Ads ตอบกลับ',t.adsReplies,palette.coral],['คอมเมนต์รวม',t.comments,palette.teal],['คลิกรวม',t.clicks,palette.coral]].forEach(([label,value,color],i)=>{let x=85+i*320;rect(ctx,x,590,8,72,color,4);text(ctx,label,x+24,618,21,palette.muted,600);text(ctx,fmt(value),x+24,665,32,palette.ink,700);});
  bars(ctx,model.byBu,60,750,620,'ผลงานตาม BU · ยอดดูที่กรอก',palette.teal);bars(ctx,model.byChannel,710,750,630,'ช่องทางที่ได้ผล · ยอดดูที่กรอก',palette.coral);
  rect(ctx,60,1150,1280,427,'#fff',18);text(ctx,'คอนเทนต์เด่นประจำเดือน',90,1204,30,palette.ink,700);rect(ctx,87,1232,1226,48,palette.mint,8);text(ctx,'หัวข้อ / BU / ช่องทาง',105,1264,20,palette.ink,600);text(ctx,'Organic',980,1264,20,palette.ink,600);text(ctx,'Ads',1155,1264,20,palette.ink,600);
  model.top.forEach((r,i)=>{const y=1320+i*49;text(ctx,`${i+1}. ${fit(ctx,r.title,645,20)}`,105,y,20,palette.ink,600);text(ctx,fit(ctx,r.bu+' · '+r.channel,170,18),735,y,18,palette.muted);text(ctx,fmt(r.organic),980,y,20,palette.ink);text(ctx,fmt(r.ads),1155,y,20,palette.ink);if(i<4)rect(ctx,105,y+14,1180,1,palette.line);});
  if(!model.top.length)text(ctx,'ยังไม่มีโพสต์ที่บันทึกวันเผยแพร่จริงในเดือนนี้',105,1340,23,palette.muted);
  rect(ctx,60,1616,1280,184,palette.blue,18);text(ctx,'หมายเหตุการอ่านรายงาน',88,1660,25,palette.ink,700);text(ctx,'ยอด Organic และ Ads แสดงแยกกัน · “—” หมายถึงยังไม่รายงาน',88,1703,21,palette.ink);text(ctx,'ยอดดูและงบโฆษณาเป็นยอดสะสมของโพสต์ที่เผยแพร่ในเดือนนี้ ไม่ใช่ยอดที่เกิดเฉพาะเดือน',88,1741,19,palette.muted);text(ctx,`โพสต์ที่ยังไม่กรอกวันจริงและใช้วันที่กำหนดโพสต์แทน: ${model.missing} รายการ`,88,1773,19,palette.muted);
  text(ctx,'KC MARKETING STUDIO  •  ข้อมูลตามที่ทีมบันทึกในระบบ',60,1850,19,palette.muted);text(ctx,'หน้า 1 / 1',1260,1850,19,palette.muted);
 }
 function slideKpi(ctx,x,y,w,label,value,accent,note){rect(ctx,x,y,w,142,'#fff',18);rect(ctx,x,y,9,142,accent,4);text(ctx,label,x+28,y+43,25,palette.muted,600);text(ctx,value,x+28,y+103,48,palette.ink,700);if(note)text(ctx,note,x+28,y+128,16,palette.muted);}
 function slideHeader(ctx,month,scope,title){rect(ctx,0,0,1920,230,palette.green);rect(ctx,0,220,1920,10,palette.teal);rect(ctx,1640,0,280,220,'#1b6557');text(ctx,'KC  |  MARKETING STUDIO',78,89,37,'#fff',700);text(ctx,title,78,159,51,'#fff',700);text(ctx,periodLabel(month)+'  ·  '+scope,80,207,26,'#d7efe5');}
 function slideBars(ctx,rows,x,y,w,h,metric,title,color){rect(ctx,x,y,w,h,'#fff',20);text(ctx,title,x+34,y+57,31,palette.ink,700);const max=Math.max(...rows.map(r=>r[metric]||0),1),compact=h<400,step=compact?55:89;rows.filter(r=>r.count).slice(0,4).forEach((r,i)=>{const yy=y+111+i*step;text(ctx,fit(ctx,r.label,180,compact?20:25),x+35,yy+8,compact?20:25,palette.ink,600);rect(ctx,x+220,yy-20,w-400,compact?26:37,palette.paper,10);if(number(r[metric]))rect(ctx,x+220,yy-20,Math.max(4,(w-400)*r[metric]/max),compact?26:37,color,10);text(ctx,fmt(r[metric]),x+w-145,yy+8,compact?21:27,palette.ink,700);});if(!rows.some(r=>r.count))text(ctx,'ยังไม่มีข้อมูล Ads ในเดือนนี้',x+35,y+165,27,palette.muted);}
 function drawSlide(model,month,scope,type,currentPage=1){
  if(currentPage===2)return drawBuSlide(model,month,scope,type);
  if(currentPage===3)return drawDetailSlide(model,month,scope,type);
  const ctx=canvas.getContext('2d');canvas.width=1920;canvas.height=1080;rect(ctx,0,0,1920,1080,palette.paper);slideHeader(ctx,month,scope,type==='ads'?'ผลการยิงโฆษณาประจำเดือน':'ภาพรวมผลการตลาดประจำเดือน');
  if(type==='ads'){
   slideKpi(ctx,70,270,340,'งบโฆษณาที่กรอก',fmt(model.spend,true),palette.coral);slideKpi(ctx,430,270,340,'ยอดดู Ads',fmt(model.views),palette.teal);slideKpi(ctx,790,270,340,'การตอบกลับ',fmt(model.replies),palette.coral);slideKpi(ctx,1150,270,340,'คลิก',fmt(model.clicks),palette.teal);slideKpi(ctx,1510,270,340,'ต้นทุน/ตอบกลับ',fmt(model.cpr,true),palette.coral,`ข้อมูลครบ ${model.costCoverage}/${model.ads.length} โพสต์`);
   slideBars(ctx,model.byBu,70,445,1070,465,'replies','ผลตอบกลับ Ads ตาม BU',palette.coral);
   rect(ctx,1170,445,680,465,'#fff',20);text(ctx,'สัดส่วนงบ Ads ตาม BU',1205,502,31,palette.ink,700);
   const shares=model.byBu.filter(r=>number(r.spent)&&r.spent>0),total=shares.reduce((n,r)=>n+r.spent,0),colors=[palette.coral,palette.teal,'#8bd9b1','#94b6ce'];let angle=-Math.PI/2;
   if(total){shares.forEach((r,i)=>{const end=angle+r.spent/total*Math.PI*2;ctx.beginPath();ctx.arc(1375,697,145,angle,end);ctx.arc(1375,697,91,end,angle,true);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();angle=end;});}else{ctx.beginPath();ctx.arc(1375,697,145,0,Math.PI*2);ctx.arc(1375,697,91,0,Math.PI*2,true);ctx.fillStyle=palette.line;ctx.fill();}
   text(ctx,fmt(model.spend,true),1300,707,35,palette.ink,700);text(ctx,'งบที่กรอก',1320,740,20,palette.muted);
   shares.slice(0,4).forEach((r,i)=>{const y=605+i*67;rect(ctx,1553,y-18,19,19,colors[i%colors.length],5);text(ctx,fit(ctx,r.label,130,21),1587,y,21,palette.ink,600);text(ctx,`${(r.spent/total*100).toFixed(0)}%`,1740,y,22,palette.ink,700);});if(!shares.length)text(ctx,'ยังไม่มีข้อมูลงบ',1560,660,22,palette.muted);
   rect(ctx,70,935,1780,84,palette.mint,16);text(ctx,`Ads ที่เข้าช่วงยิง ${model.ads.length} โพสต์  ·  BU ที่ตอบกลับสูงสุด: ${[...model.byBu].sort((a,b)=>(b.replies||0)-(a.replies||0))[0]?.replies!=null?[...model.byBu].sort((a,b)=>(b.replies||0)-(a.replies||0))[0].label:'—'}`,100,987,27,palette.ink,600);
  }else{
   rect(ctx,70,267,1780,170,palette.peach,20);rect(ctx,70,267,210,170,palette.coral,20);text(ctx,'ADS',116,353,49,'#fff',700);text(ctx,'ใช้จ่าย',310,324,23,palette.muted);text(ctx,fmt(model.spend,true),310,386,43,palette.ink,700);text(ctx,'ยอดดู',660,324,23,palette.muted);text(ctx,fmt(model.views),660,386,43,palette.ink,700);text(ctx,'ตอบกลับ',1000,324,23,palette.muted);text(ctx,fmt(model.replies),1000,386,43,palette.ink,700);text(ctx,'คลิก',1310,324,23,palette.muted);text(ctx,fmt(model.clicks),1310,386,43,palette.ink,700);text(ctx,'ต้นทุน/ตอบกลับ',1570,324,22,palette.muted);text(ctx,fmt(model.cpr,true),1570,386,40,palette.ink,700);text(ctx,`ครบ ${model.costCoverage}/${model.ads.length} โพสต์`,1570,416,17,palette.muted);
   rect(ctx,70,458,1780,133,palette.mint,20);rect(ctx,70,458,210,133,palette.teal,20);text(ctx,'ORGANIC',100,540,32,'#fff',700);text(ctx,'โพสต์เผยแพร่',310,505,22,palette.muted);text(ctx,fmt(model.organic.length),310,558,39,palette.ink,700);text(ctx,'ยอดดู',660,505,22,palette.muted);text(ctx,fmt(model.organicViews),660,558,39,palette.ink,700);text(ctx,'ตอบกลับ',1030,505,22,palette.muted);text(ctx,fmt(model.organicReplies),1030,558,39,palette.ink,700);text(ctx,'คลิก',1400,505,22,palette.muted);text(ctx,fmt(model.organicClicks),1400,558,39,palette.ink,700);
   slideBars(ctx,model.byBu,70,615,1045,324,'replies','ผลตอบกลับ Ads ตาม BU',palette.coral);
   rect(ctx,1140,615,710,324,'#fff',20);text(ctx,'ภาพรวมยอดดูที่กรอก',1175,671,31,palette.ink,700);const max=Math.max(model.views||0,model.organicViews||0,1);[['Ads',model.views,palette.coral],['Organic',model.organicViews,palette.teal]].forEach(([label,value,color],i)=>{const yy=735+i*90;text(ctx,label,1175,yy,24,palette.ink,600);rect(ctx,1290,yy-28,410,37,palette.paper,10);if(number(value))rect(ctx,1290,yy-28,Math.max(4,410*value/max),37,color,10);text(ctx,fmt(value),1710,yy,25,palette.ink,700);});
   rect(ctx,70,959,1780,60,palette.blue,14);text(ctx,`Ads ${model.ads.length} โพสต์ในช่วงยิง  ·  Organic ${model.organic.length} โพสต์เผยแพร่`,100,998,24,palette.ink,600);
  }
  text(ctx,'ยอดโฆษณาเป็นตัวเลขสะสมของโพสต์ที่ช่วงยิงทับเดือนนี้ ไม่ใช่ยอดเฉพาะเดือน · “—” = ยังไม่รายงาน',75,1051,19,palette.muted);text(ctx,'01 / 03',1770,1051,19,palette.muted,600);
 }
 function slideFrame(ctx,month,scope,title,pageNumber){canvas.width=1920;canvas.height=1080;rect(ctx,0,0,1920,1080,palette.paper);slideHeader(ctx,month,scope,title);text(ctx,`0${pageNumber} / 03`,1760,1051,20,palette.muted,700);}
 function drawBuSlide(model,month,scope,type){
  canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');slideFrame(ctx,month,scope,'ผลงานโฆษณาแยกตามธุรกิจ',2);
  rect(ctx,70,270,1780,610,'#fff',22);text(ctx,'BU / หน่วยธุรกิจ',112,330,27,palette.ink,700);[['ใช้จริง',720],['ยอดดู',970],['ตอบกลับ',1200],['คลิก',1430],['ต้นทุน/ตอบกลับ',1630]].forEach(([label,x])=>text(ctx,label,x,330,24,palette.muted,600));rect(ctx,105,355,1710,3,palette.line);
  model.byBu.forEach((r,i)=>{const y=435+i*112;rect(ctx,105,y-54,1710,88,i%2?palette.paper:palette.mint,14);rect(ctx,123,y-31,12,44,[palette.coral,palette.teal,'#82d7aa','#91b6ce'][i],6);text(ctx,r.label,153,y,28,palette.ink,700);text(ctx,`${r.count} โพสต์`,475,y,22,palette.muted);text(ctx,fmt(r.spent,true),720,y,27,palette.ink,600);text(ctx,fmt(r.views),970,y,27,palette.ink,600);text(ctx,fmt(r.replies),1200,y,27,palette.ink,600);text(ctx,fmt(r.clicks),1430,y,27,palette.ink,600);text(ctx,fmt(r.cpr,true),1630,y,27,palette.ink,700);});
  rect(ctx,70,910,1780,110,palette.blue,17);text(ctx,'อ่านค่าให้ถูก',104,953,26,palette.ink,700);text(ctx,`ต้นทุนต่อการตอบกลับคำนวณเฉพาะโพสต์ที่มีทั้งงบใช้จริงและยอดตอบกลับ (${model.costCoverage}/${model.ads.length} โพสต์)`,104,992,22,palette.ink);text(ctx,'ยอดรวมเป็นยอดสะสมของโพสต์ที่ช่วงยิงทับเดือนที่เลือก',75,1050,19,palette.muted);
 }
 function drawDetailSlide(model,month,scope,type){
  canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');slideFrame(ctx,month,scope,'รายละเอียดโพสต์ Ads และข้อสังเกต',3);
  rect(ctx,70,265,1780,630,'#fff',22);text(ctx,'โพสต์ Ads เรียงตามจำนวนการตอบกลับ',110,322,30,palette.ink,700);rect(ctx,105,350,1710,50,palette.mint,9);[['หัวข้อ / ช่องทาง',120],['BU',870],['ใช้จริง',1025],['ยอดดู',1230],['ตอบกลับ',1430],['ต้นทุน/ตอบกลับ',1605]].forEach(([label,x])=>text(ctx,label,x,382,21,palette.ink,600));
  model.top.slice(0,7).forEach((r,i)=>{const y=448+i*61;if(i%2)rect(ctx,105,y-42,1710,57,palette.paper,7);text(ctx,`${i+1}. ${fit(ctx,r.title,555,21)}`,120,y,21,palette.ink,600);text(ctx,r.channel,690,y,19,palette.muted);text(ctx,r.bu,870,y,20,palette.ink);text(ctx,fmt(r.spent,true),1025,y,21,palette.ink);text(ctx,fmt(r.views),1230,y,21,palette.ink);text(ctx,fmt(r.replies),1430,y,21,palette.ink,600);text(ctx,fmt(r.cpr,true),1605,y,21,palette.ink,600);});if(!model.top.length)text(ctx,'ยังไม่มีข้อมูล Ads ในเดือนที่เลือก',120,480,25,palette.muted);
  rect(ctx,70,925,870,95,palette.peach,15);text(ctx,'โพสต์ที่มีข้อมูลต้นทุนครบ',100,968,25,palette.ink,700);text(ctx,`${model.costCoverage} / ${model.ads.length} โพสต์`,100,1000,22,palette.muted);rect(ctx,960,925,890,95,palette.blue,15);text(ctx,'วันที่เริ่มยิงที่ยังไม่กรอก',990,968,25,palette.ink,700);text(ctx,`${model.missingDates} โพสต์ · ใช้วันที่โพสต์แทนเมื่อมีข้อมูล`,990,1000,22,palette.muted);
  text(ctx,'รายงานนี้แสดงข้อมูลที่ทีมกรอก และไม่ได้พิสูจน์ว่า Ads เป็นสาเหตุของผลลัพธ์ทั้งหมด',75,1051,19,palette.muted);
 }
 function drawPaperAds(model,month,scope){
  const ctx=canvas.getContext('2d');canvas.width=W;canvas.height=H;rect(ctx,0,0,W,H,palette.paper);rect(ctx,0,0,W,252,palette.green);rect(ctx,0,240,W,12,palette.coral);text(ctx,'KC  |  MARKETING STUDIO',70,90,37,'#fff',700);text(ctx,'MONTHLY ADS PERFORMANCE',70,157,43,'#fff',700);text(ctx,periodLabel(month)+'  ·  '+scope,70,213,25,'#d3eae0');
  card(ctx,60,292,395,'งบโฆษณาที่กรอก',fmt(model.spend,true),'ยอดสะสมของโพสต์',palette.peach);card(ctx,502,292,395,'ยอดดู Ads',fmt(model.views),'ยอดสะสมของโพสต์',palette.mint);card(ctx,945,292,395,'การตอบกลับ',fmt(model.replies),'จำนวนครั้งที่กรอก',palette.blue);
  rect(ctx,60,518,1280,175,'#fff',18);[['คลิก',model.clicks],['ต้นทุนต่อการตอบกลับ',model.cpr],['โพสต์ Ads ที่เข้าช่วงยิง',model.ads.length]].forEach(([label,value],i)=>{const x=90+i*415;rect(ctx,x,547,8,95,i===1?palette.coral:palette.teal,4);text(ctx,label,x+25,587,23,palette.muted,600);text(ctx,i===1?fmt(value,true):fmt(value),x+25,653,37,palette.ink,700);});text(ctx,`ต้นทุนใช้ข้อมูลครบ ${model.costCoverage}/${model.ads.length} โพสต์`,520,682,17,palette.muted);
  slideBars(ctx,model.byBu,60,735,1280,455,'replies','ผลตอบกลับ Ads ตาม BU',palette.coral);
  rect(ctx,60,1230,1280,390,'#fff',18);text(ctx,'โพสต์ Ads ที่ตอบรับสูง',90,1290,31,palette.ink,700);model.top.forEach((t,i)=>{const y=1365+i*83;rect(ctx,90,y-33,47,47,i===0?palette.coral:palette.mint,11);text(ctx,i+1,105,y,24,i===0?'#fff':palette.ink,700);text(ctx,fit(ctx,t.title,690,23),160,y-3,23,palette.ink,600);text(ctx,`${t.bu} · ${t.channel}  |  ตอบกลับ ${fmt(t.replies)}  |  ใช้จ่าย ${fmt(t.spent,true)}`,160,y+30,19,palette.muted);});if(!model.top.length)text(ctx,'ยังไม่มีข้อมูลในช่วงที่เลือก',90,1370,24,palette.muted);
  rect(ctx,60,1660,1280,135,palette.blue,16);text(ctx,'วิธีอ่านตัวเลข',90,1710,25,palette.ink,700);text(ctx,'ข้อมูล Ads เป็นยอดสะสมของโพสต์ที่ช่วงยิงทับเดือนนี้ ไม่ใช่ผลเฉพาะเดือน',90,1750,21,palette.ink);text(ctx,`โพสต์ที่ไม่มีวันเริ่มยิง ใช้วันเผยแพร่แทน ${model.missingDates} รายการ · “—” = ยังไม่รายงาน`,90,1780,19,palette.muted);text(ctx,'KC MARKETING STUDIO · ข้อมูลตามที่ทีมบันทึกในระบบ',60,1850,19,palette.muted);
 }
 function drawFacebook(month,bu,unit,scope,slides){
  const fb=FacebookResults,ctx=canvas.getContext('2d');
  const list=fb.posts(tasks.filter(t=>t.facebook?.published?.startsWith(month)
   &&(bu==='all'||contentBus(t).includes(Number(bu)))
   &&(unit==='all'||(bu==='all'?t.unit===unit:matchesBranch(t,Number(bu),unit)))));
  const dates=list.map(t=>fb.latest(t).asOf).sort();
  const range=dates.length?'เก็บยอด '+dates[0]+(dates[0]===dates.at(-1)?'':' ถึง '+dates.at(-1)):'ยังไม่มีผล Facebook สำหรับเดือนที่เลือก';
  const width=slides?1920:W,height=slides?1080:H,left=64,inner=width-2*left;
  const keys=['views','viewers','reactions','comments','shares','clicks'];
  const names=['ยอดดู','ผู้ชมรายโพสต์','ความรู้สึก','คอมเมนต์','แชร์','คลิก'];
  const value=n=>fmt(n??null);
  const totals=fb.totals(list);
  const ranked=list.map(t=>({label:t.title,...fb.latest(t).metrics})).sort((a,b)=>(b.views??-1)-(a.views??-1));
  const groups=BUS.map((b,i)=>{
   const group=list.filter(t=>t.bu===i);
   return {label:b.short+'  ·  '+group.length+' โพสต์',...fb.totals(group),count:group.length};
  }).filter(r=>r.count);
  if(slides)slideFrame(ctx,month,scope,['Facebook · ยอดสะสมของโพสต์','Facebook · ผลตาม BU เจ้าของงาน','Facebook · โพสต์ที่มียอดดูสูงสุด'][page-1],page);
  else{
   canvas.width=W;canvas.height=H;rect(ctx,0,0,W,H,palette.paper);
   rect(ctx,0,0,W,230,palette.green);text(ctx,'KC   /   MARKETING STUDIO',left,68,28,'#fff',700);
   text(ctx,'Facebook · ยอดสะสมของโพสต์',left,140,46,'#fff',700);
   text(ctx,periodLabel(month)+'  ·  '+scope,left,194,26,palette.mint,500,inner);
  }
  const columns=slides?6:3;
  const w=(inner+14)/columns;
  if(!slides||page===1)keys.forEach((k,i)=>{
   const x=left+i%columns*w,y=264+Math.floor(i/columns)*152;
   rect(ctx,x,y,w-14,136,'#fff',18);rect(ctx,x,y,8,136,i%2?palette.teal:palette.coral,4);
   text(ctx,names[i],x+25,y+45,25,palette.muted,500);
   text(ctx,value(totals[k]),x+25,y+102,40,palette.ink,700,w-55);
  });
  function table(rows,title,y,step){
   const labelWidth=slides?650:430,numWidth=(inner-labelWidth)/6;
   text(ctx,title,left,y,32,palette.ink,700);
   const line=(row,index,head=false)=>{
    const top=y+22+index*step,colour=head?'#fff':palette.ink;
    rect(ctx,left,top,inner,step-5,head?palette.green:index%2?'#fff':palette.mint,12);
    text(ctx,fit(ctx,row.label,labelWidth-45,25),left+18,top+step*.59,25,colour,600,labelWidth-40);
    keys.forEach((k,i)=>text(ctx,head?names[i]:value(row[k]),left+labelWidth+i*numWidth,top+step*.59,head?21:25,colour,500,numWidth-12));
   };
   line({label:'รายการ'},0,true);rows.forEach((row,i)=>line(row,i+1));
  }
  if(!slides||page===2)table(groups,'ผลตาม BU เจ้าของงาน',slides?310:620,slides?105:74);
  if(!slides||page!==2)table(ranked.slice(0,!slides?7:page===1?4:8),'อันดับตามยอดดูสะสม',!slides?1100:page===1?477:298,!slides?76:page===1?83:67);
  rect(ctx,left,height-145,inner,91,palette.blue,14);
  text(ctx,'โพสต์เผยแพร่ในเดือนที่เลือก '+list.length+' รายการ  ·  '+range,left+24,height-107,24,palette.ink,600,inner-50);
  text(ctx,'ผลสะสมตลอดอายุโพสต์ อาจรวม Ads และผู้ชมซ้ำระหว่างโพสต์  ·  รวมเฉพาะยอดที่มีข้อมูล  ·  — ยังไม่มีข้อมูล',left+24,height-73,21,palette.muted,400,inner-50);
 }
 function options(previous='all'){const bu=buInput.value;const names=bu==='all'?[...new Set(tasks.map(t=>t.unit).filter(Boolean))]:BUS[Number(bu)]?.units||[];unitInput.innerHTML='<option value="all">ทุกหน่วยย่อย</option>'+names.map(u=>`<option value="${safe(u)}">${safe(u)}</option>`).join('');unitInput.value=[...unitInput.options].some(o=>o.value===previous)?previous:'all';}
 function render(){try{const bu=buInput.value,unit=unitInput.value,month=monthInput.value;if(!/^\d{4}-\d{2}$/.test(month))throw Error('เลือกเดือนที่ต้องการ');const scope=(bu==='all'?'ทุก BU ของ KC':BUS[Number(bu)]?.name||'ทุก BU')+(unit==='all'?'':' · '+unit);const type=typeInput.value,slides=layoutInput.value==='slide';dialog.querySelector('[data-pages]').hidden=!slides;dialog.querySelector('[data-page="1"]').textContent=type==='facebook'?'1 · ภาพรวม Facebook':'1 · ภาพรวม Ads';if(type==='facebook')drawFacebook(month,bu,unit,scope,slides);else if(slides)drawSlide(slideData(month,bu,unit),month,scope,type,page);else if(type==='ads')drawPaperAds(slideData(month,bu,unit),month,scope);else draw(dataFor(month,bu,unit),dataFor(previousMonth(month),bu,unit),month,scope);dialog.querySelectorAll('[data-page]').forEach(b=>{b.classList.toggle('active',Number(b.dataset.page)===page);b.setAttribute('aria-current',Number(b.dataset.page)===page?'page':'false');});ready=true;message.textContent=type==='facebook'?'แสดงยอดสะสมล่าสุดของโพสต์ที่เผยแพร่ในเดือนที่เลือก อาจรวมยอด Ads':slides?'สไลด์ '+page+'/3 · เลือกหน้าแล้วพรีวิวเปลี่ยนทันที':'รายงานกระดาษ · ตัวเลขที่ไม่กรอกแสดง —';}catch(e){ready=false;message.textContent='สร้างรายงานไม่สำเร็จ: '+e.message;}}
 async function refresh(){message.textContent='กำลังโหลดข้อมูลล่าสุด…';try{if(!KC.demo)await KC.reloadContent();await document.fonts.ready;options(unitInput.value);render();}catch(e){message.textContent='โหลดข้อมูลล่าสุดไม่สำเร็จ: '+e.message;}}
 function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 function asBlob(type,quality){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('สร้างไฟล์ภาพไม่สำเร็จ')),type,quality));}
 async function pdf(){
  const selected=page,slide=layoutInput.value==='slide',images=[];
  try{for(let n=1;n<=(slide?3:1);n++){if(slide){page=n;render();}const jpeg=await asBlob('image/jpeg',0.92);images.push({bytes:new Uint8Array(await jpeg.arrayBuffer()),width:canvas.width,height:canvas.height});}}finally{page=selected;render();}
  const enc=new TextEncoder(),parts=[],offsets=[0];let len=0;const add=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);len+=b.length;};const obj=(i,v)=>{offsets[i]=len;add(`${i} 0 obj\n${v}\nendobj\n`);};
  const kids=images.map((_,i)=>`${3+i*3} 0 R`).join(' ');add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Kids [${kids}] /Count ${images.length} >>`);
  images.forEach((image,i)=>{const id=3+i*3,pw=slide?960:595,ph=slide?540:807.5;obj(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);offsets[id+1]=len;add(`${id+1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>\nstream\n`);add(image.bytes);add('\nendstream\nendobj\n');const stream=`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;obj(id+2,`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);});
  const size=3+images.length*3,start=len;add(`xref\n0 ${size}\n0000000000 65535 f \n`);for(let i=1;i<size;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');add(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);download(new Blob(parts,{type:'application/pdf'}),filename('pdf'));
 }
 function filename(ext){return `KC_Marketing_${layoutInput.value}_${typeInput.value}_${monthInput.value}_${buInput.value}${layoutInput.value==='slide'&&ext!=='pdf'?`_slide_${page}`:''}.${ext}`;}
 function setup(){
  const anchor=document.querySelector('#export-plan');if(!anchor)return;const button=document.createElement('button');button.id='monthly-report';button.className='secondary';button.textContent='▤ รายงานประจำเดือน';anchor.after(button);
  dialog=document.createElement('dialog');dialog.id='monthly-report-dialog';dialog.innerHTML=`<div class="dialog-head"><div><div class="eyebrow">MONTHLY PERFORMANCE</div><h2>ส่งออกรายงานการตลาด</h2></div><button class="icon-button" type="button" data-close aria-label="ปิด">×</button></div><div class="monthly-switches"><label>ขนาดงาน <select data-layout><option value="slide">สไลด์ 16:9 · สำหรับ Canva</option><option value="paper">รายงานกระดาษ · แนวตั้ง</option></select></label><label>เนื้อหา <select data-type><option value="ads">เน้นผลงาน Ads</option><option value="all">Ads + Organic</option><option value="facebook">Facebook · ยอดสะสมตามเดือนเผยแพร่</option></select></label></div><div class="monthly-controls"><label>เดือน <input type="month" data-month></label><label>BU <select data-bu></select></label><label>หน่วยย่อย <select data-unit></select></label><button class="secondary" type="button" data-refresh>↻ โหลดข้อมูลล่าสุด</button></div><p class="form-hint" data-message role="status"></p><div class="monthly-preview"><canvas width="1920" height="1080" aria-label="พรีวิวรายงานตามรูปแบบที่เลือก"></canvas></div><div class="monthly-pages" data-pages><span>เลือกสไลด์ที่จะพรีวิวและดาวน์โหลดเป็นภาพ</span><button class="secondary" type="button" data-page="1">1 · ภาพรวม Ads</button><button class="secondary" type="button" data-page="2">2 · แยก BU</button><button class="secondary" type="button" data-page="3">3 · รายละเอียดโพสต์</button></div><div class="monthly-actions"><button class="primary" type="button" data-format="png">↓ PNG หน้านี้</button><button class="primary" type="button" data-format="jpg">↓ JPG หน้านี้</button><button class="primary" type="button" data-format="pdf">↓ PDF ครบชุด</button></div>`;
  document.body.append(dialog);canvas=dialog.querySelector('canvas');monthInput=dialog.querySelector('[data-month]');buInput=dialog.querySelector('[data-bu]');unitInput=dialog.querySelector('[data-unit]');layoutInput=dialog.querySelector('[data-layout]');typeInput=dialog.querySelector('[data-type]');message=dialog.querySelector('[data-message]');dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  button.onclick=()=>{const dashboard=document.querySelector('#market-month');monthInput.value=dashboard?.value||document.querySelector('#performance-month')?.value||new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'}).slice(0,7);layoutInput.value='slide';const selected=document.querySelector('[data-mk="mode"]')?.value;typeInput.value=document.body.classList.contains('performance-active')||selected==='file'?'facebook':selected==='organic'?'all':'ads';page=1;const allowed=KC.demo?BUS.map((_,i)=>i):[...new Set(KC.units().map(u=>u.bu_id))];buInput.innerHTML='<option value="all">ทุก BU ของ KC</option>'+allowed.map(i=>`<option value="${i}">${safe(BUS[i].name)}</option>`).join('');if(dashboard||document.body.classList.contains('performance-active')){
    const choice=document.querySelector('#bu-filter').value;
    if(choice==='all'||allowed.includes(Number(choice)))buInput.value=choice;
   }
   options(document.querySelector('#unit-filter')?.value);dialog.showModal();render();refresh();};
  buInput.onchange=()=>{options();render();};for(const input of [monthInput,unitInput,typeInput])input.onchange=render;layoutInput.onchange=()=>{page=1;render();};dialog.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{page=Number(b.dataset.page);render();});dialog.querySelector('[data-refresh]').onclick=refresh;
  dialog.querySelectorAll('[data-format]').forEach(b=>b.onclick=async()=>{if(!ready)return;b.disabled=true;try{const kind=b.dataset.format;if(kind==='pdf')await pdf();else download(await asBlob(kind==='jpg'?'image/jpeg':'image/png',0.94),filename(kind));}catch(e){message.textContent=e.message;}finally{b.disabled=false;}});
 }
 return {setup,dataFor,slideData};
})();
