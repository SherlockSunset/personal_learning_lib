const Growth=(()=>{
 const {list,put,editor,bind,markdown,stamp}=Desk;
 const lines=s=>[...new Set((s||'').split('\n').map(x=>x.trim()).filter(Boolean))];
 const titleById=id=>notes.find(n=>n.id===id)?.title;
 const group=(label,items,checked)=>'<details class="zx-links"><summary>'+esc(label)+' · '+items.length+'</summary>'+items.map(x=>'<label><input type="checkbox" name="link" value="'+esc(x.key)+'" '+(checked.includes(x.key)?'checked':'')+'> '+esc(x.label)+'</label>').join('')+'</details>';
 const articleRefs=()=>notes.map(n=>({key:'note:'+n.id,label:n.title,href:'#note/'+n.id,body:n.source||n.sourceTitle}));
 const recordRefs=(kind,page)=>list(kind).map(r=>({key:kind+':'+r.id,label:r.fields.title,href:'#'+page+'/'+r.id,body:r.fields.proof||r.fields.answer||r.fields.evidence}));
 function catalog(){
  return [
   ['文章',articleRefs()],
   ['笔记、摘录与课程',Notebook.rows().map(r=>({key:r.key,label:r.type+' · '+r.title+' · '+(r.text||r.quote||'').slice(0,48),href:r.href||'#mine',body:Notebook.toMD(r)}))],
   ['卡片',recordRefs('card','cards')],
   ['练习题',Daily.bank().filter(x=>x.grade).map(x=>({key:'quiz:'+x.key,label:x.state+' · '+x.q.prompt,href:'#note/'+x.n.id+'/quiz',body:x.n.title}))],
   ['实践',recordRefs('project','projects')],['问题',recordRefs('task','tasks')]
  ];
 }
 const topicSchema=[['title','专题名称','text',true],['conclusion','专题结论','area'],['agree','共识','area'],['differ','分歧','area'],['bounds','适用边界','area'],['evidence','引用依据','area']];
 function topic(old,refresh,seed=[],title=''){
  const groups=catalog(),keys=new Set(groups.flatMap(([,items])=>items.map(x=>x.key)));
  const checked=[...new Set([...(old?.links||[]),...seed])];
  const missing=checked.filter(k=>!keys.has(k)).map(key=>({key,label:key}));
  if(missing.length)groups.push(['来源失效',missing]);
  editor('编辑专题',topicSchema,old?.fields||{title},(f,data)=>{
   put('topic',f,old,data.getAll('link'));refresh();
  },'<h3>关联材料</h3>'+groups.map(([label,items])=>group(label,items,checked)).join(''));
 }
 Desk.addTopic=key=>{
  const all=list('topic');
  editor('加入专题',[['choice','选择专题',[['','创建专题'],...all.map(r=>[r.id,r.fields.title])]],['title','新专题名称']],{},f=>{
   const old=all.find(r=>r.id===f.choice);
   if(!old&&!f.title)throw Error('请填写专题名称。');
   put('topic',{title:old?.fields.title||f.title},old,[...new Set([...(old?.links||[]),key])]);
  });
 };
 function topics(host){
  const all=list('topic'),refs=new Map(catalog().flatMap(([,items])=>items.map(x=>[x.key,x])));
  const refresh=()=>topics(host);
  host.innerHTML='<div class="zx-actions"><button class="primary" data-new>新建专题</button><button data-harness>用三篇文章建立 Harness 专题</button></div>'+
   all.map(({fields:f,links},i)=>'<article class="zx-item"><h2>'+esc(f.title)+'</h2>'+topicSchema.slice(1).map(([k,t])=>f[k]?'<strong>'+t+'</strong><p>'+esc(f[k])+'</p>':'').join('')+
    '<ul>'+links.map(key=>{const x=refs.get(key);return '<li>'+(x?'<a href="'+esc(x.href)+'">'+esc(x.label)+'</a>':'来源失效 · '+esc(key))+'</li>';}).join('')+'</ul><div class="zx-actions"><button data-modify="'+i+'">编辑与关联</button><button data-md="'+i+'">导出 Markdown</button></div></article>').join('');
  bind(host,'new',()=>topic(null,refresh));
  bind(host,'harness',()=>topic(null,refresh,['note-dc64149287','note-0f561bcbef','note-agent-data-loop'].filter(titleById).map(id=>'note:'+id),'Harness · 运行、性能与评测'));
  bind(host,'modify',i=>topic(all[i],refresh));
  bind(host,'md',i=>{
   const {fields:f,links}=all[i];markdown('知识专题',['# '+f.title,...topicSchema.slice(1).map(([k,label])=>'## '+label+'\n\n'+(f[k]||'')),'## 关联材料',...links.map(k=>{const r=refs.get(k);return r?'### '+r.label+'\n\n'+(r.body||''):'来源失效 · '+k;})].join('\n\n'));
  });
  Desk.graph(host,all,refs);
 }
 const pathSeed=[
  ['Python 工程基础','写一个有类型标注和测试的工具函数'],
  ['大模型与推理','用自己的话解释推理时的上下文限制'],
  ['结构化输出和工具调用','验证参数缺失、类型异常与正常调用','note-dc64149287'],
  ['RAG','用小型评测集记录检索命中与失败样例'],
  ['Agent 工作流','跑通一次有退出条件的工具循环','note-dc64149287','note-0f561bcbef'],
  ['评测与容错','验证超时和错误恢复，保留日志','note-agent-data-loop'],
  ['系统设计与部署','给出容量估算和降级方案','note-system-design-guide','note-a72caafada'],
  ['后训练选修','解释训练数据筛选与评测的关系','note-59d75ca509']
 ];
 function nodes(){
  const saved=list('node');
  return [...pathSeed.map(([title,goal,...ids],i)=>saved.find(r=>r.id==='step-'+i)||{
   id:'step-'+i,fields:{title,goal,order:String((i+1)*10),prereq:pathSeed[i-1]?.[0]||'无',state:'待学习'},
   links:ids.filter(titleById).map(id=>'note:'+id)
  }),...saved.filter(r=>!/^step-[0-7]$/.test(r.id))].sort((a,b)=>Number(a.fields.order)-Number(b.fields.order));
 }
 function path(host){
  const all=nodes(),next=all.find(x=>x.fields.state!=='已完成'),projects=list('project');
  host.innerHTML='<div class="zx-actions"><button class="primary" data-new>新增目标</button><a href="#tasks">待学习清单</a></div>'+
   (next?'<p>推荐 '+esc(next.fields.title)+'，这是当前顺序中首个未完成目标。先修条件为 '+esc(next.fields.prereq||'无')+'。</p>':'<p>已完成当前路线，可安排实践或复盘。</p>')+
   all.map(({id,fields:f,links},i)=>{
    const related=projects.filter(r=>r.links.includes('node:'+id));
    return '<article class="zx-item"><small>'+esc(f.order+' · '+f.state)+'</small><h2>'+esc(f.title)+'</h2><p>先修 · '+esc(f.prereq||'无')+'\n验收 · '+esc(f.goal)+'\n薄弱点 · '+esc(f.weak||'待记录')+'</p>'+
     (links.map(k=>k.split(':')[1]).filter(titleById).map(k=>'<p><a href="#note/'+k+'">'+esc(titleById(k))+'</a></p>').join('')||(!f.material?'<small>待补材料</small>':''))+
     '<p>'+esc(f.material)+'</p>'+related.map(projectLink).join('')+'<div class="zx-actions"><button data-node="'+i+'">调整节点</button><button data-build="'+i+'">安排实践</button></div></article>';
   }).join('');
  function edit(old){
   editor('学习目标',[['title','目标','text',true],['order','顺序（从小到大）','number',true],['prereq','先修知识'],['material','补充材料','area'],['goal','验收任务','area',true],['weak','薄弱点','area'],['state','进度',['待学习','进行中','已完成']]],
    old?.fields||{order:'90'},(f,data)=>{put('node',f,old,data.getAll('link'));path(host);},group('相关文章',articleRefs(),old?.links||[]));
  }
  bind(host,'new',()=>edit());bind(host,'node',i=>edit(all[i]));
  bind(host,'build',i=>project(null,()=>path(host),['node:'+all[i].id,...all[i].links],{title:all[i].fields.goal}));
 }
 const verified=f=>!!(f.evidence?.trim()&&lines(f.checks).length&&lines(f.checks).every(x=>lines(f.passed).includes(x)));
 const projectLink=r=>'<p><a href="#projects/'+r.id+'">'+(verified(r.fields)?'已验证':'待验证')+' · '+esc(r.fields.title)+'</a></p>';
 const projectSchema=[['title','实践目标','text',true],['checks','必选验收项，每行一条','area',true],['steps','实现步骤','area'],['url','代码或项目链接'],['failure','失败记录','area'],['solution','解决方案','area'],['evidence','测试证据','area'],['baseline','基线数据与条件','area'],['result','变更后数据与条件','area'],['gain','收获','area'],['open','遗留问题','area']];
 function project(old,refresh,seed=[],initial={}){
  const links=old?.links||seed;
  const dialog=editor('实践任务',projectSchema,old?.fields||initial,(f,data)=>{
   f.passed=data.getAll('passed').filter(x=>lines(f.checks).includes(x)).join('\n');
   f.first=old?.fields.first||(verified(f)?Desk.now():'');
   put('project',f,old,data.getAll('link'));refresh();
  },'<h3>逐项确认</h3><div data-checks></div><small>勾选全部必选项并填写测试证据后，任务计为已验证。</small>'+
    group('关联路线',nodes().map(x=>({key:'node:'+x.id,label:x.fields.title})),links)+group('相关文章',articleRefs(),links));
  const input=dialog.querySelector('[name=checks]'),checks=dialog.querySelector('[data-checks]');
  const draw=passed=>checks.innerHTML=lines(input.value).map(x=>'<label><input name="passed" type="checkbox" value="'+esc(x)+'" '+(passed.includes(x)?'checked':'')+'> '+esc(x)+'</label>').join('');
  draw(lines(old?.fields.passed));input.oninput=()=>draw(new FormData(dialog.querySelector('form')).getAll('passed'));
 }
 function projects(host,[selected]){
  const refresh=()=>projects(host,[]),all=list('project').sort((a,b)=>Number(b.id===selected)-Number(a.id===selected));
  host.innerHTML='<div class="zx-actions"><button class="primary" data-new>新建实践</button><button data-example>最小 ReAct 循环模板</button><button data-benchmark>工具链性能对照模板</button></div>'+
   all.map(({fields:f,links},i)=>'<article class="zx-item"><small>'+esc((verified(f)?'已验证':'待验证')+' · '+lines(f.passed).length+'/'+lines(f.checks).length+(f.first?' · 首次通过 '+stamp(f.first):''))+'</small><h2>'+esc(f.title)+'</h2>'+
    projectSchema.slice(1).map(([k,t])=>f[k]?'<strong>'+t+'</strong><p>'+esc(f[k])+'</p>':'').join('')+
    links.filter(k=>k.startsWith('note:')).map(k=>k.slice(5)).filter(titleById).map(id=>'<p><a href="#note/'+id+'">'+esc(titleById(id))+'</a></p>').join('')+
    '<button class="secondary" data-edit-project="'+i+'">编辑与验收</button></article>').join('');
  bind(host,'new',()=>project(null,refresh));
  bind(host,'example',()=>project(null,refresh,['node:step-4','note:note-0f561bcbef'],{title:'实现最小 ReAct 循环',checks:'工具成功\n工具失败\n处理超时\n最大轮次限制\n调用日志\n退出原因\n相同条件下对比优化前后各环节耗时'}));
  bind(host,'benchmark',()=>project(null,refresh,['node:step-4','note:note-0f561bcbef'],{title:'对比工具调度优化前后的延迟与质量',checks:'固定模型、输入、并发和运行环境\n记录基线样本量、P50、P95 与成功率\n仅改变一项调度策略\n复跑相同样本并核对失败日志\n记录质量回归和回退条件',steps:'拆分工具调用、排队、推理耗时，分别记录基线与优化值。'}));
  bind(host,'edit-project',i=>project(all[i],refresh));
 }
 function article(n){
  const el=document.createElement('section');el.className='zx zx-item';
  $('.source-box').after(el);
  const render=()=>{
   const key='note:'+n.id;
   el.innerHTML='<h3>关联学习</h3>'+list('task').filter(r=>r.fields.noteId===n.id).map(({fields:f})=>'<p><a href="#tasks">'+esc(f.state+' · '+f.title)+'</a> '+esc(f.proof)+'</p>').join('')+
    list('project').filter(r=>r.links.includes(key)).map(projectLink).join('')+
    '<div class="zx-actions"><button data-topic>加入专题</button><button data-project>安排实践</button></div>';
   bind(el,'topic',()=>Desk.addTopic(key));bind(el,'project',()=>project(null,render,[key]));
  };
  render();
 }
 Desk.register('topics','◇','知识专题',topics);
 Desk.register('path','↗','学习路线',path);
 Desk.register('projects','⚒','实践项目',projects);
 return {article,verified,projectLink};
})();
