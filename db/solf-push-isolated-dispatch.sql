-- The scheduler sends only a short-lived single-use wake id. Push endpoints and key
-- material never enter pg_net's request/response tables. The worker retrieves a
-- bounded batch using a dedicated high-entropy credential, not a service-role key.
create table if not exists duo_private.solf_push_worker_config (
 singleton boolean primary key default true check(singleton),
 token_hash text not null check(token_hash ~ '^[a-f0-9]{64}$'),
 wake_id uuid, wake_until timestamptz
);
alter table duo_private.solf_push_worker_config enable row level security;
revoke all on duo_private.solf_push_worker_config from public,anon,authenticated;
alter table duo_private.solf_push_queue add column if not exists lease_id uuid;
create or replace function public.solf_push_claim(p_token text,p_wake uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare batch jsonb;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or not exists(select 1 from duo_private.solf_push_worker_config where singleton and token_hash=encode(extensions.digest(p_token,'sha256'),'hex')) then raise exception 'Unauthorized';end if;
 update duo_private.solf_push_worker_config set wake_id=null,wake_until=null where singleton and wake_id=p_wake and wake_until>now();
 if not found then return '[]'::jsonb;end if;
 delete from duo_private.solf_push_queue q where q.queued_at<now()-interval '1 hour' or (q.attempts>=3 and q.available_at<=now()) or not exists(select 1 from duo_private.solf_push_subscriptions s join duo_private.solf_room_members m on m.user_id=s.user_id where s.id=q.subscription_id and m.room_id=q.room_id and m.kicked_at is null);
 with picked as (select q.id from duo_private.solf_push_queue q where q.available_at<=now() and q.attempts<3 order by q.queued_at limit 20 for update skip locked),
 leased as (update duo_private.solf_push_queue q set lease_id=p_wake,attempts=q.attempts+1,available_at=now()+interval '3 minutes' from picked where q.id=picked.id returning q.id,q.subscription_id,q.kind)
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth_key,'kind',l.kind)),'[]'::jsonb) into batch from leased l join duo_private.solf_push_subscriptions s on s.id=l.subscription_id;
 return batch;
end $$;
create or replace function public.solf_push_ack(p_token text,p_wake uuid,p_results jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare j jsonb; item uuid; status_value text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or not exists(select 1 from duo_private.solf_push_worker_config where singleton and token_hash=encode(extensions.digest(p_token,'sha256'),'hex')) then raise exception 'Unauthorized';end if;
 if jsonb_typeof(p_results) is distinct from 'array' or jsonb_array_length(p_results)>20 then raise exception 'Invalid results';end if;
 for j in select * from jsonb_array_elements(p_results) loop
  item:=(j->>'id')::uuid;status_value:=j->>'status';
  if status_value='sent' then delete from duo_private.solf_push_queue where id=item and lease_id=p_wake;
  elsif status_value='gone' then delete from duo_private.solf_push_subscriptions where id in(select subscription_id from duo_private.solf_push_queue where id=item and lease_id=p_wake);
  elsif status_value='retry' then update duo_private.solf_push_queue set lease_id=null,available_at=now()+interval '1 minute' where id=item and lease_id=p_wake;
  end if;
 end loop;
 return true;
end $$;
revoke all on function public.solf_push_claim(text,uuid),public.solf_push_ack(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.solf_push_claim(text,uuid),public.solf_push_ack(text,uuid,jsonb) to anon;
create or replace function duo_private.solf_dispatch_push()
returns void language plpgsql security definer set search_path='' as $$
declare wake uuid:=gen_random_uuid();
begin
 if not pg_try_advisory_xact_lock(hashtext('solf_push_dispatch')::bigint) then return;end if;
 delete from duo_private.solf_push_queue where queued_at<now()-interval '1 hour' or (attempts>=3 and available_at<=now());
 if not exists(select 1 from duo_private.solf_push_queue where available_at<=now() and attempts<3) then return;end if;
 update duo_private.solf_push_worker_config set wake_id=wake,wake_until=now()+interval '90 seconds' where singleton and (wake_until is null or wake_until<=now());
 if not found then return;end if;
 perform net.http_post(url:='https://solf-sa.vercel.app/api/solf-push-worker',headers:=jsonb_build_object('Content-Type','application/json'),body:=jsonb_build_object('wake',wake),timeout_milliseconds:=25000);
end $$;
revoke all on function duo_private.solf_dispatch_push() from public,anon,authenticated;
-- Production only: insert token fingerprint into the private config, deploy the
-- worker, verify the route, and then schedule the dispatcher every minute.
