-- =====================================================================
-- Travel Saathi: database update 11
--
-- Run this once, after update 10:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it fixes: emails, trip reminders and phone notifications were marked
-- "sent" the moment the email or push function picked them up, so if sending
-- failed (Resend down, the 100-a-day limit reached, a push service hiccup)
-- they were never tried again. Now:
--   - a failed send goes back in the queue and is tried again later
--     (emails after 10 minutes, reminders after 5, phone pop-ups after 2),
--     at most 3 times in all;
--   - a phone that fails 5 times in a row is forgotten (it turns itself back
--     on the next time that student opens Travel Saathi).
--
-- Then paste the new send-emails.ts and send-push.ts into their functions
-- and Deploy. Until you do, everything keeps working as before.
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.push_subscriptions') is null then
    raise exception 'Run supabase-update-10.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Remember failed tries
-- ---------------------------------------------------------------------

alter table public.notifications      add column if not exists email_attempts     integer not null default 0;
alter table public.notifications      add column if not exists email_failed_at    timestamptz;
alter table public.notifications      add column if not exists push_attempts      integer not null default 0;
alter table public.notifications      add column if not exists push_failed_at     timestamptz;
alter table public.pool_members       add column if not exists reminder_attempts  integer not null default 0;
alter table public.pool_members       add column if not exists reminder_failed_at timestamptz;
alter table public.push_subscriptions add column if not exists fail_count         integer not null default 0;

-- ---------------------------------------------------------------------
-- 2. What is waiting to be emailed (now skips what failed too often,
--    and waits before trying again)
-- ---------------------------------------------------------------------

create or replace function public.email_work_waiting()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
           select 1
           from public.notifications n
           join public.profile_private pp on pp.id = n.user_id
           where n.kind = 'alert' and n.emailed_at is null
             and n.created_at > now() - interval '1 day'
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
             and pp.email_alerts)
      or exists (
           select 1
           from public.pool_members m
           join public.pools p on p.id = m.pool_id
           join public.profile_private pp on pp.id = m.user_id
           where m.reminded_at is null and not p.cancelled and pp.email_reminders
             and m.reminder_attempts < 3
             and (m.reminder_failed_at is null or m.reminder_failed_at < now() - interval '5 minutes')
             and p.departs_at > now() + interval '10 minutes'
             and p.departs_at <= now() + make_interval(hours => public.setting_int('reminderHours'))
             and m.joined_at <= p.departs_at - make_interval(hours => public.setting_int('reminderHours')))
      or exists (
           select 1
           from public.notifications n
           join public.pools p on p.id = n.pool_id
           join public.profile_private pp on pp.id = n.user_id
           cross join private.email_worker w
           where n.kind = 'joined' and n.emailed_at is null and not n.read
             and w.worker_version >= 2
             and n.created_at > greatest(now() - interval '1 day', w.joins_since)
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
             and not p.cancelled and p.departs_at > now()
             and pp.email_joins);
$$;

revoke execute on function public.email_work_waiting() from public, anon, authenticated;

-- Same as update 9, with the retry rules, and reminders now say whose they
-- are (so a failed one can be put back).
create or replace function public.email_queue_take(p_secret text, p_version integer default 1)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_alerts    jsonb;
  v_reminders jsonb;
  v_joins     jsonb := '[]'::jsonb;
  v_hours     integer := public.setting_int('reminderHours');
  v_version   integer := coalesce(p_version, 1);
  v_since     timestamptz;
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;

  update private.email_worker set worker_version = v_version where worker_version < v_version;
  select joins_since into v_since from private.email_worker;

  -- alert emails
  with picked as (
    select n.id
    from public.notifications n
    join public.profile_private pp on pp.id = n.user_id
    where n.kind = 'alert' and n.emailed_at is null
      and n.created_at > now() - interval '1 day'
      and n.email_attempts < 3
      and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
      and pp.email_alerts
    order by n.created_at
    limit 40
    for update of n skip locked
  ), sent as (
    update public.notifications n
    set emailed_at = now()
    from picked
    where n.id = picked.id
    returning n.id, n.user_id, n.body, n.pool_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',   s.id,
           'to',   pp.email,
           'name', pr.name,
           'body', s.body,
           'pool', s.pool_id)), '[]'::jsonb)
  into v_alerts
  from sent s
  join public.profile_private pp on pp.id = s.user_id
  left join public.profiles pr on pr.id = s.user_id;

  -- trip reminders
  with picked as (
    select m.pool_id, m.user_id
    from public.pool_members m
    join public.pools p on p.id = m.pool_id
    join public.profile_private pp on pp.id = m.user_id
    where m.reminded_at is null and not p.cancelled and pp.email_reminders
      and m.reminder_attempts < 3
      and (m.reminder_failed_at is null or m.reminder_failed_at < now() - interval '5 minutes')
      and p.departs_at > now() + interval '10 minutes'
      and p.departs_at <= now() + make_interval(hours => v_hours)
      and m.joined_at <= p.departs_at - make_interval(hours => v_hours)
    order by p.departs_at
    limit 40
    for update of m skip locked
  ), sent as (
    update public.pool_members m
    set reminded_at = now()
    from picked
    where m.pool_id = picked.pool_id and m.user_id = picked.user_id
    returning m.pool_id, m.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'pool',      p.id,
           'user',      s.user_id,
           'to',        pp.email,
           'name',      pr.name,
           'from_name', coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end)),
           'from_addr', p.from_address,
           'from_lat',  p.from_lat,
           'from_lng',  p.from_lng,
           'to_name',   coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end)),
           'departs',   p.departs_at,
           'is_host',   p.host_id = s.user_id,
           'seats',     p.seats,
           'members',   p.members_count,
           'riders',    (select coalesce(jsonb_agg(split_part(btrim(pr2.name), ' ', 1) order by m2.joined_at), '[]'::jsonb)
                         from public.pool_members m2
                         join public.profiles pr2 on pr2.id = m2.user_id
                         where m2.pool_id = p.id and m2.user_id <> s.user_id))), '[]'::jsonb)
  into v_reminders
  from sent s
  join public.pools p on p.id = s.pool_id
  join public.profile_private pp on pp.id = s.user_id
  left join public.profiles pr on pr.id = s.user_id;

  -- "someone joined your pool" emails
  if v_version >= 2 then
    with picked as (
      select n.id
      from public.notifications n
      join public.pools p on p.id = n.pool_id
      join public.profile_private pp on pp.id = n.user_id
      where n.kind = 'joined' and n.emailed_at is null and not n.read
        and n.created_at > greatest(now() - interval '1 day', v_since)
        and n.email_attempts < 3
        and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
        and not p.cancelled and p.departs_at > now()
        and pp.email_joins
      order by n.created_at
      limit 40
      for update of n skip locked
    ), sent as (
      update public.notifications n
      set emailed_at = now()
      from picked
      where n.id = picked.id
      returning n.id, n.user_id, n.body, n.pool_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id',      s.id,
             'to',      pp.email,
             'name',    pr.name,
             'body',    s.body,
             'pool',    p.id,
             'to_name', coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end)),
             'free',    greatest(p.seats - p.members_count, 0))), '[]'::jsonb)
    into v_joins
    from sent s
    join public.pools p on p.id = s.pool_id
    join public.profile_private pp on pp.id = s.user_id
    left join public.profiles pr on pr.id = s.user_id;
  end if;

  return jsonb_build_object('alerts', v_alerts, 'reminders', v_reminders, 'joins', v_joins);
