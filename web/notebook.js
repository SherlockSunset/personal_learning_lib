const Notebook=(()=>{
 const {bind,editor,list,put,filters,stamp,markdown}=Desk;
 function task(noteId,title='',old,after=()=>{}){
  const f=old?.fields||{title,source:notes.find(n=>n.id===noteId)?.title||'',priority:'普通'};
  editor('待学习',[
   ['title','问题或目标','text',true],['type','类型',['阅读疑问','文章链接','课程','陌生概念','开源项目']],
   ['source','来源或链接'],['priority','优先级',['优先','普通','稍后']],['next','下一步'],['proof','结论与解决依据','area'],['state','进度',['待学习','已解决']]
  ],f,v=>{
   if(v.state==='已解决'&&!v.proof)throw Error('请填写解决依据。');
   put('task',{...v,noteId:noteId||''},old);after();
  });
 }
 function tasks(host){
  const all=list('task').sort((a,b)=>['优先','普通','稍后'].indexOf(a.fields.priority)-['优先','普通','稍后'].indexOf(b.fields.priority));
  const render=()=>tasks(host);
  host.innerHTML='<div class="zx-actions"><button class="primary" data-new>新增待学习</button><button class="secondary" data-export>导出给本地 Codex</button></div>'+
   (all.map(({fields:f},i)=>'<article class="zx-item"><small>'+esc([f.state,f.priority,f.type].join(' · '))+'</small><h3>'+esc(f.title)+'</h3><p>'+esc([f.source,f.next,f.proof].filter(Boolean).join('\n'))+'</p><button class="secondary" data-task="'+i+'">编辑进度</button> '+(f.noteId?'<a href="#note/'+encodeURIComponent(f.noteId)+'/explanations">回到笔记</a>':'')+'</article>').join('')||'<p>可将文章疑问、课程和项目放在这里。</p>');
  bind(host,'new',()=>task('','',null,render));
  bind(host,'task',i=>task(all[i].fields.noteId,'',all[i],render));
  bind(host,'export',()=>markdown('待学习',all.map(({fields:f})=>['## '+f.title,f.type+' · '+f.priority+' · '+f.state,f.source,f.next,f.proof].join('\n\n')).join('\n\n')));
 }
 function rows(){
  const items=[],ids=new Set(notes.map(n=>n.id));
  try{
   const s=Study.storage;
   for(let i=0;i<s.length;i++){
    const m=/^zhixu-(summary|annotations)-v1:([a-z0-9_-]+)$/.exec(s.key(i));if(m)ids.add(m[2]);
   }
  }catch{Desk.warn('私人记录读取不完整，请检查浏览器存储。');}
  for(const id of ids){
   const note=notes.find(n=>n.id===id),summary=SummaryUI.store(id),ann=AnnotationUI.store(id),r=summary.record;
   if(summary.warning||ann.warning)Desk.warn(summary.warning||ann.warning);
   const base={noteId:id,title:note?.title||r.title||'已下架 · '+id,category:note?.category,tags:note?.tags||[],url:note?.source||r.source,href:note?'#note/'+id+'/explanations/summary':''};
   const pending=!SummaryUI.valid(r.text);
   if(r.updated||LearningUI.store(id).record.finished)items.push({...base,key:'summary:'+id,type:pending?'待总结':r.complete?'已完成总结':'总结草稿',text:r.text,updated:r.updated||LearningUI.store(id).record.finished,
    edit:text=>SummaryUI.save(id,text).warning});
   for(const a of ann.record.items)items.push({...base,title:note?.title||a.title||base.title,url:note?.source||a.source||base.url,key:'annotation:'+id+':'+a.id,type:a.note?'个人备注':'划线摘录',quote:a.quote,text:a.note,updated:a.updated,
    href:note?'#note/'+id+'/'+a.mode+'/'+encodeURIComponent(a.section)+'/'+a.block+'/mine':'',
    edit:text=>{ann.edit(a.id,text);return ann.warning;}});
  }
  CourseUI.load();
  const courses=CourseUI.snapshot()[0];
  if(courses.warning)Desk.warn(courses.warning);
  for(const c of courses.record)items.push({key:'course:'+c.id,type:'课程总结',title:c.title,text:c.summary,url:c.url,updated:c.updated,href:'#courses',tags:[],
   edit:text=>{if(!text)throw Error('请填写课程总结。');c.summary=text;c.updated=Desk.now();CourseUI.persist();return CourseUI.snapshot()[0].warning;}});
  return items.sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
 }
 const toMD=r=>['## '+r.title,r.type+' · '+stamp(r.updated),r.url||r.noteId||'',r.href,r.quote&&'> '+r.quote,r.text].filter(Boolean).join('\n\n');
 function mine(host,[type]){
  const selected=new Set();if(type==='pending')Notebook.query='';
  filters(host,[['query','搜索我的笔记','search'],['type','内容',['全部','待总结','总结草稿','已完成总结','划线摘录','个人备注','课程总结']],
   ['category','分类',['全部',...categories.map(c=>c.name)]],['tag','标签',['全部',...new Set(notes.flatMap(n=>n.tags))]],['pin','收藏',['不限','仅收藏']],['from','更新起日','date'],['until','更新止日','date']],
   (el,f,refresh)=>{
    Object.assign(Notebook,{query:f.query});
    const pins=list('pin'),pin=r=>pins.find(x=>x.fields.title===r.key),star=r=>pin(r)?.fields.on==='1';
    const q=f.query.trim().toLowerCase();
    const found=rows().filter(r=>{
     const day=LearningCore.dayKey(new Date(r.updated));
     return (f.category==='全部'||r.category===f.category)&&(f.tag==='全部'||r.tags.includes(f.tag))&&
      (f.type==='全部'||r.type===f.type&&(type!=='pending'||f.type!=='待总结'||LearningUI.store(r.noteId).record.finished))&&(f.pin==='不限'||star(r))&&(!f.from||day>=f.from)&&(!f.until||day<=f.until)&&[r.text,r.quote,r.title].some(x=>x?.toLowerCase().includes(q));
    });
    el.innerHTML='<div class="zx-actions"><a href="#library">搜索正式文章</a><button class="secondary" data-md>导出选中 Markdown</button> '+found.length+' 条</div>'+
     found.map((r,i)=>{
      const body=[r.quote,r.text].filter(Boolean).join('\n'),start=Math.max(0,body.toLowerCase().indexOf(q)-50);
      return '<article class="zx-item"><small>'+esc(r.type+' · '+stamp(r.updated))+'</small><h3><label><input type="checkbox" data-select="'+i+'" '+(selected.has(r.key)?'checked':'')+'> '+esc(r.title)+'</label></h3><p>'+esc((start?'…':'')+body.slice(start,start+260)+(body.length>start+260?'…':''))+'</p><div class="zx-actions">'+
       (r.href?'<a href="'+r.href+'">回到出处</a>':'')+'<button data-change="'+i+'">编辑</button><button data-pin="'+i+'">'+(star(r)?'★ 已收藏':'☆ 收藏')+'</button><button data-card="'+i+'">制卡</button><button data-topic="'+i+'">加入专题</button></div></article>';
     }).join('');
    if(!found.length)el.insertAdjacentHTML('beforeend','<p>没有匹配的笔记。试试清空筛选，或到文章中写总结和备注。</p>');
    bind(el,'change',i=>{
     const r=found[i];editor(r.title,[['text',r.quote?'个人备注':'我的总结','area']],r,f=>{
      const warning=r.edit(f.text);if(warning)Desk.warn(warning);refresh();
     },r.quote?'<blockquote>'+esc(r.quote)+'</blockquote>':'');
    });
    bind(el,'pin',i=>{const r=found[i];put('pin',{title:r.key,on:star(r)?'0':'1'},pin(r));refresh();});
    bind(el,'select',(i,b)=>b.checked?selected.add(found[i].key):selected.delete(found[i].key));
    bind(el,'md',()=>{
     const subset=rows().filter(r=>selected.has(r.key));
     if(!subset.length)return alert('请先勾选要导出的笔记。');
     markdown('我的笔记',subset.map(toMD).join('\n\n'));
    });
    bind(el,'card',i=>Desk.fromRow(found[i]));
    bind(el,'topic',i=>Desk.addTopic(found[i].key));
   },{query:Notebook.query,type:type==='pending'?'待总结':'全部'});
 }
 Desk.pages.set('mine',mine);Desk.pages.set('tasks',tasks);
 return {query:'',task,rows,toMD};
})();
