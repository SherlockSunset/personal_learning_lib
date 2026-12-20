// Only explicit links. A shared resource connects two topics without
// inferring prerequisite or semantic relationships.
Desk.graph=(host,topics,refs)=>{
 const box=document.createElement('details');
 box.className='zx-item';
 box.innerHTML='<summary>知识图谱 · 共享材料</summary><p>选择专题查看直接关联，点击相邻专题继续探索。</p>';
 host.firstChild.after(box);
 if(!topics.length){box.append('先建一个专题并关联材料。');return;}
 const select=document.createElement('select'),graph=document.createElement('div');
 select.setAttribute('aria-label','图谱中心专题');
 select.innerHTML=Desk.options(topics.map(t=>[t.id,t.fields.title]));
 graph.className='zx-map';
 function draw(){
  const t=topics.find(x=>x.id===select.value);
  graph.innerHTML='<strong>'+esc(t.fields.title)+'</strong><div>'+t.links.map(key=>{
   const item=refs.get(key),others=topics.filter(x=>x!==t&&x.links.includes(key));
   return '<section><div>'+(item?'<a href="'+esc(item.href)+'">'+esc(item.label)+'</a>':'来源失效 · '+esc(key))+'</div>'+
    (others.length?'<div>'+others.map(x=>'<button class="secondary" data-center="'+x.id+'">'+esc(x.fields.title)+'</button>').join('')+'</div>':'')+'</section>';
  }).join('')+(t.links.length?'':'<p>请在编辑页关联材料。</p>')+'</div>';
  Desk.bind(graph,'center',id=>{select.value=id;draw();select.focus();});
 }
 select.onchange=draw;box.append(select,graph);draw();
};
