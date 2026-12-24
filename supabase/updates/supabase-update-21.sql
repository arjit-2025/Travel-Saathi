-- =====================================================================
-- Travel Saathi: database update 21
--
-- Run this once, after update 20. It works with the website as it is now
-- (app v60) and with the next one (app v61), so run it first:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it does:
--   Whoever starts a pool sees how many students are waiting for such a trip:
--   those who set an alert for it ("Get notified") and have no ride that way
--   on that day yet. It's only a number, never who, and only for signed-in
--   students. Alerts with a student's own address don't count, so nobody can
--   find out from the number where somebody lives.
--   Who gets a notice about a new pool stays exactly as it was.
-- It deletes nothing, and changes no pools, alerts or profiles.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null
     or coalesce((public.db_features() ->> 'version')::integer, 0) < 20 then
    raise exception 'Run supabase-update-20.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. How many students are waiting for a trip
-- ---------------------------------------------------------------------

-- Is this one of the app's common places? The same list as SPOTS in src/app/js/020-data.js, with the same map points: whoever picks one
-- of them there gets exactly this point. (50 metres off is still the same place.) Only places that everybody knows belong here, never an
-- address where somebody lives.
create or replace function public.common_place(p_lat double precision, p_lng double precision)
returns boolean
language sql immutable
as $$
  select exists (
    select 1
    from (values
      (30.4160, 77.9680),  -- Bidholi campus
      (30.3940, 77.9700),  -- Kandoli campus
      (30.2880, 77.9990),  -- ISBT Dehradun
      (30.3157, 78.0322),  -- Dehradun railway station
      (30.1897, 78.1806),  -- Jolly Grant Airport
      (30.3352, 77.9640),  -- Prem Nagar
      (30.3779, 77.9779),  -- Pondha
      (30.3437, 77.9532),  -- Nanda ki Chowki
      (30.3904, 77.9675),  -- Bidholi village
      (30.3245, 78.0416),  -- Clock Tower (Ghanta Ghar)
      (30.4598, 78.0644),  -- Mussoorie
      (30.0869, 78.2676),  -- Rishikesh
      (29.9473, 78.1600),  -- Haridwar railway station
      (30.3440, 77.9340),  -- Sudhowala
      (30.3445, 77.9143),  -- Jhajra
      (30.3786, 77.9384),  -- Manduwala
      (30.3660, 77.8570),  -- Selaqui
      (30.3333, 78.0107),  -- Ballupur Chowk
      (30.3663, 78.0705),  -- Pacific Mall
      (30.2613, 78.0120),  -- Clement Town
      (28.6687, 77.2304),  -- Delhi, Kashmere Gate ISBT
      (28.5549, 77.0842)   -- Delhi airport, Terminal 3
    ) as k(lat, lng)
    where public.km_between(k.lat, k.lng, p_lat, p_lng) <= 0.05
  );
$$;
revoke execute on function public.common_place(double precision, double precision) from public, anon, authenticated;

-- How many students would hear of a pool like this one and still need it. Who hears of a pool is decided in tell_alerts() (update 20);
-- here it's the same, except for three things:
--   * Only alerts between two common places count. With an alert from somebody's own address the number would give that address away: one
--     could ask for one point after the other and see where it changes.
--   * A block makes no difference to the number (the notice still isn't sent). Otherwise one could block somebody, ask again, and learn
--     from the difference when that person travels.
--   * Whoever has a ride that way on that day already isn't waiting any more.
create or replace function public.students_waiting(p_from_lat double precision, p_from_lng double precision,
                                                   p_to_lat double precision, p_to_lng double precision,
                                                   p_at timestamptz, p_women boolean default false)
returns integer
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid   uuid             := auth.uid();
  v_women boolean          := coalesce(p_women, false);
  v_km    double precision := coalesce(public.setting_int('matchKm'), 3);
  v_day   date             := (p_at at time zone 'Asia/Kolkata')::date;
begin
  -- nothing about a pool that this student couldn't post anyway
  if not public.is_student() or public.is_suspended(v_uid)
     or p_at is null or p_at <= now() or p_at > now() + make_interval(days => public.setting_int('maxDaysAhead'))
     or (v_women and not exists (select 1 from public.profile_private where id = v_uid and gender = 'woman')) then
    return 0;
  end if;

  return (
    select count(distinct a.user_id)
    from public.pool_alerts a
    where a.expires_at > now()
      and a.user_id <> v_uid
      and public.alert_fits(a.on_date, a.slot, p_at)
      and public.km_between(a.from_lat, a.from_lng, p_from_lat, p_from_lng) <= v_km
      and public.km_between(a.to_lat, a.to_lng, p_to_lat, p_to_lng) <= v_km
      and public.common_place(a.from_lat, a.from_lng)
      and public.common_place(a.to_lat, a.to_lng)
      and (not v_women or exists (select 1 from public.profile_private pp where pp.id = a.user_id and pp.gender = 'woman'))
      and not public.is_suspended(a.user_id)
      and (select count(*) from public.notifications n
           where n.user_id = a.user_id and n.kind = 'alert'
             and n.created_at > now() - interval '1 day') < public.setting_int('maxAlertNoticesPerDay')
      -- "That way" is measured from the alert, not from the points somebody asks for: those would show where a women-only pool starts
      -- that the person asking can't see.
      and not exists (select 1 from public.pool_members m
                      join public.pools q on q.id = m.pool_id
                      where m.user_id = a.user_id and not q.cancelled
                        and (q.departs_at at time zone 'Asia/Kolkata')::date = v_day
                        and public.km_between(a.from_lat, a.from_lng, q.from_lat, q.from_lng) <= v_km
                        and public.km_between(a.to_lat, a.to_lng, q.to_lat, q.to_lng) <= v_km)
  );
end;
$$;
revoke execute on function public.students_waiting(double precision, double precision, double precision, double precision, timestamptz, boolean) from public, anon;
grant execute on function public.students_waiting(double precision, double precision, double precision, double precision, timestamptz, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 2. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        21,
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
    'retries',        to_regprocedure('public.push_report(text,bigint[],text[],text[],text[],jsonb)') is not null,
    'rides',          to_regprocedure('public.my_rides()') is not null,
    'historySync',    coalesce(position('do update' in pg_get_functiondef(to_regprocedure('public.archive_departed_rides()'))) > 0, false),
    'limits',         to_regprocedure('public.limit_joins()') is not null,
    'visitorPools',   to_regprocedure('public.visitor_pools(timestamptz)') is not null,
    'admin',          to_regprocedure('public.admin_overview()') is not null,
    'suspensions',    exists (select 1 from pg_trigger where tgname = 'pools_refuse_suspended'),
    'thanks',         to_regprocedure('public.thank_rider(uuid,uuid,text[])') is not null,
    'safety',         to_regprocedure('public.riders_who_left(uuid)') is not null,
    'cancelEmails',   coalesce((select worker_version >= 3 from private.email_worker limit 1), false),
    'refs',           exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'messages' and column_name = 'ref'),
    'moves',          to_regprocedure('public.change_pool_time(uuid,timestamptz,timestamptz)') is not null,
    'moveEmails',     coalesce((select worker_version >= 4 from private.email_worker limit 1), false),
    'chatPush',       coalesce((select push_version >= 2 from private.email_worker limit 1), false),
    'waiting',        to_regprocedure('public.students_waiting(double precision,double precision,double precision,double precision,timestamptz,boolean)') is not null,
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
