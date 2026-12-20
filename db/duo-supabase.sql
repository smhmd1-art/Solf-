-- دُو — complete database script for your own Supabase project.
-- Paste the whole file into Supabase Dashboard -> SQL Editor and run it. Safe to run more than once.
-- To enable owner access after installation, run the commented command at the end separately with your own passcode.
-- Also turn on Authentication -> Sign In / Providers -> "Allow anonymous sign-ins" in the same project.

-- 0) Private owner secret (only its hash is stored) ------------------------------------------
create schema if not exists duo_private;
revoke all on schema duo_private from public, anon, authenticated;
create table if not exists duo_private.config (id integer primary key check (id = 1), secret_hash text not null);
revoke all on duo_private.config from public, anon, authenticated;
create or replace function duo_private.verify_secret(p_secret text) returns boolean language sql security definer set search_path = '' as $$
  select exists (select 1 from duo_private.config where id = 1 and secret_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex'));
$$;
create or replace function duo_private.set_owner_passcode(p_passcode text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_passcode is null or char_length(p_passcode) < 8 or p_passcode like 'PUT-%' then
    raise exception 'Replace the placeholder in the last line with your real owner passcode (8+ characters), then run again.';
  end if;
  insert into duo_private.config (id, secret_hash) values (1, encode(sha256(convert_to(p_passcode, 'UTF8')), 'hex'))
  on conflict (id) do update set secret_hash = excluded.secret_hash;
end; $$;
revoke all on function duo_private.verify_secret(text), duo_private.set_owner_passcode(text) from public, anon, authenticated;

-- Owner sessions: the passcode is checked here in the database, never in the app's code.
create table if not exists duo_private.owner_sessions (user_id uuid primary key, expires_at timestamptz not null);
revoke all on duo_private.owner_sessions from public, anon, authenticated;
create or replace function duo_private.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from duo_private.owner_sessions where user_id = auth.uid() and expires_at > now());
$$;
-- Visitor country from the gateway (verify that your gateway supplies and overwrites this header); null when unknown.
create or replace function duo_private.request_country() returns text language plpgsql stable security definer set search_path = '' as $$
declare headers text := current_setting('request.headers', true);
begin
  if headers is null or headers = '' then return null; end if;
  return nullif(upper(trim(coalesce(headers::json ->> 'cf-ipcountry', ''))), '');
exception when others then return null;
end; $$;
-- Gulf countries only; reject missing and unknown codes.
create or replace function duo_private.country_allowed() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(duo_private.request_country() in ('SA','AE','QA','KW','BH','OM'), false);
$$;
revoke all on function duo_private.is_owner(), duo_private.request_country(), duo_private.country_allowed() from public, anon, authenticated;

-- Remove every earlier version of the Duo functions (whatever their arguments), so the versions
-- below are the only ones. Policies and triggers that used them are recreated further down.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'duo\_%' loop
    execute format('drop function if exists %s cascade', f.signature);
  end loop;
end $$;

-- 1) Tables -----------------------------------------------------------------------------------
create table if not exists public.duo_queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  city text, lat double precision, lng double precision,
  created_at timestamptz not null default now()
);
-- (adds whatever an older copy of this table lacks)
alter table public.duo_queue add column if not exists city text, add column if not exists lat double precision, add column if not exists lng double precision, add column if not exists created_at timestamptz not null default now();
alter table public.duo_queue add column if not exists nickname text not null default '' check (char_length(nickname) <= 20);
alter table public.duo_queue add column if not exists preference text not null default 'all' check (preference in ('all','near','far'));
alter table public.duo_queue add column if not exists last_seen timestamptz not null default now();

