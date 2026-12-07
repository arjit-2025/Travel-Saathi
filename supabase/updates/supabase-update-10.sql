-- =====================================================================
-- Travel Saathi: database update 10
--
-- Run this once, after update 9:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. The main part either finishes completely or
-- changes nothing.
--
-- What it adds: phone notifications (push notifications).
--   1. Students can turn on notifications on their phone or laptop
--      (Profile > Preferences and safety > Phone notifications).
--   2. Everything that appears under the bell on the site also pops up on
--      their phone within a few seconds: someone joined or left your pool,
--      a pool was cancelled, a new fare plan, a pool matching your alert.
--   3. "Send a test" in Profile, so anyone can check it works.
--
-- It needs the send-push Edge Function (send-push.ts). The secret keys that
-- sign the notifications are made by that function the first time it runs
-- and are kept inside the database. You never need to copy them.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.email_queue_take(text,integer)') is null then
    raise exception 'Run supabase-update-9.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Phones and browsers that turned on notifications
--    (students reach this table only through the functions below)
-- ---------------------------------------------------------------------

create table if not exists public.push_subscriptions (
  endpoint    text primary key check (char_length(endpoint) between 20 and 1000),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  p256dh      text not null check (char_length(p256dh) between 80 and 100),
  auth        text not null check (char_length(auth) between 16 and 40),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- The key pair that signs notifications. The send-push function makes it the
-- first time it runs; only the public half ever leaves the database.
create table if not exists private.push_keys (
  id           boolean primary key default true check (id),
  public_key   text not null,
  private_jwk  jsonb not null,
  created_at   timestamptz not null default now()
);
revoke all on private.push_keys from public, anon, authenticated;

-- When each notification was sent to phones.
alter table public.notifications add column if not exists pushed_at timestamptz;
create index if not exists notifications_unpushed_idx
  on public.notifications (created_at) where pushed_at is null;

-- ---------------------------------------------------------------------
-- 2. What the app calls
-- ---------------------------------------------------------------------

-- Turn on notifications for this device (or move this device to whoever is
-- signed in now). Up to 5 devices per student; the oldest is dropped.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Sign in first.';
  end if;
  if p_endpoint is null or p_endpoint !~* '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/' then
    raise exception 'This browser''s notifications aren''t supported yet. Try Chrome, Edge, Firefox or Safari.';
  end if;
  if (select count(*) from public.push_subscriptions where user_id = v_uid and endpoint <> p_endpoint) >= 5 then
    delete from public.push_subscriptions
    where endpoint = (select endpoint from public.push_subscriptions
                      where user_id = v_uid and endpoint <> p_endpoint
                      order by updated_at limit 1);
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, v_uid, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Turn off notifications for this device.
create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language sql security definer set search_path = public
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function public.remove_push_subscription(text) from public, anon;
grant execute on function public.remove_push_subscription(text) to authenticated;

-- "Send a test" in Profile: adds a notice for yourself (once a minute at most).
create or replace function public.send_test_notification()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Sign in first.';
  end if;
  if exists (select 1 from public.notifications
             where user_id = v_uid and kind = 'test' and created_at > now() - interval '1 minute') then
    raise exception 'Wait a minute before sending another test.';
  end if;
  insert into public.notifications (user_id, kind, body)
  values (v_uid, 'test', 'Phone notifications are working. You’ll get a pop-up like this when someone joins your pool.');
end;
$$;

revoke execute on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;

-- ---------------------------------------------------------------------
-- 3. What the send-push function calls (only it can)
-- ---------------------------------------------------------------------

create or replace function public.push_keys_get()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('publicKey', public_key, 'privateJwk', private_jwk) from private.push_keys;
$$;

create or replace function public.push_keys_init(p_public text, p_private jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if p_public is null or char_length(p_public) not between 80 and 100
     or p_private is null or not (p_private ? 'd') then
    raise exception 'bad keys';
  end if;
  insert into private.push_keys (public_key, private_jwk) values (p_public, p_private)
  on conflict (id) do nothing;
  return (select jsonb_build_object('publicKey', public_key, 'privateJwk', private_jwk) from private.push_keys);
end;
$$;

-- Marks new notifications as sent to phones and returns them with the
-- devices to send them to.
create or replace function public.push_queue_take(p_secret text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v jsonb;
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;

  with picked as (
    select n.id
    from public.notifications n
    where n.pushed_at is null and not n.read
      and n.created_at > now() - interval '1 hour'
      and exists (select 1 from public.push_subscriptions s where s.user_id = n.user_id)
    order by n.created_at
    limit 100
    for update of n skip locked
  ), sent as (
    update public.notifications n
    set pushed_at = now()
    from picked
    where n.id = picked.id
    returning n.id, n.user_id, n.kind, n.body, n.pool_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',   s.id,
           'kind', s.kind,
           'body', s.body,
           'pool', s.pool_id,
           'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)), '[]'::jsonb)
                    from public.push_subscriptions ps
                    where ps.user_id = s.user_id))), '[]'::jsonb)
  into v
  from sent s;

  return v;
