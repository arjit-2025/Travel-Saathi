-- =====================================================================
-- Travel Saathi: database update 17
--
-- Run this once, after update 16 and after the new website (app v52) is live:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds: thanks after a ride.
--   1. Once a pool has left, everyone who rode in it can thank each co-rider
--      (the host too) for 7 days: once per person per ride, never yourself,
--      with what went well if they like (on time, friendly, fair with the
--      fare, felt safe). The database checks both of you rode in that pool.
--   2. The person thanked gets a notice in the app (and on their phone if
--      notifications are on). No email.
--   3. Only they see who thanked them. Other signed-in students see just the
--      number, in the join box. Visitors see nothing.
--   4. Thanks are kept for 400 days, like ride history (the nightly clean-up
--      now deletes older ones).
--   5. Finished rides stay in My rides for 7 days instead of 4, so the
--      thanks card is there for the whole 7 days (the boardDays limit).
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null
     or coalesce((public.db_features() ->> 'version')::integer, 0) < 16 then
    raise exception 'Run supabase-update-16.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. The thanks, readable only through the functions below
-- ---------------------------------------------------------------------

-- No link to pools: a pool is deleted 30 days after the trip, its thanks are kept for 400 days.
create table if not exists public.thanks (
  from_id    uuid        not null references public.profiles (id) on delete cascade,
  to_id      uuid        not null references public.profiles (id) on delete cascade,
  pool_id    uuid        not null,
  departs_at timestamptz not null,
  kinds      text[]      not null default '{}',
  created_at timestamptz not null default now(),
  primary key (from_id, to_id, pool_id),
  check (from_id <> to_id)
);
create index if not exists thanks_to_id_idx on public.thanks (to_id);
alter table public.thanks enable row level security;
revoke all on public.thanks from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Saying thanks
-- ---------------------------------------------------------------------

-- Thank a co-rider: both rode in the pool, it has left, at most boardDays (7) days ago. A second thanks to the same person for the
-- same ride changes nothing and sends no second notice.
create or replace function public.thank_rider(p_pool uuid, p_to uuid, p_kinds text[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_me    uuid   := auth.uid();
  v_kinds text[] := coalesce(p_kinds, '{}');
  v_left  timestamptz;
  v_gone  boolean;
  v_to    text;
  v_name  text;
  v_words text;
begin
  if v_me is null then
    raise exception 'Sign in to say thanks.';
  end if;
  if p_to is null or p_to = v_me then
    raise exception 'You can''t thank yourself.';
  end if;
  if not (v_kinds <@ array['on_time', 'friendly', 'fair', 'safe']) then
    raise exception 'Pick from the reasons shown.';
  end if;
  v_kinds := array(select k from unnest(v_kinds) with ordinality as u (k, o) group by k order by min(o));   -- each reason once
  select p.departs_at, p.cancelled,
         coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end))
    into v_left, v_gone, v_to
  from public.pools p where p.id = p_pool;
  if v_left is null or v_gone then
    raise exception 'That ride isn''t there any more.';
  end if;
  if v_left > now() then
    raise exception 'You can say thanks once the pool has left.';
  end if;
  if v_left < now() - make_interval(days => public.setting_int('boardDays')) then
    raise exception 'Thanks can only be sent in the first % days after a ride.', public.setting_int('boardDays');
  end if;
  if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = v_me)
     or not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = p_to) then
    raise exception 'You can only thank someone who rode in the same pool.';
  end if;
  if exists (select 1 from public.blocks b
             where (b.blocker_id = p_to and b.blocked_id = v_me) or (b.blocker_id = v_me and b.blocked_id = p_to)) then
    raise exception 'This thanks can''t be sent.';
  end if;
  insert into public.thanks (from_id, to_id, pool_id, departs_at, kinds)
  values (v_me, p_to, p_pool, v_left, v_kinds)
  on conflict (from_id, to_id, pool_id) do nothing;
  if not found then
    return;
  end if;
  select pr.name into v_name from public.profiles pr where pr.id = v_me;
  select string_agg(case k when 'on_time' then 'on time' when 'friendly' then 'friendly'
                           when 'fair' then 'fair with the fare' else 'felt safe' end, ', ' order by o)
    into v_words
  from unnest(v_kinds) with ordinality as w (k, o);
  insert into public.notifications (user_id, kind, body, pool_id)
  values (p_to, 'thanks',
          coalesce(v_name, 'A co-rider') || ' thanked you for the ride to ' || coalesce(v_to, 'your stop')
          || coalesce(': ' || v_words, '') || '.', null);
end;
$$;
revoke execute on function public.thank_rider(uuid, uuid, text[]) from public, anon;
grant execute on function public.thank_rider(uuid, uuid, text[]) to authenticated;

