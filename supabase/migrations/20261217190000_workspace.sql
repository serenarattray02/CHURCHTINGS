create function mc_private.can_view(d text) returns boolean language sql stable security definer set search_path='' as $$
select mc_private.mc_active() and (mc_private.mc_manages(d) or exists(select 1 from public.mc_profiles where id=auth.uid() and (department=d or d=any(additional_departments))))
$$;
revoke all on function mc_private.can_view(text) from public;
grant execute on function mc_private.can_view(text) to authenticated;
alter table public.mc_equipment drop constraint mc_equipment_status_check,
 add constraint mc_equipment_status_check check(status in ('Operational','Needs Inspection','Under Maintenance','Out of Service')),
 add column category text, add column manufacturer text, add column model text, add column serial_number text, add column location text, add column condition text, add column last_inspection date, add column next_maintenance date;
alter policy equipment_read on public.mc_equipment to authenticated using(mc_private.can_view(department));
alter policy incident_create on public.mc_incidents to authenticated with check(user_id=auth.uid() and not resolved and mc_private.can_view(department));
alter policy incident_read on public.mc_incidents to authenticated using(mc_private.can_view(department) and (user_id=auth.uid() or mc_private.mc_manages(department)));
create table public.mc_maintenance(id uuid primary key default gen_random_uuid(), equipment_id bigint not null references public.mc_equipment, work_date date not null, work text not null, author uuid default auth.uid());
create table public.mc_readiness(service_date date not null, service_type text not null,department text not null check(department in ('Perfect Sound','Project Projection','Light of the Word','ATEM/Camera')), status text not null check(status in ('Not Started','Preparing','Ready','Technical Issue','Service In Progress','Completed')),updated_by uuid, updater text,updated_at timestamptz,primary key(service_date,service_type,department));
create table public.mc_debriefs(id uuid primary key default gen_random_uuid(),service_date date not null,service_type text not null,department text not null,author uuid not null default auth.uid(),wins text,challenges text,issues text,solutions text,lessons text,improvements text,actions text,assigned_to uuid references public.mc_profiles,status text not null default 'Open' check(status in ('Open','In Progress','Completed')),created_at timestamptz default now());
create table public.mc_articles(id uuid primary key default gen_random_uuid(),department text not null,category text not null,title text not null,symptoms text,diagnosis text,solution text,fallback text,equipment text,escalation text,updated_at timestamptz default now());
create table public.mc_signals(id uuid primary key default gen_random_uuid(),department text not null,title text not null,nodes jsonb not null);
create table public.mc_assets(id uuid primary key default gen_random_uuid(),department text not null,category text not null,name text not null,description text,version text,path text unique not null,created_at timestamptz default now(),check(split_part(path,'/',1)=replace(department,'/','_') and path !~ '\.\.'));
create table public.mc_suggestions(id uuid primary key default gen_random_uuid(),author uuid not null default auth.uid(),category text not null,body text not null,status text not null default 'Submitted' check(status in ('Submitted','Under Review','Approved','In Progress','Completed','Declined')),created_at timestamptz default now());
create table public.mc_spotlights(id uuid primary key default gen_random_uuid(),name text not null,department text not null,achievement text not null,description text,recognition_date date not null,photo text unique,consent boolean default false not null,approved_by uuid,approved_at timestamptz);
alter table public.mc_announcements add column featured boolean not null default false;
create function mc_private.workspace_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'DELETE' then
  if tg_table_name='mc_readiness' then
   new.updated_by=auth.uid(); new.updated_at=now(); select display_name into new.updater from public.mc_profiles where id=auth.uid();
  elsif tg_table_name='mc_articles' then new.updated_at=now();
  elsif tg_table_name='mc_maintenance' then new.author=auth.uid();
  elsif tg_table_name='mc_spotlights' then new.approved_by=auth.uid(); new.approved_at=now();
  elsif tg_table_name='mc_debriefs' then
   if tg_op='UPDATE' then new.author=old.author; end if;
   if new.assigned_to is not null and not exists(select from public.mc_profiles where id=new.assigned_to and not suspended and (department=new.department or new.department=any(additional_departments))) then raise exception 'Choose an active department member'; end if;
  end if;
 end if;
 insert into public.mc_audit(actor,action) values(auth.uid(),tg_table_name||' '||tg_op||' '||coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id',to_jsonb(new)->>'department',''));
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
do $$
declare t text;
begin
 foreach t in array array['mc_maintenance','mc_readiness','mc_debriefs','mc_articles','mc_signals','mc_assets','mc_suggestions','mc_spotlights'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('create policy active on public.%I as restrictive to authenticated using(mc_private.mc_active()) with check(mc_private.mc_active())',t);
 execute format('create trigger workspace_change before insert or update or delete on public.%I for each row execute function mc_private.workspace_change()',t);
 if t in ('mc_readiness','mc_articles','mc_assets','mc_signals') then
 execute format('create policy department_read on public.%I for select to authenticated using(mc_private.can_view(department))',t);
 end if;
 if t in ('mc_readiness','mc_articles','mc_assets','mc_debriefs') then
 execute format('create policy department_manage on public.%I to authenticated using(mc_private.mc_manages(department)) with check(mc_private.mc_manages(department))',t);
 end if;
 end loop;
end $$;
create policy maintenance_manage on public.mc_maintenance to authenticated using(exists(select from public.mc_equipment e where e.id=equipment_id and mc_private.mc_manages(e.department)));
create policy feedback_add on public.mc_debriefs for insert to authenticated with check(author=auth.uid() and mc_private.can_view(department) and assigned_to is null and status='Open');
create policy feedback_read on public.mc_debriefs for select to authenticated using((author=auth.uid() or assigned_to=auth.uid()) and mc_private.can_view(department));
create policy suggestion_add on public.mc_suggestions for insert to authenticated with check(author=auth.uid() and status='Submitted');
create policy suggestion_read on public.mc_suggestions for select to authenticated using(author=auth.uid() or mc_private.mc_is_admin());
create policy suggestion_update on public.mc_suggestions for update to authenticated using(mc_private.mc_is_admin());
create policy spotlight_admin on public.mc_spotlights to authenticated using(mc_private.mc_is_admin());
grant select(id,name,department,achievement,description,recognition_date,photo,consent) on public.mc_spotlights to anon;
create policy published on public.mc_spotlights for select to anon,authenticated using(consent);
create policy directory_avatars on storage.objects for select to authenticated using(bucket_id='mc-avatars' and mc_private.mc_active() and exists(select from public.mc_profiles p where p.id::text=split_part(name,'/',1) and p.removed_at is null));
create index on public.mc_suggestions(author);
create index on public.mc_maintenance(equipment_id);
create index on public.mc_debriefs(department,service_date);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('mc-assets','mc-assets',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','application/pdf','application/vnd.openxmlformats-officedocument.presentationml.presentation']),
('mc-spotlight','mc-spotlight',false,5242880,array['image/jpeg','image/png','image/webp']);
create function mc_private.asset_department(path text) returns text language sql immutable as $$
select replace(split_part(path,'/',1),'ATEM_Camera','ATEM/Camera')
$$;
create policy assets_view on storage.objects for select to authenticated using(bucket_id='mc-assets' and mc_private.can_view(mc_private.asset_department(name)));
create policy assets_write on storage.objects to authenticated using(bucket_id='mc-assets' and mc_private.mc_active() and mc_private.mc_manages(mc_private.asset_department(name))) with check(bucket_id='mc-assets' and mc_private.mc_active() and mc_private.mc_manages(mc_private.asset_department(name)) and name ~ '^[A-Za-z _]+/[a-f0-9-]+\.(png|jpg|webp|mp4|pdf|pptx)$');
create policy portrait_manage on storage.objects to authenticated using(bucket_id='mc-spotlight' and mc_private.mc_is_admin()) with check(bucket_id='mc-spotlight' and mc_private.mc_is_admin() and name ~ '^[a-f0-9-]+\.(png|jpg|webp)$');
create policy portrait_public on storage.objects for select to anon,authenticated using(bucket_id='mc-spotlight' and exists(select from public.mc_spotlights s where s.consent and s.photo=objects.name));
alter publication supabase_realtime add table public.mc_readiness;
