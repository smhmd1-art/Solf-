-- Add independently matched three- and four-person rooms to an existing group-enabled Solf database.
-- Existing queues and rooms retain their default size of four; do not delete existing data.
alter table duo_private.group_queue add column if not exists capacity integer not null default 4 check (capacity in (3,4));
alter table duo_private.group_rooms add column if not exists capacity integer not null default 4 check (capacity in (3,4));
create index if not exists solf_group_queue_capacity_created_idx on duo_private.group_queue(capacity,created_at);
CREATE OR REPLACE FUNCTION public.duo_group_join_v2(p_nickname text, p_size integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); cand record; members uuid[]; room uuid;
begin
 if me is null then raise exception 'Unauthorized'; end if;
 if p_size is null or p_size not in (3,4) then raise exception 'Invalid group size'; end if;
 if not duo_private.register_gulf_session() then raise exception 'duo_country_blocked'; end if;
 if exists(select 1 from public.duo_settings where maintenance) then raise exception 'Maintenance'; end if;
 if exists(select 1 from public.duo_settings where not group_enabled) then raise exception 'Group disabled'; end if;
 if char_length(coalesce(p_nickname,''))>20 then raise exception 'Invalid nickname'; end if;
 perform pg_advisory_xact_lock(610017);
 perform duo_private.group_leave_user(me);
 update public.duo_chats set ended_at=now() where ended_at is null and me in(user_one,user_two);
 delete from public.duo_queue where user_id=me;
 insert into duo_private.group_queue(user_id,nickname,country_code,capacity) values(me,trim(coalesce(p_nickname,'')),duo_private.display_country(me),p_size);
 members:=array[me];
 for cand in select q.user_id from duo_private.group_queue q where q.user_id<>me and q.capacity=p_size and q.last_seen>now()-interval '35 seconds' order by q.created_at,q.user_id loop
   if not exists (select 1 from public.duo_blocks b where (b.user_id=cand.user_id and b.blocked_id=any(members)) or (b.blocked_id=cand.user_id and b.user_id=any(members))) then members:=array_append(members,cand.user_id); end if;
   exit when cardinality(members)=p_size;
 end loop;
 if cardinality(members)<p_size then return null; end if;
 insert into duo_private.group_rooms(capacity) values(p_size) returning id into room;
 insert into duo_private.group_members(room_id,user_id,slot,nickname,country_code) select room,q.user_id,array_position(members,q.user_id)::smallint,q.nickname,q.country_code from duo_private.group_queue q where q.user_id=any(members);
 delete from duo_private.group_queue where user_id=any(members);
 return room;
end $function$;

revoke all on function public.duo_group_join_v2(text,integer) from public, anon;
grant execute on function public.duo_group_join_v2(text,integer) to authenticated;

-- Preserve the existing RPC for older clients; they always join a four-person room.
create or replace function public.duo_group_join(p_nickname text default '')
returns uuid language sql security definer set search_path='' as $$
 select public.duo_group_join_v2(p_nickname,4);
$$;
revoke all on function public.duo_group_join(text) from public, anon;
grant execute on function public.duo_group_join(text) to authenticated;

CREATE OR REPLACE FUNCTION public.duo_group_state(p_room uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); room uuid; myslot smallint; waiting boolean;
begin
 if me is null then raise exception 'Unauthorized'; end if;
 if not duo_private.country_allowed() then raise exception 'duo_country_blocked'; end if;
 perform pg_advisory_xact_lock(610017);
 perform duo_private.group_cleanup();
 select m.room_id,m.slot into room,myslot from duo_private.group_members m join duo_private.group_rooms r on r.id=m.room_id where m.user_id=me and m.left_at is null and r.ended_at is null and (p_room is null or r.id=p_room);
 if room is null then
   if p_room is not null then return jsonb_build_object('status','ended'); end if;
   update duo_private.group_queue set last_seen=now() where user_id=me;
   waiting:=found;
   return jsonb_build_object('status',case when waiting then 'waiting' else 'ended' end,'count',(select least(q.capacity-1,(select count(*) from duo_private.group_queue q2 where q2.capacity=q.capacity and q2.last_seen>now()-interval '35 seconds')) from duo_private.group_queue q where q.user_id=me));
 end if;
 update duo_private.group_members set last_seen=now() where room_id=room and user_id=me;
 return jsonb_build_object('status','matched','roomId',room,'mySlot',myslot,'capacity',(select r.capacity from duo_private.group_rooms r where r.id=room),
 'members',(select jsonb_agg(jsonb_build_object('slot',slot,'nickname',nickname,'country',country_code,'active',left_at is null) order by slot) from duo_private.group_members where room_id=room),
 'messages',coalesce((select jsonb_agg(to_jsonb(z) order by z.created_at,z.id) from (select id,sender_slot,body,created_at from duo_private.group_messages where room_id=room order by created_at desc,id desc limit 200) z),'[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.duo_group_report(p_room uuid, p_slot smallint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); target uuid;
begin
 if me is null then raise exception 'Unauthorized'; end if;
 perform pg_advisory_xact_lock(610017);
 if not exists(select 1 from duo_private.group_members where room_id=p_room and user_id=me and left_at is null) then raise exception 'Unauthorized'; end if;
 select user_id into target from duo_private.group_members where room_id=p_room and slot=p_slot;
 if target is null or target=me then raise exception 'Invalid participant'; end if;
 insert into public.duo_blocks(user_id,blocked_id) values(me,target) on conflict do nothing;
 insert into public.duo_reports(group_room_id,group_target_slot,reporter_id,reason) values(p_room,p_slot,me,'بلاغ وحظر من المحادثة الجماعية');
 perform duo_private.group_leave_user(me);
end $function$;
