-- Owner: apply manually after solf-group-owner-test-city.sql. No existing rows are deleted.
-- Activate the Council only when the whole transaction succeeds.
begin;
alter table duo_private.group_queue drop constraint group_queue_capacity_check, add constraint group_queue_capacity_check check(capacity in (3,4,6));
alter table duo_private.group_rooms drop constraint group_rooms_capacity_check, add constraint group_rooms_capacity_check check(capacity in (3,4,6));
alter table duo_private.group_members drop constraint group_members_slot_check, add constraint group_members_slot_check check(slot between 1 and 6);
alter table public.duo_reports drop constraint duo_reports_group_target_slot_check, add constraint duo_reports_group_target_slot_check check(group_target_slot between 1 and 6);
alter table duo_private.group_queue add column if not exists prefer_diverse boolean not null default false;
CREATE OR REPLACE FUNCTION public.duo_group_join_v4(p_nickname text, p_size integer, p_city text DEFAULT NULL, p_diverse boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); cand record; members uuid[]; room uuid; countries text[]; prefer_variety boolean;
begin
 if me is null then raise exception 'Unauthorized'; end if;
 if p_city is not null and (not duo_private.is_owner() or p_city not in ('الرياض','جدة','الدمام','مكة','أبها','الدوحة','دبي','أبوظبي','الكويت','المنامة','مسقط')) then raise exception 'Unauthorized'; end if;
 if p_size is null or p_size <> 6 then raise exception 'Invalid group size'; end if;
 if not duo_private.register_gulf_session() then raise exception 'duo_country_blocked'; end if;
 if exists(select 1 from public.duo_settings where maintenance) then raise exception 'Maintenance'; end if;
 if exists(select 1 from public.duo_settings where not group_enabled) then raise exception 'Group disabled'; end if;
 if char_length(coalesce(p_nickname,''))>20 then raise exception 'Invalid nickname'; end if;
 perform pg_advisory_xact_lock(610017);
 perform duo_private.group_leave_user(me);
 update public.duo_chats set ended_at=now() where ended_at is null and me in(user_one,user_two);
 delete from public.duo_queue where user_id=me;
 insert into duo_private.group_queue(user_id,nickname,country_code,capacity,test_city,prefer_diverse) values(me,trim(coalesce(p_nickname,'')),duo_private.display_country(me),p_size,p_city,coalesce(p_diverse,true));
 members:=array[me]; countries:=array[duo_private.display_country(me)];
 select exists(select 1 from duo_private.group_queue q where q.capacity=6 and q.last_seen>now()-interval '35 seconds' and q.prefer_diverse) into prefer_variety;
 -- Prefer distinct verified connection countries, then immediately fill from the same queue.
 if prefer_variety then
   for cand in select q.user_id,q.country_code from duo_private.group_queue q where q.user_id<>me and q.capacity=6 and q.last_seen>now()-interval '35 seconds' order by q.created_at,q.user_id loop
     if cand.country_code=any(countries) then continue; end if;
     if not exists (select 1 from public.duo_blocks b where (b.user_id=cand.user_id and b.blocked_id=any(members)) or (b.blocked_id=cand.user_id and b.user_id=any(members))) then
       members:=array_append(members,cand.user_id); countries:=array_append(countries,cand.country_code);
     end if;
     exit when cardinality(members)=6;
   end loop;
 end if;
 if cardinality(members)<6 then
   for cand in select q.user_id from duo_private.group_queue q where not(q.user_id=any(members)) and q.capacity=6 and q.last_seen>now()-interval '35 seconds' order by q.created_at,q.user_id loop
     if not exists (select 1 from public.duo_blocks b where (b.user_id=cand.user_id and b.blocked_id=any(members)) or (b.blocked_id=cand.user_id and b.user_id=any(members))) then members:=array_append(members,cand.user_id); end if;
     exit when cardinality(members)=6;
   end loop;
 end if;
 if cardinality(members)<p_size then return null; end if;
 insert into duo_private.group_rooms(capacity) values(p_size) returning id into room;
 insert into duo_private.group_members(room_id,user_id,slot,nickname,country_code,test_city) select room,q.user_id,array_position(members,q.user_id)::smallint,q.nickname,q.country_code,q.test_city from duo_private.group_queue q where q.user_id=any(members);
 delete from duo_private.group_queue where user_id=any(members);
 return room;
end $function$
;
revoke all on function public.duo_group_join_v4(text,integer,text,boolean) from public,anon;
grant execute on function public.duo_group_join_v4(text,integer,text,boolean) to authenticated;

create or replace function public.duo_group_six_ready() returns boolean
language sql stable security invoker set search_path='' as $$ select auth.uid() is not null $$;
revoke all on function public.duo_group_six_ready() from public,anon;
grant execute on function public.duo_group_six_ready() to authenticated;
notify pgrst, 'reload schema';
commit;