end;
$$;

revoke execute on function public.email_queue_take(text, integer) from public, anon, authenticated;
grant execute on function public.email_queue_take(text, integer) to service_role;

-- The email function calls this when Resend says no: those emails go back in
-- the queue (alert and join emails by notice id, reminders by pool + student).
create or replace function public.email_queue_release(p_secret text, p_notifications bigint[], p_reminders jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;
  update public.notifications
  set emailed_at = null, email_attempts = email_attempts + 1, email_failed_at = now()
  where id = any(coalesce(p_notifications, '{}'::bigint[]));
  update public.pool_members m
  set reminded_at = null, reminder_attempts = m.reminder_attempts + 1, reminder_failed_at = now()
  from jsonb_to_recordset(coalesce(p_reminders, '[]'::jsonb)) as r(pool uuid, "user" uuid)
  where m.pool_id = r.pool and m.user_id = r."user";
end;
$$;

revoke execute on function public.email_queue_release(text, bigint[], jsonb) from public, anon, authenticated;
grant execute on function public.email_queue_release(text, bigint[], jsonb) to service_role;

-- ---------------------------------------------------------------------
-- 3. Phone pop-ups: same idea
-- ---------------------------------------------------------------------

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
      and n.push_attempts < 3
      and (n.push_failed_at is null or n.push_failed_at < now() - interval '2 minutes')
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

revoke execute on function public.push_queue_take(text) from public, anon, authenticated;
grant execute on function public.push_queue_take(text) to service_role;

-- The push function reports back after sending:
--   p_retry  notices where no phone got it because of a temporary problem
--   p_gone   phones the push service says no longer exist
--   p_failed phones that refused this time (forgotten after 5 in a row)
--   p_ok     phones that got it (their failure count starts again)
create or replace function public.push_report(p_secret text, p_retry bigint[], p_gone text[], p_failed text[], p_ok text[])
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;
  update public.notifications
  set pushed_at = null, push_attempts = push_attempts + 1, push_failed_at = now()
  where id = any(coalesce(p_retry, '{}'::bigint[]));
  delete from public.push_subscriptions where endpoint = any(coalesce(p_gone, '{}'::text[]));
  update public.push_subscriptions set fail_count = fail_count + 1 where endpoint = any(coalesce(p_failed, '{}'::text[]));
  delete from public.push_subscriptions where endpoint = any(coalesce(p_failed, '{}'::text[])) and fail_count >= 5;
  update public.push_subscriptions set fail_count = 0 where endpoint = any(coalesce(p_ok, '{}'::text[])) and fail_count > 0;
end;
$$;

revoke execute on function public.push_report(text, bigint[], text[], text[], text[]) from public, anon, authenticated;
grant execute on function public.push_report(text, bigint[], text[], text[], text[]) to service_role;

-- The every-minute backup also wakes the push function for retries.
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
         and n.push_attempts < 3
         and (n.push_failed_at is null or n.push_failed_at < now() - interval '2 minutes')
         and (n.created_at < now() - interval '30 seconds' or n.push_failed_at is not null)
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
-- 4. Tell the app what is installed
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        11,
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
    'retries',        to_regprocedure('public.push_report(text,bigint[],text[],text[],text[])') is not null,
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
