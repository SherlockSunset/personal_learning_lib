const LearningUI=(()=>{
 const stores=new Map();let activeNote=null;
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const time=s=>new Date(s).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
 function store(id){if(!stores.has(id)){let storage;try{storage=Study.storage;}catch{storage={getItem(){throw Error();}};}stores.set(id,LearningCore.createStore(storage,'zhixu-reading-v1:'+id));}return stores.get(id);}
 const warning=s=>s.warning?`<p class="learning-warning" role="status">${E(s.warning)}</p>`:'';
 function enter(id,read=true){if(read&&id&&activeNote!==id)store(id).read();activeNote=id;}
 function timeline(r){const done=r.reviews.length,next=LearningCore.due(r);return `<ol class="review-curve" aria-label="间隔复习进度">${LearningCore.intervals.map((days,i)=>`<li class="${i<done?'done':i===done?'current':''}"><strong>第 ${i+1} 轮</strong><span>间隔 ${days} 天</span><small>${i<done?'已完成 · '+E(time(r.reviews[i])):i===done&&next?'计划 · '+E(time(next)):'完成前一轮后安排'}</small></li>`).join('')}</ol>`;}
 function detail(note){
  const s=store(note.id),r=s.record,next=LearningCore.due(r),state=LearningCore.status(r);
  return `<section class="learning-panel" aria-label="阅读记录与复习">
   <div class="learning-heading"><div><h2>阅读与复习</h2><p>浏览 ${r.reads.length} 次 · ${r.finished?'读完于 '+time(r.finished):'未标记读完'} · 复习 ${r.reviews.length}/6 轮</p></div>
   <div class="zx-actions"><button class="secondary" data-finish>${r.finished?'撤销读完':'标记读完'}</button><a class="secondary" href="#reviews">复习计划</a></div></div>
   <p>${next?`${state==='待复习'?'已到复习时间':'下次复习'} · ${time(next)}${!r.finished?' · 保留已有计划':''}`:state==='本轮完成'?'本轮六次复习已完成。':'标记读完后，次日开始第一轮复习。'}</p>
   ${state==='待复习'?`<div class="zx-actions"><a class="secondary" href="#recall/${note.id}">先回忆</a>
    <select aria-label="复习反馈" data-feedback><option value="基本掌握">固定间隔 · 基本掌握</option><option value="忘记">忘记 · 次日补练</option><option value="部分记得">部分记得 · 保持档位</option><option value="熟悉">熟悉 · 下轮间隔加倍</option></select>
    <button class="primary" data-review-complete="${note.id}">完成本次复习</button></div>`:''}
   ${state==='本轮完成'?'<button class="secondary" data-restart>重新开始六轮复习</button>':''}
   ${warning(s)}<details><summary>复习安排与浏览历史</summary>${timeline(r)}
   <p>默认间隔按实际完成时间计算。撤销读完会取消尚未执行的新计划，已有复习记录和旧计划保留。</p>
   ${(r.cycles||[]).map((cycle,i)=>'<p>已完成计划 '+(i+1)+' · '+cycle.map(time).join('、')+'</p>').join('')}
   ${(r.feedback||[]).toReversed().map(f=>'<p>'+time(f.at)+' · '+f.rating+' → '+(f.due?time(f.due):'本轮完成')+'</p>').join('')}
   <ol class="reading-history">${r.reads.toReversed().map(t=>'<li>'+time(t)+'</li>').join('')}</ol></details></section>`;
 }
 let selectedReview='all';
 function dashboard(notes){
  const now=new Date();
  const entries=notes.map(n=>({note:n,record:store(n.id).record}));
  const plan=LearningCore.plan(entries,now);
  if(!plan.groups[selectedReview])selectedReview='all';
  const rows=plan.groups[selectedReview].slice().sort((a,b)=>(Date.parse(LearningCore.due(a.record))||Infinity)-(Date.parse(LearningCore.due(b.record))||Infinity));
  const labels={all:'全部计划',due:'现在需要复习',overdue:'此前未完成',later:'较远计划',complete:'本轮已完成'};
  const label=labels[selectedReview]||selectedReview+' 的复习安排';
  return `<div class="learning-heading"><div><span class="eyebrow">SPACED REVIEW</span><h2>间隔复习计划</h2><p>先回忆要点，再回读或自测，最后在文章页确认完成。</p></div></div>${notes.map(n=>warning(store(n.id))).filter(Boolean).slice(0,1).join('')}${ReviewCharts.html(plan,selectedReview)}<div class="review-table-heading"><h3 id="review-results-heading" tabindex="-1">${E(label)} <small>${rows.length} 篇</small></h3>${selectedReview!=='all'?'<button type="button" class="secondary" data-review-filter="all">查看全部</button>':''}</div><p class="review-filter-status" role="status">${E(label)}：${rows.length} 篇，按下次复习时间排列。</p>${rows.length?`<div class="review-table-wrap" tabindex="0" aria-label="复习计划表，可横向滚动"><table class="review-table"><caption>${E(label)} · 时间以当前设备时区显示</caption><thead><tr><th>文章</th><th>最近阅读</th><th>复习进度</th><th>下次复习</th><th>状态</th><th>操作</th></tr></thead><tbody>${rows.map(({note:n,record:r})=>{const next=LearningCore.due(r),state=LearningCore.status(r,now);return `<tr><th scope="row"><a href="#note/${E(n.id)}/explanations">${E(n.title)}</a></th><td>${E(time(r.reads.at(-1)))}</td><td>${ReviewCharts.progress(r.reviews.length)}</td><td>${next?E(time(next)):'—'}</td><td><span class="review-state ${state==='待复习'?'due':''}">${state}</span></td><td><a class="secondary" href="#recall/${E(n.id)}">先回忆</a></td></tr>`;}).join('')}</tbody></table></div>`:`<div class="empty"><h3>${!plan.groups.all.length?'尚未安排复习':'这个时段没有复习任务'}</h3><p>${!plan.groups.all.length?'在文章页标记读完后，这里会安排第一轮复习。':'可选择其他日期，或查看全部计划。'}</p></div>`}<details class="review-rules"><summary>复习间隔如何安排？</summary><p>每轮完成后，依次间隔 1、2、4、7、15、30 天再复习；逾期从实际完成时间顺延。这是固定间隔计划，不是个人记忆率预测。</p><p class="learning-help">${Study.signedIn?"已登录，保存进度以顶部同步状态为准。":"访客记录仅存于本浏览器，清除数据会删除记录。"}可通过顶部入口导出备份。</p></details>`;
 }
 document.addEventListener('click',e=>{const b=e.target.closest('[data-review-filter]');if(!b)return;selectedReview=b.dataset.reviewFilter;const panel=document.getElementById('review-panel');panel.innerHTML=dashboard(LIBRARY_DATA);panel.querySelector(`[data-review-filter="${selectedReview}"]`)?.focus({preventScroll:true});});
 function refresh(){const panel=document.getElementById('review-panel');if(panel&&!panel.hidden)panel.innerHTML=dashboard(LIBRARY_DATA);const detailPanel=document.querySelector('#detail .learning-panel');if(detailPanel&&activeNote){const n=LIBRARY_DATA.find(n=>n.id===activeNote);if(n){const rating=detailPanel.querySelector("select")?.value;const open=detailPanel.querySelector('details')?.open;detailPanel.outerHTML=detail(n);document.querySelector('#detail .learning-panel details').open=open;if(rating&&document.querySelector("[data-feedback]"))document.querySelector("[data-feedback]").value=rating;}}}
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-review-complete],[data-finish],[data-restart]');if(!b||!activeNote)return;
  const s=store(activeNote),r=s.record;
  if(b.hasAttribute('data-finish'))r.finished?s.undo():s.finish();
  else if(b.hasAttribute('data-restart'))s.restart();
  else{
   if(LearningCore.status(r)!=='待复习')return;
   const rating=document.querySelector('[data-feedback]').value,now=new Date();
   const p=LearningCore.preview(r,rating,now);
   if(!confirm(rating+' · '+(p.advance?'完成本轮':'保留本轮')+'\n当前到期 '+time(LearningCore.due(r))+'\n下次 '+(p.due?time(p.due):'六轮已完成')+'。确认调整？'))return;
   s.review(now,rating);
  }
  refresh();
 });
 window.addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('zhixu-reading-v1:')){for(const [id,s] of stores)if(!s.warning)stores.delete(id);refresh();}});
 window.addEventListener('focus',refresh);
 setInterval(refresh,60000);
 return {filter:value=>selectedReview=value,store,enter,detail,dashboard,snapshot:()=>[...stores].map(([id,s])=>({key:'zhixu-reading-v1:'+id,record:s.record,warning:s.warning}))};
})();
