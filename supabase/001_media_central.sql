begin;
create table public.mc_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '',
 role text not null default 'member' check(role in ('member','leader','admin')),
 department text check(department in ('projection','camera','atem','audio','lighting','photography','design','social'))
);
alter table public.mc_profiles enable row level security;
create function public.mc_is_admin() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.mc_profiles where id=auth.uid() and role='admin') $$;
revoke all on function public.mc_is_admin() from public;
grant execute on function public.mc_is_admin() to authenticated;
create policy mc_profile_read on public.mc_profiles for select to authenticated using(id=auth.uid() or public.mc_is_admin());
create policy mc_profile_admin on public.mc_profiles for all to authenticated using(public.mc_is_admin()) with check(public.mc_is_admin());
create function public.mc_new_user() returns trigger language plpgsql security definer set search_path='' as $$ begin insert into public.mc_profiles(id) values(new.id) on conflict do nothing; return new; end $$;
create trigger mc_create_profile after insert on auth.users for each row execute function public.mc_new_user();
insert into public.mc_profiles(id) select id from auth.users on conflict do nothing;
create table public.mc_training (
 user_id uuid not null references public.mc_profiles(id) on delete cascade,
 lesson_id text not null,
 completed_at timestamptz not null default now(),
 primary key(user_id,lesson_id)
);
alter table public.mc_training enable row level security;
create policy mc_training_read on public.mc_training for select to authenticated using(user_id=auth.uid() or public.mc_is_admin());
create policy mc_training_insert on public.mc_training for insert to authenticated with check(user_id=auth.uid());
create policy mc_training_delete on public.mc_training for delete to authenticated using(user_id=auth.uid());
create table public.mc_certifications (
 user_id uuid references public.mc_profiles(id) on delete cascade,
 department text not null,
 approved_by uuid not null references public.mc_profiles(id),
 approved_at timestamptz not null default now(),
 primary key(user_id,department)
);
alter table public.mc_certifications enable row level security;
create policy mc_cert_read on public.mc_certifications for select to authenticated using(user_id=auth.uid() or public.mc_is_admin());
create policy mc_cert_admin on public.mc_certifications for insert to authenticated with check(public.mc_is_admin() and approved_by=auth.uid());
revoke all on public.mc_profiles,public.mc_training,public.mc_certifications from anon;
grant select,insert,update,delete on public.mc_profiles to authenticated;
grant select,insert,delete on public.mc_training to authenticated;
grant select,insert on public.mc_certifications to authenticated;
commit;
-- After inviting the administrator and verifying ownership of the email,
-- run separately in SQL Editor:
-- update public.mc_profiles set role='admin' where id=(select id from auth.users where lower(email)=lower('YOUR_ADMIN_EMAIL') and email_confirmed_at is not null);
