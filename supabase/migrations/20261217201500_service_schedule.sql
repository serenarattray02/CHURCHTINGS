alter table public.mc_roster
 add column event_name text not null default 'Sunday Service' check(length(trim(event_name)) between 1 and 100),
 add column checked_in_at timestamptz,
 drop constraint mc_roster_user_id_service_date_department_key,
 add unique(user_id,service_date,department,event_name);

create table public.mc_availability(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references public.mc_profiles(id),
 department text not null check(department in ('Perfect Sound','Project Projection','Light of the Word','ATEM/Camera','Photography','Graphic Design','Social Media')),
 service_date date not null,
 event_name text not null check(length(trim(event_name)) between 1 and 100),
 availability text not null check(availability in ('Available','Unavailable')),
 unique(user_id,service_date,department,event_name)
);
alter table public.mc_availability enable row level security;
revoke all on public.mc_availability from public,anon,authenticated;
grant select,insert,delete,update(availability) on public.mc_availability to authenticated;
create policy schedule_active on public.mc_availability as restrictive to authenticated using(mc_private.mc_active());
create policy own_schedule on public.mc_availability to authenticated
 using(user_id=auth.uid() and mc_private.can_view(department))
 with check(user_id=auth.uid() and mc_private.can_view(department) and service_date>=(now() at time zone 'America/New_York')::date);
create policy scoped_schedule on public.mc_availability for select to authenticated using(mc_private.mc_manages(department));
create trigger workspace_change before insert or update or delete on public.mc_availability for each row execute function mc_private.workspace_change();

create function public.mc_check_in(assignment_id bigint) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.mc_roster set checked_in_at=now() where id=assignment_id and user_id=auth.uid()
 and mc_private.mc_active() and mc_private.can_view(department) and checked_in_at is null and response='Confirmed'
 and service_date=(now() at time zone 'America/New_York')::date;
 if not found then raise exception 'Check in on the day of your confirmed assignment.'; end if;
 insert into public.mc_audit(actor,target,action) values(auth.uid(),auth.uid(),'Service check-in '||assignment_id);
end $$;
revoke all on function public.mc_check_in(bigint) from public,anon;
grant execute on function public.mc_check_in(bigint) to authenticated;
