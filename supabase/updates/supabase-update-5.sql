-- =====================================================================
-- Travel Saathi: database update 5
--
-- Run this once, after the setup file and updates 2, 3 and 4:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds:
--   1. One place for every time limit (app_settings), used by the
--      database and the app.
--   2. Read state and notifications stored in the database, so they are
--      the same on every phone and laptop.
--   3. Pool alerts ("Get notified"): a matching new pool creates a
--      notification in the app. (Emails are a later step.)
--   4. Someone in an upcoming women-only pool can't switch their gender
--      away from Woman until they leave it.
--   5. Blocking someone removes them from upcoming pools you host.
--   6. Unfinished sign-ups are deleted after 7 days.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Every time limit, in one place. Change a number here only.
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
    'maxAlerts',            10    -- alerts one person can have at a time
  );
$$;

create or replace function public.setting_int(p_key text)
returns integer
language sql immutable
as $$ select (public.app_settings() ->> p_key)::integer $$;

create or replace function public.chat_grace()
returns interval
language sql immutable
as $$ select make_interval(hours => public.setting_int('chatGraceHours')) $$;

create or replace function public.pool_chat_open(p_pool uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.pools p
    where p.id = p_pool and not p.cancelled and p.departs_at > now() - public.chat_grace()
  );
$$;

revoke execute on function public.pool_chat_open(uuid) from public, anon;
grant execute on function public.pool_chat_open(uuid) to authenticated;

-- Readable names for notifications.
create or replace function public.place_name(p text)
returns text
language sql immutable
as $$
  select case p
    when 'bidholi'  then 'Bidholi campus'
    when 'kandholi' then 'Kandoli campus'
    when 'isbt'     then 'ISBT Dehradun'
    when 'rail'     then 'Dehradun railway station'
    when 'airport'  then 'Jolly Grant Airport'
    else p end;
$$;

create or replace function public.pool_route(p public.pools)
returns text
language sql stable
as $$
  select case when p.direction = 'out'
              then public.place_name(p.campus) || ' → ' || public.place_name(p.hub)
              else public.place_name(p.hub) || ' → ' || public.place_name(p.campus) end
         || ' (' || to_char(p.departs_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI am') || ')';
$$;

revoke execute on function public.pool_route(public.pools) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2a. Which messages each person has read
-- ---------------------------------------------------------------------

create table if not exists public.chat_reads (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  pool_id       uuid not null references public.pools (id) on delete cascade,
  last_read_at  timestamptz not null,
  primary key (user_id, pool_id)
);

alter table public.chat_reads enable row level security;

drop policy if exists "Students see their own read state" on public.chat_reads;
create policy "Students see their own read state"
  on public.chat_reads for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.chat_reads from anon, authenticated;
grant select on public.chat_reads to authenticated;

create or replace function public.mark_read(p_pool uuid, p_at timestamptz)
returns void
language sql security definer set search_path = public
as $$
  insert into public.chat_reads (user_id, pool_id, last_read_at)
  select auth.uid(), p_pool, p_at
  where auth.uid() is not null and public.is_pool_member(p_pool)
  on conflict (user_id, pool_id)
  do update set last_read_at = greatest(public.chat_reads.last_read_at, excluded.last_read_at);
$$;