create table if not exists public.duo_chats (
  id uuid primary key default gen_random_uuid(),
  user_one uuid not null references auth.users(id) on delete cascade,
  user_two uuid not null references auth.users(id) on delete cascade,
  city_one text, city_two text,
  lat_one double precision, lng_one double precision, lat_two double precision, lng_two double precision,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  like_one boolean not null default false,
  like_two boolean not null default false,
  constraint duo_chat_different_users check (user_one <> user_two)
);
-- (adds whatever an older copy of this table lacks)
alter table public.duo_chats add column if not exists city_one text, add column if not exists city_two text, add column if not exists lat_one double precision, add column if not exists lng_one double precision, add column if not exists lat_two double precision, add column if not exists lng_two double precision, add column if not exists started_at timestamptz not null default now(), add column if not exists ended_at timestamptz, add column if not exists like_one boolean not null default false, add column if not exists like_two boolean not null default false;
alter table public.duo_chats add column if not exists nickname_one text not null default '' check (char_length(nickname_one) <= 20);
alter table public.duo_chats add column if not exists nickname_two text not null default '' check (char_length(nickname_two) <= 20);
alter table public.duo_chats add column if not exists seen_one timestamptz not null default now();
alter table public.duo_chats add column if not exists seen_two timestamptz not null default now();
alter table public.duo_chats add column if not exists continued_one boolean not null default false;
alter table public.duo_chats add column if not exists continued_two boolean not null default false;
alter table public.duo_chats drop constraint if exists duo_chat_city_one;
alter table public.duo_chats drop constraint if exists duo_chat_city_two;
alter table public.duo_chats add constraint duo_chat_city_one check (city_one is null or city_one in ('الرياض','جدة','الدمام','مكة','أبها','الدوحة','دبي','أبوظبي','الكويت','المنامة','مسقط'));
alter table public.duo_chats add constraint duo_chat_city_two check (city_two is null or city_two in ('الرياض','جدة','الدمام','مكة','أبها','الدوحة','دبي','أبوظبي','الكويت','المنامة','مسقط'));
create index if not exists duo_chats_user_one_idx on public.duo_chats(user_one);
create index if not exists duo_chats_user_two_idx on public.duo_chats(user_two);

create table if not exists public.duo_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.duo_chats(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  reply_to uuid references public.duo_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint duo_message_body check (char_length(body) between 1 and 1000)
);
-- (adds whatever an older copy of this table lacks)
alter table public.duo_messages add column if not exists reply_to uuid references public.duo_messages(id) on delete set null, add column if not exists created_at timestamptz not null default now();
create index if not exists duo_messages_chat_idx on public.duo_messages(chat_id, created_at);
create index if not exists duo_messages_reply_idx on public.duo_messages(reply_to);

create table if not exists public.duo_games (
  chat_id uuid primary key references public.duo_chats(id) on delete cascade,
  game_type text not null,
  state jsonb not null default '{}'::jsonb,
  updated_by uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now(),
  constraint duo_game_type check (game_type in ('rps','tictactoe','guess','would','truth')),
  constraint duo_game_state_size check (octet_length(state::text) <= 12000)
);
-- (adds whatever an older copy of this table lacks)
alter table public.duo_games add column if not exists game_type text, add column if not exists state jsonb not null default '{}'::jsonb, add column if not exists updated_by uuid, add column if not exists updated_at timestamptz not null default now();

create table if not exists public.duo_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wins integer not null default 0,
  constraint duo_wins_nonnegative check (wins >= 0)
);
-- (adds whatever an older copy of this table lacks)
alter table public.duo_stats add column if not exists wins integer not null default 0;

create table if not exists public.duo_settings (
  id integer primary key check (id = 1),
  announcement text not null default '' check (char_length(announcement) <= 240),
  maintenance boolean not null default false,
  updated_at timestamptz not null default now()
);
-- (adds whatever an older copy of this table lacks)
alter table public.duo_settings add column if not exists announcement text not null default '', add column if not exists maintenance boolean not null default false, add column if not exists updated_at timestamptz not null default now();
insert into public.duo_settings (id) select 1 where not exists (select 1 from public.duo_settings where id = 1);

create table if not exists public.duo_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
-- (adds whatever an older copy of this table lacks)
alter table public.duo_suggestions add column if not exists user_id uuid default auth.uid(), add column if not exists created_at timestamptz not null default now();
create index if not exists duo_suggestions_recent_idx on public.duo_suggestions(created_at desc);

