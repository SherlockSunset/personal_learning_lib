const RecordsUI=(()=>{
 const button=document.createElement('button');
 button.type='button';button.className='secondary records-export';
 document.querySelector('.header-right').prepend(button);
 const dialog=document.createElement('dialog');
 dialog.className='annotation-dialog records-panel';
 dialog.setAttribute('aria-label','学习数据管理');document.body.append(dialog);
 const get=sel=>dialog.querySelector(sel);
 const snapshots=()=>[...LearningUI.snapshot(),...QuizUI.snapshot(),...AnnotationUI.snapshot(),...SummaryUI.snapshot(),...CourseUI.snapshot(),...Desk.snapshot()];
 function collect(){
  const backup=RecordsCore.collect(name=>name==='localStorage'?Study.storage:Study.session(),snapshots(),LIBRARY_DATA);
  if(Study.signedIn)backup.scope='当前账号的本机副本，未包含其他账号、认证凭据和服务器历史版本';
  return backup;
 }
 function download(data,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function home(){
  history.replaceState(null,'',location.pathname+location.search);
  location.reload();
 }
 function open(){
  dialog.innerHTML=`<div class="annotation-dialog-heading"><h2>学习数据管理</h2><button type="button" class="secondary" data-close>关闭</button></div>
   <section data-account></section>
   <h3>导出学习记录</h3><p>备份当前空间的总结、标注、阅读与复习、课程、工作台记录、答题草稿和每篇最近 30 次历史。含已提交但仅临时保存的记录。请妥善保存私人文件。</p>
   <p data-last></p><button class="secondary" data-save>下载 JSON 备份</button>
   <h3>导入与恢复</h3><p>选择总备份或课程 JSON。不同设备和网址请分别导出。导入只修改选中的记录，未列出的内容保持原样。</p>
   <input aria-label="选择备份" type="file" accept=".json,application/json">
   <div data-plan></div><p role="status" aria-live="polite"></p>`;
  const status=get('[role=status]'),plan=get('[data-plan]');
  Study.panel(get('[data-account]'),{home,download,collect});
  get('[data-close]').onclick=()=>dialog.close();
  const last=()=>{try{
   const stamp=localStorage.getItem('zx-export:'+Study.scope);
   get('[data-last]').textContent=stamp?'上次发起下载 '+new Date(stamp).toLocaleString('zh-CN'):'尚无下载记录，建议定期备份。';
  }catch{}};
  last();
  get('[data-save]').onclick=()=>{
   try{
    const data=collect();download(data,'zhixu-records');
    status.textContent='已发起下载，请核对文件。'+data.warnings.join(' ');
    try{localStorage.setItem('zx-export:'+Study.scope,new Date().toISOString());last();}catch{}
   }catch{status.textContent='下载失败，请重试，勿刷新页面。';}
  };
  get('input[type=file]').onchange=async e=>{
   plan.replaceChildren();status.textContent='';
   const picker=e.target,file=picker.files[0];if(!file)return;
   try{
    if(file.size>32*1024*1024)throw Error('超过 32 MB，请拆分备份');
    const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
    if(!picker.isConnected||picker.files[0]!==file)return;
    const {rows,issues}=Restore.preview(data,Study.storage,LIBRARY_DATA);
    const add=(host,tag,text)=>{const el=document.createElement(tag);el.textContent=text;host.append(el);return el;};
    const stats=['新增','合并','重复','冲突'].map(t=>t+' '+rows.filter(r=>r.status===t).length);
    add(plan,'p',file.name+' → '+Study.scope+' · '+stats.join(' / ')+' / 跳过 '+issues.length);
    if(Array.isArray(data.warnings))issues.push(...data.warnings);
    if(Array.isArray(data.summaryHistory))issues.push('附带的历史快照仅供查阅，本次仅导入当前版本。');
    if(issues.length)add(plan,'pre',issues.slice(0,50).join('\n'));
    const names={desk:'学习工作台',courses:'课程',reading:'阅读',annotations:'标注',summary:'总结',quiz:'自测'};
    for(const row of rows){
     const [base,id]=row.key.split(':'),note=LIBRARY_DATA.find(n=>n.id===id);
     const line=add(plan,'div','');line.className='restore-line';
     add(line,'strong',names[base.split('-')[1]]+' · '+(note?.title||id||'全部课程')+(row.orphan?'（文章已下架）':'')+' · '+row.status);
     if(row.status==='重复')continue;
     const select=add(line,'select','');select.setAttribute('aria-label',row.key);
     const options=[null];select.add(new Option('保留当前 / 跳过','0'));
     if(row.next){options.push(row.next);select.add(new Option(row.status,'1'));select.value='1';}
     const detail=add(line,'details','');add(detail,'summary','查看内容与差异');
     if(row.before!==null)add(detail,'pre','当前记录\n'+row.before);
     for(const c of row.choices){
      const label='备份 '+options.length+' · '+c.source;
      add(detail,'pre',label+'\n'+JSON.stringify(c.value,null,2));
      select.add(new Option('整项替换为'+label,String(options.length)));options.push(c.value);
     }
     select.onchange=()=>{row.next=options[+select.value];};
    }
    if(!rows.some(r=>r.status!=='重复'))return;
    const apply=add(plan,'button','备份当前数据并确认导入');apply.className='primary';
    apply.onclick=()=>{
     try{
      const count=rows.filter(r=>r.next!==null).length;
      if(!count)throw Error('未选择变更');
      const backup=collect();
      download(backup,'zhixu-before-import');
      if(!confirm('请先确认导入前备份已下载。将写入 '+count+' 组记录并返回首页。未提交表单将丢失。'+(backup.warnings.length?'存在临时记录，请核对备份。':'')+' 继续吗？'))return;
      Restore.commit(rows,Study.storage);home();
     }catch(err){status.textContent=err.message;}
    };
   }catch(err){status.textContent='无法导入，未写入数据。'+err.message;}
  };
  dialog.showModal();
 }
 button.onclick=open;
 Study.onStatus=text=>{button.textContent=text;};
 button.textContent='数据管理';
 return {open};
})();
