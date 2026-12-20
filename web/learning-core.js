// Calendar-day intervals from the previous completed review (local browser time).
export const LearningCore=(()=>{
 const intervals=[1,2,4,7,15,30];
 const validTime=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
 function validate(r){
  if(!r||r.version!==1||!Array.isArray(r.reads)||!Array.isArray(r.reviews)||r.reviews.length>intervals.length||!r.reads.every(validTime)||!r.reviews.every(validTime))throw Error('invalid');
  if(r.reviews.length&&!r.reads.length)throw Error('invalid');
  for(const list of [r.reads,r.reviews])for(let i=1;i<list.length;i++)if(Date.parse(list[i])<Date.parse(list[i-1]))throw Error('invalid');
  if(r.reviews.length&&Date.parse(r.reviews[0])<Date.parse(r.reads[0]))throw Error('invalid');
  if('finished' in r&&r.finished!==null&&!validTime(r.finished))throw Error('invalid');
  if(r.start!=null&&!validTime(r.start)||r.next!=null&&!validTime(r.next))throw Error('invalid');
  if(r.feedback!==undefined&&(!Array.isArray(r.feedback)||!r.feedback.every(x=>validTime(x?.at)&&['忘记','部分记得','基本掌握','熟悉'].includes(x.rating)&&(!x.due||validTime(x.due)))))throw Error('invalid');
  if(r.cycles!==undefined&&(!Array.isArray(r.cycles)||!r.cycles.every(a=>Array.isArray(a)&&a.length===6&&a.every(validTime))))throw Error('invalid');
  if(r.activity!==undefined&&(!Array.isArray(r.activity)||!r.activity.every(validTime)))throw Error('invalid');
  if(r.progress!==undefined){
   if(!r.progress||typeof r.progress!=='object'||Array.isArray(r.progress))throw Error('invalid');
   for(const [mode,p] of Object.entries(r.progress)){
    if(!['explanations','points'].includes(mode)||!['done','stars'].every(k=>Array.isArray(p[k])&&p[k].every(id=>typeof id==='string')))throw Error('invalid');
    if(p.position!==undefined&&(!validTime(p.position?.at)||typeof p.position.section!=='string'||!Number.isInteger(p.position.block)||p.position.block<0))throw Error('invalid');
   }
  }
  return r;
 }
 // Absence of "start" identifies pre-M2 timelines, including unconfirmed reads.
 const start=r=>Object.hasOwn(r,'start')?r.start:r.reads[0];
 function due(r){
  if(!start(r)||r.reviews.length===intervals.length)return null;
  if(r.next)return r.next;
  const d=new Date(r.reviews.at(-1)||start(r));
  d.setDate(d.getDate()+intervals[r.reviews.length]);return d.toISOString();
 }
 function status(r,now=new Date()){const next=due(r);return !start(r)?(r.reads.length?'阅读中':'未阅读'):!next?'本轮完成':Date.parse(next)<=+now?'待复习':'计划中';}
 const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 function plan(entries,now=new Date()){
  const days=Array.from({length:14},(_,i)=>{const d=new Date(now);d.setDate(d.getDate()+i);return {id:dayKey(d),label:i===0?'今天':i===1?'明天':(d.getMonth()+1)+'/'+d.getDate(),weekday:['日','一','二','三','四','五','六'][d.getDay()],items:[]};});
  const groups={all:[],due:[],overdue:[],later:[],complete:[]};for(const day of days)groups[day.id]=day.items;
  for(const entry of entries){if(!start(entry.record))continue;groups.all.push(entry);const next=due(entry.record);if(!next){groups.complete.push(entry);continue;}if(Date.parse(next)<=+now)groups.due.push(entry);const key=dayKey(new Date(next));if(key<days[0].id)groups.overdue.push(entry);else if(key>days.at(-1).id)groups.later.push(entry);else groups[key].push(entry);}
  return {days,groups};
 }
 function preview(r,rating,now=new Date()){
  const advance=['基本掌握','熟悉'].includes(rating);
  const index=r.reviews.length+Number(advance);
  const days=rating==='忘记'?1:intervals[index]*(rating==='熟悉'?2:1);
  const next=new Date(now);next.setDate(next.getDate()+days);
  return {advance,due:index===6?null:next.toISOString()};
 }
 function createStore(storage,key){
  let raw=null,record={version:1,reads:[],reviews:[],start:null,finished:null},warning='',temporary=false;
  try{raw=storage.getItem(key);if(raw!==null)record=validate(JSON.parse(raw));}catch{temporary=true;warning='阅读存储不可用或数据损坏：本页新增记录仅临时保存，刷新后可能丢失；原存储未被覆盖。';}
  function save(){if(temporary)return;try{if(storage.getItem(key)!==raw)throw Error();const next=JSON.stringify(record);storage.setItem(key,next);raw=next;warning='';}catch{temporary=true;warning='阅读记录仅临时保存在本页：浏览器存储不可用、空间不足或记录已变化，刷新后可能丢失。';}}
  return {get record(){return record;},get warning(){return warning;},read(now=new Date()){const stamp=now.toISOString();if(record.reads.length&&stamp<record.reads.at(-1))return false;if(!record.reads.length)record.start=null;record.reads.push(stamp);save();return true;},
   progress(mode,change){
    record.progress??={};
    change(record.progress[mode]??={done:[],stars:[]});
    const at=new Date().toISOString(),days=record.activity??=[];
    if(days.at(-1)?.slice(0,13)!==at.slice(0,13))days.push(at);
    save();
   },
   finish(now=new Date()){
    if(!record.reads.length||record.finished)return false;
    record.finished=now.toISOString();
    if(!start(record))record.start=record.finished;
    save();return true;
   },
   undo(){
    if(!record.finished)return false;
    if(!record.reviews.length&&!record.cycles?.length&&!record.feedback?.length&&record.start===record.finished)record.start=null;
    record.finished=null;save();return true;
   },
   restart(now=new Date()){
    if(record.reviews.length!==6)return false;
    (record.cycles??=[]).push(record.reviews);
    record.start=now.toISOString();record.reviews=[];save();return true;
   },
   review(now=new Date(),rating='基本掌握'){
    if(!['忘记','部分记得','基本掌握','熟悉'].includes(rating)||status(record,now)!=='待复习')return false;
    const {advance,due}=preview(record,rating,now);
    (record.feedback??=[]).push({at:now.toISOString(),rating,due});
    if(advance)record.reviews.push(now.toISOString());
    record.next=due;save();return true;
   }
  };
 }
 return {preview,validate,intervals,due,status,dayKey,plan,createStore};
})();
