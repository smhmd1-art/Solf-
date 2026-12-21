-- Opt-in Web Push. Only the SQL scheduler can read subscriptions or dispatch batches.
create table duo_private.solf_push_subscriptions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique, p256dh text not null, auth_key text not null, updated_at timestamptz not null default now()
);
create index solf_push_user_idx on duo_private.solf_push_subscriptions(user_id);
create table duo_private.solf_push_queue (
 id uuid primary key default gen_random_uuid(), subscription_id uuid not null references duo_private.solf_push_subscriptions(id) on delete cascade,
 room_id uuid not null references duo_private.solf_rooms(id) on delete cascade,
 kind text not null check(kind in ('message','opened')), queued_at timestamptz not null default now(),
 available_at timestamptz not null default now(), attempts integer not null default 0, request_id bigint,
 unique(subscription_id,room_id,kind)
);
create index solf_push_ready_idx on duo_private.solf_push_queue(available_at);
alter table duo_private.solf_push_subscriptions enable row level security;
alter table duo_private.solf_push_queue enable row level security;
revoke all on duo_private.solf_push_subscriptions,duo_private.solf_push_queue from public,anon,authenticated;
create function public.solf_push_register(p_action text,p_endpoint text,p_p256dh text default '',p_auth text default '')
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise exception 'AUTH_REQUIRED';end if;
 if p_action='status' then return exists(select 1 from duo_private.solf_push_subscriptions where user_id=me and endpoint=p_endpoint);end if;
 if p_action='disable' then delete from duo_private.solf_push_subscriptions where user_id=me and endpoint=p_endpoint;return true;end if;
 if p_action<>'enable' or not duo_private.register_gulf_session() then raise exception 'INVALID_INPUT';end if;
 if p_endpoint is null or p_p256dh is null or p_auth is null or char_length(p_endpoint)>2048 or p_endpoint !~ '^https://(web[.]push[.]apple[.]com|fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|push[.]services[.]mozilla[.]com)/[^[:space:]]+$' or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'INVALID_INPUT';end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,1));
 if exists(select 1 from duo_private.solf_push_subscriptions where endpoint=p_endpoint and user_id<>me) then raise exception 'INVALID_INPUT';end if;
 if not exists(select 1 from duo_private.solf_push_subscriptions where endpoint=p_endpoint and user_id=me) and (select count(*) from duo_private.solf_push_subscriptions where user_id=me)>=5 then raise exception 'RATE_LIMIT';end if;
 insert into duo_private.solf_push_subscriptions(user_id,endpoint,p256dh,auth_key) values(me,p_endpoint,p_p256dh,p_auth)
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key,updated_at=now() where duo_private.solf_push_subscriptions.user_id=me;
 return found;
end $$;
revoke all on function public.solf_push_register(text,text,text,text) from public,anon;
grant execute on function public.solf_push_register(text,text,text,text) to authenticated;
create function duo_private.solf_notice_on_message()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into duo_private.solf_push_queue(subscription_id,room_id,kind)
 select s.id,new.room_id,'message' from duo_private.solf_room_members m join duo_private.solf_push_subscriptions s on s.user_id=m.user_id
 where m.room_id=new.room_id and m.id<>new.member_id and m.kicked_at is null and (new.recipient_id is null or new.recipient_id=m.id)
 on conflict(subscription_id,room_id,kind) do nothing;
 return new;
end $$;
create function duo_private.solf_notice_on_envelope_open()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into duo_private.solf_push_queue(subscription_id,room_id,kind)
 select s.id,a.room_id,'opened' from duo_private.solf_room_messages a join duo_private.solf_room_members m on m.id=a.member_id join duo_private.solf_push_subscriptions s on s.user_id=m.user_id
 where a.id=new.message_id and a.member_id<>new.member_id and m.kicked_at is null
 on conflict(subscription_id,room_id,kind) do nothing;
 return new;
end $$;
revoke all on function duo_private.solf_notice_on_message(),duo_private.solf_notice_on_envelope_open() from public,anon,authenticated;
create trigger solf_notice_after_insert after insert on duo_private.solf_room_messages for each row execute function duo_private.solf_notice_on_message();
create trigger solf_notice_after_open after insert on duo_private.solf_envelope_opens for each row execute function duo_private.solf_notice_on_envelope_open();
create extension if not exists pg_net;
revoke all on net.http_request_queue,net._http_response from public,anon,authenticated;
create function duo_private.solf_dispatch_push()
returns void language plpgsql security definer set search_path='' as $$
declare token text; batch jsonb; ids uuid[]; req bigint; resp record; item record; status_value text; result_data jsonb;
begin
 if not pg_try_advisory_xact_lock(hashtext('solf_push_dispatch')::bigint) then return;end if;
 select decrypted_secret into token from vault.decrypted_secrets where name='solf_push_dispatch_token';
 if token is null then return;end if;
 -- Reconcile responses for jobs claimed on previous scheduler runs.
 for resp in select distinct q.request_id,r.status_code,r.content,r.timed_out from duo_private.solf_push_queue q join net._http_response r on r.id=q.request_id where q.request_id is not null loop
   result_data:=null;
   if resp.status_code=200 and not coalesce(resp.timed_out,false) then
    begin result_data:=resp.content::jsonb; exception when others then result_data:=null;end;
   end if;
   for item in select id,subscription_id from duo_private.solf_push_queue where request_id=resp.request_id loop
    status_value:=null;
    if jsonb_typeof(result_data->'results')='array' then select z->>'status' into status_value from jsonb_array_elements(result_data->'results') z where z->>'id'=item.id::text limit 1;end if;
    if status_value='sent' then delete from duo_private.solf_push_queue where id=item.id;
    elsif status_value='gone' then delete from duo_private.solf_push_subscriptions where id=item.subscription_id;
    else update duo_private.solf_push_queue set request_id=null,available_at=now()+interval '1 minute' where id=item.id;end if;
   end loop;
 end loop;
 update duo_private.solf_push_queue set request_id=null where request_id is not null and available_at<=now();
 delete from duo_private.solf_push_queue q where q.queued_at<now()-interval '1 hour' or (q.attempts>=3 and q.request_id is null) or not exists(select 1 from duo_private.solf_push_subscriptions s join duo_private.solf_room_members m on m.user_id=s.user_id where s.id=q.subscription_id and m.room_id=q.room_id and m.kicked_at is null);
 select array_agg(q.id),jsonb_agg(jsonb_build_object('id',q.id,'endpoint',q.endpoint,'p256dh',q.p256dh,'auth',q.auth_key,'kind',q.kind)) into ids,batch
 from (select q.id,q.kind,s.endpoint,s.p256dh,s.auth_key from duo_private.solf_push_queue q join duo_private.solf_push_subscriptions s on s.id=q.subscription_id where q.request_id is null and q.available_at<=now() order by q.queued_at limit 20 for update of q skip locked) q;
 if ids is null then return;end if;
 select net.http_post(url:='https://solf-sa.vercel.app/api/solf-push-worker',headers:=jsonb_build_object('Content-Type','application/json','x-solf-worker',token),body:=jsonb_build_object('jobs',batch),timeout_milliseconds:=20000) into req;
 update duo_private.solf_push_queue set request_id=req,attempts=attempts+1,available_at=now()+interval '3 minutes' where id=any(ids);
end $$;
revoke all on function duo_private.solf_dispatch_push() from public,anon,authenticated;
-- Provision the token in Vault and Vercel, verify the protected worker, then activate:
-- select cron.schedule('solf-push-dispatch','* * * * *','select duo_private.solf_dispatch_push()');
