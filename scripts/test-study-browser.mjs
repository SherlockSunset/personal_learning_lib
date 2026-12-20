import assert from 'node:assert/strict';
import {repository,makeServer} from './sync-server.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'study-'));
const repo=repository(':memory:');
const password=crypto.randomUUID();
repo.create('demo',password);
const server=makeServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port+'/';
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.EDGE_BIN?{executablePath:process.env.EDGE_BIN}:{})});
 const errors=[];
 const page=async()=>{
  const p=await browser.newPage({viewport:{width:390,height:844}});
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  p.on('dialog',d=>d.accept());
  // No external traffic, even if the build already contains a real configuration.
  await p.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin!==new URL(base).origin){
    if(url.origin!=='https://unit.supabase.co')return route.abort();
    const headers={'Access-Control-Allow-Origin':new URL(base).origin,'Access-Control-Allow-Headers':'content-type,authorization,apikey','Access-Control-Allow-Methods':'POST'};
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const data=request.postDataJSON();
    const id=repo.login('demo',password);
    if(url.pathname==='/auth/v1/token'){
     assert.equal(data.password,password);
     return route.fulfill({headers,json:{user:{id,email:'demo'},expires_at:Date.now()/1000+3600,access_token:'mock-session',refresh_token:'mock-refresh'}});
    }
    assert.equal(request.headers().authorization,'Bearer mock-session');
    if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
    const {action_name:action,payload}=data;
    const result=action==='pull'?repo.pull(id):action==='put'?repo.put(id,payload):repo.versions(id,payload.key);
    return route.fulfill({headers,json:result});
   }
   return route.continue();
  });
  await p.goto(base);return p;
 };
 const a=await page();
 assert.equal(await a.locator('.category-label span').textContent(),'6');
 const note='#note/note-agent-data-loop/explanations';
 const input='#personal-summary-input',button='.records-export';
 await a.goto(base+note);await a.fill(input,'访客笔记');
 await a.click(button);
 const [download]=await Promise.all([a.waitForEvent('download'),a.click('[data-save]')]);
 const file=path.join(dir,'backup.json');await download.saveAs(file);
 const backup=JSON.parse(await fs.readFile(file,'utf8'));
 assert.ok(backup.storage.localStorage.some(x=>x.value.includes('访客笔记')));
 const b=await page();
 await b.click(button);
 await b.setInputFiles('.records-panel input[type=file]',file);
 await b.waitForSelector('[data-plan] button');
 await Promise.all([b.waitForEvent('load'),b.click('[data-plan] button')]);
 await b.goto(base+note);assert.equal(await b.inputValue(input),'访客笔记');
 if(!process.env.TEST_CLOUD){
  assert.equal(await a.locator('[data-account] form').count(),0);
  assert.deepEqual(errors,[]);console.log('Passed: static guest mode and import without login.');
 }else{
 const login=async p=>{
  if(!await p.locator('.records-panel').isVisible())await p.click(button);
  await p.fill('[data-account] [name=name]','demo');await p.fill('[data-account] [name=password]',password);
  await Promise.all([p.waitForEvent('load'),p.click('[data-account] form button')]);
  await p.goto(base+note);
 };
 await login(a);
 assert.equal(await a.inputValue(input),'');
 await a.fill(input,'账号总结');
 await a.evaluate(()=>Desk.put('task',{title:'账号疑问',state:'待学习',priority:'普通'}));
 await a.waitForFunction(()=>document.querySelector('.records-export').textContent.includes('已同步'));
 await login(b);assert.equal(await b.inputValue(input),'账号总结');
 assert.equal(await b.evaluate(()=>Desk.list('task')[0].fields.title),'账号疑问');
 await b.click(button);await b.getByText('总结历史',{exact:true}).click();
 await b.waitForSelector('[data-results] pre');
 assert.equal(await b.locator('[data-results] pre').first().textContent(),'账号总结');
 await Promise.all([b.waitForEvent('load'),b.getByText('退出',{exact:true}).click()]);
 await b.goto(base+note);assert.equal(await b.inputValue(input),'访客笔记');
 assert.equal(await b.evaluate(()=>Desk.list('task').length),0);
 assert.deepEqual(errors,[]);
 const copy=path.join(dir,'backup.sqlite');await repo.snapshot(copy);
 const restored=repository(copy);
 assert.ok(restored.pull(restored.login('demo',password)).some(r=>r.value.includes('账号总结')));
 restored.close();
 console.log('Passed: mobile viewport, JSON export/restore, independent browser profiles, login, sync, versions, logout, SQLite recovery.');
 }
}finally{
 await browser?.close();server.close();repo.close();
 await fs.rm(dir,{recursive:true,force:true});
}