-- Your thanks: how many you've had, what for, and whom you've thanked on recent rides (so the app shows "Thanked").
create or replace function public.my_thanks()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'count', (select count(*) from public.thanks t where t.to_id = auth.uid()),
    'kinds', (select coalesce(jsonb_object_agg(x.k, x.n), '{}'::jsonb)
              from (select k, count(*) as n from public.thanks t, unnest(t.kinds) as k
                    where t.to_id = auth.uid() group by k) x),
    'sent',  (select coalesce(jsonb_agg(jsonb_build_object('pool', t.pool_id, 'to', t.to_id)), '[]'::jsonb)
              from public.thanks t
              where t.from_id = auth.uid() and t.departs_at > now() - make_interval(days => public.setting_int('boardDays') + 1)));
$$;
revoke execute on function public.my_thanks() from public, anon;
grant execute on function public.my_thanks() to authenticated;

-- How many thanks each of these students has had: just the numbers, and only for students who finished sign-up.
create or replace function public.thanks_counts(p_users uuid[])
returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when public.is_student() then
    coalesce((select jsonb_object_agg(x.to_id, x.n)
              from (select t.to_id, count(*) as n from public.thanks t
                    where t.to_id = any ((coalesce(p_users, '{}'))[1:200]) group by t.to_id) x), '{}'::jsonb)
  else '{}'::jsonb end;
$$;
revoke execute on function public.thanks_counts(uuid[]) from public, anon;
grant execute on function public.thanks_counts(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- 3. The nightly clean-up also deletes thanks after 400 days
-- ---------------------------------------------------------------------

-- The nightly clean-up (same as update 12, plus thanks older than 400 days).
create or replace function public.cleanup_old_data()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.archive_departed_rides();
  delete from public.pools         where departs_at < now() - make_interval(days => public.setting_int('cleanupDays'));
  delete from public.reports       where created_at < now() - make_interval(days => public.setting_int('reportKeepDays'));
  delete from public.notifications where created_at < now() - make_interval(days => public.setting_int('cleanupDays'));
  delete from public.pool_alerts   where expires_at < now();
  delete from public.ride_history  where departs_at < now() - interval '400 days';
  delete from public.thanks        where departs_at < now() - interval '400 days';
  begin
    delete from auth.users u
    where u.created_at < now() - make_interval(days => public.setting_int('unfinishedSignupDays'))
      and not exists (select 1 from public.profiles p where p.id = u.id);
  exception when others then
    raise notice 'Unfinished sign-ups were not removed: %', sqlerrm;
  end;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Finished rides stay on the board (My rides) for 7 days, the thanks window
-- ---------------------------------------------------------------------

-- Every limit, in one place (same as update 14, but boardDays is 7 instead of 4).
create or replace function public.app_settings()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object(
    'chatGraceHours',        6,    -- pool chat stays open this long after departure
    'boardingMinutes',       45,   -- "Boarding" shows this long before departure
    'boardDays',             7,    -- how far back the board shows departed pools, and how long co-riders can say thanks
    'cancelNoticeDays',      1,    -- how long after departure a cancel notice is still shown
    'cleanupDays',           30,   -- pools, chats, fare plans and notifications are deleted this long after the trip
    'reportKeepDays',        365,  -- reports are deleted after this
    'unfinishedSignupDays',  7,    -- accounts with no profile are deleted after this
    'alertDays',             30,   -- an alert with no date expires after this
    'maxAlerts',             10,   -- alerts one person can have at a time
    'matchKm',               3,    -- "near" means within this many km (search and alerts)
    'maxOpenPools',          5,    -- upcoming pools one person can host at a time
    'maxMessagesPerMinute',  20,   -- chat messages one person can send per minute
    'maxReportsPerDay',      10,   -- reports one person can send per day
    'maxDaysAhead',          60,   -- how far ahead a pool can be posted
    'reminderHours',         2,    -- trip reminder email goes out this long before departure
    'maxJoinsPerDay',        10,   -- pools one person can join in a day
    'maxPoolsPerDay',        10,   -- pools one person can start in a day (cancelled ones count)
    'rejoinQuietHours',      12,   -- leaving and rejoining the same pool within this time sends the host no new notice
    'maxAlertNoticesPerDay', 5,    -- "new pool for your alert" notices one person gets in a day
    'planNoticeMinutes',     10    -- co-riders hear about fare plan changes at most this often
  );
$$;

-- ---------------------------------------------------------------------
-- 5. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        17,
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
    'rides',          to_regprocedure('public.my_rides()') is not null,
    'historySync',    coalesce(position('do update' in pg_get_functiondef(to_regprocedure('public.archive_departed_rides()'))) > 0, false),
    'limits',         to_regprocedure('public.limit_joins()') is not null,
    'visitorPools',   to_regprocedure('public.visitor_pools(timestamptz)') is not null,
    'admin',          to_regprocedure('public.admin_overview()') is not null,
    'suspensions',    exists (select 1 from pg_trigger where tgname = 'pools_refuse_suspended'),
    'thanks',         to_regprocedure('public.thank_rider(uuid,uuid,text[])') is not null,
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
