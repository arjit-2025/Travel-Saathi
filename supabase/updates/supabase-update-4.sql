-- =====================================================================
-- Travel Saathi: database update 4
--
-- Run this once, after the setup file and updates 2 and 3:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds:
--   1. db_features(): the database tells the app which features are
--      installed, so the app never has to guess from error messages.
--   2. One place for the chat window after departure (6 hours), used by
--      both the database and the app.
-- =====================================================================

begin;

-- How long pool chat stays open after departure. Change it here only.
create or replace function public.chat_grace()
returns interval
language sql immutable
as $$ select interval '6 hours' $$;

-- Same rule as update 3, now reading the window from chat_grace().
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

-- What is installed, checked live from the database itself.
create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        4,
    'plans',          to_regclass('public.fare_plans') is not null,
    'planVersion',    exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'fare_plans' and column_name = 'version'),
    'prefs',          exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'profile_private' and column_name = 'emergency_name'),
    'blocks',         to_regclass('public.blocks') is not null,
    'contacts',       to_regprocedure('public.pool_contacts(uuid)') is not null,
    'reports',        exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'reports' and column_name = 'status'),
    'chatGraceHours', extract(epoch from public.chat_grace()) / 3600
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
