-- =====================================================================
-- Travel Saathi: database update 7
--
-- Run this once, after updates 5 and 6:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds: pools and alerts can use any address picked on Google Maps,
-- instead of only the two campuses, ISBT, the station and the airport.
--   1. Each pool stores its pickup and drop-off: name, address and map point.
--   2. Existing pools and alerts get the map points of their old places.
--   3. "Get notified" alerts match pools that start and end near the same
--      places (within 3 km; change matchKm below).
--   4. Notifications and the all_pools list show the real place names.
--   5. Safety:
--      - only students who finished sign-up can see other students' names
--      - an optional sign-up check that refuses non-UPES emails (see README)
--      - limits against spam: upcoming pools per host, messages per minute,
--        reports per day, stops per pool, pools at most 60 days ahead
--      - fare plans may only contain members of the pool and sensible amounts
--      - seats must match the cab type
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.pool_alerts') is null or to_regclass('public.notifications') is null then
    raise exception 'Run supabase-update-5.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 0. Every limit, in one place. This replaces the list in update 5.
--    Change a number here and run this file again.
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
    'maxDaysAhead',         60    -- how far ahead a pool can be posted
  );
$$;

-- ---------------------------------------------------------------------
-- 1. Map helpers
-- ---------------------------------------------------------------------

-- Straight-line distance in km between two map points.
create or replace function public.km_between(a_lat double precision, a_lng double precision,
                                             b_lat double precision, b_lng double precision)
returns double precision
language sql immutable
as $$
  select 2 * 6371 * asin(least(1, sqrt(
           power(sin(radians(b_lat - a_lat) / 2), 2)
           + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2))));
$$;

-- Approximate map points of the old fixed places.
create or replace function public.place_lat(p text)
returns double precision
language sql immutable
as $$
  select case p when 'bidholi' then 30.4160 when 'kandholi' then 30.3940 when 'isbt' then 30.2880
                when 'rail' then 30.3157 when 'airport' then 30.1897 end;
$$;

create or replace function public.place_lng(p text)
returns double precision
language sql immutable
as $$
  select case p when 'bidholi' then 77.9680 when 'kandholi' then 77.9700 when 'isbt' then 77.9990
                when 'rail' then 78.0322 when 'airport' then 78.1806 end;
$$;

-- ---------------------------------------------------------------------
-- 2. Pools: pickup and drop-off from the map
-- ---------------------------------------------------------------------

alter table public.pools add column if not exists from_name    text check (from_name is null or char_length(btrim(from_name)) between 1 and 120);
alter table public.pools add column if not exists from_address text check (from_address is null or char_length(from_address) <= 300);
alter table public.pools add column if not exists from_lat     double precision check (from_lat is null or from_lat between -90 and 90);
alter table public.pools add column if not exists from_lng     double precision check (from_lng is null or from_lng between -180 and 180);
alter table public.pools add column if not exists to_name      text check (to_name is null or char_length(btrim(to_name)) between 1 and 120);
alter table public.pools add column if not exists to_address   text check (to_address is null or char_length(to_address) <= 300);
alter table public.pools add column if not exists to_lat       double precision check (to_lat is null or to_lat between -90 and 90);
alter table public.pools add column if not exists to_lng       double precision check (to_lng is null or to_lng between -180 and 180);

-- The old fields are no longer required.
alter table public.pools alter column direction drop not null;
alter table public.pools alter column campus    drop not null;
alter table public.pools alter column hub       drop not null;

-- Fill in the new fields for pools posted before this update.
update public.pools
set from_name    = public.place_name(case when direction = 'out' then campus else hub end),
    from_address = public.place_name(case when direction = 'out' then campus else hub end) || ', Dehradun',
    from_lat     = public.place_lat(case when direction = 'out' then campus else hub end),
    from_lng     = public.place_lng(case when direction = 'out' then campus else hub end),
    to_name      = public.place_name(case when direction = 'out' then hub else campus end),
    to_address   = public.place_name(case when direction = 'out' then hub else campus end) || ', Dehradun',
    to_lat       = public.place_lat(case when direction = 'out' then hub else campus end),
    to_lng       = public.place_lng(case when direction = 'out' then hub else campus end)
where from_lat is null and direction is not null and campus is not null and hub is not null;

