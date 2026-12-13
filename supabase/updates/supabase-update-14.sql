-- =====================================================================
-- Travel Saathi: database update 14
--
-- Run this once, after update 13 and after the new website (app v44) is live:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it fixes (from the security check of 13 December 2026):
--   1. No more flooding. A student can join at most 10 pools a day and start
--      at most 10 pools a day (cancelled ones count). Leaving and rejoining
--      the same pool within 12 hours sends the host no new notice or email.
--      Nobody gets more than 5 "new pool for your alert" notices a day, and a
--      fare plan changed again and again notifies co-riders at most once every
--      10 minutes. All the numbers are in app_settings().
--   2. Pool details for visitors. Signed-out visitors no longer read the pools
--      table. They get visitor_pools(): the same cards, but without exact
--      addresses, the note, the train or flight number or who the host is, and
--      with map points rounded to about 1 km. Signed-in students see everything
--      as before.
--   3. Who leaves which pool is no longer sent to every signed-in student.
--      Membership changes stop going out live; the pool's member count still
--      changes on every join and leave, so everyone's screen still refreshes.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null then
    raise exception 'Run supabase-update-13.sql first, then run this file again.';
  end if;
  if coalesce((public.db_features() ->> 'version')::integer, 0) < 13 then
    raise exception 'Run supabase-update-13.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. The new limits, in the same place as every other limit
-- ---------------------------------------------------------------------

