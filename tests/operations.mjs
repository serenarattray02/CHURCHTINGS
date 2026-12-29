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
await db.exec(`
create schema storage;
grant usage on schema storage to authenticated;
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to authenticated;
`+baseline.split('\n').filter(line=>/^create table public.mc_(assets|readiness|articles|signals)\(/.test(line)).join('\n')+
baseline.slice(baseline.indexOf('create function mc_private.asset_department'),baseline.indexOf('create policy portrait_',baseline.indexOf('create policy assets_write')))+`
alter table mc_assets enable row level security;
grant select,insert,update,delete on mc_assets to authenticated;
create policy department_read on mc_assets for select to authenticated using(mc_private.can_view(department));
create policy department_manage on mc_assets to authenticated using(mc_private.mc_manages(department));
`)
await db.exec(file('_production.sql'))
await db.exec(fs.readFileSync('tests/production.sql','utf8'))
// Exercise the actual workspace policy loop for just the documentation tables.
const policies=baseline.slice(baseline.indexOf('do $$'),baseline.indexOf('create policy maintenance_manage'))
await db.exec(policies.replace(/foreach t in array array.* loop/,"foreach t in array array['mc_articles','mc_signals'] loop"))
await db.exec(file('_article_images.sql'))
await db.exec(fs.readFileSync('tests/articles.sql','utf8'))
console.log('Passed')
}catch(e){console.error(e.message,e.where);process.exitCode=1}
