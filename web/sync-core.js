// One atomic localStorage document per account. A record and its pending
// operation always survive or fail together. The guest space stays untouched.
export function createReplica(storage,scope,validate,uuid=()=>crypto.randomUUID()){
 const name='zx-account:'+scope;
 let raw=storage.getItem(name),state=JSON.parse(raw||'{}');
 const parse=JSON.parse,encode=JSON.stringify;
 function save(next){
  if(storage.getItem(name)!==raw)throw Error('其他标签页已修改，请先导出再刷新');
  const value=encode(next);
  storage.setItem(name,value);
  raw=value;state=next;
 }
 function batch(rows){
  const next={...state};
  for(const r of rows){
   const old=state[r.key];
   validate(r.key,r.next);
   next[r.key]={value:encode(r.next),rev:old?.rev||0,op:uuid()};
  }
  save(next);
  return rows.length;
 }
 const local={
  get length(){return Object.keys(state).length;},
  key:i=>Object.keys(state)[i],
  getItem:key=>state[key]?.value??null,
  setItem:(key,value)=>batch([{key,next:parse(value)}]),batch
 };
 function pending(){
  return Object.entries(state).filter(([,x])=>x.op).map(([key,x])=>({key,...x}));
 }
 function ack(sent,rev){
  const item=state[sent.key];
  if(!item||item.rev!==sent.rev)return;
  save({...state,[sent.key]:{...item,rev,op:item.op===sent.op?null:item.op}});
 }
 function changes(remote){
  const result=[];
  for(const r of remote){
   validate(r.key,parse(r.value));
   if(!Number.isSafeInteger(r.rev)||r.rev<1)throw Error('修订号无效');
   const old=state[r.key];
   if(old&&old.rev>=r.rev)continue;
   if(old?.value===r.value)ack({key:r.key,...old},r.rev);
   else result.push({...r,local:old?.value,conflict:!!old?.op});
  }
  return result;
 }
 function resolve(rows){
  const next={...state};
  for(const r of rows){
   if(state[r.key]?.value!==r.local)throw Error('记录已变化，请重新检查');
   if(r.keep&&!r.local)throw Error('缺少本机记录');
   next[r.key]={value:r.keep?r.local:r.value,rev:r.rev,op:r.keep?uuid():null};
  }
  save(next);
 }
 function clearIfCurrent(){if(raw===storage.getItem(name))storage.removeItem(name);}
 return {local,pending,ack,changes,resolve,clearIfCurrent};
}