revoke execute on function public.mark_read(uuid, timestamptz) from public, anon;
grant execute on function public.mark_read(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------
-- 2b. Notifications
-- ---------------------------------------------------------------------

create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null,
  body        text not null,
  pool_id     uuid references public.pools (id) on delete cascade,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "Students see their own notifications" on public.notifications;
create policy "Students see their own notifications"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Students mark their own notifications" on public.notifications;
create policy "Students mark their own notifications"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Students clear their own notifications" on public.notifications;
create policy "Students clear their own notifications"
  on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;

-- Someone joined or left your pool, or you were removed from one.
create or replace function public.on_member_added()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p       public.pools%rowtype;
  v_name  text;
begin
  select * into p from public.pools where id = new.pool_id;
  if found and new.user_id <> p.host_id then
    select name into v_name from public.profiles where id = new.user_id;
    insert into public.notifications (user_id, kind, body, pool_id)
    values (p.host_id, 'joined', coalesce(v_name, 'A student') || ' joined your pool ' || public.pool_route(p) || '.', p.id);
  end if;
  return null;
end;
$$;

drop trigger if exists pool_members_notify_added on public.pool_members;
create trigger pool_members_notify_added
after insert on public.pool_members
for each row execute function public.on_member_added();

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
  elsif auth.uid() = old.user_id and old.user_id <> p.host_id then
    select name into v_name from public.profiles where id = old.user_id;
    insert into public.notifications (user_id, kind, body, pool_id)
    values (p.host_id, 'left', coalesce(v_name, 'A student') || ' left your pool ' || public.pool_route(p) || '. A seat is open again.', p.id);
  end if;
  return null;
end;
$$;

drop trigger if exists pool_members_notify_removed on public.pool_members;
create trigger pool_members_notify_removed
after delete on public.pool_members
for each row execute function public.on_member_removed();

-- The host cancelled a pool you were in.
create or replace function public.on_pool_cancelled()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.cancelled and not old.cancelled then
    insert into public.notifications (user_id, kind, body, pool_id)
    select m.user_id, 'cancelled', 'The host cancelled the pool ' || public.pool_route(new) || '.', null
    from public.pool_members m
    where m.pool_id = new.id and m.user_id <> new.host_id;
  end if;
  return null;
end;
$$;

drop trigger if exists pools_notify_cancelled on public.pools;
create trigger pools_notify_cancelled
after update of cancelled on public.pools
for each row execute function public.on_pool_cancelled();

-- Someone proposed a fare plan (only if fare plans are installed).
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
  where m.pool_id = new.pool_id and m.user_id <> new.proposed_by;
  return null;
end;
$$;

do $$
begin
  if to_regclass('public.fare_plans') is not null then
    execute 'drop trigger if exists fare_plans_notify on public.fare_plans';
    execute 'create trigger fare_plans_notify after insert or update on public.fare_plans for each row execute function public.on_fare_plan()';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Pool alerts ("Get notified")
-- ---------------------------------------------------------------------

create table if not exists public.pool_alerts (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  direction   text not null check (direction in ('out', 'in')),
  campus      text check (campus is null or campus in ('bidholi', 'kandholi')),
  hub         text not null check (hub in ('isbt', 'rail', 'airport')),
  on_date     date,
  slot        text not null default 'any' check (slot in ('any', 'morning', 'afternoon', 'evening', 'night')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days'
);

alter table public.pool_alerts enable row level security;

drop policy if exists "Students see their own alerts" on public.pool_alerts;
create policy "Students see their own alerts"
  on public.pool_alerts for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Students set their own alerts" on public.pool_alerts;
create policy "Students set their own alerts"
  on public.pool_alerts for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Students remove their own alerts" on public.pool_alerts;
create policy "Students remove their own alerts"
  on public.pool_alerts for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.pool_alerts from anon, authenticated;
grant select, delete on public.pool_alerts to authenticated;
grant insert (direction, campus, hub, on_date, slot) on public.pool_alerts to authenticated;

-- Limit how many alerts one person has, and expire dated alerts after that day.
create or replace function public.before_alert()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.pool_alerts where user_id = new.user_id and expires_at > now()) >= public.setting_int('maxAlerts') then
    raise exception 'You can have up to % alerts at a time. Remove one first.', public.setting_int('maxAlerts');
  end if;
  if new.on_date is not null then
    new.expires_at := (new.on_date + 1)::timestamp at time zone 'Asia/Kolkata';
  else
    new.expires_at := now() + make_interval(days => public.setting_int('alertDays'));
  end if;
  return new;
end;
$$;

drop trigger if exists pool_alerts_before_insert on public.pool_alerts;
create trigger pool_alerts_before_insert
before insert on public.pool_alerts
for each row execute function public.before_alert();

-- A new pool matches someone's alert: tell them in the app.
create or replace function public.on_pool_posted()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_hour  integer := extract(hour from new.departs_at at time zone 'Asia/Kolkata');
  v_slot  text;
begin
  v_slot := case when v_hour < 6 then 'night' when v_hour < 12 then 'morning' when v_hour < 18 then 'afternoon' else 'evening' end;
  insert into public.notifications (user_id, kind, body, pool_id)
  select distinct a.user_id, 'alert', 'New pool for your alert: ' || public.pool_route(new) || '.', new.id
  from public.pool_alerts a
  left join public.profile_private pp on pp.id = a.user_id
  where a.expires_at > now()
    and a.user_id <> new.host_id
    and a.direction = new.direction
    and a.hub = new.hub
    and (a.campus is null or a.campus = new.campus)
    and (a.on_date is null or a.on_date = (new.departs_at at time zone 'Asia/Kolkata')::date)
    and (a.slot = 'any' or a.slot = v_slot)
    and (not new.women_only or pp.gender = 'woman');
  return null;
end;
$$;

drop trigger if exists pools_notify_alerts on public.pools;
create trigger pools_notify_alerts
after insert on public.pools
for each row execute function public.on_pool_posted();

-- ---------------------------------------------------------------------
-- 4. Women-only: no switching gender while in an upcoming women-only pool
-- ---------------------------------------------------------------------

create or replace function public.guard_gender_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if old.gender = 'woman' and new.gender <> 'woman' and exists (
    select 1
    from public.pool_members m
    join public.pools p on p.id = m.pool_id
    where m.user_id = new.id and p.women_only and not p.cancelled and p.departs_at > now()
  ) then
    raise exception 'You’re in an upcoming women-only pool. Leave it before changing your gender.';
  end if;
  return new;
end;
$$;

drop trigger if exists profile_private_guard_gender on public.profile_private;
create trigger profile_private_guard_gender
before update of gender on public.profile_private
for each row execute function public.guard_gender_change();

-- ---------------------------------------------------------------------
-- 5. Blocking removes the person from upcoming pools you host
-- ---------------------------------------------------------------------

create or replace function public.on_block()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.pool_members m
  using public.pools p
  where m.pool_id = p.id
    and p.host_id = new.blocker_id
    and m.user_id = new.blocked_id
    and not p.cancelled
    and p.departs_at > now();
  return null;
end;
$$;

do $$
begin
  if to_regclass('public.blocks') is not null then
    execute 'drop trigger if exists blocks_remove_from_hosted on public.blocks';
    execute 'create trigger blocks_remove_from_hosted after insert on public.blocks for each row execute function public.on_block()';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Nightly clean-up, now reading the limits above
-- ---------------------------------------------------------------------

create or replace function public.cleanup_old_data()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.pools         where departs_at < now() - make_interval(days => public.setting_int('cleanupDays'));
  delete from public.reports       where created_at < now() - make_interval(days => public.setting_int('reportKeepDays'));
  delete from public.notifications where created_at < now() - make_interval(days => public.setting_int('cleanupDays'));
  delete from public.pool_alerts   where expires_at < now();
  begin
    delete from auth.users u
    where u.created_at < now() - make_interval(days => public.setting_int('unfinishedSignupDays'))
      and not exists (select 1 from public.profiles p where p.id = u.id);
  exception when others then
    raise notice 'Unfinished sign-ups were not removed: %', sqlerrm;
  end;
end;
$$;

revoke execute on function public.cleanup_old_data() from public, anon, authenticated;

do $$
begin
  begin
    create extension if not exists pg_cron;
    perform cron.schedule('travel-saathi-cleanup', '30 21 * * *', 'select public.cleanup_old_data()');
  exception when others then
    raise notice 'The nightly clean-up was not scheduled (%). Turn on pg_cron under Database > Extensions, then run this file again.', sqlerrm;
  end;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Tell the app what is installed, including the time limits
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        5,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

-- Live updates for notifications.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

commit;
