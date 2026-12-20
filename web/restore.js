// Also used at the account boundary before accepting remote data.
export function createRestore({LearningCore,AnnotationCore,QuizCore},quizzes={}){
 const course='zhixu-courses-v1',json=JSON.stringify;
 const match=k=>/^zhixu-(reading|annotations|summary|quiz|desk)-v1:([a-z0-9_-]{1,150})$/.exec(k);
 const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const id=x=>typeof x==='string'&&/^[a-z0-9_-]{1,160}$/i.test(x);
 const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 const distinct=a=>a.every(x=>id(x.id))&&new Set(a.map(x=>x.id)).size===a.length;
 const same=(a,b)=>json(a)===json(b);
 function check(ok){if(!ok)throw Error('格式或字段无效');}
 function responses(r){
  return obj(r)&&Object.entries(r).every(([k,x])=>id(k)&&obj(x)&&
   (x.text===undefined||typeof x.text==='string')&&
   (x.rubricIds===undefined||Array.isArray(x.rubricIds)&&x.rubricIds.every(id))&&
   ['selfGraded','uncertain'].every(p=>x[p]===undefined||typeof x[p]==='boolean'));
 }
 function validate(key,r){
  if(key===course){
   check(Array.isArray(r)&&distinct(r)&&r.every(c=>{
    if(!['title','summary','url'].every(k=>typeof c[k]==='string')||
       !date(c.created)||!date(c.updated)||typeof c.watched!=='string')return false;
    if(!c.url)return true;
    const u=new URL(c.url);
    return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password;
   }));
   return;
  }
  const m=match(key);check(m&&obj(r));
  if(m[1]==='desk'){
   check(id(r.id)&&m[2]===r.kind+'_'+r.id&&['pin','task','card','reason','prefs','topic','node','project','report','exam'].includes(r.kind)&&date(r.created)&&date(r.updated));
   check(obj(r.fields)&&Object.values(r.fields).every(v=>typeof v==='string'));
   check(Array.isArray(r.links)&&r.links.every(x=>typeof x==='string'));
   const f=r.fields;
   if(r.kind==='pin')check(['0','1'].includes(f.on));
   if(r.kind==='reason')check(!!f.reason);
   if(r.kind==='prefs'){
    const order=f.order?.split('，')||[],days=f.intervals?.split(/[,， ]+/).map(Number)||[];
    check(order.length===6&&['待自评','复习文章','到期卡片','待巩固','待总结','继续阅读'].every(x=>order.includes(x)));
    check(days.length===6&&days.every((d,i)=>Number.isInteger(d)&&d>=1&&d<=365&&(!i||d>days[i-1])));
    check(Number.isInteger(+f.minutes)&&+f.minutes>0&&+f.minutes<=1440);
   }
   if(r.kind==='node')check(f.order?.trim()&&Number.isFinite(+f.order)&&f.goal?.trim()&&['待学习','进行中','已完成'].includes(f.state));
   if(r.kind==='task')check(['优先','普通','稍后'].includes(f.priority)&&
    (f.state==='待学习'||f.state==='已解决'&&f.proof?.trim()));
   if(r.kind==='exam'){
    check(['draft','submitted'].includes(r.fields.state)&&responses(r.responses)&&r.links.length>0&&new Set(r.links).size===r.links.length);
    check(r.links.every(k=>/^[a-z0-9_-]+:[0-9]+-[a-f0-9]+:[a-z0-9-]+$/.test(k)));
    if(r.fields.state==='submitted')check(date(r.fields.submitted));
   }
   if(r.kind==='project')check(f.checks?.trim()&&(!f.first||date(f.first)));
   if(r.kind==='report')check(r.fields.snapshot?.trim()&&r.fields.range?.trim());
   if(r.kind==='card'){
    const day=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&date(v);
    check(['0','1'].includes(f.paused)&&r.fields.answer?.trim()&&day(r.fields.due)&&Array.isArray(r.history)&&r.history.every(h=>
     date(h.at)&&day(h.day)&&day(h.due)&&Number.isInteger(h.level)&&h.level>=0&&h.level<=5&&['忘记','有点困难','记得','非常熟悉'].includes(h.rating)));
   }
   check(typeof r.fields.title==='string'&&r.fields.title.trim());
   return;
  }
  if(m[1]==='reading')LearningCore.validate(r);
  if(m[1]==='summary'){
   const valid=s=>obj(s)&&['title','source'].every(k=>s[k]===undefined||typeof s[k]==='string')&&typeof s.text==='string'&&(s.updated===null||date(s.updated))&&(s.complete===undefined||typeof s.complete==='boolean');
   check(valid(r)&&(!('history' in r)||Array.isArray(r.history)&&r.history.every(valid)));
  }
  if(m[1]==='annotations')check(AnnotationCore.valid(r)&&distinct(r.items));
  if(m[1]!=='quiz')return;
  check(!QuizCore.createStore({getItem:()=>json(r)},key).warning&&r.attempts.length<=30&&distinct(r.attempts));
  const quiz=quizzes[m[2]],fp=quiz&&QuizCore.fingerprint(quiz);
  const d=r.draft;
  if(d!==null)check(d.questionIds.length&&d.questionIds.every(x=>id(x)&&(d.fingerprint!==fp||quiz.questions.some(q=>q.id===x)))&&date(d.startedAt)&&responses(d.responses));
  for(const a of r.attempts){
   check(Number.isInteger(a.version)&&a.version>0&&date(a.submittedAt)&&responses(a.responses)&&distinct(a.questions));
   for(const q of a.questions){
    check(q.knowledgeIds.every(id)&&q.reviewSectionIds.every(id));
    if(q.type==='true_false')check(typeof q.answer==='boolean');
    if(q.type==='single_choice')check(distinct(q.options)&&q.options.every(o=>typeof o.text==='string'&&typeof o.explanation==='string')&&q.options.some(o=>o.id===q.answer));
    if(q.type==='short_answer')check(typeof q.referenceAnswer==='string'&&distinct(q.rubric)&&q.rubric.length&&q.rubric.every(i=>typeof i.text==='string'&&Number.isInteger(i.points)&&i.points>0&&i.points<=5));
    if(a.fingerprint===fp)check(same(quiz.questions.find(v=>v.id===q.id),q));
   }
   QuizCore.summarize(a);
  }
 }
 // Only merge disjoint or identical IDs. Never splice different review timelines.
 function union(a,b){
  const items=new Map(a.map(x=>[x.id,x]));
  for(const x of b){if(items.has(x.id)&&!same(items.get(x.id),x))return null;items.set(x.id,x);}
  return [...items.values()];
 }
 function merge(key,a,b){
  if(same(a,b))return a;
  if(key===course)return union(a,b);
  if(key.startsWith('zhixu-annotations-')){
   const items=union(a.items,b.items);return items&&{version:1,items};
  }
  if(key.startsWith('zhixu-quiz-')&&same(a.draft,b.draft)){
   const attempts=union(a.attempts,b.attempts);
   if(attempts&&attempts.length<=30)return {...a,attempts:attempts.sort((x,y)=>Date.parse(y.submittedAt)-Date.parse(x.submittedAt))};
  }
  return null;
 }
 function preview(data,storage,notes){
  if(Array.isArray(data))data={format:'zhixu-local-records',version:1,storage:{localStorage:[{key:course,value:json(data)}],sessionStorage:[]},memoryRecords:[]};
  if(data?.format!=='zhixu-local-records'||data.version!==1||!Array.isArray(data.storage?.localStorage)||!Array.isArray(data.storage.sessionStorage)||!Array.isArray(data.memoryRecords))throw Error('不支持此备份格式或版本');
  const rows=new Map(),issues=[],known=new Set(notes.map(n=>n.id));
  for(const [source,list] of [['本机',data.storage.localStorage],['会话',data.storage.sessionStorage],['页面',data.memoryRecords]]){
   for(const entry of list){
    const key=entry?.key;
    let value;
    try{
     check(typeof key==='string');
     value=source==='页面'?entry.record:JSON.parse(entry.value);
     validate(key,value);
     if(source==='页面'&&!entry.warning&&(!value.length&&Array.isArray(value)||value.items?.length===0||value.reads?.length===0||value.updated===null&&!value.text||value.attempts?.length===0&&!value.draft))continue;
    }catch{issues.push(source+' · '+String(key).slice(0,180)+' 无效或未知，已跳过');continue;}
    if(!rows.has(key)){
     const before=storage.getItem(key);
     let current=null,broken=false;
     if(before!==null)try{current=JSON.parse(before);validate(key,current);}catch{broken=true;}
     rows.set(key,{key,before,current,broken,choices:[],orphan:key!==course&&!key.startsWith("zhixu-desk-")&&!known.has(match(key)[2])});
    }
    const row=rows.get(key);
    if(!row.choices.some(x=>same(value,x.value)))row.choices.push({source,value});
   }
  }
  for(const row of rows.values()){
   let next=row.current;
   for(const c of row.choices){
    next=next===null?c.value:merge(row.key,next,c.value);
    if(!next)break;
   }
   row.status=row.broken||!next?'冲突':row.before===null?'新增':same(next,row.current)?'重复':'合并';
   row.next=['新增','合并'].includes(row.status)?next:null;
  }
  return {rows:[...rows.values()],issues};
 }
 function commit(rows,storage){
  const edits=rows.filter(x=>x.next!==null);
  for(const r of edits){
   validate(r.key,r.next);
   if(storage.getItem(r.key)!==r.before)throw Error('目标记录已变化，请重新预览');
  }
  if(storage.batch)return storage.batch(edits);
  const undo=[];
  try{
   for(const r of edits){storage.setItem(r.key,json(r.next));undo.push(r);}
  }catch{
   let failed=false;
   for(const r of undo.reverse())try{if(r.before===null)storage.removeItem(r.key);else storage.setItem(r.key,r.before);}catch{failed=true;}
   throw Error(failed?'回退不完整，请使用导入前备份恢复':'写入失败，已回退。请检查存储空间');
  }
  return edits.length;
 }
 return {validate,preview,commit,merge};
}
