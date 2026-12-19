const SummaryUI=(()=>{
 const stores=new Map();
 const key=id=>'zhixu-summary-v1:'+id;
 function store(id){
  if(stores.has(id))return stores.get(id);
  const s={record:{text:'',updated:null},raw:null,warning:'',blocked:false};
  try{
   s.raw=Study.storage.getItem(key(id));
   if(s.raw!==null){const r=JSON.parse(s.raw);if(!r||typeof r.text!=='string')throw Error();s.record=r;}
  }catch{s.blocked=true;s.warning='存储不可用或已有记录损坏：当前内容仅临时保存在本页，请复制或导出备份，刷新可能丢失。';}
  stores.set(id,s);return s;
 }
 function save(id,text){
  const s=store(id);s.record={text,updated:new Date().toISOString()};
  if(!s.blocked)try{
   if(Study.storage.getItem(key(id))!==s.raw){s.blocked=true;throw Error();}
   const raw=JSON.stringify(s.record);Study.storage.setItem(key(id),raw);s.raw=raw;s.warning='';
  }catch{s.warning='未能保存到浏览器（存储不可用、空间不足或其他标签页已修改）：内容仅临时保存在本页，请复制或导出备份，刷新可能丢失。';}
  return s;
 }
 function mount(note){
  const s=store(note.id),box=document.createElement('section');box.className='personal-summary';
  box.innerHTML='<label for="personal-summary-input">我的总结</label><p class="help">记录自己的理解、收获和待解决的问题。自动保存在当前浏览器，可从顶部数据管理入口备份。</p><textarea id="personal-summary-input" rows="5" placeholder="用自己的话写下这篇知识的总结……"></textarea><p class="summary-status" role="status" aria-live="polite"></p>';
  const input=box.querySelector('textarea'),status=box.querySelector('[role="status"]');input.value=s.record.text;
  const update=()=>{status.textContent=s.warning||(s.record.updated?'已保存到当前浏览器':'尚未填写');status.classList.toggle('learning-warning',!!s.warning);};
  input.addEventListener('input',()=>{save(note.id,input.value);update();});update();
  document.querySelector('#detail article').prepend(box);
 }
 return {mount,snapshot:()=>[...stores].map(([id,s])=>({key:key(id),record:s.record,warning:s.warning}))};
})();
