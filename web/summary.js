const SummaryUI=(()=>{
 const stores=new Map();
 const key=id=>'zhixu-summary-v1:'+id;
 function store(id){
  if(stores.has(id))return stores.get(id);
  const s={record:{text:'',updated:null},raw:null,warning:'',blocked:false};
  try{
   s.raw=Study.storage.getItem(key(id));
   if(s.raw!==null){const r=JSON.parse(s.raw);Restore.validate(key(id),r);s.record=r;}
  }catch{s.blocked=true;s.warning='存储不可用或已有记录损坏：当前内容仅临时保存在本页，请复制或导出备份，刷新可能丢失。';}
  stores.set(id,s);return s;
 }
 function save(id,text,complete=false,checkpoint=true){
  const s=store(id),r=s.record,updated=new Date().toISOString();
  const history=[...(r.history||[])];
  if(r.updated&&(checkpoint||r.complete||!valid(text)&&valid(r.text)||Date.now()-Date.parse(r.updated)>3000))
   history.unshift({text:r.text,updated:r.updated,complete:!!r.complete});
  const note=LIBRARY_DATA.find(n=>n.id===id);
  s.record={text,updated,title:note?.title||r.title,source:note?.source||r.source,complete:!!complete&&valid(text),history:history.slice(0,30)};
  if(!s.blocked)try{
   if(Study.storage.getItem(key(id))!==s.raw){s.blocked=true;throw Error();}
   const raw=JSON.stringify(s.record);Study.storage.setItem(key(id),raw);s.raw=raw;s.warning='';
  }catch{s.warning='未能保存到浏览器（存储不可用、空间不足或其他标签页已修改）：内容仅临时保存在本页，请复制或导出备份，刷新可能丢失。';}
  return s;
 }
 const labels=['一句话结论','关键点一','关键点二','关键点三','我的解释','原因','适用条件','常见误区','相关知识','遗留问题','验证计划'];
 const template=labels.map(x=>x+'　').join('\n');
 const valid=text=>text.split('\n').some(line=>line.trim()&&!labels.includes(line.trim()));
 function mount(note){
  const s=store(note.id),panels=[];
  function update(){
   for(const panel of panels){
    const input=panel.querySelector('textarea'),r=s.record;
    if(input.value!==r.text)input.value=r.text;
    const status=panel.querySelector('[role=status]');
    status.textContent=s.warning||(valid(r.text)?r.complete?'已完成总结':'已自动保存草稿':'待总结');
    status.classList.toggle('learning-warning',!!s.warning);
    panel.querySelector('[data-complete]').disabled=!valid(r.text)||r.complete===true;
    panel.querySelector('[data-history]').disabled=!r.history?.length;
   }
  }
  function add(host,id,open){
   const box=document.createElement('details');box.className='personal-summary zx';box.open=open;
   box.innerHTML='<summary>我的总结</summary><textarea aria-label="我的总结" id="'+id+'" rows="5" placeholder="用自己的话解释，或插入模板后在各项后填写"></textarea><div class="zx-actions"><button data-template>插入模板</button><button data-complete>完成总结</button><button data-history>版本对比</button><button data-make>制卡</button><button data-task>疑问转待学习</button></div><small role="status"></small>';
   const input=box.querySelector('textarea');
   let first=true;
   input.onfocus=()=>first=true;
   input.oninput=()=>{save(note.id,input.value,false,first);first=false;update();};
   box.querySelector('[data-template]').onclick=()=>{save(note.id,(s.record.text?s.record.text+'\n\n':'')+template);update();input.focus();};
   box.querySelector('[data-complete]').onclick=()=>{save(note.id,input.value,true);update();};
   box.querySelector('[data-make]').onclick=()=>Desk.createCard({noteId:note.id,answer:input.value});
   box.querySelector('[data-task]').onclick=()=>Notebook.task(note.id,input.value.slice(input.selectionStart,input.selectionEnd)||input.value.match(/遗留问题[　 ：:]*([^\n]*)/)?.[1]||'');
   box.querySelector('[data-history]').onclick=()=>{
    const r=s.record,d=document.createElement('dialog');
    d.className='annotation-dialog zx';
    d.innerHTML='<h2>版本对比</h2><select aria-label="历史版本">'+Desk.options(r.history.map((v,i)=>[i,Desk.stamp(v.updated)+' · '+(v.complete?'完成':'草稿')]))+'</select><div class="zx-grid"><div>历史版本<pre></pre></div><div>当前版本<pre>'+esc(r.text)+'</pre></div></div><button class="primary">恢复为新版本</button> <button class="secondary">取消</button>';
    const select=d.querySelector('select'),chosen=()=>r.history[+select.value];
    select.onchange=()=>d.querySelector('pre').textContent=chosen().text;select.onchange();
    d.querySelector('.primary').onclick=()=>{save(note.id,chosen().text,chosen().complete);update();d.close();};
    d.querySelector('.secondary').onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal();
   };
   host(box);panels.push(box);
  }
  add(el=>$('#detail article').prepend(el),'personal-summary-input',true);
  add(el=>$('.source-box').before(el),'summary-end',false);
  add(el=>$('.toc').prepend(el),'summary-side',false);
  update();
 }
 return {mount,save,store,valid,snapshot:()=>[...stores].map(([id,s])=>({key:key(id),record:s.record,warning:s.warning}))};
})();
