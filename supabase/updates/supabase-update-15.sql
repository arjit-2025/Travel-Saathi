-- =====================================================================
-- Travel Saathi: database update 15
--
-- Run this once, after update 14 and after the new website (app v51) is live:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds: the admin page, only for the site owner.
--   1. An admin list, in the private part of the database that the website
--      can't read. It starts empty: after running this file, add yourself
--      with the one line in docs/SETUP.md ("Update 15"), typing your own
--      email there. Your email never goes into the website's code.
--   2. What the admin page shows: numbers for the last 7 days, reports,
--      every pool with its host and riders, students, and a health check.
--      Each of these first checks that the person asking is on the admin
--      list, and refuses everyone else. None of them return pool chats,
--      phone numbers or emergency contacts.
--   3. Suspending a student. A suspended student can still sign in and see
--      their rides, but can't start or join a pool or write in pool chats
--      until the suspension is lifted.
--   4. Removing a pool. Its riders, the host too, get a notice that Travel
--      Saathi removed it.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null then
    raise exception 'Run supabase-update-14.sql first, then run this file again.';
  end if;
  if coalesce((public.db_features() ->> 'version')::integer, 0) < 14 then
    raise exception 'Run supabase-update-14.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Who is an admin, and who is suspended (both private)
-- ---------------------------------------------------------------------

create table if not exists private.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
revoke all on private.admins from public, anon, authenticated;

create table if not exists private.suspensions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  since   timestamptz not null default now()
);
revoke all on private.suspensions from public, anon, authenticated;

