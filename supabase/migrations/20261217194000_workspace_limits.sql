-- Least privilege for the publication and feedback surfaces.
revoke insert,update,delete on public.mc_signals from authenticated;
revoke update,delete on public.mc_suggestions from authenticated;
grant update(status) on public.mc_suggestions to authenticated;
alter policy directory_avatars on storage.objects using(
 bucket_id='mc-avatars' and mc_private.mc_active()
 and exists(select from public.mc_profiles p where p.id::text||'/avatar'=storage.objects.name and p.removed_at is null)
);
alter table public.mc_assets add constraint valid_asset_name check (path ~ '^[A-Za-z _]+/[a-f0-9-]+\.(png|jpg|webp|mp4|pdf|pptx)$');
alter table public.mc_spotlights add constraint valid_photo_name check (photo is null or photo ~ '^[a-f0-9-]+\.(png|jpg|webp)$');
alter table public.mc_suggestions add constraint valid_category check(category in ('Website Improvements','Training Improvements','Equipment','Sunday Operations','Department Processes','General Feedback')),
 add constraint suggestion_has_text check(length(trim(body))>0);
create trigger workspace_change before insert or update or delete on public.mc_equipment for each row execute function mc_private.workspace_change();
