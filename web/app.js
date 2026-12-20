const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const categories=[{name:'Python 进阶',color:'#6384b4',soft:'#eef3fa',icon:'⌘'},{name:'Agent 开发',color:'#578c71',soft:'#eaf5ee',icon:'✧'},{name:'大模型基础',color:'#9b7bb5',soft:'#f4eef8',icon:'◈'},{name:'RAG 与检索',color:'#b48b53',soft:'#faf3e7',icon:'⌕'},{name:'工程实践',color:'#6b939c',soft:'#edf5f7',icon:'⚒'},{name:'AI架构',color:'#7771b1',soft:'#f0eef9',icon:'▧'}];

let notes=LIBRARY_DATA,activeCategory='全部',view='all',layout='grid',loadFailed=false,readingMode='explanations';
const catStyle=c=>{const k=categories.find(x=>x.name===c)||categories[0];return '--color:'+k.color+';--soft:'+k.soft+';--cat:'+k.color;};
const date=s=>new Date(s).toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit'}).replace('/','月')+'日';
const imagePaths=n=>[...new Set([...(n.images||[]),...[...n.points,...(n.explanations||[])].flatMap(p=>(p.illustrations||[]).map(im=>im.src))])];
function render(){$('.category-label span').textContent=categories.length;const data=notes,real=notes;$('#main-nav').innerHTML=Desk.menu().map(([v,i,t,n=v==='library'?data.length:''])=>v==='group'?'<div class="zx-group">'+t+'</div>':`<button class="nav-button ${view===v&&activeCategory==='全部'?'active':''}" aria-label="${t}" data-view="${v}"><span class="nav-icon">${i}</span><span>${t}</span><span class="nav-count">${n}</span></button>`).join('');
$('#category-nav').innerHTML=categories.map(c=>`<button class="nav-button ${activeCategory===c.name?'active':''}" aria-label="${c.name}" data-category="${c.name}" style="${catStyle(c.name)}"><span class="cat-dot"></span><span>${c.name}</span><span class="nav-count">${data.filter(n=>n.category===c.name).length}</span></button>`).join('');
$('#stats').innerHTML=[['▤','文章笔记',real.length,'篇','#edf5f1','#62947c'],['✧','知识点',real.reduce((s,n)=>s+n.points.length,0),'个','#f1eef9','#a18abf'],['◈','知识分类',categories.length,'个','#faf3e7','#c5a16d'],['◷','本周新增',real.filter(n=>Date.now()-new Date(n.created)<7*86400000).length,'篇','#edf3f9','#81a1c2']].map(([icon,label,n,unit,soft,color])=>`<div class="stat" style="--soft:${soft};--color:${color}"><div class="stat-icon">${icon}</div><div><div class="stat-label">${label}</div><div class="stat-number">${n}<small>${unit}</small></div></div></div>`).join('');
$('#review-panel').hidden=view!=='reviews';if(view==='reviews')$('#review-panel').innerHTML=LearningUI.dashboard(notes);$('.library').hidden=view==='reviews';
const home=view==='all'&&activeCategory==='全部';
for(const el of $$('.intro,.welcome,#today'))el.hidden=!home;
$('#stats').hidden=view==='reviews';
if(home&&Desk.today)Desk.today($('#today'));
const heading=activeCategory!=='全部'?activeCategory:'全部知识';$('#crumb').textContent=heading;$('#list-heading').childNodes[0].textContent=heading+' ';$('#chips').innerHTML=['全部',...categories.map(x=>x.name)].map(c=>`<button class="chip ${activeCategory===c?'active':''}" data-category="${c}">${c==='全部'?'全部分类':c}</button>`).join('');
const query=$('#search').value.toLowerCase().trim(),terms=query.split(/\s+/).filter(Boolean);let result=data.filter(n=>(activeCategory==='全部'||n.category===activeCategory)&&terms.every(t=>[n.title,n.summary,n.category,...(n.tags||[]),...[...n.points,...(n.explanations||[])].flatMap(p=>[p.title,p.body])].join(' ').toLowerCase().includes(t)));
const sort=$('#sort').value;result.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title,'zh-CN'):sort==='oldest'?a.created.localeCompare(b.created):b.updated.localeCompare(a.updated));$('#result-count').textContent=result.length+' 篇';$('#list-caption').textContent='本地整理、版本管理，让每一份理解都有迹可循。';$('#notes').className='notes '+(layout==='list'?'list':'');
$('#notes').innerHTML=loadFailed?'<div class="empty"><h3>暂时无法连接学习库</h3><p>请检查网络或重新构建静态页面。</p><button class="secondary" id="retry-load">重新加载</button></div>':result.length?result.map(n=>`<article class="note-card" tabindex="0" role="link" aria-label="${esc(n.title)}" data-id="${n.id}" style="${catStyle(n.category)}"><div class="card-top"><span class="category-badge">${esc(n.category)}</span></div><h3>${esc(n.title)}</h3><p class="card-summary">${esc(n.summary)}</p><div class="tags">${(n.tags||[]).slice(0,4).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div><div class="card-footer"><span>▤ ${n.points.length} 个知识点${n.images?.length?' · '+n.images.length+' 张图片':''}</span><span class="${n.sample?'sample':''}">${n.sample?'入门示例':date(n.updated)}</span></div></article>`).join(''):'<div class="empty"><h3>这里还没有匹配的知识</h3><p>换个关键词，或在本地 Codex 中新增文章后同步。</p></div>';
}
function figureHTML(im,source=''){const credit=im.source||source;return '<figure class="inline-figure"><a href="'+esc(im.src)+'" target="_blank" rel="noopener noreferrer" aria-label="查看大图：'+esc(im.alt)+'"><img src="'+esc(im.src)+'" alt="'+esc(im.alt)+'" loading="lazy" decoding="async"></a><figcaption>'+esc(im.caption)+(credit?' <a href="'+esc(credit)+'" target="_blank" rel="noopener noreferrer">原文配图来源</a>':'')+'</figcaption></figure>';}
function bodyHTML(text,illustrations=[],source=''){
 let paragraph=0;const used=new Set();
 const result=text.split(/(```[\s\S]*?```)/g).map(part=>{
 if(part.startsWith('```'))return '<pre><code>'+esc(part.replace(/^```[^\n]*\n?/,'').replace(/```$/,''))+'</code></pre>';
 return part.split(/\n\s*\n/).filter(p=>p.trim()).map(p=>{paragraph++;let chunk='<p>'+esc(p.trim())+'</p>';illustrations.forEach((im,i)=>{if(im.afterParagraph===paragraph){used.add(i);chunk+=figureHTML(im,source);}});return chunk;}).join('');
 }).join('');return result+illustrations.map((im,i)=>used.has(i)?'':figureHTML(im,source)).join('');
}

