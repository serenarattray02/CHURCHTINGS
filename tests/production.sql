-- In-memory harness only. No shared database.
begin;
do $$
declare
 m uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 admin_id uuid:=gen_random_uuid(); a uuid; p uuid; h uuid; q uuid; d date:=current_date;
begin
 insert into mc_profiles(id,department,role) values(admin_id,null,'admin'),(m,'Photography','member'),(l,'Photography','leader'),(other,'Perfect Sound','leader');
 insert into mc_readiness(service_date,service_type,department,status,updater) values(d,'Ready@20','Perfect Sound','Ready','private');
 set local role authenticated;
 perform set_config('test.uid',l::text,true);
 insert into storage.objects values('mc-assets','Photography/abc.pdf');
 insert into mc_assets(department,category,name,path,description) values('Photography','Templates','test','Photography/abc.pdf','test') returning id into a;
 insert into mc_projects(department,title,brief,assignee,deadline) values('Photography','test','test',m,d) returning id into p;
 begin update mc_projects set deliverable=a; raise exception 'pending file';exception when others then if sqlerrm not like 'Choose an approved%' then raise;end if;end;
 insert into mc_handovers(department,service_date,service_type,incoming_date,incoming_service,incoming,summary,issue)
 values('Photography',d,'The eXperience Service',d,'Ready@20',m,'private','private') returning id into h;
 begin update mc_handovers set acknowledged_at=now();raise exception 'forged receipt';exception when others then if sqlerrm not like 'Only the incoming%' then raise;end if;end;
 insert into mc_quality(department,service_date,service_type,content,spelling,scripture,resolution,readability,audio)
 values('Photography',d,'Ready@20','test',true,true,true,false,true) returning id into q;
 begin update mc_quality set approved_at=now();raise exception 'missing checks';exception when check_violation then null;end;
 perform set_config('test.uid',m::text,true);
 if exists(select from mc_assets) or exists(select from storage.objects) or exists(select from mc_quality) then raise exception 'draft exposed';end if;
 update mc_assets set approved_at=now();if found then raise exception 'self approval';end if;
 insert into mc_revisions(project_id,body) values(p,'test');
 update mc_handovers set acknowledged_at=now() where id=h;
 if not found then raise exception 'receipt';end if;
 begin update mc_handovers set resolution='done';raise exception 'forged resolution';exception when others then if sqlerrm not like 'A department leader%' then raise;end if;end;
 perform set_config('test.uid',l::text,true);
 update mc_assets set approved_at=now();
 update mc_projects set deliverable=a;
 update mc_quality set readability=true;
 update mc_quality set approved_at=now();
 perform set_config('test.uid',m::text,true);
 if not exists(select from storage.objects) or not exists(select from mc_projects where deliverable=a) then raise exception 'released asset';end if;
 if not exists(select from mc_booth(d,'Ready@20') b where approved=1 and pending=0 and issues=1 and waiting=0 and status='No update' and row_to_json(b)::text not like '%private%') then raise exception 'booth';end if;
 begin insert into mc_revisions(project_id,body) values(p,'test');raise exception 'closed project';exception when insufficient_privilege then null;end;
 perform set_config('test.uid',other::text,true);
 if exists(select from mc_projects) or exists(select from mc_revisions) or exists(select from storage.objects) or exists(select from mc_handovers) or exists(select from mc_quality) or exists(select from mc_booth(d,'Ready@20') where department='Photography') then raise exception 'wrong department';end if;
 begin
  insert into mc_quality(department,service_date,service_type,content,spelling,scripture,resolution,readability,audio)
   values('Photography',d,'Ready@20','forbidden',true,true,true,true,true);
  raise exception 'out of scope leader insert';
 exception when insufficient_privilege then null;end;
 perform set_config('test.uid',admin_id::text,true);
 if not exists(select from mc_handovers) or not exists(select from mc_projects) or not exists(select from mc_quality)
  or not exists(select from mc_booth(d,'Ready@20') where department='Perfect Sound' and status='Ready')
 then raise exception 'administrator access';end if;
 perform set_config('test.uid',l::text,true);
 update mc_handovers set resolution='test';
 update mc_quality set notes='changed';
 if exists(select from mc_quality where approved_at is not null) or not exists(select from mc_handovers where resolved_by=l) then raise exception 'review';end if;
 reset role;
 update mc_profiles set suspended=true where id=m;
 set local role authenticated;
 perform set_config('test.uid',m::text,true);
 if exists(select from mc_booth(d,'Ready@20')) or exists(select from mc_handovers)
  or exists(select from mc_projects) or exists(select from storage.objects)
 then raise exception 'suspended access';end if;
 reset role;
 set local role anon;
 begin perform public.mc_booth(d,'Ready@20');raise exception 'anonymous display';exception when insufficient_privilege then null;end;
 reset role;
end $$;
rollback;
