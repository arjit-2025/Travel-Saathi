-- =====================================================================
-- Travel Saathi: database update 13
--
-- Run this once, after update 12:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it fixes: ride history now stays up to date.
--   - Until now, the nightly clean-up saved a copy of each ride on the first
--     night after the trip and never touched it again. A fare added or
--     changed the next day was lost from "Saathi Wrapped" once the pool was
--     deleted 30 days later.
--   - Now the copy is refreshed every night until the pool is deleted, so
--     Wrapped always matches what students saw in the pool.
-- Nothing else changes: same table, same privacy rules, same 400-day limit.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.archive_departed_rides()') is null then
    raise exception 'Run supabase-update-12.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Keep each saved ride in step with its pool until the pool is deleted
-- ---------------------------------------------------------------------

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
  on conflict (user_id, pool_id) do update
    set departs_at = excluded.departs_at,
        from_name  = excluded.from_name,
        to_name    = excluded.to_name,
        from_lat   = excluded.from_lat,
        from_lng   = excluded.from_lng,
        to_lat     = excluded.to_lat,
        to_lng     = excluded.to_lng,
        cab        = excluded.cab,
        riders     = excluded.riders,
        fare       = excluded.fare,
        was_host   = excluded.was_host,
        women_only = excluded.women_only,
        saved_at   = now()
    -- only rides whose pool changed are rewritten
    where (ride_history.departs_at, ride_history.from_name, ride_history.to_name, ride_history.from_lat, ride_history.from_lng,
           ride_history.to_lat, ride_history.to_lng, ride_history.cab, ride_history.riders, ride_history.fare,
           ride_history.was_host, ride_history.women_only)
          is distinct from
          (excluded.departs_at, excluded.from_name, excluded.to_name, excluded.from_lat, excluded.from_lng,
           excluded.to_lat, excluded.to_lng, excluded.cab, excluded.riders, excluded.fare,
           excluded.was_host, excluded.women_only);
  get diagnostics v = row_count;
  return v;
end;
$$;

revoke execute on function public.archive_departed_rides() from public, anon, authenticated;

-- Bring the saved rides of pools that still exist up to date right away.
select public.archive_departed_rides();

-- ---------------------------------------------------------------------
-- 2. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        13,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
