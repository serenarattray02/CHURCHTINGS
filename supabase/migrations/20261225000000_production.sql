begin;
-- Existing files have no evidence of approval. Leave them pending.
alter table public.mc_assets
 add column approved_at timestamptz, add column approved_by uuid,
 add unique(id,department);
revoke insert,update on public.mc_assets from authenticated;
grant insert(department,name,path,category,description,version),update(approved_at,description)
 on public.mc_assets to authenticated;
create policy asset_release on public.mc_assets as restrictive for select to authenticated
 using(mc_private.can_view(department) and (approved_at is not null or mc_private.mc_manages(department)));
alter policy assets_view on storage.objects using(bucket_id='mc-assets' and exists(
 select from public.mc_assets a where a.path=storage.objects.name and a.approved_at is not null
 and mc_private.can_view(a.department)));
-- Upload new versions under new keys. Never overwrite an approved file.
create policy asset_immutable on storage.objects as restrictive for update to authenticated
 using(bucket_id<>'mc-assets') with check(bucket_id<>'mc-assets');
create policy asset_unlink_first on storage.objects as restrictive for delete to authenticated
 using(bucket_id<>'mc-assets' or not exists(select from public.mc_assets a where a.path=storage.objects.name));

create table public.mc_quality(
 id uuid primary key default gen_random_uuid(),department text not null,
 service_date date not null, service_type text not null,
 content text not null check(length(trim(content)) between 1 and 240),
 spelling boolean not null,scripture boolean not null,resolution boolean not null,
 readability boolean not null,audio boolean not null,notes text,
 approved_at timestamptz,approved_by uuid,
 unique(department,service_date,service_type,content),
 check(approved_at is null or spelling and scripture and resolution and readability and audio)
);
create table public.mc_projects(
 id uuid primary key default gen_random_uuid(),
 department text not null check(department in ('Photography','Graphic Design','Social Media')),
 title text not null check(length(trim(title)) between 1 and 150),
 brief text not null check(length(trim(brief)) between 1 and 12000),
 assignee uuid not null references public.mc_profiles,deadline date not null,
 deliverable uuid,approved_at timestamptz,approved_by uuid,
 foreign key(deliverable,department) references public.mc_assets(id,department)
);
create table public.mc_revisions(
 id uuid primary key default gen_random_uuid(),project_id uuid not null references public.mc_projects,
 author uuid not null default auth.uid(),created_at timestamptz not null default now(),
 body text not null check(length(trim(body)) between 1 and 8000)
);
create table public.mc_handovers(
 id uuid primary key default gen_random_uuid(),department text not null,
 service_date date not null,service_type text not null,
 incoming_date date not null,incoming_service text not null,
 incoming uuid not null references public.mc_profiles,author uuid not null default auth.uid(),
 summary text not null check(length(trim(summary)) between 1 and 8000),
 issue text check(length(trim(issue)) between 1 and 4000),
 acknowledged_at timestamptz,resolution text,resolved_by uuid,resolved_at timestamptz,
 check(incoming_date>service_date or incoming_date=service_date and incoming_service<>service_type)
);
create function mc_private.production_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='mc_handovers' then
  if tg_op='INSERT' then
   if not mc_private.in_team(new.incoming,new.department) then raise exception 'Choose an active incoming operator'; end if;
  else
   if new.acknowledged_at is distinct from old.acknowledged_at then
    if auth.uid()<>old.incoming or old.acknowledged_at is not null or not mc_private.in_team(auth.uid(),old.department)
     then raise exception 'Only the incoming operator may acknowledge once';end if;
    new.acknowledged_at=now();
   end if;
   if new.resolution is distinct from old.resolution then
    if not mc_private.mc_manages(old.department) or old.issue is null or length(trim(coalesce(new.resolution,'')))=0
     then raise exception 'A department leader must record the resolution';end if;
    new.resolved_by=auth.uid();new.resolved_at=now();
   end if;
  end if;
  return new;
 elsif tg_table_name='mc_projects' then
  if not mc_private.in_team(new.assignee,new.department) then raise exception 'Choose an active creative member';end if;
  if tg_op='UPDATE' and (new.brief,new.assignee,new.deadline) is distinct from (old.brief,old.assignee,old.deadline) then
   new.deliverable=null;
  end if;
  if new.deliverable is not null then
   perform 1 from public.mc_assets where id=new.deliverable and department=new.department and approved_at is not null for share;
   if not found then raise exception 'Choose an approved department asset';end if;
  end if;
  new.approved_at=case when new.deliverable is not null then now() end;
 elsif tg_table_name='mc_assets' then
  if tg_op='INSERT' or new.description is distinct from old.description then new.approved_at=null;end if;
  if new.approved_at is not null then
   if length(trim(coalesce(new.description,'')))=0 then raise exception 'Add usage instructions before approval';end if;
   if not exists(select from storage.objects where bucket_id='mc-assets' and name=new.path) then raise exception 'Upload the file before approval';end if;
  else
   if exists(select from public.mc_projects where deliverable=new.id) then raise exception 'Reopen linked projects before unpublishing';end if;
  end if;
 elsif tg_table_name='mc_quality' then
  if tg_op='INSERT' or (new.spelling,new.scripture,new.resolution,new.readability,new.audio,new.notes)
   is distinct from (old.spelling,old.scripture,old.resolution,old.readability,old.audio,old.notes)
   then new.approved_at=null;end if;
 end if;
 if new.approved_at is not null then new.approved_at=now();new.approved_by=auth.uid();
 else new.approved_by=null;end if;
 return new;
