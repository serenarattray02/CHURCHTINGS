-- Run only with the isolated test harness. No connected service or persistent rows.
begin;
do $$
declare
 m uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
 task_id uuid; run_id uuid; d date:=(now() at time zone 'America/New_York')::date;
begin
 insert into mc_profiles(id,department,role) values(m,'Photography','member'),(l,'Photography','leader'),(other,'Perfect Sound','leader'),(a,null,'admin');
 insert into mc_equipment values(1,'Photography');
 set local role authenticated;
 perform set_config('test.uid',l::text,true);
 insert into mc_roster values(m,'Photography');
 begin insert into mc_roster values(other,'Photography');raise exception 'wrong member';exception when others then if sqlerrm<>'Choose an active department member' then raise;end if;end;
 insert into mc_plans(equipment_id,department,operator_id,task,interval_days,due) values(1,'Photography',m,'test',7,d) returning id into task_id;
 insert into mc_publications(equipment_id,department,title,body) values(1,'Photography','test','test');
 begin insert into mc_publications(title,body) values('test','test');raise exception 'global draft';exception when insufficient_privilege then null;end;
 perform set_config('test.uid',other::text,true);
 begin insert into mc_roster values(m,'Photography');raise exception 'wrong scope';exception when insufficient_privilege then null;end;
 if exists(select from mc_equipment) or exists(select from mc_plans) or exists(select from mc_publications) then raise exception 'cross team';end if;
 perform set_config('test.uid',m::text,true);
 perform public.mc_respond_roster(1,'Confirmed');
 if not exists(select from mc_roster where response='Confirmed') then raise exception 'confirmation';end if;
 update mc_equipment set department='Perfect Sound';
 if found then raise exception 'member equipment write';end if;
 if exists(select from mc_publications) then raise exception 'draft';end if;
 insert into mc_runs(plan_id,scheduled,work) values(task_id,d,'test') returning id into run_id;
 if not exists(select from mc_plans where due=d+7) then raise exception 'recurrence';end if;
 begin insert into mc_runs(plan_id,scheduled,work) values(task_id,d,'test');raise exception 'repeat';exception when others then if sqlerrm not like 'Task unavailable%' then raise;end if;end;
 update mc_runs set follow_up='test';
 if found then raise exception 'self review';end if;
 perform set_config('test.uid',l::text,true);
 update mc_runs set follow_up='done' where id=run_id;
 if not exists(select from mc_runs where reviewed_by=l) then raise exception 'review';end if;
 update mc_publications set approved_at=now();
 perform set_config('test.uid',a::text,true);
 insert into mc_publications(title,body) values('culture','test');
 update mc_publications set approved_at=now() where equipment_id is null;
 perform set_config('test.uid',m::text,true);
 if (select count(*) from mc_publications)<>2 then raise exception 'missing publication';end if;
 perform set_config('test.uid',other::text,true);
 if (select count(*) from mc_publications)<>1 then raise exception 'publication scope';end if;
 reset role;
 update mc_profiles set department=null where id=m;
 set local role authenticated;
 perform set_config('test.uid',m::text,true);
 begin perform public.mc_respond_roster(1,'Unavailable');raise exception 'revoked access';exception when others then if sqlerrm<>'Assignment not found' then raise;end if;end;
 reset role;
end $$;
rollback;
