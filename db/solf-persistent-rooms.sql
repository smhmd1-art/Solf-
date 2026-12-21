-- Persistent Solf rooms; requires the existing anonymous-auth and Gulf access migrations.
create table duo_private.solf_rooms (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(title) between 1 and 60),
 kind text not null check(kind in ('public','private','friends')),
 slug text unique,
 owner_id uuid references auth.users(id) on delete cascade,
 code_hash bytea unique,
 game_id text,
 game_seed integer,
 pinned_id uuid,
 created_at timestamptz not null default now(),
 check ((kind='public' and owner_id is null and code_hash is null) or (kind<>'public' and owner_id is not null and code_hash is not null))
);
create table duo_private.solf_room_members (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references duo_private.solf_rooms on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 nickname text not null check(char_length(nickname) between 1 and 24),
 joined_at timestamptz not null default now(),
 kicked_at timestamptz,
 unique(room_id,user_id)
);
create index solf_member_user_idx on duo_private.solf_room_members(user_id,room_id);
create table duo_private.solf_room_messages (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references duo_private.solf_rooms on delete cascade,
 member_id uuid not null references duo_private.solf_room_members on delete cascade,
 body text not null check(char_length(body) between 1 and 1000),
 kind text not null check(kind in ('text','envelope')),
 created_at timestamptz not null default clock_timestamp()
);
create index solf_room_message_idx on duo_private.solf_room_messages(room_id,created_at desc,id desc);
alter table duo_private.solf_rooms add constraint solf_pinned_fk foreign key(pinned_id) references duo_private.solf_room_messages(id) on delete set null;
create table duo_private.solf_room_reports (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references duo_private.solf_rooms on delete cascade,
 reporter_id uuid not null references duo_private.solf_room_members on delete cascade,
 target_id uuid not null references duo_private.solf_room_members on delete cascade,
 created_at timestamptz not null default now(),
 unique(room_id,reporter_id,target_id)
);
alter table duo_private.solf_rooms enable row level security;
alter table duo_private.solf_room_members enable row level security;
alter table duo_private.solf_room_messages enable row level security;
alter table duo_private.solf_room_reports enable row level security;
revoke all on duo_private.solf_rooms,duo_private.solf_room_members,duo_private.solf_room_messages,duo_private.solf_room_reports from public,anon,authenticated;
insert into duo_private.solf_rooms(title,kind,slug) values
 ('مجلس السوالف','public','majlis'),('تحدي الألعاب','public','games'),('ديوانية الرياضة','public','sports');