-- Every limit, in one place (same as update 8, plus the five limits against flooding).
create or replace function public.app_settings()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object(
    'chatGraceHours',        6,    -- pool chat stays open this long after departure
    'boardingMinutes',       45,   -- "Boarding" shows this long before departure
    'boardDays',             4,    -- how far back the board shows departed pools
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
-- 2. Joining: at most maxJoinsPerDay a day, and no repeat notices
-- ---------------------------------------------------------------------

-- Every join (not the host's own seat), so the limits can count them. Kept out of the API.
-- A row goes when its pool or its student is deleted.
create table if not exists private.join_log (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  pool_id  uuid not null references public.pools (id) on delete cascade,
  at       timestamptz not null default now()
);
create index if not exists join_log_user_at_idx on private.join_log (user_id, at);
create index if not exists join_log_pool_idx on private.join_log (pool_id);
revoke all on private.join_log from public, anon, authenticated;

-- No pool hopping: a student can join up to maxJoinsPerDay pools a day.
create or replace function public.limit_joins()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_host uuid;
begin
  select host_id into v_host from public.pools where id = new.pool_id;
  if v_host is null or new.user_id = v_host then
    return new;  -- the host's own seat, added when the pool is posted
  end if;
  if (select count(*) from private.join_log
      where user_id = new.user_id and at > now() - interval '1 day') >= public.setting_int('maxJoinsPerDay') then
    raise exception 'You can join up to % pools a day. Try again later.', public.setting_int('maxJoinsPerDay');
  end if;
  insert into private.join_log (user_id, pool_id) values (new.user_id, new.pool_id);
  return new;
end;
$$;

revoke execute on function public.limit_joins() from public, anon, authenticated;

-- Runs after pool_members_check_join (triggers run in name order), so only joins that pass are counted.
drop trigger if exists pool_members_limit_joins on public.pool_members;
create trigger pool_members_limit_joins
before insert on public.pool_members
for each row execute function public.limit_joins();

-- Did this student already join this pool within rejoinQuietHours? (The join being made now is already in the log.)
create or replace function public.rejoined_recently(p_user uuid, p_pool uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select (select count(*) from private.join_log
          where user_id = p_user and pool_id = p_pool
            and at > now() - make_interval(hours => public.setting_int('rejoinQuietHours'))) > 1;
$$;

revoke execute on function public.rejoined_recently(uuid, uuid) from public, anon, authenticated;

-- Someone joined your pool (same as update 5), but leaving and rejoining sends no new notice.
create or replace function public.on_member_added()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p       public.pools%rowtype;
  v_name  text;
begin
  select * into p from public.pools where id = new.pool_id;
  if found and new.user_id <> p.host_id and not public.rejoined_recently(new.user_id, new.pool_id) then
    select name into v_name from public.profiles where id = new.user_id;
    insert into public.notifications (user_id, kind, body, pool_id)
    values (p.host_id, 'joined', coalesce(v_name, 'A student') || ' joined your pool ' || public.pool_route(p) || '.', p.id);
  end if;
  return null;
end;
$$;

-- Someone left your pool, or you were removed from one (same as update 5), but leaving again after rejoining sends no new notice.
create or replace function public.on_member_removed()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p       public.pools%rowtype;
  v_name  text;
begin
  select * into p from public.pools where id = old.pool_id;
  if not found or p.cancelled then
    return null;
  end if;
  if auth.uid() is not null and auth.uid() <> old.user_id then
    insert into public.notifications (user_id, kind, body, pool_id)
    values (old.user_id, 'removed', 'You were removed from the pool ' || public.pool_route(p) || '.', null);
  elsif auth.uid() = old.user_id and old.user_id <> p.host_id and not public.rejoined_recently(old.user_id, old.pool_id) then
    select name into v_name from public.profiles where id = old.user_id;
    insert into public.notifications (user_id, kind, body, pool_id)
    values (p.host_id, 'left', coalesce(v_name, 'A student') || ' left your pool ' || public.pool_route(p) || '. A seat is open again.', p.id);
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Starting pools: at most maxPoolsPerDay a day, cancelled ones included
-- ---------------------------------------------------------------------

create index if not exists pools_host_created_idx on public.pools (host_id, created_at);

-- No cancel-and-post-again loops: a student can start up to maxPoolsPerDay pools a day.
create or replace function public.limit_pools()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.pools
      where host_id = new.host_id and created_at > now() - interval '1 day') >= public.setting_int('maxPoolsPerDay') then
    raise exception 'You can start up to % pools a day. Try again later.', public.setting_int('maxPoolsPerDay');
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_pools() from public, anon, authenticated;

-- Runs after pools_fill_route (triggers run in name order).
drop trigger if exists pools_limit_per_day on public.pools;
create trigger pools_limit_per_day
before insert on public.pools
for each row execute function public.limit_pools();

-- A new pool that starts and ends near an alert's places: tell that student (same as update 7),
-- at most maxAlertNoticesPerDay times a day.
create or replace function public.on_pool_posted()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_hour  integer := extract(hour from new.departs_at at time zone 'Asia/Kolkata');
  v_slot  text;
  v_km    double precision := coalesce(public.setting_int('matchKm'), 3);
begin
  v_slot := case when v_hour < 6 then 'night' when v_hour < 12 then 'morning' when v_hour < 18 then 'afternoon' else 'evening' end;
  insert into public.notifications (user_id, kind, body, pool_id)
  select distinct a.user_id, 'alert', 'New pool for your alert: ' || public.pool_route(new) || '.', new.id
  from public.pool_alerts a
  left join public.profile_private pp on pp.id = a.user_id
  where a.expires_at > now()
    and a.user_id <> new.host_id
    and public.km_between(a.from_lat, a.from_lng, new.from_lat, new.from_lng) <= v_km
    and public.km_between(a.to_lat, a.to_lng, new.to_lat, new.to_lng) <= v_km
    and (a.on_date is null or a.on_date = (new.departs_at at time zone 'Asia/Kolkata')::date)
    and (a.slot = 'any' or a.slot = v_slot)
    and (not new.women_only or pp.gender = 'woman')
    and (select count(*) from public.notifications n
         where n.user_id = a.user_id and n.kind = 'alert'
           and n.created_at > now() - interval '1 day') < public.setting_int('maxAlertNoticesPerDay');
  return null;
end;
$$;

-- Someone proposed a fare plan (same as update 5), at most one notice per co-rider every planNoticeMinutes.
create or replace function public.on_fare_plan()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p       public.pools%rowtype;
  v_name  text;
begin
  if tg_op = 'UPDATE' and new.proposed_by = old.proposed_by and new.total = old.total and new.amounts = old.amounts then
    return null;  -- only someone agreeing; no notice
  end if;
  select * into p from public.pools where id = new.pool_id;
  if not found then
    return null;
  end if;
  select name into v_name from public.profiles where id = new.proposed_by;
  insert into public.notifications (user_id, kind, body, pool_id)
  select m.user_id, 'plan', coalesce(v_name, 'A co-rider') || ' proposed a fare plan for ' || public.pool_route(p) || '. Open the pool to agree.', p.id
  from public.pool_members m
  where m.pool_id = new.pool_id and m.user_id <> new.proposed_by
    and not exists (select 1 from public.notifications n
                    where n.user_id = m.user_id and n.kind = 'plan' and n.pool_id = new.pool_id
                      and n.created_at > now() - make_interval(mins => public.setting_int('planNoticeMinutes')));
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. What signed-out visitors can see
-- ---------------------------------------------------------------------

-- The board for signed-out visitors: the same cards, without exact addresses, the note, the train or flight number
-- or who the host is, and with map points rounded to about 1 km (enough for "near" search). Departed pools only as
-- far back as boardDays.
create or replace function public.visitor_pools(p_since timestamptz default null)
returns table (id uuid, direction text, campus text, hub text, departs_at timestamptz, cab text, seats integer,
               fare integer, bags text, stops text[], women_only boolean, members_count integer, created_at timestamptz,
               from_name text, from_lat double precision, from_lng double precision,
               to_name text, to_lat double precision, to_lng double precision)
language sql stable security definer set search_path = public
as $$
  select p.id, p.direction, p.campus, p.hub, p.departs_at, p.cab, p.seats, p.fare, p.bags, p.stops, p.women_only,
         p.members_count, p.created_at,
         p.from_name, round(p.from_lat::numeric, 2)::double precision, round(p.from_lng::numeric, 2)::double precision,
         p.to_name, round(p.to_lat::numeric, 2)::double precision, round(p.to_lng::numeric, 2)::double precision
  from public.pools p
  where not p.cancelled
    and p.departs_at >= greatest(coalesce(p_since, now()), now() - make_interval(days => public.setting_int('boardDays')))
  order by p.departs_at
  limit 300;
$$;

revoke execute on function public.visitor_pools(timestamptz) from public;
grant execute on function public.visitor_pools(timestamptz) to anon, authenticated;

-- The pools table itself is now for signed-in students only.
revoke select on public.pools from anon;
drop policy if exists "Anyone can see pools" on public.pools;
drop policy if exists "Signed-in students see pools" on public.pools;
create policy "Signed-in students see pools"
  on public.pools for select to authenticated
  using (true);

-- ---------------------------------------------------------------------
-- 5. Live updates: stop sending membership changes
-- ---------------------------------------------------------------------

-- Supabase sends the key of every deleted row to everyone listening, whatever the privacy rules say. For pool_members
-- the key is the pool plus the student, so "who left which pool" reached every signed-in student. The pool's member
-- count changes on every join and leave, which already refreshes everyone's board.
do $$
begin
  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pool_members') then
    alter publication supabase_realtime drop table public.pool_members;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        14,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