create table if not exists public.duo_envelopes (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null,
  body text not null check (char_length(body) between 1 and 140),
  country_code text not null check (country_code in ('SA','AE','QA','KW','BH','OM')),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists duo_envelopes_recent_idx on public.duo_envelopes(created_at desc);
create index if not exists duo_envelopes_sender_idx on public.duo_envelopes(sender_id);

create table if not exists public.duo_blocks (
  user_id uuid not null, blocked_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id), check (user_id <> blocked_id)
);
create index if not exists duo_blocks_peer_idx on public.duo_blocks(blocked_id);

create table if not exists public.duo_reports (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid references public.duo_chats(id) on delete cascade,
  envelope_id uuid references public.duo_envelopes(id) on delete cascade,
  reporter_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 240),
  created_at timestamptz not null default now(),
  check ((chat_id is null) <> (envelope_id is null))
);
alter table public.duo_reports add column if not exists reviewed_at timestamptz;
create index if not exists duo_review_idx on public.duo_reports(reviewed_at,created_at desc);
create index if not exists duo_activity_idx on public.duo_chats(started_at);
create index if not exists duo_reports_chat_idx on public.duo_reports(chat_id);
create index if not exists duo_reports_envelope_idx on public.duo_reports(envelope_id);
create index if not exists duo_reports_reporter_idx on public.duo_reports(reporter_id);

create table if not exists public.duo_reactions (
  message_id uuid not null references public.duo_messages(id) on delete cascade,
  user_id uuid not null,
  emoji text not null check (emoji in ('❤️','😂','🔥','👍')),
  primary key (message_id, user_id)
);
create index if not exists duo_reactions_user_idx on public.duo_reactions(user_id);

-- 2) Access: grants + row-level security ---------------------------------------------------------
grant select, delete on public.duo_queue to authenticated;
grant select on public.duo_chats, public.duo_games, public.duo_stats, public.duo_settings, public.duo_envelopes, public.duo_blocks, public.duo_reports to authenticated;
grant select, insert on public.duo_messages to authenticated;
grant insert on public.duo_suggestions to authenticated;
grant select, insert, update, delete on public.duo_reactions to authenticated;
grant all on public.duo_queue, public.duo_chats, public.duo_messages, public.duo_games, public.duo_stats, public.duo_settings, public.duo_suggestions, public.duo_envelopes, public.duo_blocks, public.duo_reports, public.duo_reactions to service_role;

alter table public.duo_queue enable row level security;
alter table public.duo_chats enable row level security;
alter table public.duo_messages enable row level security;
alter table public.duo_games enable row level security;
alter table public.duo_stats enable row level security;
alter table public.duo_settings enable row level security;
alter table public.duo_suggestions enable row level security;
alter table public.duo_envelopes enable row level security;
alter table public.duo_blocks enable row level security;
alter table public.duo_reports enable row level security;
alter table public.duo_reactions enable row level security;

-- Helper: a reply must point at a message of the same chat.
create or replace function public.duo_reply_in_chat(p_reply uuid, p_chat uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.duo_messages m where m.id = p_reply and m.chat_id = p_chat);
$$;
revoke all on function public.duo_reply_in_chat(uuid, uuid) from public, anon;
grant execute on function public.duo_reply_in_chat(uuid, uuid) to authenticated, service_role;

drop policy if exists "Users can read their queue row" on public.duo_queue;
create policy "Users can read their queue row" on public.duo_queue for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can leave the queue" on public.duo_queue;
create policy "Users can leave the queue" on public.duo_queue for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Participants can read their chats" on public.duo_chats;
create policy "Participants can read their chats" on public.duo_chats for select to authenticated using ((select auth.uid()) in (user_one, user_two));

drop policy if exists "Participants can read messages" on public.duo_messages;
create policy "Participants can read messages" on public.duo_messages for select to authenticated using (exists (select 1 from public.duo_chats c where c.id = chat_id and (select auth.uid()) in (c.user_one, c.user_two)));
drop policy if exists "Participants can send text messages" on public.duo_messages;
create policy "Participants can send text messages" on public.duo_messages for insert to authenticated with check ((select auth.uid()) = sender_id and not exists (select 1 from public.duo_settings where maintenance) and exists (select 1 from public.duo_chats c where c.id = chat_id and c.ended_at is null and (select auth.uid()) in (c.user_one, c.user_two)) and (reply_to is null or public.duo_reply_in_chat(reply_to, chat_id)));

