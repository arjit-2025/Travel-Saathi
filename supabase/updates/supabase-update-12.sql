-- =====================================================================
-- Travel Saathi: database update 12
--
-- Run this once, after update 11:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds: a short ride history for each student, for their stats and
-- "Saathi Wrapped" (their year in shared rides).
--   - Pools are still deleted 30 days after the trip. Just before that, the
--     nightly clean-up now keeps a small record for each student who rode:
--     date, pickup and drop-off places, cab, how many rode, the fare if one
--     was set, and whether they hosted. No chat, no names of co-riders.
--   - Only the student can see their own history (my_rides). It is deleted
--     400 days after the trip.
--   - Running this file also saves the history of every trip still in the
--     database, so run it before 15 December 2026 to keep rides since launch.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.push_report(text,bigint[],text[],text[],text[])') is null then
    raise exception 'Run supabase-update-11.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. The history (students read it only through my_rides below)
-- ---------------------------------------------------------------------

create table if not exists public.ride_history (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  pool_id     uuid not null,
  departs_at  timestamptz not null,
  from_name   text,
  to_name     text,
  from_lat    double precision,
  from_lng    double precision,
  to_lat      double precision,
  to_lng      double precision,
  cab         text not null,
  riders      integer not null,
  fare        integer,
  was_host    boolean not null default false,
  women_only  boolean not null default false,
  saved_at    timestamptz not null default now(),
  primary key (user_id, pool_id)
);
create index if not exists ride_history_user_idx on public.ride_history (user_id, departs_at desc);
alter table public.ride_history enable row level security;
revoke all on public.ride_history from anon, authenticated;

-- Copies every trip that has left (and wasn't cancelled) into the history.
-- Safe to run any time: trips already saved are skipped.
create or replace function public.archive_departed_rides()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v integer;
begin
  insert into public.ride_history (user_id, pool_id, departs_at, from_name, to_name, from_lat, from_lng, to_lat, to_lng,
                                   cab, riders, fare, was_host, women_only)
  select m.user_id, p.id, p.departs_at,
         coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end)),
         coalesce(p.to_name,   public.place_name(case when p.direction = 'out' then p.hub else p.campus end)),
         p.from_lat, p.from_lng, p.to_lat, p.to_lng,
         p.cab, p.members_count, p.fare, p.host_id = m.user_id, p.women_only
  from public.pools p
  join public.pool_members m on m.pool_id = p.id
  where not p.cancelled and p.departs_at < now()
  on conflict (user_id, pool_id) do nothing;
  get diagnostics v = row_count;
  return v;
end;
$$;

revoke execute on function public.archive_departed_rides() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. What the app calls: your own rides (saved ones plus trips that have
--    left but are still in the database)
-- ---------------------------------------------------------------------

create or replace function public.my_rides()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with mine as (
    select p.id as pool_id, p.departs_at,
           coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end)) as from_name,
           coalesce(p.to_name,   public.place_name(case when p.direction = 'out' then p.hub else p.campus end)) as to_name,
           p.from_lat, p.from_lng, p.to_lat, p.to_lng, p.cab, p.members_count as riders, p.fare,
           p.host_id = auth.uid() as was_host, p.women_only
    from public.pools p
    join public.pool_members m on m.pool_id = p.id and m.user_id = auth.uid()
    where not p.cancelled and p.departs_at < now()
    union all
    select h.pool_id, h.departs_at, h.from_name, h.to_name, h.from_lat, h.from_lng, h.to_lat, h.to_lng,
           h.cab, h.riders, h.fare, h.was_host, h.women_only
    from public.ride_history h
    where h.user_id = auth.uid()
      and not exists (select 1 from public.pools p2 where p2.id = h.pool_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'pool', pool_id, 'departs', departs_at, 'from_name', from_name, 'to_name', to_name,
           'from_lat', from_lat, 'from_lng', from_lng, 'to_lat', to_lat, 'to_lng', to_lng,
           'cab', cab, 'riders', riders, 'fare', fare, 'host', was_host, 'women', women_only)
           order by departs_at desc), '[]'::jsonb)
  from mine
  where auth.uid() is not null;
$$;

revoke execute on function public.my_rides() from public, anon;
grant execute on function public.my_rides() to authenticated;

-- ---------------------------------------------------------------------
-- 3. The nightly clean-up keeps the history before deleting old pools
--    (same as update 5, plus the first and last lines)
-- ---------------------------------------------------------------------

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

-- Save the history of every trip still in the database right now.
select public.archive_departed_rides();

-- ---------------------------------------------------------------------
-- 4. Tell the app what is installed
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        12,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