end;
$$;

-- Forgets devices that the push service says no longer exist.
create or replace function public.push_forget(p_secret text, p_endpoints text[])
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;
  delete from public.push_subscriptions where endpoint = any(p_endpoints);
end;
$$;

revoke execute on function public.push_keys_get() from public, anon, authenticated;
revoke execute on function public.push_keys_init(text, jsonb) from public, anon, authenticated;
revoke execute on function public.push_queue_take(text) from public, anon, authenticated;
revoke execute on function public.push_forget(text, text[]) from public, anon, authenticated;
grant execute on function public.push_keys_get() to service_role;
grant execute on function public.push_keys_init(text, jsonb) to service_role;
grant execute on function public.push_queue_take(text) to service_role;
grant execute on function public.push_forget(text, text[]) to service_role;

-- ---------------------------------------------------------------------
-- 4. Send straight away: when a notice is added for someone with
--    notifications on, wake the send-push function. A failure here never
--    stops the notice itself from being saved.
-- ---------------------------------------------------------------------

create or replace function public.push_kick()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_secret text;
begin
  if not exists (select 1 from new_rows r join public.push_subscriptions s on s.user_id = r.user_id) then
    return null;
  end if;
  select secret into v_secret from private.email_worker;
  if v_secret is null then
    return null;
  end if;
  perform net.http_post(
    url                  := 'https://euffabiywfsfnfcwvjjg.supabase.co/functions/v1/send-push',
    body                 := '{}'::jsonb,
    headers              := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', v_secret),
    timeout_milliseconds := 15000);
  return null;
exception when others then
  return null;
end;
$$;

revoke execute on function public.push_kick() from public, anon, authenticated;

drop trigger if exists notifications_push_kick on public.notifications;
create trigger notifications_push_kick
after insert on public.notifications
referencing new table as new_rows
for each statement execute function public.push_kick();

-- Backup: the every-minute timer re-sends anything the instant call missed.
create or replace function public.push_retry()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_secret text;
begin
  if not exists (
       select 1
       from public.notifications n
       where n.pushed_at is null and not n.read
         and n.created_at > now() - interval '1 hour'
         and n.created_at < now() - interval '30 seconds'
         and exists (select 1 from public.push_subscriptions s where s.user_id = n.user_id)) then
    return;
  end if;
  select secret into v_secret from private.email_worker;
  perform net.http_post(
    url                  := 'https://euffabiywfsfnfcwvjjg.supabase.co/functions/v1/send-push',
    body                 := '{}'::jsonb,
    headers              := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', v_secret),
    timeout_milliseconds := 15000);
end;
$$;

revoke execute on function public.push_retry() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Tell the app what is installed
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        10,
    'plans',          to_regclass('public.fare_plans') is not null,
    'planVersion',    exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'fare_plans' and column_name = 'version'),
    'prefs',          exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'profile_private' and column_name = 'emergency_name'),
    'blocks',         to_regclass('public.blocks') is not null,
    'blockRemoves',   exists (select 1 from pg_trigger where tgname = 'blocks_remove_from_hosted'),
    'contacts',       to_regprocedure('public.pool_contacts(uuid)') is not null,
    'reports',        exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'reports' and column_name = 'status'),
    'reads',          to_regclass('public.chat_reads') is not null,
    'notifications',  to_regclass('public.notifications') is not null,
    'alerts',         to_regclass('public.pool_alerts') is not null,
    'addresses',      exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'pools' and column_name = 'from_lat'),
    'emails',         exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'profile_private' and column_name = 'email_reminders'),
    'joinEmails',     exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'profile_private' and column_name = 'email_joins'),
    'push',           to_regclass('public.push_subscriptions') is not null,
    'pushKey',        (select public_key from private.push_keys),
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;

-- ---------------------------------------------------------------------
-- 6. The backup timer. Outside the main update, so if it can't be
--    switched on, everything above is still saved.
-- ---------------------------------------------------------------------

do $$
begin
  perform cron.schedule('travel-saathi-push', '* * * * *', 'select public.push_retry()');
  raise notice 'Push backup timer is on.';
exception when others then
  raise notice 'The push backup timer was not switched on (%). Phone notifications still go out straight away.', sqlerrm;
end;
$$;