drop policy if exists "Participants can read games" on public.duo_games;
create policy "Participants can read games" on public.duo_games for select to authenticated using (exists (select 1 from public.duo_chats c where c.id = chat_id and (select auth.uid()) in (c.user_one, c.user_two)));

drop policy if exists "Users can read their wins" on public.duo_stats;
create policy "Users can read their wins" on public.duo_stats for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Read settings" on public.duo_settings;
create policy "Read settings" on public.duo_settings for select to authenticated using (true);

-- Visitors can only send suggestions; only the owner tools can read or delete them.
drop policy if exists "Send own suggestion" on public.duo_suggestions;
create policy "Send own suggestion" on public.duo_suggestions for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Read visible envelopes" on public.duo_envelopes;
create policy "Read visible envelopes" on public.duo_envelopes for select to authenticated using (not hidden);

drop policy if exists "Read own blocks" on public.duo_blocks;
create policy "Read own blocks" on public.duo_blocks for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Read own reports" on public.duo_reports;
create policy "Read own reports" on public.duo_reports for select to authenticated using (reporter_id = (select auth.uid()));

drop policy if exists "Read participant reactions" on public.duo_reactions;
create policy "Read participant reactions" on public.duo_reactions for select to authenticated using (exists (select 1 from public.duo_messages m join public.duo_chats c on c.id = m.chat_id where m.id = message_id and (select auth.uid()) in (c.user_one, c.user_two)));
drop policy if exists "Write own reactions" on public.duo_reactions;
drop policy if exists "Insert own reactions" on public.duo_reactions;
create policy "Insert own reactions" on public.duo_reactions for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.duo_messages m join public.duo_chats c on c.id = m.chat_id where m.id = message_id and c.ended_at is null and (select auth.uid()) in (c.user_one, c.user_two)));
drop policy if exists "Update own reactions" on public.duo_reactions;
create policy "Update own reactions" on public.duo_reactions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Delete own reactions" on public.duo_reactions;
create policy "Delete own reactions" on public.duo_reactions for delete to authenticated using (user_id = (select auth.uid()));

-- 3) Functions --------------------------------------------------------------------------------
-- Access check for the browser before subscribing to presence. The RPCs enforce it separately.
create or replace function public.duo_access_allowed() returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and duo_private.country_allowed();
$$;
revoke all on function public.duo_access_allowed() from public, anon;
grant execute on function public.duo_access_allowed() to authenticated,service_role;
drop policy if exists "Duo region for messages" on public.duo_messages;
create policy "Duo region for messages" on public.duo_messages as restrictive for insert to authenticated with check ((select public.duo_access_allowed()));
drop policy if exists "Duo region for suggestions" on public.duo_suggestions;
create policy "Duo region for suggestions" on public.duo_suggestions as restrictive for insert to authenticated with check ((select public.duo_access_allowed()));

-- Matching: called straight from the app. The country check runs here, so it cannot be skipped.
create or replace function public.duo_join_queue_v2(p_city text default null, p_lat double precision default null, p_lng double precision default null, p_nickname text default '', p_preference text default 'all') returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); other public.duo_queue%rowtype; chat uuid;
begin
 if me is null then raise exception 'Unauthorized'; end if;
 if not duo_private.country_allowed() then raise exception 'duo_country_blocked'; end if;
 if p_city is not null and not duo_private.is_owner() then raise exception 'Unauthorized'; end if;
 if exists (select 1 from public.duo_settings where maintenance) then raise exception 'Maintenance'; end if;
 if char_length(p_nickname) > 20 or p_preference not in ('all','near','far') or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'Invalid input'; end if;
 perform pg_advisory_xact_lock(610017);
 select id into chat from public.duo_chats where ended_at is null and me in (user_one, user_two) order by started_at desc limit 1;
 if chat is not null then return chat; end if;
 delete from public.duo_queue where last_seen < now() - interval '35 seconds' or user_id = me;
 -- Preference only orders the candidates, so a match is made at once whenever anyone is waiting.
 select q.* into other from public.duo_queue q where q.user_id <> me and not exists (select 1 from public.duo_blocks b where (b.user_id = me and b.blocked_id = q.user_id) or (b.user_id = q.user_id and b.blocked_id = me))
 order by case when p_preference <> 'all' and (p_lat is null or p_lng is null or q.lat is null or q.lng is null) then 1 else 0 end,
 case when p_preference = 'near' then power(q.lat - p_lat, 2) + power((q.lng - p_lng) * cos(radians(p_lat)), 2) when p_preference = 'far' then -(power(q.lat - p_lat, 2) + power((q.lng - p_lng) * cos(radians(p_lat)), 2)) else 0 end,
 q.created_at for update skip locked limit 1;
 if other.user_id is not null then
  delete from public.duo_queue where user_id = other.user_id;
  insert into public.duo_chats (user_one, user_two, city_one, city_two, lat_one, lng_one, lat_two, lng_two, nickname_one, nickname_two) values (me, other.user_id, p_city, other.city, round(p_lat::numeric, 1), round(p_lng::numeric, 1), other.lat, other.lng, trim(p_nickname), other.nickname) returning id into chat;
  return chat;
 end if;
 insert into public.duo_queue (user_id, city, lat, lng, nickname, preference) values (me, p_city, round(p_lat::numeric, 1), round(p_lng::numeric, 1), trim(p_nickname), p_preference);
 return null;
