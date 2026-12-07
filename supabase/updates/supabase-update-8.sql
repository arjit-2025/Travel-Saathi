-- =====================================================================
-- Travel Saathi: database update 8
--
-- Run this once, after update 7:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds:
--   1. Alert emails: when a new pool matches a student's "Get notified"
--      alert, they also get an email (if "Email me about matching pools"
--      is on in Profile).
--   2. Trip reminders: every member of a pool gets an email about 2 hours
--      before it leaves, with the pickup point and co-riders (if
--      "Email me a reminder before my trips" is on in Profile).
--   3. A timer that checks every minute and asks the send-emails Edge
--      Function to send whatever is waiting. It only calls the function
--      when there is something to send.
--
-- You don't need to copy any secret: this file makes one and keeps it
-- inside the database, where only the timer and the email function use it.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.km_between(double precision,double precision,double precision,double precision)') is null then
    raise exception 'Run supabase-update-7.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 0. Every limit, in one place (same as update 7, plus reminderHours).
-- ---------------------------------------------------------------------

create or replace function public.app_settings()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object(
    'chatGraceHours',       6,    -- pool chat stays open this long after departure
    'boardingMinutes',      45,   -- "Boarding" shows this long before departure
    'boardDays',            4,    -- how far back the board shows departed pools
    'cancelNoticeDays',     1,    -- how long after departure a cancel notice is still shown
    'cleanupDays',          30,   -- pools, chats, fare plans and notifications are deleted this long after the trip
    'reportKeepDays',       365,  -- reports are deleted after this
    'unfinishedSignupDays', 7,    -- accounts with no profile are deleted after this
    'alertDays',            30,   -- an alert with no date expires after this
    'maxAlerts',            10,   -- alerts one person can have at a time
    'matchKm',              3,    -- "near" means within this many km (search and alerts)
    'maxOpenPools',         5,    -- upcoming pools one person can host at a time
    'maxMessagesPerMinute', 20,   -- chat messages one person can send per minute
    'maxReportsPerDay',     10,   -- reports one person can send per day
    'maxDaysAhead',         60,   -- how far ahead a pool can be posted
    'reminderHours',        2     -- trip reminder email goes out this long before departure
  );
$$;

-- ---------------------------------------------------------------------
-- 1. New columns
-- ---------------------------------------------------------------------

-- When an alert notification was emailed (same as update 6, in case it was skipped).
alter table public.notifications add column if not exists emailed_at timestamptz;

-- The student's choice about reminder emails. Alert emails use email_alerts (update 2).
alter table public.profile_private add column if not exists email_reminders boolean not null default true;
grant update (email_reminders) on public.profile_private to authenticated;

-- When this member was sent the trip reminder.
alter table public.pool_members add column if not exists reminded_at timestamptz;

create index if not exists notifications_unsent_alerts_idx
  on public.notifications (created_at) where kind = 'alert' and emailed_at is null;
create index if not exists pools_departs_idx on public.pools (departs_at);

-- ---------------------------------------------------------------------
-- 2. The email function's address and a secret, kept out of the API
-- ---------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.email_worker (
  id      boolean primary key default true check (id),
  secret  text not null,
  url     text not null
);
revoke all on private.email_worker from public, anon, authenticated;

insert into private.email_worker (secret, url)
values (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
        'https://euffabiywfsfnfcwvjjg.supabase.co/functions/v1/send-emails')
on conflict (id) do update set url = excluded.url;

-- ---------------------------------------------------------------------
-- 3. What is waiting to be emailed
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
             and pp.email_alerts)
      or exists (
           select 1
           from public.pool_members m
           join public.pools p on p.id = m.pool_id
           join public.profile_private pp on pp.id = m.user_id
           where m.reminded_at is null and not p.cancelled and pp.email_reminders
             and p.departs_at > now() + interval '10 minutes'
             and p.departs_at <= now() + make_interval(hours => public.setting_int('reminderHours'))
             and m.joined_at <= p.departs_at - make_interval(hours => public.setting_int('reminderHours')));
$$;

revoke execute on function public.email_work_waiting() from public, anon, authenticated;

-- The email function calls this. It marks the emails as sent and returns
-- what to send, so the same email never goes out twice.
create or replace function public.email_queue_take(p_secret text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_alerts    jsonb;
  v_reminders jsonb;
  v_hours     integer := public.setting_int('reminderHours');
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;

  with picked as (
    select n.id
    from public.notifications n
    join public.profile_private pp on pp.id = n.user_id
    where n.kind = 'alert' and n.emailed_at is null
      and n.created_at > now() - interval '1 day'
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

  with picked as (
    select m.pool_id, m.user_id
    from public.pool_members m
    join public.pools p on p.id = m.pool_id
    join public.profile_private pp on pp.id = m.user_id
    where m.reminded_at is null and not p.cancelled and pp.email_reminders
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

  return jsonb_build_object('alerts', v_alerts, 'reminders', v_reminders);
end;
$$;

revoke execute on function public.email_queue_take(text) from public, anon, authenticated;
grant execute on function public.email_queue_take(text) to service_role;

-- The timer runs this every minute. It wakes the email function only when
-- something is waiting.
create or replace function public.email_kick()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  w record;
begin
  if not public.email_work_waiting() then
    return;
  end if;
  select secret, url into w from private.email_worker;
  perform net.http_post(
    url                  := w.url,
    body                 := '{}'::jsonb,
    headers              := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', w.secret),
    timeout_milliseconds := 30000);
end;
$$;

revoke execute on function public.email_kick() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Tell the app what is installed
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        8,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;

-- ---------------------------------------------------------------------
-- 5. The every-minute timer. This part is outside the main update, so if
--    it can't be switched on, everything above is still saved.
-- ---------------------------------------------------------------------

do $$
begin
  create extension if not exists pg_net with schema extensions;
  create extension if not exists pg_cron;
  perform cron.schedule('travel-saathi-emails', '* * * * *', 'select public.email_kick()');
  raise notice 'Email timer is on.';
exception when others then
  raise notice 'The email timer was not switched on (%). Turn on pg_net and pg_cron under Database > Extensions, then run this file again.', sqlerrm;
end;
$$;
