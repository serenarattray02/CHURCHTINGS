import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
const db=new PGlite()
const file=s=>fs.readFileSync('supabase/migrations/'+fs.readdirSync('supabase/migrations').find(f=>f.endsWith(s)),'utf8')
try{
await db.exec(`
create role authenticated; create role anon; create schema auth; create schema mc_private;
grant usage on schema auth,mc_private to authenticated;
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table mc_profiles(id uuid primary key,department text,additional_departments text[],suspended boolean default false,removed_at timestamp,role text);
create table mc_equipment(id bigint primary key,department text);
create table mc_roster(user_id uuid,department text,id bigint default 1,response text);
create table mc_audit(actor uuid,action text);
create function mc_private.mc_active() returns boolean language sql security definer as $$select exists(select from public.mc_profiles where id=auth.uid() and not suspended)$$;
create function mc_private.mc_is_admin() returns boolean language sql security definer as $$select role='admin' from public.mc_profiles where id=auth.uid()$$;
create function mc_private.mc_manages(d text) returns boolean language sql security definer as $$select mc_private.mc_is_admin() or exists(select from public.mc_profiles where id=auth.uid() and role='leader' and department=d)$$;
grant all on mc_roster,mc_equipment to authenticated;
create policy baseline on mc_equipment to authenticated using(true);
create policy baseline on mc_roster to authenticated using(true);
`)
const baseline=file('0000_workspace.sql')
await db.exec(baseline.split('alter table')[0]+baseline.slice(baseline.indexOf('create function mc_private.workspace_change'),baseline.indexOf('do $$')))
await db.exec(file('_operations.sql'))
await db.exec(fs.readFileSync('tests/operations.sql','utf8'))
console.log('Passed')
}catch(e){console.error(e.message,e.where);process.exitCode=1}
