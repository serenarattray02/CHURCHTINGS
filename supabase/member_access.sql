alter table public.mc_profiles add column removed_at timestamptz,
 add constraint mc_removed_requires_suspension check (removed_at is null or (suspended is true and role <> 'admin'));

create function public.mc_member_directory()
returns table(id uuid, display_name text, role text, email text, suspended boolean, removed_at timestamptz, pending boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
 if not coalesce(mc_private.mc_is_admin(),false) then raise exception 'Administrator required' using errcode='42501'; end if;
 return query
 select p.id,p.display_name::text,p.role::text,u.email::text,p.suspended,p.removed_at,u.email_confirmed_at is null
 from public.mc_profiles p join auth.users u on u.id=p.id
 order by lower(coalesce(nullif(p.display_name,''),u.email));
end $$;
revoke all on function public.mc_member_directory() from public,anon;
grant execute on function public.mc_member_directory() to authenticated;