-- Checks every new pool. A pool posted by an older copy of the app (still open
-- in someone's browser) also gets the new fields filled in the same way.
create or replace function public.pools_fill_route()
returns trigger
language plpgsql set search_path = public
as $$
declare
  v_a     text;
  v_b     text;
  v_seats integer;
begin
  if new.from_lat is null and new.direction is not null and new.campus is not null and new.hub is not null then
    v_a := case when new.direction = 'out' then new.campus else new.hub end;
    v_b := case when new.direction = 'out' then new.hub else new.campus end;
    new.from_name := public.place_name(v_a);  new.from_address := public.place_name(v_a) || ', Dehradun';
    new.from_lat  := public.place_lat(v_a);   new.from_lng := public.place_lng(v_a);
    new.to_name   := public.place_name(v_b);  new.to_address := public.place_name(v_b) || ', Dehradun';
    new.to_lat    := public.place_lat(v_b);   new.to_lng := public.place_lng(v_b);
  end if;
  new.from_name := btrim(new.from_name);
  new.to_name   := btrim(new.to_name);
  if new.departs_at > now() + make_interval(days => public.setting_int('maxDaysAhead')) then
    raise exception 'Pick a date within the next % days.', public.setting_int('maxDaysAhead');
  end if;
  v_seats := case new.cab when 'auto' then 3 when 'sedan' then 4 when 'suv' then 6 else new.seats end;
  if new.seats <> v_seats then
    raise exception 'The number of seats doesn''t match the cab type.';
  end if;
  if (select count(*) from public.pools p
      where p.host_id = new.host_id and not p.cancelled and p.departs_at > now()) >= public.setting_int('maxOpenPools') then
    raise exception 'You can host up to % upcoming pools at a time. Cancel one first.', public.setting_int('maxOpenPools');
  end if;
  return new;
end;
$$;

drop trigger if exists pools_fill_route on public.pools;
create trigger pools_fill_route
before insert on public.pools
for each row execute function public.pools_fill_route();

-- Every pool must have both ends on the map.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pools_route_on_map') then
    alter table public.pools add constraint pools_route_on_map check (
      from_name is not null and from_lat is not null and from_lng is not null
      and to_name is not null and to_lat is not null and to_lng is not null);
  end if;
end;
$$;

grant insert (from_name, from_address, from_lat, from_lng, to_name, to_address, to_lat, to_lng)
  on public.pools to authenticated;

-- Readable route for notifications and emails.
create or replace function public.pool_route(p public.pools)
returns text
language sql stable
as $$
  select coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end))
         || ' → ' ||
         coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end))
         || ' (' || to_char(p.departs_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI am') || ')';
$$;

revoke execute on function public.pool_route(public.pools) from public, anon, authenticated;

-- Your list of pools, now with the places.
create or replace view public.all_pools with (security_invoker = true) as
select pl.id,
       pr.name        as host_name,
       pp.email       as host_email,
       pl.direction,
       pl.campus,
       pl.hub,
       pl.departs_at,
       pl.cab,
       pl.seats,
       pl.members_count,
       pl.fare,
       pl.women_only,
       pl.trip_code,
       pl.cancelled,
       pl.created_at,
       pl.from_name,
       pl.from_address,
       pl.to_name,
       pl.to_address
from public.pools pl
join public.profiles pr on pr.id = pl.host_id
left join public.profile_private pp on pp.id = pl.host_id;

revoke all on public.all_pools from anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Alerts: match by place on the map
-- ---------------------------------------------------------------------

alter table public.pool_alerts add column if not exists from_name text check (from_name is null or char_length(btrim(from_name)) between 1 and 120);
alter table public.pool_alerts add column if not exists from_lat  double precision check (from_lat is null or from_lat between -90 and 90);
alter table public.pool_alerts add column if not exists from_lng  double precision check (from_lng is null or from_lng between -180 and 180);
alter table public.pool_alerts add column if not exists to_name   text check (to_name is null or char_length(btrim(to_name)) between 1 and 120);
alter table public.pool_alerts add column if not exists to_lat    double precision check (to_lat is null or to_lat between -90 and 90);
alter table public.pool_alerts add column if not exists to_lng    double precision check (to_lng is null or to_lng between -180 and 180);

alter table public.pool_alerts alter column direction drop not null;
alter table public.pool_alerts alter column hub       drop not null;

update public.pool_alerts
set from_name = public.place_name(case when direction = 'out' then coalesce(campus, 'bidholi') else hub end),
    from_lat  = public.place_lat(case when direction = 'out' then coalesce(campus, 'bidholi') else hub end),
    from_lng  = public.place_lng(case when direction = 'out' then coalesce(campus, 'bidholi') else hub end),
    to_name   = public.place_name(case when direction = 'out' then hub else coalesce(campus, 'bidholi') end),
    to_lat    = public.place_lat(case when direction = 'out' then hub else coalesce(campus, 'bidholi') end),
    to_lng    = public.place_lng(case when direction = 'out' then hub else coalesce(campus, 'bidholi') end)
where from_lat is null and direction is not null and hub is not null;

grant insert (from_name, from_lat, from_lng, to_name, to_lat, to_lng) on public.pool_alerts to authenticated;

-- Limit, expiry, and filling in alerts set by an older copy of the app.
create or replace function public.before_alert()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_a text;
  v_b text;
