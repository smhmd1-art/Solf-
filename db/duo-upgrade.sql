-- Existing Duo installation only. Does not change the owner secret or clear chat data.

begin;

-- Gulf countries only; reject missing and unknown codes.
create or replace function duo_private.country_allowed() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(duo_private.request_country() in ('SA','AE','QA','KW','BH','OM'), false);
$$;
revoke all on function duo_private.is_owner(), duo_private.request_country(), duo_private.country_allowed() from public, anon, authenticated;

alter table public.duo_reports add column if not exists reviewed_at timestamptz;
create index if not exists duo_review_idx on public.duo_reports(reviewed_at,created_at desc);
create index if not exists duo_activity_idx on public.duo_chats(started_at);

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

create or replace function public.duo_queue_heartbeat() returns uuid language plpgsql security definer set search_path = '' as $$
declare chat uuid; begin
 if auth.uid() is null then raise exception 'Unauthorized'; end if;
 if not duo_private.country_allowed() then raise exception 'duo_country_blocked'; end if;
 update public.duo_queue set last_seen = now() where user_id = auth.uid();
 select id into chat from public.duo_chats where ended_at is null and auth.uid() in (user_one, user_two) order by started_at desc limit 1;
 return chat;
end; $$;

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

commit;
