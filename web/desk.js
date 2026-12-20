// One record per independent item, with the same conflict boundary as M1.
const Desk=(()=>{
 const prefix='zhixu-desk-v1:',entries=new Map(),pages=new Map();
 const nav=[['all','⌂','今日学习'],['library','▦','全部知识'],['mine','✎','我的笔记'],['courses','▤','课程记录'],['tasks','☷','待学习'],['reviews','◷','复习计划']];
 const now=()=>new Date().toISOString(),stamp=x=>x?new Date(x).toLocaleString('zh-CN',{hour12:false}):'—';
 let loaded=false;
 function warn(msg){
  const el=document.getElementById('desk-warning')||document.createElement('div');
  el.id='desk-warning';el.className='learning-warning';el.role='alert';el.textContent=msg;
  document.querySelector('header').after(el);
 }
 function load(){
  if(loaded)return;
  loaded=true;
  try{
   const s=Study.storage;
   for(let i=0;i<s.length;i++){
    const key=s.key(i);
    if(!key?.startsWith(prefix))continue;
    try{
     const raw=s.getItem(key),record=JSON.parse(raw);
     Restore.validate(key,record);
     entries.set(key,{key,raw,record});
    }catch{warn('有损坏或不兼容的记录，已跳过并保留原值。请先导出备份。');}
   }
  }catch{warn('无法读取本机记录，改动仅临时保存。请导出备份。');}
 }
 function list(kind){
  load();
  return [...entries.values()].map(x=>x.record).filter(r=>r.kind===kind).sort((a,b)=>b.updated.localeCompare(a.updated));
 }
 function put(kind,fields,old,links=old?.links||[],extra={}){
  load();
  const updated=now(),id=old?.id||globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),key=prefix+kind+'_'+id;
  const record={...old,id,kind,created:old?.created||updated,updated,fields:{...old?.fields,...fields},links,...extra};
  Restore.validate(key,record);
  const prior=entries.get(key);
  const entry={key,record,raw:prior?.raw??null};
  entries.set(key,entry);
  try{
   if(prior?.warning||Study.storage.getItem(key)!==entry.raw)throw Error();
   const raw=JSON.stringify(record);Study.storage.setItem(key,raw);entry.raw=raw;
  }catch{
   entry.warning='保存冲突、空间不足或存储不可用。改动仅临时保存在本页，请导出备份。';
   warn(entry.warning);
  }
  return record;
 }
 const snapshot=()=>[...entries.values()].filter(e=>e.warning).map(({key,record,warning})=>({key,record,warning}));
 function markdown(name,text){
  const link=document.createElement('a');link.download=name+'.md';
  link.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 }
 const options=(items,current)=>items.map(item=>{
  const [v,t]=Array.isArray(item)?item:[item,item];
  return '<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(t)+'</option>';
 }).join('');
 // Fields are text by default. Special input types and option lists are explicit.
 function fieldsHTML(schema,values={}){
  return schema.map(([key,label,type,required=false])=>{
   const v=values[key]??'',attrs='name="'+key+'" '+(required?'required':'');
   return '<label>'+esc(label)+(Array.isArray(type)?'<select '+attrs+'>'+options(type,v)+'</select>':
    type==='area'?'<textarea rows="4" '+attrs+'>'+esc(v)+'</textarea>':
    '<input type="'+(type||'text')+'" '+attrs+' value="'+esc(v)+'">')+'</label>';
  }).join('');
 }
 function editor(title,schema,initial,onSave,extra=''){
  const d=document.createElement('dialog');d.className='annotation-dialog zx';
  document.body.append(d);
  d.innerHTML='<form><h2>'+esc(title)+'</h2><div class="zx-form">'+fieldsHTML(schema,initial)+'</div>'+extra+
   '<p role="alert"></p><div class="zx-actions"><button class="primary">保存</button><button type="button" class="secondary">取消</button></div></form>';
  d.querySelector('[type=button]').onclick=()=>d.close();
  d.onclose=()=>d.remove();
  d.querySelector('form').onsubmit=e=>{
   e.preventDefault();
   const data=new FormData(e.target),f=Object.fromEntries(schema.map(([k])=>[k,String(data.get(k)??'').trim()]));
   try{
    if(schema.some(([k,,,required])=>required&&!f[k]))throw Error('请填写必填内容。');
    onSave(f,data);d.close();
   }catch(err){d.querySelector('[role=alert]').textContent=err.message;}
  };
  d.showModal();return d;
 }
 function register(key,icon,title,mount){
  nav.push([key,icon,title]);pages.set(key,mount);
 }
 function open(parts){
  const host=$('#detail');
  host.innerHTML='<div class="zx"><h1></h1><div id="workspace"></div></div>';
  const name=parts[0]==='recall'?'先回忆':nav.find(x=>x[0]===parts[0])?.[2]||'学习工作台';
  $('#crumb').textContent=name;host.querySelector('h1').textContent=name;
  pages.get(parts[0])($('#workspace'),parts.slice(1));
 }
 function bind(host,name,fn){
  host.querySelectorAll('[data-'+name+']').forEach(el=>el.onclick=()=>fn(el.getAttribute('data-'+name),el));
 }
 function filters(host,schema,draw,values={}){
  host.innerHTML='<div class="zx-filters">'+fieldsHTML(schema,values)+'</div><div class="zx-results"></div>';
  const update=()=>{
   const v=Object.fromEntries([...host.querySelectorAll('.zx-filters [name]')].map(el=>[el.name,el.value]));
   draw(host.querySelector('.zx-results'),v,update);
  };
  host.firstChild.oninput=update;update();
 }
 function menu(){
  const groups=[['学习工作台','all','library','path','tasks'],['我的知识','mine','topics','courses'],['复习与巩固','reviews','cards','errors','exam'],['成长记录','projects','stats','reports']];
  return groups.flatMap(([title,...keys])=>[['group','',title],...keys.map(key=>nav.find(row=>row[0]===key))]);
 }
 return {menu,nav,pages,register,open,now,stamp,list,put,warn,snapshot,markdown,options,fieldsHTML,editor,bind,filters};
})();