begin
  if (select count(*) from public.pool_alerts where user_id = new.user_id and expires_at > now()) >= public.setting_int('maxAlerts') then
    raise exception 'You can have up to % alerts at a time. Remove one first.', public.setting_int('maxAlerts');
  end if;
  if new.from_lat is null and new.direction is not null and new.hub is not null then
    v_a := case when new.direction = 'out' then coalesce(new.campus, 'bidholi') else new.hub end;
    v_b := case when new.direction = 'out' then new.hub else coalesce(new.campus, 'bidholi') end;
    new.from_name := public.place_name(v_a); new.from_lat := public.place_lat(v_a); new.from_lng := public.place_lng(v_a);
    new.to_name   := public.place_name(v_b); new.to_lat   := public.place_lat(v_b); new.to_lng   := public.place_lng(v_b);
  end if;
  if new.from_lat is null or new.from_lng is null or new.to_lat is null or new.to_lng is null then
    raise exception 'Pick both places for the alert.';
  end if;
  if new.on_date is not null then
    new.expires_at := (new.on_date + 1)::timestamp at time zone 'Asia/Kolkata';
  else
    new.expires_at := now() + make_interval(days => public.setting_int('alertDays'));
  end if;
  return new;
end;
$$;

-- A new pool that starts and ends near an alert's places: tell that student.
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
    and (not new.women_only or pp.gender = 'woman');
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Safety
-- ---------------------------------------------------------------------

-- Only students who finished sign-up (they have a profile) can see other
-- students' names. Before this, anyone who signed in with any email could.
create or replace function public.is_student()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid()) $$;

revoke execute on function public.is_student() from public, anon;
grant execute on function public.is_student() to authenticated;

drop policy if exists "Signed-in students can see names" on public.profiles;
drop policy if exists "Students can see names" on public.profiles;
create policy "Students can see names"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_student()));

-- Optional sign-up check: refuses accounts for emails that aren't UPES
-- student emails, so nobody can use your site to send codes to other people.
-- Switch it on in Supabase: Authentication > Auth Hooks > "Before User Created"
-- > Postgres function > public.hook_before_user_created (see README).
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
as $$
declare
  v_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if v_email like '%@stu.upes.ac.in' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Use your UPES student email, ending in @stu.upes.ac.in.'));
end;
$$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
do $$
begin
  grant usage on schema public to supabase_auth_admin;
  grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
exception when undefined_object then
  raise notice 'supabase_auth_admin not found; skip the sign-up check.';
end;
$$;

-- At most 3 stops of up to 40 letters each.
create or replace function public.stops_ok(s text[])
returns boolean
language sql immutable
as $$
  select coalesce(cardinality(s), 0) <= 3
     and not exists (select 1 from unnest(coalesce(s, '{}'::text[])) x where char_length(btrim(x)) not between 1 and 40);
$$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pools_stops_ok') then
    alter table public.pools add constraint pools_stops_ok check (public.stops_ok(stops)) not valid;
  end if;
end;
$$;

-- No message floods.
create index if not exists messages_user_idx on public.messages (user_id, created_at);

create or replace function public.limit_messages()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.messages
      where user_id = new.user_id and created_at > now() - interval '1 minute') >= public.setting_int('maxMessagesPerMinute') then
    raise exception 'You’re sending messages too fast. Wait a minute and try again.';
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;

drop trigger if exists messages_limit on public.messages;
create trigger messages_limit
before insert on public.messages
for each row execute function public.limit_messages();

-- No report floods.
create or replace function public.limit_reports()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.reports
      where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= public.setting_int('maxReportsPerDay') then
    raise exception 'You’ve sent a lot of reports today. If it’s urgent, email us.';
  end if;
  return new;
end;
$$;

drop trigger if exists reports_limit on public.reports;
create trigger reports_limit
before insert on public.reports
for each row execute function public.limit_reports();

-- Fare plans: only members of the pool, and amounts from ₹0 to ₹100000.
create or replace function public.propose_fare_plan(p_pool uuid, p_total integer, p_amounts jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  k text;
  v jsonb;
begin
  if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = auth.uid()) then
    raise exception 'Only members of this pool can set its fare plan';
  end if;
  if p_total is null or p_total < 1 or p_total > 100000 then
    raise exception 'Enter the total fare';
  end if;
  if p_amounts is null or jsonb_typeof(p_amounts) <> 'object' then
    raise exception 'The fare plan is not valid';
  end if;
  for k, v in select * from jsonb_each(p_amounts) loop
    if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id::text = k) then
      raise exception 'The fare plan includes someone who isn’t in this pool';
    end if;
    if jsonb_typeof(v) <> 'number' then
      raise exception 'Each amount must be a number';
    end if;
    if (v #>> '{}')::numeric < 0 or (v #>> '{}')::numeric > 100000 then
      raise exception 'Each amount must be between ₹0 and ₹100000';
    end if;
  end loop;

  insert into public.fare_plans (pool_id, total, amounts, proposed_by, accepted, updated_at, version)
  values (p_pool, p_total, p_amounts, auth.uid(), array[auth.uid()], now(), 1)
  on conflict (pool_id) do update
    set total = excluded.total,
        amounts = excluded.amounts,
        proposed_by = excluded.proposed_by,
        accepted = excluded.accepted,
        updated_at = now(),
        version = public.fare_plans.version + 1;
end;
$$;

revoke execute on function public.propose_fare_plan(uuid, integer, jsonb) from public, anon;
grant execute on function public.propose_fare_plan(uuid, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Tell the app what is installed
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        7,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
