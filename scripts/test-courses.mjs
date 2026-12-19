import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=await fs.readFile(new URL('../web/courses.js',import.meta.url),'utf8');
function setup(initial=null,blocked=false){
 let stored=initial;
 const nodes=new Map();
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',innerHTML:'',scrollIntoView(){},focus(){}});return nodes.get(id);};
 const form=node('#course-form');form.elements=Object.fromEntries(['title','summary','url','watched'].map(k=>[k,{value:'',focus(){}}]));form.reset=()=>Object.values(form.elements).forEach(n=>n.value='');
 const context=vm.createContext({document:{querySelector:node},localStorage:{getItem(){if(blocked)throw Error();return stored;},setItem(k,v){if(blocked)throw Error();stored=v;}},crypto:{randomUUID:()=> 'course-test'},URL,Date,confirm:()=>true});
 context.Study={storage:context.localStorage};
 vm.runInContext(source+';CourseUI.mount();',context);
 const submit=(title,summary,url)=>{Object.assign(form.elements.title,{value:title});form.elements.summary.value=summary;form.elements.url.value=url;form.onsubmit({preventDefault(){}});};
 return {node,submit,snapshot:()=>vm.runInContext('CourseUI.snapshot()',context),stored:()=>stored};
}
const video='https://www.bilibili.com/video/BV1T916ztENz/?p=12&vd_source=example';
const app=setup();app.submit('课程 <标题>','总结\n<script>alert(1)</script>',video);
assert.equal(JSON.parse(app.stored())[0].url,video);
assert.match(app.node('#course-status').textContent,/已保存/);
assert.match(app.node('#course-list').innerHTML,/&lt;script&gt;/);
assert.doesNotMatch(app.node('#course-list').innerHTML,/<script>/);
const reload=setup(app.stored());assert.match(reload.node('#course-list').innerHTML,/课程 &lt;标题&gt;/);
reload.node('#course-search').oninput({target:{value:'不存在'}});assert.match(reload.node('#course-list').innerHTML,/没有匹配/);
reload.submit('危险链接','总结','javascript:alert(1)');assert.match(reload.node('#course-status').textContent,/HTTP/);assert.equal(JSON.parse(reload.stored()).length,1);
reload.node('#course-list').onclick({target:{closest:()=>({dataset:{courseEdit:'course-test'}})}});
reload.submit('编辑后的标题','新总结',video);assert.equal(JSON.parse(reload.stored()).length,1);assert.equal(JSON.parse(reload.stored())[0].title,'编辑后的标题');
reload.node('#course-list').onclick({target:{closest:()=>({dataset:{courseRemove:'course-test'}})}});assert.equal(JSON.parse(reload.stored()).length,0);
const corrupt=setup('{broken');corrupt.submit('临时课程','总结','');assert.match(corrupt.node('#course-status').textContent,/临时保存/);assert.equal(corrupt.stored(),'{broken');
const blocked=setup(null,true);blocked.submit('临时课程','总结','');assert.match(blocked.node('#course-list').innerHTML,/临时课程/);assert.match(blocked.node('#course-status').textContent,/临时保存/);
assert.equal(blocked.snapshot()[0].record[0].title,'临时课程');assert.ok(blocked.snapshot()[0].warning);
console.log('Passed: course persistence/reload, escaping, video parameters, search, edit/delete, unsafe URLs, corrupt and blocked storage.');
