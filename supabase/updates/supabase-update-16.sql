-- =====================================================================
-- Travel Saathi: database update 16
--
-- Run this once, after update 15:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it fixes: since update 15, starting a pool, joining one and writing in
-- a pool chat failed for everyone with
--   record "new" has no field "host_id"   (or "user_id").
-- The check that stops suspended students read a column that only some of
-- those tables have. Now it reads the row without naming a column, so it
-- works on all three. Nothing else changes.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.refuse_suspended()') is null then
    raise exception 'Run supabase-update-15.sql first, then run this file again.';
  end if;
end;
$$;

-- Suspended students can't start or join pools or write in pool chats (same as update 15). The row is read as JSON,
-- because pools has host_id and the other two tables have user_id: naming a missing column fails, even in a branch not taken.
create or replace function public.refuse_suspended()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_row  jsonb := to_jsonb(new);
  v_user uuid  := coalesce(v_row ->> 'host_id', v_row ->> 'user_id')::uuid;
begin
  if v_user is not null and exists (select 1 from private.suspensions s where s.user_id = v_user) then
    raise exception 'Your account is suspended, so you can''t start or join pools or write in pool chats. Email us from the Contact page to talk about it.';
  end if;
  return new;
end;
$$;
revoke execute on function public.refuse_suspended() from public, anon, authenticated;

-- The app's feature check reports this update
create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        16,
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