end; $$;

create or replace function public.duo_leave_queue() returns void language sql security definer set search_path = '' as $$
  delete from public.duo_queue where user_id = auth.uid();
$$;

create or replace function public.duo_queue_heartbeat() returns uuid language plpgsql security definer set search_path = '' as $$
declare chat uuid; begin
 if auth.uid() is null then raise exception 'Unauthorized'; end if;
 if not duo_private.country_allowed() then raise exception 'duo_country_blocked'; end if;
 update public.duo_queue set last_seen = now() where user_id = auth.uid();
 select id into chat from public.duo_chats where ended_at is null and auth.uid() in (user_one, user_two) order by started_at desc limit 1;
 return chat;
end; $$;

create or replace function public.duo_heartbeat(p_chat_id uuid) returns public.duo_chats language plpgsql security definer set search_path = '' as $$
declare c public.duo_chats; me uuid := auth.uid(); begin
 select * into c from public.duo_chats where id = p_chat_id and me in (user_one, user_two) for update;
 if c.id is null then raise exception 'Unavailable'; end if;
 if c.ended_at is null then
  if (case when me = c.user_one then c.seen_two else c.seen_one end) < now() - interval '35 seconds' then c.ended_at := now(); end if;
  update public.duo_chats set seen_one = case when me = user_one then now() else seen_one end, seen_two = case when me = user_two then now() else seen_two end, ended_at = c.ended_at where id = p_chat_id returning * into c;
 end if;
 return c;
end; $$;