const sectionAnchor=(p,i)=>p.id?'section-'+p.id:'point-'+i;
function route(){Reading.leave();AnnotationUI.mount(null,'quiz');let id='';const parts=location.hash.slice(1).split('/');try{id=decodeURIComponent(parts[1]||'');}catch{}if(Desk.pages.has(parts[0])){
 LearningUI.enter(null);view=parts[0];activeCategory='全部';$('#app').hidden=true;$('#detail').hidden=false;render();Desk.open(parts);return;
}
const showing=location.hash.startsWith('#note/')||location.hash==='#courses';$('#app').hidden=showing;$('#detail').hidden=!showing;if(location.hash==='#courses'){LearningUI.enter(null);view='courses';activeCategory='\u5168\u90e8';render();$('#crumb').textContent='\u8bfe\u7a0b\u8bb0\u5f55';CourseUI.mount();return;}if(!showing){$('#detail').replaceChildren();LearningUI.enter(null);if(!location.hash)activeCategory='全部';LearningUI.filter(parts[1]==='due'?'due':'all');view=parts[0]==='reviews'?'reviews':location.hash==='#library'?'library':'all';render();if(view==='reviews')$('#crumb').textContent='复习计划';else if(view==='all')$('#crumb').textContent='今日学习';return;}view='note';activeCategory='全部';render();const n=notes.find(n=>n.id===id);if(!n){$('#detail').innerHTML='<button class="detail-back" data-back>返回学习库</button><div class="empty">没有找到这篇笔记。</div>';return;}
LearningUI.enter(n.id);
readingMode=['quiz','points','explanations'].includes(parts[2])?parts[2]:Reading.latest(n.id);
const quiz=LIBRARY_QUIZZES.find(q=>q.noteId===n.id);const isQuiz=readingMode==='quiz';
const hasSource=/^https?:\/\//i.test(n.source||'');
const source=hasSource?'<a href="'+esc(n.source)+'" target="_blank" rel="noopener noreferrer">'+esc(n.sourceTitle||n.source)+'</a>':esc(n.sourceTitle||'本地整理');
const hasDetailed=!!n.explanations?.length;
const detailed=hasDetailed&&readingMode==='explanations';const sections=detailed?n.explanations:n.points;
const length=sections.reduce((sum,p)=>sum+p.body.length,0);const references=n.references||[];
const placed=new Set(sections.flatMap(p=>(p.illustrations||[]).map(im=>im.src)));const gallery=n.images.filter(src=>!placed.has(src));
$('#crumb').textContent=n.category;
$('#detail').innerHTML=`<button class="detail-back" data-back>返回学习库</button><article>
<div class="detail-header" style="${catStyle(n.category)}"><span class="category-badge">${esc(n.category)}</span><h1>${esc(n.title)}</h1><p class="detail-summary">${esc(n.summary)}</p><div>${n.tags.map(t=>'<span class="tag detail-tag">'+esc(t)+'</span>').join('')}</div><div class="detail-meta">${n.sample?'入门示例':new Date(n.created).toLocaleDateString('zh-CN')} · ${n.points.length} 个知识点${hasDetailed?' · '+n.explanations.length+' 节详细讲解':''}</div>
<div class="original-source"><div><small>${hasSource?'原文标题':'来源'}</small><strong>${esc(n.sourceTitle||'本地整理')}</strong></div>${hasSource?'<a class="secondary" href="'+esc(n.source)+'" target="_blank" rel="noopener noreferrer">阅读原文 ↗</a>':'<span class="help">未提供公开原文链接</span>'}</div></div>
${LearningUI.detail(n)}${hasDetailed||quiz?`<div class="reading-tabs" aria-label="阅读方式">${hasDetailed?`<button data-reading-view="explanations" class="${detailed?'active':''}" aria-pressed="${detailed}">详细讲解</button>`:''}<button data-reading-view="points" class="${!detailed&&!isQuiz?'active':''}" aria-pressed="${!detailed&&!isQuiz}">知识提要</button>${quiz?`<button data-reading-view="quiz" class="${isQuiz?'active':''}" aria-pressed="${isQuiz}">掌握自测</button>`:''}<span>${isQuiz?(quiz?.questions.length||0)+' 道配套题目':'约 '+Math.max(1,Math.ceil(length/400))+' 分钟阅读'}</span></div>`:''}
${isQuiz?'<div id="quiz-content">'+QuizUI.html(n,quiz)+'</div>':`<div class="detail-layout"><div>${sections.map((p,i)=>'<section class="point" id="'+sectionAnchor(p,i)+'"><h2 tabindex="-1">'+esc(p.title)+'</h2><div class="point-body">'+bodyHTML(p.body,p.illustrations||[],n.source)+'</div></section>').join('')}${gallery.length?'<section class="point article-images"><h2>补充配图</h2>'+gallery.map((src,i)=>'<img src="'+esc(src)+'" alt="文章配图 '+(i+1)+'" loading="lazy">').join('')+'</section>':''}${references.length?'<section class="point reference-list"><h2>参考与延伸阅读</h2>'+references.map(r=>'<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.title)+'</a>').join('')+'</section>':''}<div class="source-box">原文来源：${source}</div></div><nav class="toc"><strong>${detailed?'详细讲解目录':'这篇笔记里'}</strong>${sections.map((p,i)=>'<a href="#note/'+n.id+'" data-scroll="'+sectionAnchor(p,i)+'">'+esc(p.title)+'</a>').join('')}</nav></div>`}</article>`;
if(!isQuiz){SummaryUI.mount(n);Growth.article(n);}
AnnotationUI.mount(n,isQuiz?'quiz':detailed?'explanations':'points');
if(!isQuiz)Reading.mount(n,detailed?'explanations':'points',parts);
}
document.addEventListener('click',e=>{const b=e.target.closest('button,a,article');if(!b)return;if(b.dataset.readingView){readingMode=b.dataset.readingView;const id=location.hash.split('/')[1];const target='#note/'+id+'/'+readingMode;if(location.hash===target)route();else location.hash=target;}else if(b.dataset.category){activeCategory=b.dataset.category;view='library';location.hash='library';render();}else if(b.dataset.view){activeCategory='全部';view=b.dataset.view;const hash=view==='all'?'':'#'+view;if(location.hash===hash)route();else location.hash=hash;}else if(b.hasAttribute('data-back'))location.hash='';else if(b.dataset.scroll){e.preventDefault();document.getElementById(b.dataset.scroll)?.scrollIntoView({behavior:'smooth'});}else if(b.dataset.id){readingMode='explanations';location.hash='note/'+b.dataset.id;}else if(b.id==='retry-load')location.reload();});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();(location.hash==='#courses'?$('#course-search'):$('#workspace input[type=search]')||$('#search'))?.focus();}if(e.key==='Enter'&&e.target.matches('.note-card'))location.hash='note/'+e.target.dataset.id;});
window.addEventListener('hashchange',()=>{route();window.scrollTo(0,0);});
$('#search').oninput=render;$('#sort').onchange=render;for(const [id,v] of [['grid-view','grid'],['list-view','list']])$('#'+id).onclick=()=>{layout=v;$('#grid-view').classList.toggle('active',v==='grid');$('#list-view').classList.toggle('active',v==='list');render();};
$('#scope').onchange=()=>{if($('#scope').selectedIndex){Notebook.query=$('#search').value;$('#scope').selectedIndex=0;location.hash='mine';}};
route();

