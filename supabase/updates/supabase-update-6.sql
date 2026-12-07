-- =====================================================================
-- Travel Saathi: database update 6
--
-- Run this once, after update 5:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe.
--
-- What it adds: a note on each notification saying when it was emailed,
-- so an alert email is never sent twice.
-- =====================================================================

begin;

alter table public.notifications add column if not exists emailed_at timestamptz;

commit;
