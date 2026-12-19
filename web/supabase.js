// Supabase Auth and PostgREST. Only publishable keys belong in the bundle.
export function cloudClient(config,persist,transport=fetch){
 let renewing;
 async function call(path,body,token){
  const headers={apikey:config.key,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const res=await transport(config.url+path,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error(res.status===401||path.includes('/token?')?'请重新登录':'同步失败 ('+res.status+')');
  if(res.status!==204)return res.json();
 }
 async function auth(grant,body){
  const s=await call('/auth/v1/token?grant_type='+grant,body);
  if(!s.user?.id||!s.access_token||!s.refresh_token)throw Error('登录响应不完整');
  return {id:s.user.id,name:s.user.email,token:s.access_token,refresh:s.refresh_token,expires:s.expires_at*1000};
 }
 return async function request(action,data,user){
  if(action==='login')return auth('password',{email:data.name,password:data.password});
  if(action==='logout')return call('/auth/v1/logout?scope=local',{},user.token);
  if(Date.now()+60000>=user.expires){
   renewing??=auth('refresh_token',{refresh_token:user.refresh}).then(next=>{
    if(next.id!==user.id)throw Error('账号不匹配');
    Object.assign(user,next);persist(user);
   }).finally(()=>{renewing=null;});
   await renewing;
  }
  return call('/rest/v1/rpc/zhixu_sync',{action_name:action,payload:data},user.token);
 };
}
