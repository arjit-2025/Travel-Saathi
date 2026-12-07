-- =====================================================================
-- Travel Saathi: database update 3
--
-- Run this once, after supabase-setup.sql (and preferably after update 2):
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds:
--   1. A host can't leave their own pool; they cancel it instead.
--   2. The departure time can't be changed after a pool is posted.
--   3. Pool chat closes 6 hours after departure, and straight away for a
--      cancelled pool.
--   4. Reports get a status (new / reviewed / resolved) and a list for you.
--   5. Phone numbers are shared between co-riders when both opt in.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Hosts cancel instead of leaving
-- ---------------------------------------------------------------------

create or replace function public.guard_member_delete()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- Only blocks a host removing themselves through the app. Automatic
  -- deletions (clean-up, deleting an account) run without a signed-in user.
  if auth.uid() is not null and auth.uid() = old.user_id
     and exists (select 1 from public.pools p
                 where p.id = old.pool_id and p.host_id = old.user_id and not p.cancelled) then
    raise exception 'Hosts cancel their pool instead of leaving it';
  end if;
  return old;
end;
$$;

drop trigger if exists pool_members_guard_delete on public.pool_members;
create trigger pool_members_guard_delete
before delete on public.pool_members
for each row execute function public.guard_member_delete();

-- ---------------------------------------------------------------------
-- 2. The departure time is fixed once posted
-- ---------------------------------------------------------------------

revoke update (departs_at) on public.pools from authenticated;

-- ---------------------------------------------------------------------
-- 3. When pool chat is open
-- ---------------------------------------------------------------------

create or replace function public.pool_chat_open(p_pool uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.pools p
    where p.id = p_pool and not p.cancelled and p.departs_at > now() - interval '6 hours'
  );
$$;

revoke execute on function public.pool_chat_open(uuid) from public, anon;
grant execute on function public.pool_chat_open(uuid) to authenticated;

drop policy if exists "Members write in their pool chat" on public.messages;
create policy "Members write in their pool chat"
  on public.messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_pool_member(pool_id)
    and public.pool_chat_open(pool_id)
  );

-- ---------------------------------------------------------------------
-- 4. Report status, and a list for you
-- ---------------------------------------------------------------------

alter table public.reports
  add column if not exists status      text not null default 'new' check (status in ('new', 'reviewed', 'resolved')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists admin_note  text not null default '';

create or replace function public.stamp_report_review()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.status <> old.status and new.status <> 'new' and new.reviewed_at is null then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists reports_stamp_review on public.reports;
create trigger reports_stamp_review
before update on public.reports
for each row execute function public.stamp_report_review();

create or replace view public.all_reports with (security_invoker = true) as
select r.id,
       r.created_at,
       r.status,
       r.reason,
       r.details,
       rp.name   as reporter_name,
       rpp.email as reporter_email,
       ap.name   as about_name,
       app.email as about_email,
       r.pool_id,
       r.reviewed_at,
       r.admin_note
from public.reports r
left join public.profiles        rp  on rp.id  = r.reporter_id
left join public.profile_private rpp on rpp.id = r.reporter_id
left join public.profiles        ap  on ap.id  = r.about_id
left join public.profile_private app on app.id = r.about_id
order by (r.status = 'new') desc, r.created_at desc;

revoke all on public.all_reports from anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Phone numbers between co-riders, only when both opt in
-- ---------------------------------------------------------------------

create or replace function public.pool_contacts(p_pool uuid)
returns table (user_id uuid, name text, phone text, shares boolean)
language sql stable security definer set search_path = public
as $$
  with mine as (
    select m.share_phone
    from public.pool_members m
    where m.pool_id = p_pool and m.user_id = auth.uid()
  )
  select m.user_id,
         pr.name,
         case when (select share_phone from mine) and m.share_phone then pp.phone else null end,
         m.share_phone
  from public.pool_members m
  join public.profiles pr on pr.id = m.user_id
  left join public.profile_private pp on pp.id = m.user_id
  where m.pool_id = p_pool
    and m.user_id <> auth.uid()
    and exists (select 1 from mine);
$$;

revoke execute on function public.pool_contacts(uuid) from public, anon;
grant execute on function public.pool_contacts(uuid) to authenticated;

commit;