create or replace function public.duo_end_chat(p_chat_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.duo_chats set ended_at = coalesce(ended_at, now()) where id = p_chat_id and auth.uid() in (user_one, user_two);
end; $$;

create or replace function public.duo_like_chat(p_chat_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.duo_chats set
    like_one = case when auth.uid() = user_one then true else like_one end,
    like_two = case when auth.uid() = user_two then true else like_two end
  where id = p_chat_id and auth.uid() in (user_one, user_two);
end; $$;

create or replace function public.duo_continue_chat(p_chat_id uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
 update public.duo_chats set continued_one = case when auth.uid() = user_one then true else continued_one end, continued_two = case when auth.uid() = user_two then true else continued_two end where id = p_chat_id and ended_at is null and auth.uid() in (user_one, user_two);
end; $$;

-- Report (and optionally block) the other person. Blocking ends the chat and prevents future matches.
create or replace function public.duo_report(p_chat_id uuid default null, p_envelope_id uuid default null, p_reason text default '', p_block boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare peer uuid; begin
 if auth.uid() is null or char_length(trim(p_reason)) not between 1 and 240 or (p_chat_id is null) = (p_envelope_id is null) then raise exception 'Invalid report'; end if;
 if p_chat_id is not null then
  select case when user_one = auth.uid() then user_two else user_one end into peer from public.duo_chats where id = p_chat_id and auth.uid() in (user_one, user_two);
  if peer is null then raise exception 'Unavailable'; end if;
  if p_block then insert into public.duo_blocks (user_id, blocked_id) values (auth.uid(), peer) on conflict do nothing; update public.duo_chats set ended_at = coalesce(ended_at, now()) where id = p_chat_id; end if;
 elsif not exists (select 1 from public.duo_envelopes where id = p_envelope_id and not hidden) then raise exception 'Unavailable'; end if;
 insert into public.duo_reports (chat_id, envelope_id, reporter_id, reason) values (p_chat_id, p_envelope_id, auth.uid(), trim(p_reason));
end; $$;

create or replace function public.duo_update_game(p_chat_id uuid, p_type text, p_state jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_previous_winner text; v_winner text;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  if p_type not in ('rps','tictactoe','guess','would','truth') then raise exception 'Invalid game'; end if;
  if jsonb_typeof(p_state) <> 'object' or octet_length(p_state::text) > 12000 then raise exception 'Invalid game state'; end if;
  if not exists (select 1 from public.duo_chats where id = p_chat_id and ended_at is null and v_me in (user_one, user_two)) then raise exception 'Chat unavailable'; end if;
  select state ->> 'winner' into v_previous_winner from public.duo_games where chat_id = p_chat_id;
  v_winner := p_state ->> 'winner';
  insert into public.duo_games (chat_id, game_type, state, updated_by, updated_at) values (p_chat_id, p_type, p_state, v_me, now())
  on conflict (chat_id) do update set game_type = excluded.game_type, state = excluded.state, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  if v_winner = v_me::text and v_previous_winner is distinct from v_winner then
    insert into public.duo_stats (user_id, wins) values (v_me, 1) on conflict (user_id) do update set wins = public.duo_stats.wins + 1;
  end if;
end; $$;

create or replace function public.duo_send_envelope(p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare country text := duo_private.request_country(); begin
 if auth.uid() is null then raise exception 'Unauthorized'; end if;
 if country is null or country not in ('SA','AE','QA','KW','BH','OM') then raise exception 'duo_country_blocked'; end if;
 if exists (select 1 from public.duo_settings where maintenance) then raise exception 'Maintenance'; end if;
 insert into public.duo_envelopes (sender_id, body, country_code) values (auth.uid(), trim(p_body), country);
end; $$;

-- Owner sign-in: returns true and opens a one-hour owner session for this visitor when the passcode matches.
create or replace function public.duo_owner_login(p_passcode text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Unauthorized'; end if;
 delete from duo_private.owner_sessions where expires_at < now();
 if not duo_private.verify_secret(p_passcode) then return false; end if;
 insert into duo_private.owner_sessions (user_id, expires_at) values (auth.uid(), now() + interval '1 hour')
 on conflict (user_id) do update set expires_at = excluded.expires_at;
 return true;
end; $$;

create or replace function public.duo_owner_logout() returns void language sql security definer set search_path = '' as $$
  delete from duo_private.owner_sessions where user_id = auth.uid();
$$;

-- Owner tools: live numbers, broadcast banner, maintenance, suggestions. Never returns chat messages.
create or replace function public.duo_owner_action(p_action text default 'read', p_value text default '') returns jsonb language plpgsql security definer set search_path = '' as $$ begin
 if auth.uid() is null or not duo_private.is_owner() then raise exception 'Unauthorized'; end if;
 if p_action = 'announcement' then update public.duo_settings set announcement = trim(p_value), updated_at = now() where id = 1;
 elsif p_action = 'maintenance' then
  if p_value not in ('true','false') then raise exception 'Invalid toggle'; end if;
  update public.duo_settings set maintenance = p_value::boolean, updated_at = now() where id = 1;
  if p_value = 'true' then update public.duo_chats set ended_at = now() where ended_at is null; delete from public.duo_queue where true; end if;
 elsif p_action in ('resolve_report','reopen_report') then
  update public.duo_reports set reviewed_at=case when p_action='resolve_report' then now() else null end where id=p_value::uuid;
  if not found then raise exception 'Report not found'; end if;
 elsif p_action = 'hide_envelope' then update public.duo_envelopes set hidden = true where id = p_value::uuid;
 elsif p_action = 'delete_suggestion' then delete from public.duo_suggestions where id = p_value::uuid;
 elsif p_action <> 'read' then raise exception 'Invalid action'; end if;
 return jsonb_build_object(
  'active_chats', (select count(*) from public.duo_chats where ended_at is null),
  'queued', (select count(*) from public.duo_queue where last_seen > now() - interval '35 seconds'),
  'settings', (select to_jsonb(s) from public.duo_settings s where id = 1),
  'suggestions', coalesce((select jsonb_agg(g) from (select id, body, created_at from public.duo_suggestions order by created_at desc limit 50) g), '[]'::jsonb),
  'envelopes', coalesce((select jsonb_agg(e) from (select id, body, country_code, created_at from public.duo_envelopes where not hidden order by created_at desc limit 20) e), '[]'::jsonb),
  'open_reports', (select count(*) from public.duo_reports where reviewed_at is null),
  'weekly', (select jsonb_agg(jsonb_build_object('day',d.day,'total',coalesce(w.total,0)) order by d.day)
    from (select (now() at time zone 'Asia/Riyadh')::date - n as day from generate_series(0,6) n) d
    left join (select (started_at at time zone 'Asia/Riyadh')::date as day, count(*) as total
      from public.duo_chats where started_at >= (((now() at time zone 'Asia/Riyadh')::date-6)::timestamp at time zone 'Asia/Riyadh') group by 1) w using(day)),
  'reports', coalesce((select jsonb_agg(r) from (
    (select id, reason, created_at, reviewed_at from public.duo_reports where reviewed_at is null order by created_at desc limit 50)
    union all (select id, reason, created_at, reviewed_at from public.duo_reports where reviewed_at is not null order by reviewed_at desc limit 50)
  ) r), '[]'::jsonb));
end; $$;

-- Messages are temporary: when a chat ends, its messages (with their reactions) and game are deleted.
create or replace function public.duo_purge_chat() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.duo_messages where chat_id = new.id;
  delete from public.duo_games where chat_id = new.id;
  return null;
end; $$;
drop trigger if exists duo_purge_chat_on_end on public.duo_chats;
create trigger duo_purge_chat_on_end after update of ended_at on public.duo_chats for each row when (old.ended_at is null and new.ended_at is not null) execute function public.duo_purge_chat();
delete from public.duo_messages m using public.duo_chats c where c.id = m.chat_id and c.ended_at is not null;

revoke all on function public.duo_purge_chat() from public, anon, authenticated;
revoke all on function public.duo_join_queue_v2(text, double precision, double precision, text, text), public.duo_leave_queue(), public.duo_queue_heartbeat(), public.duo_heartbeat(uuid), public.duo_end_chat(uuid), public.duo_like_chat(uuid), public.duo_continue_chat(uuid), public.duo_report(uuid, uuid, text, boolean), public.duo_update_game(uuid, text, jsonb), public.duo_send_envelope(text), public.duo_owner_login(text), public.duo_owner_logout(), public.duo_owner_action(text, text) from public, anon;
grant execute on function public.duo_join_queue_v2(text, double precision, double precision, text, text), public.duo_leave_queue(), public.duo_queue_heartbeat(), public.duo_heartbeat(uuid), public.duo_end_chat(uuid), public.duo_like_chat(uuid), public.duo_continue_chat(uuid), public.duo_report(uuid, uuid, text, boolean), public.duo_update_game(uuid, text, jsonb), public.duo_send_envelope(text), public.duo_owner_login(text), public.duo_owner_logout(), public.duo_owner_action(text, text) to authenticated, service_role;
-- The old matching entry point must not bypass blocks, maintenance or the country check.
do $$ begin
  if to_regprocedure('public.duo_join_queue(text,double precision,double precision)') is not null then
    revoke execute on function public.duo_join_queue(text, double precision, double precision) from public, anon, authenticated;
  end if;
end $$;

-- 4) Live updates -------------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['duo_chats','duo_messages','duo_games','duo_stats','duo_settings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 5) Owner passcode: replace the placeholder with your passcode (8+ characters). Only its hash is stored.
-- select duo_private.set_owner_passcode('PUT-YOUR-OWNER-PASSCODE-HERE');
