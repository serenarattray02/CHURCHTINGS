begin;
-- Keep existing permissive policies and narrow their scope.
alter table public.mc_roster enable row level security;
create policy roster_scope_guard on public.mc_roster as restrictive to authenticated
 using(mc_private.mc_active() and (mc_private.mc_manages(department) or
 (user_id=auth.uid() and mc_private.can_view(department))))
 with check(mc_private.mc_active() and mc_private.mc_manages(department));
create policy roster_delete_guard on public.mc_roster as restrictive for delete to authenticated
 using(mc_private.mc_manages(department));
create policy roster_update_guard on public.mc_roster as restrictive for update to authenticated
 using(mc_private.mc_manages(department));
create function mc_private.in_team(member_id uuid, team text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.mc_profiles where id=member_id and removed_at is null
 and not suspended and (department=team or team=any(additional_departments)))
$$;
revoke all on function mc_private.in_team from public,anon,authenticated;
create function mc_private.validate_assignment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not mc_private.in_team(new.user_id,new.department) then
  raise exception 'Choose an active department member';
 end if;
 return new;
end $$;
create trigger validate_assignment before insert or update of user_id,department on public.mc_roster
 for each row execute function mc_private.validate_assignment();

-- Department-bound references prevent accidental transfer of protected history.
alter table public.mc_equipment enable row level security;
create policy passport_read_guard on public.mc_equipment as restrictive for select to authenticated
 using(mc_private.can_view(department));
create policy passport_insert_guard on public.mc_equipment as restrictive for insert to authenticated
 with check(mc_private.mc_active() and mc_private.mc_manages(department));
create policy passport_edit_guard on public.mc_equipment as restrictive for update to authenticated
 using(mc_private.mc_active() and mc_private.mc_manages(department))
 with check(mc_private.mc_active() and mc_private.mc_manages(department));
create policy passport_delete_guard on public.mc_equipment as restrictive for delete to authenticated
 using(mc_private.mc_active() and mc_private.mc_manages(department));
alter table public.mc_equipment add unique(id,department);
create table public.mc_publications(
 id uuid primary key default gen_random_uuid(),
 equipment_id bigint, department text,
 title text not null check(length(trim(title)) between 1 and 150),
 body text not null check(length(trim(body)) between 1 and 20000),
 author uuid not null default auth.uid(), created_at timestamptz not null default now(),
 approved_by uuid, approved_at timestamptz,
 foreign key(equipment_id,department) references public.mc_equipment(id,department) match full
);
create table public.mc_plans(
 id uuid primary key default gen_random_uuid(),
 equipment_id bigint not null, department text not null,
 task text not null check(length(trim(task)) between 1 and 500),
 operator_id uuid not null references public.mc_profiles(id),
 interval_days integer not null check(interval_days between 1 and 3650),
 due date not null, paused boolean not null default false,
 foreign key(equipment_id,department) references public.mc_equipment(id,department)
);
create table public.mc_runs(
 id uuid primary key default gen_random_uuid(),
 plan_id uuid not null references public.mc_plans(id),
 operator_id uuid not null default auth.uid(),
 scheduled date not null, completed_at timestamptz not null default now(),
 work text not null check(length(trim(work)) between 1 and 4000),
 follow_up text check(length(trim(follow_up)) between 1 and 2000),
 reviewed_by uuid, reviewed_at timestamptz,
 unique(plan_id,scheduled)
);
create index on public.mc_plans(equipment_id);
create index on public.mc_publications(equipment_id);
do $$
declare t text;
begin
 foreach t in array array['mc_publications','mc_plans','mc_runs'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy active_only on public.%I as restrictive to authenticated using(mc_private.mc_active())',t);
  execute format('create trigger workspace_change before insert or update or delete on public.%I for each row execute function mc_private.workspace_change()',t);
 end loop;
end $$;
grant insert(equipment_id,department,title,body),update(approved_at),delete on public.mc_publications to authenticated;
grant insert(equipment_id,department,task,operator_id,interval_days,due),update(operator_id,interval_days,due,paused) on public.mc_plans to authenticated;
grant insert(plan_id,scheduled,work),update(follow_up) on public.mc_runs to authenticated;
create policy publish on public.mc_publications to authenticated using(
 case when department is null then mc_private.mc_is_admin() else mc_private.mc_manages(department) end);
create policy approved on public.mc_publications for select to authenticated using(
 approved_at is not null and (department is null or mc_private.can_view(department)));
create policy manage on public.mc_plans to authenticated using(mc_private.mc_manages(department));
create policy assigned on public.mc_plans for select to authenticated using(operator_id=auth.uid() and mc_private.can_view(department));
create policy history on public.mc_runs for select to authenticated using(exists(
 select from public.mc_plans p where p.id=plan_id and (mc_private.mc_manages(p.department) or p.operator_id=auth.uid() and mc_runs.operator_id=auth.uid())));
create policy complete on public.mc_runs for insert to authenticated with check(operator_id=auth.uid() and exists(
 select from public.mc_plans p where p.id=plan_id and p.operator_id=auth.uid() and mc_private.can_view(p.department)));
create policy review on public.mc_runs for update to authenticated using(exists(
 select from public.mc_plans p where p.id=plan_id and mc_private.mc_manages(p.department)));

create function mc_private.record_operation() returns trigger
language plpgsql security definer set search_path='' as $$
declare plan public.mc_plans; ny_today date := (now() at time zone 'America/New_York')::date;
begin
 if tg_table_name='mc_publications' then
  new.approved_at=case when new.approved_at is not null then clock_timestamp() end;
  new.approved_by=case when new.approved_at is not null then auth.uid() end;
 elsif tg_table_name='mc_plans' then
  if not new.paused and not mc_private.in_team(new.operator_id,new.department) then
   raise exception 'Choose an active department operator';
  end if;
 elsif tg_op='INSERT' then
  select * into plan from public.mc_plans where id=new.plan_id for update;
  if not found or plan.paused or plan.operator_id is distinct from auth.uid()
   or not mc_private.in_team(auth.uid(),plan.department) or plan.due<>new.scheduled or plan.due>ny_today
   or not mc_private.can_view(plan.department) then
   raise exception 'Task unavailable or already completed. Refresh your inventory.';
  end if;
  update public.mc_plans set due=ny_today+plan.interval_days where id=plan.id;
 else
  if new.follow_up is null then raise exception 'Record a review decision'; end if;
  new.reviewed_at=now(); new.reviewed_by=auth.uid();
 end if;
 return new;
end $$;
create trigger approval before update on public.mc_publications for each row execute function mc_private.record_operation();
create trigger operator_check before insert or update on public.mc_plans for each row execute function mc_private.record_operation();
create trigger completion before insert or update on public.mc_runs for each row execute function mc_private.record_operation();
-- The existing privileged RPC bypasses row policies. Check current access here too.
create or replace function public.mc_respond_roster(assignment_id bigint, answer text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not mc_private.mc_active() or answer is null or answer not in ('Confirmed','Unavailable') then
  raise exception 'Access denied';
 end if;
 update public.mc_roster set response=answer
 where id=assignment_id and user_id=auth.uid() and mc_private.can_view(department);
 if not found then raise exception 'Assignment not found'; end if;
end $$;
commit;
