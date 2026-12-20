// A mixed paper references the article attempts. Authoritative grades and
// snapshots live only in those attempts, including subsequent self-assessment.
const Exam=(()=>{
 const {list,put,bind,fieldsHTML}=Desk;
 function select(rows,f){
  const groups=new Map();
  for(const r of rows){
   if(f.category!=='全部'&&r.n.category!==f.category||f.type!=='全部'&&r.q.type!==f.type)continue;
   if(f.state==='薄弱项'&&!r.weak||f.state==='未作答'&&r.grade||f.state==='反复出错'&&
     r.history.filter(a=>{const g=QuizCore.grade(r.q,a.responses[r.q.id]);return g.graded&&g.ratio<1;}).length<2)continue;
   if(!groups.has(r.n.id))groups.set(r.n.id,[]);
   groups.get(r.n.id).push(r);
  }
  const result=[];
  while(groups.size&&result.length<Number(f.size)){
   for(const [key,items] of groups){
    const index=Math.floor(Math.random()*items.length);
    result.push(items.splice(index,1)[0]);
    if(!items.length)groups.delete(key);
    if(result.length>=Number(f.size))break;
   }
  }
  return result;
 }
 function mount(host){
  const papers=list('exam'),rows=Daily.bank();
  host.innerHTML='<form class="zx-item"><div class="zx-filters">'+fieldsHTML([
   ['category','分类',['全部',...categories.map(x=>x.name)]],['type','题型',['全部',...Object.entries(Daily.types)]],
   ['state','范围',['全部','薄弱项','反复出错','未作答']],['size','题量',['5','10','15','20','30','1']]
  ])+'</div><p>跨文章轮流抽题。题量不足时使用全部匹配题。提交后按文章保存，保留各篇已有草稿。</p><button class="primary">生成试卷</button></form><div id="paper"></div>';
  const el=host.querySelector('#paper');
  host.querySelector('form').onsubmit=e=>{
   e.preventDefault();
   const f=Object.fromEntries(new FormData(e.target)),items=select(rows,f);
   if(!items.length)return alert('没有匹配题目，请调整范围。');
   const title=[f.category,f.state,f.type,items.length+' 题'].join(' · ');
   const paper=put('exam',{title,state:'draft'},null,items.map(r=>r.key),{responses:{}});
   open(el,paper,rows);
  };
  el.innerHTML='<h2>草稿与最近试卷</h2>'+papers.map(({fields:f,updated},i)=>'<div class="zx-item"><small>'+esc(Desk.stamp(updated))+'</small><h3>'+esc(f.title)+'</h3><button class="secondary" data-paper="'+i+'">'+(f.state==='draft'?'继续作答':'查看结果')+'</button></div>').join('');
  bind(el,'paper',i=>open(el,papers[i],rows));
 }
 function open(el,paper,bank){
  const items=paper.links.map(key=>bank.find(x=>x.key===key));
  const back='<div class="zx-actions"><button data-back-paper>返回试卷列表</button></div>';
  el.oninput=null;
  function display(html){
   el.innerHTML=back+html;bind(el,'back-paper',()=>mount($('#workspace')));
  }
  if(items.includes(undefined)){
   display('<p>题库已变更，试卷已停用。已提交的题目快照可从对应文章的历史成绩回看。</p>');return;
  }
  const groups=Map.groupBy(items,x=>x.session);
  const attempt=s=>s.store.record.attempts.find(a=>a.id===paper.id&&a.mode==='mixed');
  if(paper.fields.state==='draft'&&![...groups.keys()].some(attempt)){
   display(items.map(({n,q},i)=>'<article class="zx-item"><small>'+esc(n.title)+'</small>'+
    QuizUI.questionInput({...q,id:'item-'+i},paper.responses['item-'+i]||{},i)+'</article>').join('')+
    '<p role="alert"></p><button class="primary" data-submit>提交综合自测</button>');
   el.oninput=e=>{
    const t=e.target,k=t.dataset.answer||t.dataset.uncertain;
    if(!k)return;
    const r={...paper.responses[k]},q=items[Number(k.slice(5))].q;
    if(t.dataset.uncertain)r.uncertain=t.checked;
    else if(q.type==='short_answer')r.text=t.value;
    else r.value=q.type==='true_false'?t.value==='true':t.value;
    paper=put('exam',{},paper,paper.links,{responses:{...paper.responses,[k]:r}});
   };
   bind(el,'submit',(_,b)=>{
    if(b.disabled)return;
    b.disabled=true;
    try{
     // Validate the whole paper before committing any article.
     const at=Desk.now();
     const plans=[...groups].map(([s,subset])=>{
      const d=QuizCore.makeDraft(s.quiz,subset.map(x=>x.q.id),'mixed');
      d.startedAt=paper.created;
      for(const item of subset){
       const r=paper.responses['item-'+items.indexOf(item)]||{};
       d.responses[item.q.id]={uncertain:!!r.uncertain,...(item.q.type==='short_answer'?{text:r.text}:{value:r.value})};
      }
      return [s,{...QuizCore.submit(s.quiz,d),id:paper.id,submittedAt:at}];
     });
     for(const [s,a] of plans){
      if(!attempt(s))s.store.save({...s.store.record,attempts:[a,...s.store.record.attempts]});
      if(s.store.warning)Desk.warn(s.store.warning);
     }
     paper=put('exam',{state:'submitted',submitted:at},paper,paper.links,{responses:{}});
     open(el,paper,bank);el.scrollIntoView();
    }catch(err){b.disabled=false;el.querySelector('[role=alert]').textContent=err.message;}
   });
   return;
  }
  const graded=items.map(({session,q})=>{
   const a=attempt(session);
   if(a?.fingerprint!==QuizCore.fingerprint(session.quiz)||!a.questions.some(x=>x.id===q.id))return null;
   const r=a.responses[q.id];return {a,r,g:QuizCore.grade(q,r)};
  });
  if(graded.includes(null)){
   display('<p>部分文章成绩缺失或超过最近 30 次的保留范围，无法计算整卷成绩。请核对单篇历史和备份。</p>');return;
  }
  const total=graded.some(x=>!x.g.graded)?'待自评':Math.round(100*graded.reduce((sum,x)=>sum+x.g.ratio,0)/graded.length)+' 分';
  display('<h2>综合成绩 · '+total+'</h2><p>每题等权，简答按评分要点计分。</p>'+
   items.map(({n,q},i)=>{
    const {g,r}=graded[i];
    const own=q.type==='short_answer'?r.text:q.type==='true_false'?(r.value?'正确':'错误'):q.options.find(o=>o.id===r.value)?.text;
    return '<article class="zx-item"><small>'+esc(n.title)+' · '+(g.graded?g.earned+'/'+g.possible:'待自评')+(r.uncertain?' · 不确定':'')+'</small><h3>'+esc(q.prompt)+'</h3><p>你的回答　'+esc(own)+'</p><p>参考答案　'+esc(Daily.correct(q))+'</p><p>'+esc(q.explanation)+'</p>'+
     (q.options||[]).map(o=>'<p>'+esc(o.text+' · '+o.explanation)+'</p>').join('')+
     (q.type==='short_answer'?'<div class="zx-form">'+q.rubric.map(v=>'<label><input type="checkbox" data-check="'+i+'" value="'+esc(v.id)+'" '+(r.rubricIds?.includes(v.id)?'checked':'')+'> '+esc(v.text)+'（'+v.points+' 分）</label>').join('')+'<button class="secondary" data-grade="'+i+'">确认自评</button></div>':'')+
     '<a data-read href="#note/'+n.id+'/explanations/'+q.reviewSectionIds[0]+'/0/exam">回读出处</a></article>';
   }).join(''));
  bind(el,'grade',i=>{
   const s=items[i].session.store,r=attempt(items[i].session).responses[items[i].q.id];
   r.rubricIds=[...el.querySelectorAll('[data-check="'+i+'"]:checked')].map(x=>x.value);r.selfGraded=true;
   s.save(s.record);if(s.warning)Desk.warn(s.warning);
   open(el,paper,bank);
  });
  bind(el,'read',()=>{Exam.resume=paper.id;});
 }
 Desk.register('exam','✐','综合自测',host=>{
  mount(host);
  const resume=list('exam').find(x=>x.id===Exam.resume);
  if(resume){Exam.resume=null;open($('#paper'),resume,Daily.bank());}
 });
 return {select};
})();
