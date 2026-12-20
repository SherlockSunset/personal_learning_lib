const Daily=(()=>{
 const {list,put,bind,filters,editor,stamp}=Desk;
 const types={true_false:'判断',single_choice:'单选',short_answer:'简答'};
 const reasons=['未记录','概念混淆','遗忘','场景不清','实践不足','审题失误'];
 function bank(){
  const reasons=list('reason');
  return LIBRARY_QUIZZES.flatMap(quiz=>{
   const n=notes.find(n=>n.id===quiz.noteId),session=QuizUI.session(n,quiz),record=session.store.record;
   const fp=QuizCore.fingerprint(quiz),e=QuizCore.evidence(record,quiz);
   const attempts=QuizCore.currentAttempts(record,quiz).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));
   return quiz.questions.map(q=>{
    const grade=e[q.id],key=[n.id,fp,q.id].join(':'),reason=reasons.find(r=>r.fields.title===key);
    const state=!grade?'未作答':!grade.graded?'待自评':grade.ratio<1?q.type==='short_answer'?'简答未满分':'答错':grade.uncertain?'答对但不确定':'已答对';
    const history=attempts.filter(a=>a.questions.some(item=>item.id===q.id));
    return {key,n,quiz,q,session,grade,state,history,reason,weak:grade?.graded&&(grade.ratio<1||grade.uncertain)};
   });
  });
 }
 function practice(row,grade){
  const {session:c,q,n,quiz}=row;
  if(grade){c.view='result';c.attemptId=row.history[0].id;}
  else{
   const d=c.store.record.draft;
   if(d&&!(d.fingerprint===QuizCore.fingerprint(quiz)&&d.questionIds.length===1&&d.questionIds[0]===q.id)&&!confirm('继续将替换这篇文章未提交的练习。确认重练？'))return;
   if(!d||d.fingerprint!==QuizCore.fingerprint(quiz)||d.questionIds.length!==1||d.questionIds[0]!==q.id){
    c.store.record.draft=QuizCore.makeDraft(quiz,[q.id],'weak');c.store.save(c.store.record);
   }
   c.view='taking';
  }
  location.hash='note/'+n.id+'/quiz';
 }
 const correct=q=>q.type==='short_answer'?q.referenceAnswer:q.type==='true_false'?q.answer?'正确':'错误':q.options.find(o=>o.id===q.answer).text;
 let lastFilters={};
 function errors(host,[mode]){
  const all=bank().filter(r=>r.weak||r.state==='待自评');
  const knowledge=new Map(all.flatMap(({q,n})=>q.knowledgeIds.map(k=>[n.id+':'+k,n.points.find(p=>p.id===k).title])));
  filters(host,[['state','状态',['全部','待巩固','答错','答对但不确定','简答未满分','待自评']],['note','文章',['全部',...notes.map(n=>[n.id,n.title])]],
   ['category','分类',['全部',...categories.map(x=>x.name)]],['point','知识点',['全部',...knowledge]],['type','题型',['全部',...Object.entries(types)]],['reason','原因',['全部',...reasons]]],
   (el,f,refresh)=>{
    lastFilters=f;
    const rows=all.filter(({n,q,state,reason,weak})=>(f.state==='全部'||state===f.state||f.state==='待巩固'&&weak)&&
     (f.note==='全部'||f.note===n.id)&&(f.category==='全部'||f.category===n.category)&&(f.type==='全部'||f.type===q.type)&&
     (f.point==='全部'||q.knowledgeIds.some(k=>n.id+':'+k===f.point))&&(f.reason==='全部'||(reason?.fields.reason||'未记录')===f.reason));
    el.innerHTML='<small>当前题库 · 每题最近一次作答 · '+rows.length+' 题</small>'+rows.map(({n,q,state,reason,weak},i)=>
     '<article class="zx-item"><small>'+esc(n.title+' · '+types[q.type]+' · '+state)+'</small><h3>'+esc(q.prompt)+'</h3>'+
     '<label>错误原因<select data-cause="'+i+'">'+Desk.options(reasons,reason?.fields.reason)+'</select></label><div class="zx-actions"><button data-try="'+i+'">'+(weak?'单题重练':'完成自评')+'</button><button data-result="'+i+'">查看作答</button><button data-make="'+i+'">制卡</button>'+
     q.reviewSectionIds.map((k,j)=>'<a href="#note/'+n.id+'/'+(n.explanations?.length?'explanations':'points')+'/'+k+'/0/errors">回读 '+(j+1)+'</a>').join('')+'</div></article>').join('');
    bind(el,'try',i=>practice(rows[i],!rows[i].weak));
    bind(el,'result',i=>practice(rows[i],true));
    bind(el,'make',i=>{
     const {q,n}=rows[i];
     Desk.createCard({title:q.prompt,answer:correct(q)+'\n'+q.explanation,noteId:n.id,section:q.reviewSectionIds[0],knowledge:q.knowledgeIds.join(','),type:'易错'});
    });
    el.querySelectorAll('[data-cause]').forEach(s=>s.onchange=()=>{
     const r=rows[s.dataset.cause];r.reason=put('reason',{title:r.key,reason:s.value},r.reason);if(f.reason!=='全部')refresh();
    });
   },mode==='return'?lastFilters:{state:mode==='pending'?'待自评':mode==='weak'?'待巩固':'全部'});
 }
 function recall(host,[id]){
  const n=notes.find(n=>n.id===id);
  if(!n){host.textContent='找不到这篇文章。';return;}
  LearningUI.enter(id,false);
  host.innerHTML='<h2>'+esc(n.title)+'</h2><label>先用自己的话回忆关键点与适用条件（临时草稿）<textarea rows="6"></textarea></label><button class="primary" data-compare>对照提要与总结</button><div data-content></div>'+LearningUI.detail(n);
  bind(host,'compare',()=>{
   host.querySelector('[data-content]').innerHTML='<article class="zx-item"><h3>我的总结</h3><p>'+esc(SummaryUI.store(id).record.text||'暂无总结')+'</p>'+n.points.map(p=>'<details><summary>'+esc(p.title)+'</summary>'+bodyHTML(p.body)+'</details>').join('')+'<div class="zx-actions"><a href="#note/'+id+'/explanations">回读正文</a><a href="#note/'+id+'/quiz">掌握自测</a></div></article>';
  });
 }
 const queues=['待自评','复习文章','到期卡片','待巩固','待总结','继续阅读'];
 function settings(){
  const old=Cards.prefs();
  editor('每日安排',[['minutes','计划分钟数','number',true],['order','按偏好排列，用逗号分隔全部六项','text',true],['intervals','卡片间隔天数（六档递增，最多 365 天）','text',true]],
   {minutes:'20',order:queues.join('，'),intervals:Cards.intervals().join(','),...old?.fields},f=>{
    const order=f.order.split(/[,，]/).map(x=>x.trim());
    if(order.length!==6||queues.some(x=>!order.includes(x)))throw Error('请保留全部六项，每项一次。');
    if(!Number.isInteger(+f.minutes)||+f.minutes<1||+f.minutes>1440)throw Error('请填写 1 至 1440 分钟。');
    if(Cards.intervals(f.intervals).join(',')!==f.intervals.split(/[,， ]+/).map(Number).join(','))throw Error('请检查六档天数。');
    put('prefs',{...f,order:order.join('，'),title:'每日安排'},old);today($('#today'));
   });
 }
 function today(host){
  const all=bank(),p=Cards.prefs()?.fields,day=LearningCore.dayKey(new Date());
  const data=notes.map(n=>({n,r:LearningUI.store(n.id).record}));
  const reviews=data.filter(x=>LearningCore.status(x.r)==='待复习').sort((a,b)=>Date.parse(LearningCore.due(a.r))-Date.parse(LearningCore.due(b.r)));
  const cards=Cards.due();
  const reading=data.filter(x=>x.r.reads.length&&!x.r.finished).sort((a,b)=>b.r.reads.at(-1).localeCompare(a.r.reads.at(-1)));
  const next=data.find(x=>!x.r.reads.length)?.n;
  const groups=[
   [all.filter(x=>x.state==='待自评').length,'#errors/pending',2],
   [reviews.length,'#reviews/due',5,reviews[0]&&'#recall/'+reviews[0].n.id],
   [cards.length,'#cards/due',1,'#cards/practice'],
   [all.filter(x=>x.weak).length,'#errors/weak',3],
   [data.filter(x=>x.r.finished&&!SummaryUI.valid(SummaryUI.store(x.n.id).record.text)).length,'#mine/pending',5],
   [reading.length,'#continue',10,reading[0]&&'#note/'+reading[0].n.id]
  ];
  let order=(p?.order||queues.join('，')).split('，').map(t=>queues.indexOf(t)).filter(i=>i>=0);
  if(new Set(order).size!==queues.length||order.length!==queues.length)order=queues.map((_,i)=>i);
  const overdue=[reviews[0]&&LearningCore.dayKey(new Date(LearningCore.due(reviews[0].r)))<day?1:-1,cards[0]?.fields.due<day?2:-1].filter(i=>i>=0);
  const priority=p?order:[0,...overdue,...order.slice(1).filter(i=>!overdue.includes(i))];
  const first=priority.find(i=>groups[i][0]);
  const minutes=Number(p?.minutes)||20;
  const estimate=first==null?'':minutes<groups[first][2]?'可先完成一部分':'本次可安排 '+Math.min(groups[first][0],Math.floor(minutes/groups[first][2]))+' 项';
  host.innerHTML='<div class="zx"><div class="learning-heading"><h2>今日学习</h2><button class="secondary" data-settings>调整安排 · '+minutes+' 分钟</button></div><div class="daily-grid">'+
   priority.map(i=>'<a href="'+groups[i][1]+'">'+queues[i]+'<strong>'+groups[i][0]+'</strong></a>').join('')+'</div>'+
   (first!=null?'<p>建议先做'+queues[first]+'，每项估算 '+groups[first][2]+' 分钟，'+estimate+'。 <a href="'+(groups[first][3]||groups[first][1])+'">开始学习 →</a></p>':
   '<p><a href="#path">从学习路线开始</a>　'+(next?'<a href="#note/'+next.id+'">下一篇 · '+esc(next.title)+'</a>':'<a href="#projects">开始实践</a>')+'</p>')+'</div>';
  bind(host,'settings',settings);
 }
 Desk.today=today;
 function refreshHome(){
  if(!document.hidden&&!location.hash&&!document.querySelector('dialog[open]')&&!$('#today').contains(document.activeElement))today($('#today'));
 }
 setInterval(refreshHome,60000);
 document.addEventListener('visibilitychange',refreshHome);
 Desk.pages.set('recall',recall);
 Desk.pages.set('continue',host=>{
  $('#crumb').textContent=$('#detail h1').textContent='继续阅读';
  host.innerHTML=notes.filter(n=>LearningCore.status(LearningUI.store(n.id).record)==='阅读中'||(!LearningUI.store(n.id).record.finished&&LearningUI.store(n.id).record.reads.length)).map(n=>'<p><a href="#note/'+n.id+'">'+esc(n.title)+'</a></p>').join('')||'暂无阅读中的文章。';
 });
 Desk.register('errors','◎','错题本',errors);
 return {bank,correct,types};
})();