-- Is the person asking on the admin list? False for everyone else, and for visitors. The app asks this to show the Admin card.
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and exists (select 1 from private.admins a where a.user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 2. Suspended students can't start or join pools or write in pool chats
-- ---------------------------------------------------------------------

create or replace function public.refuse_suspended()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid;
begin
  v_user := case when tg_table_name = 'pools' then new.host_id else new.user_id end;
  if exists (select 1 from private.suspensions s where s.user_id = v_user) then
    raise exception 'Your account is suspended, so you can''t start or join pools or write in pool chats. Email us from the Contact page to talk about it.';
  end if;
  return new;
end;
$$;
revoke execute on function public.refuse_suspended() from public, anon, authenticated;

drop trigger if exists pools_refuse_suspended on public.pools;
create trigger pools_refuse_suspended before insert on public.pools
  for each row execute function public.refuse_suspended();
drop trigger if exists pool_members_refuse_suspended on public.pool_members;
create trigger pool_members_refuse_suspended before insert on public.pool_members
  for each row execute function public.refuse_suspended();
drop trigger if exists messages_refuse_suspended on public.messages;
create trigger messages_refuse_suspended before insert on public.messages
  for each row execute function public.refuse_suspended();

-- ---------------------------------------------------------------------
-- 3. A pool removed by the site owner: every rider is told, the host too
-- ---------------------------------------------------------------------

-- The host cancelled a pool you were in (same as update 5), or the site owner removed it (admin_remove_pool).
create or replace function public.on_pool_cancelled()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.cancelled and not old.cancelled then
    if coalesce(current_setting('travel_saathi.removed_by_admin', true), '') = 'yes' then
      insert into public.notifications (user_id, kind, body, pool_id)
      select m.user_id, 'cancelled',
             'Travel Saathi removed the pool ' || public.pool_route(new) || ' because it broke the rules'
             || coalesce(': ' || nullif(current_setting('travel_saathi.removed_reason', true), ''), '') || '.', null
      from public.pool_members m
      where m.pool_id = new.id;
    else
      insert into public.notifications (user_id, kind, body, pool_id)
      select m.user_id, 'cancelled', 'The host cancelled the pool ' || public.pool_route(new) || '.', null
      from public.pool_members m
      where m.pool_id = new.id and m.user_id <> new.host_id;
    end if;
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. What the admin page shows. Every function checks is_admin() first.
-- ---------------------------------------------------------------------

-- The numbers at the top, the weekly chart, popular routes and the health check.
create or replace function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_today   timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_cleanup timestamptz;
  v_out     jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can see this.';
  end if;
  begin
    select max(d.end_time) into v_cleanup
    from cron.job_run_details d join cron.job j on j.jobid = d.jobid
    where j.jobname = 'travel-saathi-cleanup' and d.status = 'succeeded';
  exception when others then
    v_cleanup := null;
  end;
  with departed as (
    -- every pool that has left: recent ones from pools, older ones from the ride history
    select p.id, p.departs_at, p.members_count as riders
    from public.pools p
    where not p.cancelled and p.departs_at <= now()
    union all
    select h.pool_id, min(h.departs_at), max(h.riders)
    from public.ride_history h
    where not exists (select 1 from public.pools p where p.id = h.pool_id)
    group by h.pool_id
  ), weeks as (
    select generate_series(date_trunc('week', now() at time zone 'Asia/Kolkata') - interval '7 weeks',
                           date_trunc('week', now() at time zone 'Asia/Kolkata'), interval '1 week') as wk
  ), recent as (
    select * from public.pools where created_at > now() - interval '30 days'
  )
  select jsonb_build_object(
    'students',     (select count(*) from public.profiles),
    'studentsNew',  (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'poolsPosted',  (select count(*) from public.pools where created_at > now() - interval '7 days'),
    'poolsOpen',    (select count(*) from public.pools where not cancelled and departs_at > now()),
    'shared',       (select count(*) from departed where departs_at > now() - interval '7 days' and riders >= 2),
    'riders',       (select coalesce(sum(riders), 0) from departed where departs_at > now() - interval '7 days' and riders >= 2),
    'reportsNew',   (select count(*) from public.reports where status = 'new'),
    'oldestReport', (select min(created_at) from public.reports where status = 'new'),
    'weeks',        (select jsonb_agg(jsonb_build_object('week', to_char(w.wk, 'YYYY-MM-DD'), 'shared',
                       (select count(*) from departed d
                        where d.riders >= 2
                          and (d.departs_at at time zone 'Asia/Kolkata') >= w.wk
                          and (d.departs_at at time zone 'Asia/Kolkata') < w.wk + interval '1 week')) order by w.wk)
                     from weeks w),
    'routesTotal',  (select count(*) from recent),
    'routes',       (select coalesce(jsonb_agg(jsonb_build_object('from', x.f, 'to', x.t, 'pools', x.n) order by x.n desc), '[]'::jsonb)
                     from (select from_name as f, to_name as t, count(*) as n from recent
                           group by from_name, to_name order by count(*) desc limit 4) x),
    'busy',         (select coalesce(jsonb_agg(jsonb_build_object('dow', x.dow, 'hour', x.h4, 'pools', x.n) order by x.n desc), '[]'::jsonb)
                     from (select extract(dow from departs_at at time zone 'Asia/Kolkata')::integer as dow,
                                  (extract(hour from departs_at at time zone 'Asia/Kolkata')::integer / 4) * 4 as h4,
                                  count(*) as n
                           from recent group by 1, 2 order by count(*) desc limit 2) x),
    'health', jsonb_build_object(
      'emailsToday',  (select count(*) from public.notifications where emailed_at >= v_today)
                    + (select count(*) from public.pool_members where reminded_at >= v_today),
      'emailsFailed', (select count(*) from public.notifications where email_failed_at >= v_today)
                    + (select count(*) from public.pool_members where reminder_failed_at >= v_today),
      'pushToday',    (select count(*) from public.notifications where pushed_at >= v_today),
      'pushFailed',   (select count(*) from public.notifications where push_failed_at >= v_today),
      'devices',      (select count(*) from public.push_subscriptions),
      'cleanupAt',    v_cleanup,
      'unfinished',   (select count(*) from auth.users u
                       where u.created_at > now() - interval '7 days'
                         and not exists (select 1 from public.profiles p where p.id = u.id)),
      'version',      (public.db_features() ->> 'version')::integer)
  ) into v_out;
  return v_out;
end;
$$;

-- Reports with one status ('new', 'reviewed' or 'resolved'), newest first.
create or replace function public.admin_reports(p_status text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can see this.';
  end if;
  return coalesce((
    select jsonb_agg(x order by x.created_at desc) from (
      select r.id, r.created_at, r.status, r.reason, r.details, r.admin_note as note, r.reviewed_at,
             r.about_id as about, ap.name as about_name,
             exists (select 1 from private.suspensions s where s.user_id = r.about_id) as about_suspended,
             rp.name as reporter_name, r.pool_id as pool,
             coalesce(p.from_name, h.from_name) as from_name,
             coalesce(p.to_name, h.to_name) as to_name,
             coalesce(p.departs_at, h.departs_at) as departs_at,
             (select count(*) from public.reports r2
              where r.about_id is not null and r2.about_id = r.about_id
                and r2.created_at > r.created_at - interval '30 days' and r2.created_at <= r.created_at) as nth
      from public.reports r
      left join public.profiles ap on ap.id = r.about_id
      left join public.profiles rp on rp.id = r.reporter_id
      left join public.pools p on p.id = r.pool_id
      left join lateral (select rh.from_name, rh.to_name, rh.departs_at from public.ride_history rh
                         where rh.pool_id = r.pool_id limit 1) h on true
      where r.status = coalesce(nullif(p_status, ''), 'new')
      order by r.created_at desc
      limit 100
    ) x), '[]'::jsonb);
end;
$$;

-- Mark a report reviewed or resolved (or new again), and keep a note on it.
create or replace function public.admin_set_report(p_id bigint, p_status text, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can do this.';
  end if;
  if p_status is not null and p_status not in ('new', 'reviewed', 'resolved') then
    raise exception 'Unknown report status.';
  end if;
  update public.reports
     set status     = coalesce(p_status, status),
         admin_note = case when p_note is null then admin_note else nullif(left(trim(p_note), 500), '') end
   where id = p_id;
end;
$$;

-- One student's email, only when the site owner taps Copy email.
create or replace function public.admin_email(p_user uuid)
returns text
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can see this.';
  end if;
  return coalesce((select pp.email from public.profile_private pp where pp.id = p_user),
                  (select u.email from auth.users u where u.id = p_user));
end;
$$;

-- Every pool with its host and riders: 'up' = coming up, anything else = past and cancelled.
-- Pools are deleted 30 days after the trip; older ones come from the ride history (kept 400 days).
create or replace function public.admin_pools(p_tab text, p_search text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  q text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can see this.';
  end if;
  return coalesce((
    select jsonb_agg(x order by case when p_tab = 'up' then x.departs_at end asc,
                                case when p_tab = 'up' then null else x.departs_at end desc)
    from (
      select * from (
        select p.id, p.departs_at, p.created_at, p.from_name, p.to_name, p.seats, p.members_count as riders_count,
               p.women_only, p.cancelled, false as archived, p.host_id as host,
               (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(pr.name, 'Deleted account'),
                                                              'joined', m.joined_at, 'host', m.user_id = p.host_id)
                                          order by (m.user_id <> p.host_id), m.joined_at), '[]'::jsonb)
                from public.pool_members m left join public.profiles pr on pr.id = m.user_id
                where m.pool_id = p.id) as riders,
               (select count(*) from public.reports r where r.pool_id = p.id) as reports
        from public.pools p
        where (case when p_tab = 'up' then not p.cancelled and p.departs_at > now()
                    else p.cancelled or p.departs_at <= now() end)
          and (q is null or p.from_name ilike '%' || q || '%' or p.to_name ilike '%' || q || '%'
               or exists (select 1 from public.pool_members m join public.profiles pr on pr.id = m.user_id
                          where m.pool_id = p.id and pr.name ilike '%' || q || '%'))
        union all
        select h.pool_id, min(h.departs_at), null::timestamptz, min(h.from_name), min(h.to_name), null::integer, max(h.riders),
               bool_or(h.women_only), false, true, (array_agg(h.user_id) filter (where h.was_host))[1],
               jsonb_agg(jsonb_build_object('id', h.user_id, 'name', coalesce(pr.name, 'Deleted account'),
                                            'joined', null, 'host', h.was_host) order by (not h.was_host), pr.name),
               (select count(*) from public.reports r where r.pool_id = h.pool_id)
        from public.ride_history h left join public.profiles pr on pr.id = h.user_id
        where coalesce(p_tab, '') <> 'up'
          and not exists (select 1 from public.pools p where p.id = h.pool_id)
        group by h.pool_id
        having q is null or min(h.from_name) ilike '%' || q || '%' or min(h.to_name) ilike '%' || q || '%'
               or bool_or(pr.name ilike '%' || q || '%')
      ) u
      order by case when p_tab = 'up' then u.departs_at end asc,
               case when p_tab = 'up' then null else u.departs_at end desc
      limit 200
    ) x), '[]'::jsonb);
end;
$$;

-- Remove a pool that breaks the rules. Its riders, the host too, get a notice (on_pool_cancelled).
create or replace function public.admin_remove_pool(p_pool uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can do this.';
  end if;
  perform set_config('travel_saathi.removed_by_admin', 'yes', true);
  perform set_config('travel_saathi.removed_reason', left(trim(coalesce(p_reason, '')), 140), true);
  update public.pools set cancelled = true where id = p_pool and not cancelled;
  if not found then
    raise exception 'That pool is already cancelled or gone.';
  end if;
  perform set_config('travel_saathi.removed_by_admin', '', true);
  perform set_config('travel_saathi.removed_reason', '', true);
end;
$$;

-- Students: suspended ones first, then those with the most reports, then the newest. Search by name or email.
create or replace function public.admin_students(p_search text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  q text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can see this.';
  end if;
  return coalesce((
    select jsonb_agg(x order by (x.suspended_since is null), x.reports desc, x.created_at desc) from (
      select pr.id, pr.name, pr.campus, pr.created_at,
             (select count(*) from (select m.pool_id from public.pool_members m where m.user_id = pr.id
                                    union select h.pool_id from public.ride_history h where h.user_id = pr.id) z) as pools,
             (select count(*) from (select p.id from public.pools p where p.host_id = pr.id
                                    union select h.pool_id from public.ride_history h where h.user_id = pr.id and h.was_host) z) as hosted,
             (select count(*) from public.reports r where r.about_id = pr.id) as reports,
             (select count(*) from public.blocks b where b.blocked_id = pr.id) as blocked_by,
             (select s.since from private.suspensions s where s.user_id = pr.id) as suspended_since
      from public.profiles pr
      left join public.profile_private pp on pp.id = pr.id
      where q is null or pr.name ilike '%' || q || '%' or pp.email ilike '%' || q || '%'
      order by (select s.since from private.suspensions s where s.user_id = pr.id) is null,
               (select count(*) from public.reports r where r.about_id = pr.id) desc, pr.created_at desc
      limit 50
    ) x), '[]'::jsonb);
end;
$$;

-- Suspend a student, or lift it.
create or replace function public.admin_suspend(p_user uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can do this.';
  end if;
  if p_user = auth.uid() then
    raise exception 'You can''t suspend yourself.';
  end if;
  if p_on then
    insert into private.suspensions (user_id) values (p_user) on conflict (user_id) do nothing;
  else
    delete from private.suspensions where user_id = p_user;
  end if;
end;
$$;

revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_reports(text) from public, anon;
revoke execute on function public.admin_set_report(bigint, text, text) from public, anon;
revoke execute on function public.admin_email(uuid) from public, anon;
revoke execute on function public.admin_pools(text, text) from public, anon;
revoke execute on function public.admin_remove_pool(uuid, text) from public, anon;
revoke execute on function public.admin_students(text) from public, anon;
revoke execute on function public.admin_suspend(uuid, boolean) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_reports(text) to authenticated;
grant execute on function public.admin_set_report(bigint, text, text) to authenticated;
grant execute on function public.admin_email(uuid) to authenticated;
grant execute on function public.admin_pools(text, text) to authenticated;
grant execute on function public.admin_remove_pool(uuid, text) to authenticated;
grant execute on function public.admin_students(text) to authenticated;
grant execute on function public.admin_suspend(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 5. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        15,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
