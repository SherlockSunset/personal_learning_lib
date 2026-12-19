// Run manually or from a local scheduler with credentials supplied at runtime.
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {cloudClient} from '../web/supabase.js';
import {createRestore} from '../web/restore.js';
import {LearningCore} from '../web/learning-core.js';
import {AnnotationCore} from '../web/annotations-core.js';
import {QuizCore} from '../web/quiz-core.js';
import {root} from './content.mjs';

export async function snapshot(request,account){
 const rows=await request('pull',{},account);
 if(!Array.isArray(rows)||!rows.length)throw Error('账号没有记录，未生成空快照');
 const validate=createRestore({LearningCore,AnnotationCore,QuizCore}).validate;
 const storage={localStorage:[],sessionStorage:[]};
 const summaryHistory=[];
 for(const {key,value,rev} of rows){
  validate(key,JSON.parse(value));
  storage.localStorage.push({key,value});
  if(key.startsWith('zhixu-summary-')){
   const history=await request('history',{key},account);
   if(!history.some(r=>r.rev===rev&&r.value===value))throw Error('总结快照不完整');
   summaryHistory.push(...history.filter(r=>r.rev<=rev));
  }
 }
 return {format:'zhixu-local-records',version:1,exportedAt:new Date().toISOString(),scope:'已同步的个人学习记录',storage,memoryRecords:[],warnings:[],summaryHistory};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {ZHIXU_SUPABASE_URL:url,ZHIXU_SUPABASE_PUBLISHABLE_KEY:key,ZHIXU_EMAIL:name,ZHIXU_PASSWORD:password}=process.env;
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)||!name||!password)throw Error('请在本机运行环境配置项目地址、公开密钥和备份账号');
 const request=cloudClient({url,key},()=>{});
 const account=await request('login',{name,password});
 try{
  const data=await snapshot(request,account);
  const folder=path.join(root,'.local-data','backups',account.id);
  await fs.mkdir(folder,{recursive:true,mode:0o700});
  const file=path.join(folder,data.exportedAt.replace(/[:.]/g,'-')+'.json');
  await fs.writeFile(file,JSON.stringify(data),{flag:'wx',mode:0o600});
  if(JSON.stringify(JSON.parse(await fs.readFile(file,'utf8')))!==JSON.stringify(data))throw Error('快照回读失败');
  console.log('本机已保存并回读 '+data.storage.localStorage.length+' 组记录，文件名 '+path.basename(file));
 }finally{await request('logout',{},account);}
}
