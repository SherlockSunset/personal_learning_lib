const Stats=(()=>{
 const {list,put,editor,bind,filters,markdown}=Desk;
 const device=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const day=(value,zone)=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
 function range(date,period){
  const start=new Date(date+'T00:00:00Z');
  if(period==='按周')start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  else start.setUTCDate(1);
  const end=new Date(start);
  if(period==='按周')end.setUTCDate(end.getUTCDate()+6);
  else end.setUTCMonth(end.getUTCMonth()+1,0);
  return [start,end].map(d=>d.toISOString().slice(0,10));
 }
 const ratio=(n,d)=>d?n+' / '+d+' · '+Math.round(100*n/d)+'%':'暂无数据';
 function snapshot({date,period,zone}){
  const [start,end]=range(date,period),days=new Set();
  const within=value=>{
   if(!value||!Number.isFinite(Date.parse(value)))return false;
   const key=day(value,zone);return key>=start&&key<=end;
  };
  function mark(value){if(within(value))days.add(day(value,zone));}
  const bank=Daily.bank(),coverage=[],records=[],summaries=[],repeat=[];
  let finished=0,valid=0,submitted=0,reviews=0,rated=0;
  for(const n of notes){
   const r=LearningUI.store(n.id).record,s=SummaryUI.store(n.id).record;
   [r.finished,...(r.activity||[])].forEach(mark);
   const events=new Set([...r.reviews,...(r.cycles||[]).flat(),...(r.feedback||[]).map(f=>f.at)]);
   for(const x of events)if(within(x)){mark(x);reviews++;}
   const versions=[s,...(s.history||[])].filter(v=>SummaryUI.valid(v.text)&&within(v.updated));
   versions.forEach(v=>mark(v.updated));
   if(versions.length)summaries.push(n.title+'\n'+versions[0].text);
   if(r.finished){finished++;if(SummaryUI.valid(s.text))valid++;}
   const item=bank.find(x=>x.n.id===n.id);
   if(!item)continue;
   const {session,quiz}=item;
   const rows=QuizCore.coverage(n,quiz,session.store.record);coverage.push(...rows);
   const recent=QuizCore.currentAttempts(session.store.record,quiz).filter(a=>within(a.submittedAt));
   submitted+=recent.length;recent.forEach(a=>mark(a.submittedAt));
   const weak=rows.filter(x=>x.status==='需巩固').map(x=>x.title);
   const pending=rows.filter(x=>x.status==='待自评').map(x=>x.title);
   records.push({n,weak,pending,done:within(r.finished),count:recent.length});
  }
  for(const {q,history,n} of bank){
   const times=history.filter(a=>{const g=QuizCore.grade(q,a.responses[q.id]);return within(a.submittedAt)&&g.graded&&g.ratio<1;}).length;
   if(times>1)repeat.push(n.title+' · '+q.prompt+' × '+times);
  }
  for(const c of list('card'))for(const h of c.history)if(within(h.at)){mark(h.at);rated++;}
  const projects=list('project');
  for(const x of projects)[x.created,x.updated,x.fields.first].forEach(mark);
  const passed=projects.filter(x=>within(x.fields.first));
  CourseUI.load();
  for(const c of CourseUI.snapshot()[0].record)if(within(c.updated)){mark(c.updated);summaries.push(c.title+'\n'+c.summary);}
  const tasks=[...list('task').filter(x=>x.fields.state!=='已解决'),...projects.filter(x=>!Growth.verified(x.fields)),...list('node').filter(x=>x.fields.state!=='已完成')];
  const metrics=[
   ['学习天数',days.size],['本期读完',records.filter(x=>x.done).length],['本期总结更新',summaries.length],
   ['提交练习',submitted],['文章复习',reviews],['卡片自评',rated],['首次验证实践',passed.length],
   ['总结完成率',ratio(valid,finished)],['自测覆盖率',ratio(bank.filter(x=>x.grade?.graded).length,bank.length)],
   ['知识点掌握率',ratio(coverage.filter(x=>x.status==='本次掌握').length,coverage.length)],
   ['薄弱知识点',coverage.filter(x=>x.status==='需巩固').length],['待自评题目',bank.filter(x=>x.state==='待自评').length]
  ];
  const label=start+' 至 '+end+' · '+zone;
  const section=(title,items)=>'## '+title+'\n\n'+(items.join('\n\n')||'无');
  const summary=[
   '统计范围 '+label+'\n生成时间 '+Desk.now(),
   section('区间成果',metrics.slice(0,7).map(([k,v])=>k+'　'+v)),
   section('有效学习日期',[...days].sort()),
   section('生成时累计指标',metrics.slice(7).map(([k,v])=>k+'　'+v)),
   section('文章与薄弱点',records.map(x=>x.n.title+(x.done?' · 本期读完':'')+' · 本期提交 '+x.count+' · 薄弱 '+(x.weak.join('、')||'无')+' · 待自评 '+(x.pending.join('、')||'无'))),
   section('本期更新的总结',summaries),section('反复出错',repeat),
   section('首次通过的实践',passed.map(x=>x.fields.title+'\n'+x.fields.evidence+'\n'+(x.fields.open||''))),
   section('当前未完成任务',tasks.map(x=>x.fields.title))
  ].join('\n\n');
  return {label,summary,metrics,records,passed,repeat,tasks,summaries};
 }
 function archive(host){
  const reports=list('report');
  host.innerHTML='<p><a href="#stats">选择统计范围并创建复盘</a></p>'+reports.map(({fields:f,links},i)=>
   '<article class="zx-item"><small>'+esc(f.range)+'</small><h2>'+esc(f.title)+'</h2><p>'+esc(f.reflection)+'</p><details><summary>归档快照</summary><pre>'+esc(f.snapshot)+'</pre></details>'+
   links.map(id=>list('project').find(x=>x.id===id)).filter(Boolean).map(Growth.projectLink).join('')+'<button class="secondary" data-md="'+i+'">导出 Markdown</button></article>').join('');
  bind(host,'md',i=>{const f=reports[i].fields;markdown('周期复盘',['# '+f.title,f.reflection,f.snapshot].join('\n\n'));});
 }
 function stats(host){
  filters(host,[['period','统计周期',['按周','按月']],['date','周期内日期','date'],['zone','时区',[...new Set([device,'Asia/Shanghai','UTC',...Intl.supportedValuesOf('timeZone')])]]],(el,f)=>{
   if(!f.date)return;
   const x=snapshot(f);
   const grid=rows=>'<div class="daily-grid">'+rows.map(([k,v])=>'<div><small>'+k+'</small><h3>'+v+'</h3></div>').join('')+'</div>';
   el.innerHTML='<article class="zx-item"><h2>'+esc(x.label)+'</h2><small>区间内留存记录 · 仅浏览不计学习天数</small>'+grid(x.metrics.slice(0,7))+
    '<h3>当前累计 · '+notes.length+' 篇文章</h3>'+grid(x.metrics.slice(7))+
    '<small>比率按当前题库和现有记录计算。每篇保留最近 30 次答题，历史周期可能不完整。</small><div class="zx-actions"><button class="primary" data-report>生成复盘</button><a href="#reports">复盘档案</a></div></article>'+
    '<article class="zx-item"><h2>本期成果与待办</h2>'+x.passed.map(Growth.projectLink).join('')+
    '<details><summary>个人总结 · '+x.summaries.length+'</summary><p>'+esc(x.summaries.join('\n\n'))+'</p></details><p>反复出错 · '+esc(x.repeat.join('\n')||'无')+'</p><p>待完成 · '+esc(x.tasks.map(x=>x.fields.title).join('、')||'无')+'</p><a href="#tasks">查看待学习</a> · <a href="#projects">实践项目</a> · <a href="#errors">错题本</a></article>'+
    x.records.map(({n,weak,pending,count,done})=>'<div class="zx-item"><a href="#note/'+n.id+'">'+esc(n.title)+'</a> · <a href="#note/'+n.id+'/quiz">自测记录</a><p>'+esc((done?'本期读完 · ':'')+'本期提交 '+count+' 次\n薄弱点 · '+(weak.join('、')||'无')+'\n待自评 · '+(pending.join('、')||'无'))+'</p></div>').join('');
   bind(el,'report',()=>editor('归档复盘',[['title','名称','text',true],['gain','最大收获','area'],['change','认知变化','area'],['next','下阶段计划','area']],{title:f.date+' '+f.period.slice(1)+'复盘'},v=>{
    const reflection='最大收获\n'+v.gain+'\n\n认知变化\n'+v.change+'\n\n下阶段计划\n'+v.next;
    put('report',{title:v.title,reflection,range:x.label,snapshot:x.summary},null,x.passed.map(p=>p.id));location.hash='reports';
   }));
  },{date:day(Date.now(),device)});
 }
 Desk.register('stats','▥','学习统计',stats);Desk.register('reports','◴','周期复盘',archive);
 return {snapshot,range};
})();
