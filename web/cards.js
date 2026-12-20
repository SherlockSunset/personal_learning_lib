const Cards=(()=>{
 const {list,put,editor,stamp,bind}=Desk;
 const day=()=>LearningCore.dayKey(new Date());
 const prefs=()=>list('prefs')[0];
 const due=()=>list('card').filter(r=>r.fields.paused!=='1'&&r.fields.due<=day()).sort((a,b)=>a.fields.due.localeCompare(b.fields.due));
 function intervals(value=prefs()?.fields.intervals){
  const a=(value||'').split(/[,， ]+/).map(Number);
  return a.length===6&&a.every((n,i)=>Number.isInteger(n)&&n>0&&n<=365&&(!i||n>a[i-1]))?a:LearningCore.intervals;
 }
 function createCard(seed={},old,after=()=>{}){
  const schema=[['title','正面问题','area',true],['answer','背面答案与解释','area',true],
   ['type','类型',['概念','对比','原理','场景','易错','代码','流程']],['tags','标签'],
   ['noteId','来源文章',[['','无'],...notes.map(n=>[n.id,n.title])]],['mode','阅读方式',[['explanations','详细讲解'],['points','提要']]],
   ['section','章节 ID'],['knowledge','知识点 ID（可选）'],['source','其他来源']];
  editor('记忆卡片',schema,old?.fields||seed,f=>{
   put('card',{due:day(),paused:'0',...old?.fields,...f},old,old?.links||[],{history:old?.history||[]});after();
  });
 }
 Desk.createCard=createCard;
 Desk.fromRow=r=>{
  const parts=r.href.split('/');
  createCard({noteId:r.noteId,answer:[r.quote,r.text].filter(Boolean).join('\n'),source:r.title,mode:parts[2],section:r.quote&&parts[3]?decodeURIComponent(parts[3]):''});
 };
 Desk.cardButton=(host,note,p)=>{
  const b=document.createElement('button');b.textContent='制卡';host.append(b);
  b.onclick=()=>createCard({title:p.title+'？',answer:p.body,noteId:note.id,mode:'points',section:p.id,knowledge:p.id});
 };
 function source(f){
  const n=notes.find(n=>n.id===f.noteId);
  if(!n)return esc(f.source||f.noteId||'手动创建');
  const mode=f.mode==='points'?'points':'explanations';
  return '<a href="#note/'+n.id+'/'+mode+(f.section?'/'+encodeURIComponent(f.section)+'/0/cards':'')+'">'+esc(n.title)+'</a>';
 }
 function mount(host,[mode]){
  const queue=due();
  const show=()=>mount(host,[]);
  if(mode==='practice'&&queue.length){
   function next(message=''){
    const card=queue.shift();
    if(!card){host.innerHTML='<p>'+esc(message)+'</p><h2>本次练习完成</h2><a href="#cards">查看安排</a> · <a href="#">今日学习</a>';return;}
    const f=card.fields;
    host.innerHTML='<small role="status">'+esc(message)+'</small><article class="zx-item"><small>独立回忆 · 本张之后还有 '+queue.length+' 张</small><h2>'+esc(f.title)+'</h2><button class="primary" data-reveal>查看答案</button></article><a href="#cards">结束练习</a>';
    bind(host,'reveal',(_,button)=>{
     button.outerHTML='<p>'+esc(f.answer)+'</p>'+source(f)+'<div class="zx-actions">'+CardCore.ratings.map(x=>'<button data-rating="'+x+'">'+x+'</button>').join('')+'</div>';
     let submitted=false;
     bind(host,'rating',rating=>{
      if(submitted)return;
      submitted=true;
      const result=CardCore.rate(card,rating,intervals());
      if(!result)return show();
      const updated=put('card',{due:result.due},card,card.links,{history:[...card.history,result]});
      if(rating==='忘记')queue.push(updated);
      next(rating+' · 第 '+(result.level+1)+' 档 · '+(rating==='忘记'?'本次稍后重试':'下次 '+result.due));
     });
    });
   }
   next();return;
  }
  const all=mode==='due'?queue:list('card').sort((a,b)=>Number(b.id===mode)-Number(a.id===mode));
  host.innerHTML='<div class="zx-actions"><button class="primary" data-add>新建卡片</button><a href="#cards/practice">练习到期卡片（'+queue.length+'）</a><a href="#cards">全部</a></div><small>复习间隔 '+intervals().join('、')+' 天，可在今日学习调整。</small><div class="zx-grid">'+all.map(({fields:f,history},i)=>
   '<article class="zx-item"><small>'+esc([f.type,f.tags,f.paused==='1'?'暂停中':f.due].filter(Boolean).join(' · '))+'</small><h3>'+esc(f.title)+'</h3>'+source(f)+
   '<div class="zx-actions"><button data-modify="'+i+'">编辑</button><button data-pause="'+i+'">'+(f.paused==='1'?'恢复':'暂停')+'</button></div><details><summary>复习记录 · '+history.length+'</summary>'+
   history.toReversed().map(h=>'<p>'+esc(stamp(h.at)+' · '+h.rating+' · 第 '+(h.level+1)+' 档 → '+h.due)+'</p>').join('')+'</details></article>').join('')+'</div>';
  if(!all.length)host.insertAdjacentHTML('beforeend','<p>暂无卡片。可以手动创建，也可从文章、个人笔记或错题制卡。</p>');
  bind(host,'add',()=>createCard({},null,show));
  bind(host,'modify',i=>createCard({},all[i],show));
  bind(host,'pause',i=>{put('card',{paused:all[i].fields.paused==='1'?'0':'1'},all[i]);show();});
 }
 Desk.register('cards','▱','记忆卡片',mount);
 return {prefs,intervals,due};
})();
