const Reading=(()=>{
 let leave=()=>{};
 function latest(id){
  return Object.entries(LearningUI.store(id).record.progress||{}).filter(([,p])=>p.position)
   .sort((a,b)=>b[1].position.at.localeCompare(a[1].position.at))[0]?.[0]||'explanations';
 }
 function mount(note,mode,parts){
  let s=LearningUI.store(note.id),sections=$$('#detail .point[id]'),toc=$('#detail .toc');
  const progress=()=>(s=LearningUI.store(note.id)).record.progress?.[mode]||{stars:[],done:[]};
  const target=parts[3],pos=progress().position,box=document.createElement('div');
  box.className='zx zx-reading';
  $('.reading-tabs')?.after(box);
  const actions=sections.map(section=>{
   const controls=document.createElement('div');controls.className='zx-actions';section.querySelector('h2').after(controls);return controls;
  });
  const chapterTools=[...toc.querySelectorAll('[data-scroll]')].map((a,i)=>{
   const row=document.createElement('div'),tools=document.createElement('div');
   row.className='zx-chapter';a.before(row);row.append(a,tools);
   for(const [key,label,mark] of [['done','完成','✓'],['stars','书签','☆']]){
    const b=document.createElement('button');
    b.setAttribute('aria-label',label+' · '+note[mode][i].title);
    b.textContent=mark;b.onclick=()=>{actions[i].querySelector('[data-toggle='+key+']').click();b.focus({preventScroll:true});};
    tools.append(b);
   }
   return tools;
  });
  function draw(){
   const {done,stars}=progress(),count=sections.filter(el=>done.includes(el.id)).length;
   box.innerHTML='<progress value="'+count+'" max="'+sections.length+'"></progress> 已完成 '+count+' / '+sections.length+' 节 '+
    '<button class="secondary" data-contents>章节目录</button><p role="status">'+esc(s.warning)+'</p>';
   box.querySelector('button').onclick=()=>{toc.classList.toggle('expanded');toc.scrollIntoView();};
   sections.forEach((el,i)=>{
    const checked=done.includes(el.id),starred=stars.includes(el.id);
    const tools=chapterTools[i];
    tools.firstChild.setAttribute('aria-pressed',checked);
    tools.lastChild.setAttribute('aria-pressed',starred);
    tools.lastChild.textContent=starred?'★':'☆';
    actions[i].innerHTML=['done','stars'].map((k,j)=>'<button class="secondary" data-toggle="'+k+'" aria-pressed="'+(j?starred:checked)+'">'+(j?starred?'★ 已收藏章节':'☆ 书签':checked?'✓ 本节已完成':'标记本节完成')+'</button>').join('');
    Desk.bind(actions[i],'toggle',k=>{
     s=LearningUI.store(note.id);s.progress(mode,p=>{p[k]=p[k].includes(el.id)?p[k].filter(x=>x!==el.id):[...p[k],el.id];});
     draw();notice();actions[i].querySelector('[data-toggle='+k+']').focus({preventScroll:true});
    });
    if(mode==='points'&&Desk.cardButton)Desk.cardButton(actions[i],note,note.points[i]);
   });
  }
  const blocks=sec=>[...sec.querySelectorAll('[data-annotation-block]')];
  const section=sections.find(el=>target?el.id===target||el.id==='section-'+target:el.id===pos?.section);
  const dest=section&&(blocks(section)[target?Number(parts[4]):pos.block]||section);
  let timer,changed=false,stopped=false;
  function save(){
   clearTimeout(timer);
   if(!changed||stopped||target)return;
   changed=false;
   const sec=sections.filter(el=>el.getBoundingClientRect().top<innerHeight*.48).at(-1);
   if(!sec)return;
   const block=Math.max(0,blocks(sec).findLastIndex(el=>el.getBoundingClientRect().top<innerHeight*.36));
   const old=progress().position;
   if(old?.section===sec.id&&old.block===block&&latest(note.id)===mode)return;
   s.progress(mode,p=>{p.position={at:Desk.now(),section:sec.id,block};});
   if(s.warning)Desk.warn(s.warning);
  }
  function scroll(){changed=true;clearTimeout(timer);timer=setTimeout(save,350);}
  function notice(){
  if(target&&target!=='summary'){
   const back=parts[5]==='mine'?'mine':parts[5]==='errors'?'errors/return':parts[5]==='exam'?'exam':parts[5]==='cards'?'cards':'note/'+note.id+'/quiz';
   box.insertAdjacentHTML('beforeend','<div class="quiz-return-banner">临时回读 · 保留原进度　<a href="#'+back+'">返回'+(back.includes('/quiz')?'掌握自测':'来源')+'</a>　<a href="#note/'+note.id+'">继续阅读</a></div>');
  }
  if(target!=='summary'&&(target||pos)&&!dest){
   box.querySelector('p').textContent+='原章节已变化，请从目录选择。';toc.classList.add('expanded');
  }
  }
  draw();notice();
  requestAnimationFrame(()=>{
   if(stopped)return;
   if(target==='summary')$('#personal-summary-input').focus();
   if(dest){dest.scrollIntoView({block:'start'});dest.tabIndex=-1;dest.focus({preventScroll:true});}
   if(!target)requestAnimationFrame(()=>{if(!stopped)window.addEventListener('scroll',scroll);});
  });
  const hide=()=>{if(document.hidden)save();};
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',save);
  leave=()=>{document.removeEventListener('visibilitychange',hide);save();stopped=true;window.removeEventListener('scroll',scroll);window.removeEventListener('pagehide',save);};
 }
 return {mount,latest,leave:()=>leave()};
})();