create function public.solf_rooms_rpc(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid := auth.uid();
 rid uuid; target uuid; mid uuid;
 r duo_private.solf_rooms%rowtype;
 m duo_private.solf_room_members%rowtype;
 nick text := trim(coalesce(p_data->>'nickname',''));
 title_arg text := trim(coalesce(p_data->>'title',''));
 code text := lower(trim(coalesce(p_data->>'code','')));
 kind_arg text := coalesce(p_data->>'kind','');
 body_arg text := trim(coalesce(p_data->>'body',''));
 game_arg text := p_data->>'game';
 result jsonb;
begin
 if me is null or not duo_private.register_gulf_session() then raise exception 'GULF_REQUIRED'; end if;
 if exists(select 1 from public.duo_settings where maintenance or group_enabled=false) then raise exception 'ROOMS_UNAVAILABLE'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'kind',a.kind,'joined',b.id is not null,'owner',coalesce(a.owner_id=me,false)) order by a.created_at)
   from duo_private.solf_rooms a left join duo_private.solf_room_members b on b.room_id=a.id and b.user_id=me and b.kicked_at is null
   where a.kind='public' or b.id is not null),'[]'::jsonb);
 end if;
 if p_action='create' then
  if kind_arg not in ('private','friends') or char_length(nick) not between 1 and 24 or char_length(title_arg) not between 1 and 60 then raise exception 'INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,0));
  if (select count(*) from duo_private.solf_rooms where owner_id=me and created_at>now()-interval '1 day')>=10 then raise exception 'RATE_LIMIT'; end if;
  code:=replace(gen_random_uuid()::text,'-','');
  insert into duo_private.solf_rooms(title,kind,owner_id,code_hash) values(title_arg,kind_arg,me,sha256(convert_to(code,'UTF8'))) returning id into rid;
  insert into duo_private.solf_room_members(room_id,user_id,nickname) values(rid,me,nick);
  return jsonb_build_object('id',rid,'code',code);
 end if;
 if p_action='join' then
  if char_length(nick) not between 1 and 24 then raise exception 'INVALID_INPUT'; end if;
  if code<>'' then
   if code !~ '^[a-f0-9]{32}$' then raise exception 'INVALID_INVITE'; end if;
   select * into r from duo_private.solf_rooms where code_hash=sha256(convert_to(code,'UTF8')) for update;
  else
   select * into r from duo_private.solf_rooms where id=(p_data->>'room')::uuid and kind='public' for update;
  end if;
  if r.id is null then raise exception 'INVALID_INVITE'; end if;
  if exists(select 1 from duo_private.solf_room_members where room_id=r.id and user_id=me and kicked_at is not null) then raise exception 'ROOM_ACCESS_DENIED'; end if;
  insert into duo_private.solf_room_members(room_id,user_id,nickname) values(r.id,me,nick)
   on conflict(room_id,user_id) do update set nickname=excluded.nickname;
  return jsonb_build_object('id',r.id);
 end if;
 rid:=(p_data->>'room')::uuid;
 if p_action='snapshot' then
  select * into r from duo_private.solf_rooms where id=rid;
 else
  select * into r from duo_private.solf_rooms where id=rid for update;
 end if;
 select * into m from duo_private.solf_room_members where room_id=rid and user_id=me and kicked_at is null;
 if r.id is null or m.id is null then raise exception 'ROOM_ACCESS_DENIED'; end if;
 if p_action='snapshot' then
  return jsonb_build_object('id',r.id,'title',r.title,'kind',r.kind,'owner',coalesce(r.owner_id=me,false),'me',m.id,'game',r.game_id,'seed',r.game_seed,'pinned',r.pinned_id,
   'members',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'nickname',a.nickname,'owner',coalesce(a.user_id=r.owner_id,false)) order by a.joined_at) from duo_private.solf_room_members a where a.room_id=rid and a.kicked_at is null),'[]'::jsonb),
   'messages',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'member',a.member_id,'nickname',b.nickname,'body',a.body,'kind',a.kind,'createdAt',a.created_at) order by a.created_at,a.id) from duo_private.solf_room_messages a join duo_private.solf_room_members b on b.id=a.member_id where a.room_id=rid),'[]'::jsonb));
 elsif p_action='send' then
  if char_length(body_arg) not between 1 and 1000 or kind_arg not in ('text','envelope') then raise exception 'INVALID_INPUT'; end if;
  if exists(select 1 from duo_private.solf_room_messages where room_id=rid and member_id=m.id and created_at>clock_timestamp()-interval '1 second') then raise exception 'RATE_LIMIT'; end if;
  insert into duo_private.solf_room_messages(room_id,member_id,body,kind) values(rid,m.id,body_arg,kind_arg);
  delete from duo_private.solf_room_messages where room_id=rid and id in
   (select id from duo_private.solf_room_messages where room_id=rid order by created_at desc,id desc offset 100);
 elsif p_action='report' then
  target:=(p_data->>'member')::uuid;
  if target=m.id or not exists(select 1 from duo_private.solf_room_members where id=target and room_id=rid) then raise exception 'INVALID_INPUT'; end if;
  insert into duo_private.solf_room_reports(room_id,reporter_id,target_id) values(rid,m.id,target) on conflict do nothing;
 elsif p_action in ('game','pin','kick','rotate') then
  if r.owner_id is distinct from me then raise exception 'OWNER_REQUIRED'; end if;
  if p_action='game' then
   if game_arg is not null and game_arg not in ('cities','dialects','emoji','proverbs','riddles','flags','who','thisthat') then raise exception 'INVALID_INPUT'; end if;
   update duo_private.solf_rooms set game_id=game_arg,game_seed=case when game_arg is null then null else floor(random()*100000000)::integer end where id=rid;
  elsif p_action='pin' then
   mid:=(p_data->>'message')::uuid;
   if mid is not null and not exists(select 1 from duo_private.solf_room_messages where id=mid and room_id=rid and kind='envelope') then raise exception 'INVALID_INPUT'; end if;
   update duo_private.solf_rooms set pinned_id=mid where id=rid;
  elsif p_action='kick' then
   target:=(p_data->>'member')::uuid;
   if target=m.id or not exists(select 1 from duo_private.solf_room_members where id=target and room_id=rid and kicked_at is null) then raise exception 'INVALID_INPUT'; end if;
   update duo_private.solf_room_members set kicked_at=now() where id=target and room_id=rid;
  else
   code:=replace(gen_random_uuid()::text,'-','');
   update duo_private.solf_rooms set code_hash=sha256(convert_to(code,'UTF8')) where id=rid;
   return jsonb_build_object('code',code);
  end if;
 else raise exception 'INVALID_ACTION';
 end if;
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.solf_rooms_rpc(text,jsonb) from public,anon;
grant execute on function public.solf_rooms_rpc(text,jsonb) to authenticated;
