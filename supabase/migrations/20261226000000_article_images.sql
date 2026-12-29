begin;
-- Keep the existing article policies and the private asset bucket.
alter table public.mc_articles add column screenshot_id uuid,
 add constraint article_department_image foreign key(screenshot_id,department)
 references public.mc_assets(id,department) on delete set null (screenshot_id);
create index on public.mc_articles(screenshot_id) where screenshot_id is not null;
create function mc_private.check_article_image() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.screenshot_id is not null and not exists(
  select from public.mc_assets a where a.id=new.screenshot_id and a.department=new.department
  and a.approved_at is not null and a.path ~ '\.(png|jpg|webp)$'
 ) then raise exception 'Select an approved image from this department';end if;
 return new;
end $$;
create trigger validate_article_image before insert or update of department,screenshot_id
 on public.mc_articles for each row execute function mc_private.check_article_image();
commit;
