-- Run in a dedicated Supabase project. Disable public signup and invite members via Auth.
-- Insert the first leader using their Auth user UUID in the SQL editor:
-- insert into public.media_members(id,name,leader) values ('UUID','Display name',true);
create table public.media_members(id uuid primary key references auth.users on delete cascade,name text not null,leader boolean default false not null);
create table public.media_entries(id bigint generated always as identity primary key, member uuid not null references public.media_members on delete cascade,kind text not null check(kind in ('Assignment','Attendance','Certificate','Maintenance','Announcement','Availability','Response','Report','Training request','Replacement')), service date not null,department text not null, note text not null, created timestamptz default now());
alter table public.media_members enable row level security;
alter table public.media_entries enable row level security;
create function public.media_lead() returns boolean language sql stable security definer set search_path='' as $$select exists(select from public.media_members where id=auth.uid() and leader)$$;
revoke all on public.media_members,public.media_entries from anon,authenticated;
grant select,insert,delete on public.media_members,public.media_entries to authenticated;
create policy own_profile on public.media_members for select to authenticated using(id=auth.uid() or public.media_lead());
create policy enroll on public.media_members for insert to authenticated with check(public.media_lead() and not leader);
create policy remove_member on public.media_members for delete to authenticated using(public.media_lead() and not leader);
create policy read_entries on public.media_entries for select to authenticated using(public.media_lead() or member=auth.uid() or (kind='Announcement' and exists(select from public.media_members where id=auth.uid())));
create policy add_entry on public.media_entries for insert to authenticated with check(public.media_lead() or (member=auth.uid() and kind in ('Availability','Response','Report','Training request','Replacement')));
create policy remove_entry on public.media_entries for delete to authenticated using(public.media_lead());
