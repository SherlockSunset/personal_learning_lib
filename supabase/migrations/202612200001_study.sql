-- Keep the data schema out of PostgREST's exposed schemas.
begin;
create schema if not exists zhixu_private;
revoke all on schema zhixu_private from public, anon;
grant usage on schema zhixu_private to authenticated;
create table zhixu_private.study_records (
 owner uuid not null references auth.users(id) on delete cascade,
 k text not null check (k = 'zhixu-courses-v1' or k ~ '^zhixu-(summary|quiz|reading|annotations)-v1:[a-z0-9_-]{1,150}$'),
 rev integer not null check (rev>0),
 op uuid not null,
 body text not null check (octet_length(body)<=8388608 and jsonb_typeof(body::jsonb) in ('array','object')),
 stamp timestamptz not null default now(),
 primary key(owner,k,rev), unique(owner,op)
);
alter table zhixu_private.study_records enable row level security;
revoke all on zhixu_private.study_records from public, anon, authenticated;
grant select,insert,delete on zhixu_private.study_records to authenticated;
create policy own_read on zhixu_private.study_records for select to authenticated using (owner=(select auth.uid()));
create policy own_insert on zhixu_private.study_records for insert to authenticated with check (owner=(select auth.uid()));
create policy own_compact on zhixu_private.study_records for delete to authenticated using (owner=(select auth.uid()) and k not like 'zhixu-summary-%');

create or replace function public.zhixu_sync(action_name text,payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 uid uuid:=auth.uid();
 target text:=payload->>'key';
 prev integer;
 operation uuid;
 seen zhixu_private.study_records%rowtype;
 result jsonb;
begin
 if uid is null then raise insufficient_privilege; end if;
 if action_name='pull' then
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from (
   select distinct on (k) k as key, rev,body as value,stamp
   from zhixu_private.study_records where owner=uid order by k,rev desc
  ) t;
  return result;
 elsif action_name='history' and target like 'zhixu-summary-%' then
  select coalesce(jsonb_agg(jsonb_build_object('key',k,'rev',rev,'value',body,'stamp',stamp) order by rev desc),'[]'::jsonb)
   into result from zhixu_private.study_records where owner=uid and k=target;
  return result;
 elsif action_name='put' then
  operation:=(payload->>'op')::uuid;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select * into seen from zhixu_private.study_records where owner=uid and op=operation;
  if found then
   if seen.k is distinct from target or seen.body is distinct from (payload->>'value') then raise exception 'operation mismatch'; end if;
   return jsonb_build_object('rev',seen.rev);
  end if;
  select coalesce(max(rev),0) into prev from zhixu_private.study_records where owner=uid and k=target;
  if prev is distinct from (payload->>'rev')::integer then return '{"conflict":true}'::jsonb; end if;
  insert into zhixu_private.study_records(owner,k,rev,op,body) values(uid,target,prev+1,operation,payload->>'value');
  if target not like 'zhixu-summary-%' then
   delete from zhixu_private.study_records where owner=uid and k=target and rev<=prev;
  end if;
  return jsonb_build_object('rev',prev+1);
 end if;
 raise exception 'unsupported action';
end;
$$;
revoke all on function public.zhixu_sync(text,jsonb) from public,anon;
grant execute on function public.zhixu_sync(text,jsonb) to authenticated;
commit;
