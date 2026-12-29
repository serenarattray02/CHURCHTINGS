-- Only run inside the in-memory harness.
begin;
do $$
declare
 leader_id uuid:=gen_random_uuid(); member_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
 img uuid; doc uuid;
begin
 insert into mc_profiles(id,role,department) values
 (leader_id,'leader','Photography'),(member_id,'member','Photography'),(other_id,'leader','Perfect Sound');
 perform set_config('test.uid',leader_id::text,true);
 insert into mc_signals(department,title,nodes) values ('Photography','test','[]');
 set local role authenticated;
 perform set_config('test.uid',leader_id::text,true);
 insert into storage.objects values ('mc-assets','Photography/abc.png');
 insert into mc_assets(department,name,category,description,path)
 values ('Photography','test','Production Documents','test','Photography/abc.png') returning id into img;
 insert into mc_articles(department,title,category) values ('Photography','test','test') returning id into doc;
 begin
  update mc_articles set screenshot_id=img where id=doc;
  raise exception 'pending image linked';
 exception when others then if sqlerrm not like 'Select an approved image%' then raise;end if;end;
 update mc_assets set approved_at=now() where id=img;
 update mc_articles set screenshot_id=img where id=doc;
 perform set_config('test.uid',member_id::text,true);
 if not exists(select from mc_articles where screenshot_id=img) or not exists(select from mc_signals)
 then raise exception 'approved content missing';end if;
 update mc_articles set solution='test';if found then raise exception 'member edit';end if;
 update mc_signals set title='test';if found then raise exception 'signal edit';end if;
 perform set_config('test.uid',other_id::text,true);
 if exists(select from mc_articles) or exists(select from mc_signals) then raise exception 'department leak';end if;
 begin
  insert into mc_articles(department,title,category,screenshot_id) values('Perfect Sound','test','test',img);
  raise exception 'cross department attachment';
 exception when others then if sqlerrm not like 'Select an approved image%' then raise;end if;end;
 perform set_config('test.uid',leader_id::text,true);
 delete from mc_assets where id=img;
 if not exists(select from mc_articles where id=doc and screenshot_id is null) then raise exception 'image unlink';end if;
 reset role;
end $$;
rollback;
