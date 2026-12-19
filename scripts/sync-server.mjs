// Isolated test fixture for test-study-browser.mjs. Never binds a public interface.
import http from 'node:http';
import {DatabaseSync,backup} from 'node:sqlite';
import {randomUUID,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {root} from './content.mjs';
import {LearningCore} from '../web/learning-core.js';
import {AnnotationCore} from '../web/annotations-core.js';
import {QuizCore} from '../web/quiz-core.js';
import {createRestore} from '../web/restore.js';

export function repository(file){
 const db=new DatabaseSync(file);
 db.exec(`pragma busy_timeout=5000;
 create table if not exists accounts(id text primary key,name text unique,salt text,hash blob);
 create table if not exists records(owner text,k text,rev integer,op text,value text,stamp text,
 primary key(owner,k,rev),unique(owner,op));`);
 const validate=createRestore({LearningCore,AnnotationCore,QuizCore}).validate;
 const latest=db.prepare('select k as key,rev,value,stamp from records where owner=? and k=? order by rev desc limit 1');
 function create(name,password){
  if(!/^[a-z0-9_-]{1,48}$/i.test(name)||password.length<12)throw Error('账号仅限字母数字、横线和下划线，口令至少 12 位');
  const salt=randomBytes(16).toString('hex');
  db.prepare('insert into accounts values(?,?,?,?)').run(randomUUID(),name,salt,scryptSync(password,salt,64));
 }
 function login(name,password){
  const row=db.prepare('select * from accounts where name=?').get(name);
  const hash=scryptSync(password,row?.salt||'no-user',64);
  return row&&timingSafeEqual(hash,row.hash)?row.id:null;
 }
 function put(owner,{key,rev,value,op}){
  if(!Number.isSafeInteger(rev)||rev<0||typeof value!=='string'||typeof op!=='string'||!/^[a-z0-9-]{1,80}$/i.test(op))throw Error('invalid');
  validate(key,JSON.parse(value));
  db.exec('begin immediate');
  try{
   const seen=db.prepare('select k,rev,value from records where owner=? and op=?').get(owner,op);
   const current=latest.get(owner,key);
   if(seen&&(seen.k!==key||seen.value!==value))throw Error('operation mismatch');
   if(!seen&&(current?.rev||0)===rev){
    db.prepare('insert into records values(?,?,?,?,?,?)').run(owner,key,rev+1,op,value,new Date().toISOString());
    if(!key.startsWith('zhixu-summary-'))db.prepare('delete from records where owner=? and k=? and rev<?').run(owner,key,rev+1);
   }
   db.exec('commit');
   return seen?{rev:seen.rev}:(current?.rev||0)!==rev?{conflict:true}:{rev:rev+1};
  }catch(err){db.exec('rollback');throw err;}
 }
 const pull=owner=>db.prepare('select k as key,rev,value,stamp from records r where owner=? and rev=(select max(rev) from records where owner=r.owner and k=r.k)').all(owner);
 const versions=(owner,key)=>db.prepare('select k as key,rev,value,stamp from records where owner=? and k=? order by rev desc').all(owner,key);
 return {create,login,put,pull,versions,close:()=>db.close(),snapshot:dest=>backup(db,dest)};
}

export function makeServer(){
 const base=path.resolve(root,'dist');

 return http.createServer(async(req,res)=>{
  const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try{
   const host='127.0.0.1:'+req.socket.localPort;
   if(req.headers.host!==host)return send(403,{});
   const url=new URL(req.url,'http://'+host);
   if(req.method==='GET'){
    const file=path.resolve(base,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
    if(!file.startsWith(base+path.sep))return send(403,{});
    let data=await fs.readFile(file);
    const html=file===path.join(base,'index.html');
    const types={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml'};
    res.writeHead(200,{'Content-Type':html?'text/html; charset=utf-8':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end(data);
   }
   return send(405,{});
  }catch{send(req.method==='GET'?404:400,{});}
 });
}
