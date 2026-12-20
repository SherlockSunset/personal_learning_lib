const Restore=createRestore({LearningCore,AnnotationCore,QuizCore},Object.fromEntries(LIBRARY_QUIZZES.map(q=>[q.noteId,q])));
const Study=(()=>{
 const enabled=!!SYNC_CONFIG;
 const scopeFor=id=>(SYNC_CONFIG?.url||'local')+':'+id;
 const sessionKey='zx-login:'+(SYNC_CONFIG?.url||'local');
 const cloud=SYNC_CONFIG&&cloudClient(SYNC_CONFIG,u=>{if(!leaving)sessionStorage.setItem(sessionKey,JSON.stringify(u));});
 let leaving=false,user=null,replica,changes=[],timer,busy,delay=2000;
 const empty={length:0};
 const api={scope:'本机访客',get storage(){return replica?.local??window.localStorage;},session:()=>replica?empty:window.sessionStorage,onStatus:()=>{},panel};
 if(!enabled){api.panel=()=>{};return api;}
 try{
  user=JSON.parse(sessionStorage.getItem(sessionKey));
  if(user){
   replica=createReplica(localStorage,scopeFor(user.id),Restore.validate);
   api.scope=user.name;api.signedIn=true;
  }
 }catch{
  user=null;replica=null;api.scope='本机访客（账号缓存不可用）';
 }
 const short=text=>api.onStatus('数据 · '+text);
 async function request(action,data={},auth=user){
  return cloud(action,data,auth);
 }
 function schedule(ms){
  if(leaving)return;
  clearTimeout(timer);timer=setTimeout(()=>sync().catch(()=>{}),ms);
 }
 async function run(){
  clearTimeout(timer);
  short('检查中');
  try{
   for(const item of replica.pending()){
    if(changes.some(x=>x.conflict&&x.key===item.key))continue;
    const result=await request('put',item);
    if(!result.conflict)replica.ack(item,result.rev);
   }
   changes=replica.changes(await request('pull'));
   short(changes.length?'有更新':replica.pending().length?'待同步':'已同步');
   delay=2000;
   schedule(replica.pending().some(x=>!changes.some(r=>r.key===x.key))?1000:60000);
   return changes;
  }catch(err){
   short(err.message==='请重新登录'?'请登录':'待重试');
   schedule(delay);delay=Math.min(60000,delay*2);throw err;
  }
 }
 function sync(){return busy??=run().finally(()=>{busy=null;});}
 if(user){
  const store=replica.local;
  const set=store.setItem,batch=store.batch;
  store.setItem=(k,v)=>{set(k,v);short('待同步');schedule(/summary|quiz|reading|desk-v1:exam_/.test(k)?1000:0);};
  store.batch=rows=>{const count=batch(rows);schedule(0);return count;};
  addEventListener('online',()=>schedule(0));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0);});
  schedule(0);
 }else setTimeout(()=>short('登录'),0);
 function panel(host,{home,download,collect}){
  host.innerHTML=`<h3>Supabase 邮箱登录</h3><p data-owner></p><form>
   <input name="name" autocomplete="username" placeholder="邮箱" aria-label="账号" required>
   <input name="password" autocomplete="current-password" type="password" placeholder="密码" aria-label="密码" required>
   <button class="secondary">登录</button></form><div data-actions></div><p data-message role="alert"></p><div data-results></div>`;
  const form=host.querySelector('form'),actions=host.querySelector('[data-actions]'),info=host.querySelector('[data-message]'),results=host.querySelector('[data-results]');
  host.querySelector('[data-owner]').textContent=user?'账号 '+user.name+' · 待上传 '+replica.pending().length+' 组。服务器更新需在此检查并应用。':'访客记录保留在本机。登录后进入独立空间，原记录请先导出再导入。';
  function add(target,tag,text){const node=document.createElement(tag);node.textContent=text;target.append(node);return node;}
  function action(target,title,fn){
   const b=add(target,'button',title);b.type='button';b.className='secondary';
   b.onclick=async()=>{b.disabled=true;try{await fn();}catch(err){info.textContent=err.message;}finally{b.disabled=false;}};
  }
  form.onsubmit=async e=>{
   e.preventDefault();
   try{
    if(collect().warnings.length&&!confirm('本页有临时记录，请确认已备份后再登录。'))return;
    const account=await request('login',{name:form.elements.name.value,password:form.elements.password.value},null);
    if(user&&user.id!==account.id)throw Error('切换账号前请先退出');
    const cache=createReplica(localStorage,scopeFor(account.id),Restore.validate);
    const remote=cache.changes(await request('pull',{},account));
    cache.resolve(remote.filter(r=>!r.conflict));
    sessionStorage.setItem(sessionKey,JSON.stringify(account));home();
   }catch(err){info.textContent=err.message==='请重新登录'?'账号或密码不正确':err.message;}
  };
  if(!user)return;
  form.hidden=true;form.style.display='none';
  action(actions,'重新登录',()=>{form.hidden=false;form.style.display='grid';form.elements.name.value=user.name;});
  action(actions,'退出',async()=>{
   if(replica.pending().length||collect().warnings.length){
    if(!confirm('存在未同步记录。退出前下载备份并保留待同步缓存？'))return;
    download(collect(),'zhixu-pending');
   }
   leaving=true;clearTimeout(timer);
   sessionStorage.removeItem(sessionKey);
   if(!replica.pending().length)try{replica.clearIfCurrent();}catch{}
   await Promise.race([request('logout').catch(()=>{}),new Promise(resolve=>setTimeout(resolve,1500))]);
   home();
  });
  action(actions,'检查更新',async()=>{
   results.replaceChildren();info.textContent='正在检查…';
   const rows=await sync();
   info.textContent=rows.length?'查看并选择更新。冲突默认暂缓处理。':'已检查，无远端更新。';
   for(const r of rows){
    const box=add(results,'details','');
    add(box,'summary',(r.conflict?'冲突 · ':'更新 · ')+r.key);
    add(box,'pre','本机\n'+(r.local||'空')+'\n服务器\n'+r.value);
    const s=add(results,'select','');s.setAttribute('aria-label',r.key);
    s.add(new Option('暂缓','skip'));s.add(new Option('使用服务器版本','remote'));
    if(r.conflict)s.add(new Option('保留本机并重新提交','keep'));
    s.value=r.conflict?'skip':'remote';r.select=s;
   }
   if(rows.length)action(results,'备份并应用更新',()=>{
    const chosen=rows.filter(r=>r.select.value!=='skip').map(r=>({...r,keep:r.select.value==='keep'}));
    if(!chosen.length)return;
    download(collect(),'zhixu-before-sync');
    if(confirm('请确认已下载备份。应用所选更新并返回首页？')){replica.resolve(chosen);home();}
   });
  });
  const note=LIBRARY_DATA.find(n=>n.id===location.hash.split('/')[1]);
  if(note)action(actions,'总结历史',async()=>{
   const key='zhixu-summary-v1:'+note.id;
   const versions=await request('history',{key});
   results.replaceChildren();info.textContent='已归档 '+versions.length+' 个版本';
   for(const v of versions){
    add(results,'p',new Date(v.stamp).toLocaleString('zh-CN')+' · v'+v.rev);
    const saved=JSON.parse(v.value);add(results,'pre',saved.text);
    action(results,'恢复为新版本',()=>{
     if(replica.pending().some(r=>r.key===key)||collect().warnings.length)throw Error('请先备份并处理待同步或临时记录');
     if(!confirm('恢复该总结并返回首页？'))return;
     const restored=SummaryUI.save(note.id,saved.text,!!saved.complete);if(restored.warning)throw Error(restored.warning);home();
    });
   }
  });
 }
 return api;
})();