end $$;
create trigger validate_production before insert or update on public.mc_assets for each row execute function mc_private.production_change();
do $$
declare t text;
begin
 foreach t in array array['mc_quality','mc_handovers','mc_projects','mc_revisions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy active_only on public.%I as restrictive to authenticated using(mc_private.mc_active())',t);
  execute format('create trigger workspace_change before insert or update on public.%I for each row execute function mc_private.workspace_change()',t);
  if t<>'mc_revisions' then
   execute format('create policy scoped on public.%I to authenticated using(mc_private.mc_manages(department))',t);
   execute format('create trigger validate_production before insert or update on public.%I for each row execute function mc_private.production_change()',t);
  end if;
  if t in ('mc_quality','mc_handovers') then
   execute format('alter table public.%I add check(department in (''ATEM/Camera'',''Graphic Design'',''Light of the Word'',''Perfect Sound'',''Photography'',''Project Projection'',''Social Media'')), add check(service_type in (''The eXperience Service'',''Ready@20'',''Special programs''))',t);
  end if;
 end loop;
end $$;
alter table public.mc_handovers add check(incoming_service in ('The eXperience Service','Ready@20','Special programs'));
grant insert(department,service_date,service_type,content,spelling,scripture,resolution,readability,audio,notes),
 update(spelling,scripture,resolution,readability,audio,notes,approved_at) on public.mc_quality to authenticated;
grant insert(department,title,brief,assignee,deadline),update(brief,assignee,deadline,deliverable) on public.mc_projects to authenticated;
grant insert(project_id,body) on public.mc_revisions to authenticated;
grant insert(department,service_date,service_type,incoming_date,incoming_service,incoming,summary,issue),
 update(acknowledged_at,resolution) on public.mc_handovers to authenticated;
create policy approved_quality on public.mc_quality for select to authenticated using(approved_at is not null and mc_private.can_view(department));
create policy assigned_project on public.mc_projects for select to authenticated using(assignee=auth.uid() and mc_private.can_view(department));
create policy revision_read on public.mc_revisions for select to authenticated using(exists(select from public.mc_projects p where p.id=project_id));
create policy revision_add on public.mc_revisions for insert to authenticated with check(exists(select from public.mc_projects p where p.id=project_id and p.deliverable is null));
create policy incoming_read on public.mc_handovers for select to authenticated using(incoming=auth.uid() and mc_private.can_view(department));
create policy incoming_ack on public.mc_handovers for update to authenticated using(incoming=auth.uid() and mc_private.can_view(department));
create index on public.mc_revisions(project_id);
create index on public.mc_projects(deliverable);
create index on public.mc_handovers(incoming_date,incoming_service,department);

-- Never return roster, updater, file, free-text or user fields to the display.
create function public.mc_booth(day_ny date,service text)
returns table(department text,status text,approved bigint,pending bigint,issues bigint,waiting bigint)
language sql stable security definer set search_path='' as $$
 select d,case when r.status in ('Not Started','Preparing','Ready','Technical Issue','Service In Progress','Completed') then r.status else 'No update' end,
 q.approved,q.pending,h.issues,h.waiting
 from unnest(array['ATEM/Camera','Graphic Design','Light of the Word','Perfect Sound','Photography','Project Projection','Social Media']) d
 left join public.mc_readiness r on r.department=d and r.service_date=day_ny and r.service_type=service
 cross join lateral (select count(*) filter(where approved_at is not null) approved,count(*) filter(where approved_at is null) pending
  from public.mc_quality where department=d and service_date=day_ny and service_type=service) q
 cross join lateral (select count(*) filter(where issue is not null and resolution is null) issues,count(*) filter(where acknowledged_at is null) waiting
  from public.mc_handovers where department=d and incoming_date=day_ny and incoming_service=service) h
 where mc_private.can_view(d) order by d
$$;
revoke all on function public.mc_booth from public,anon;
grant execute on function public.mc_booth to authenticated;
commit;
