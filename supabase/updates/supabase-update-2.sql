-- =====================================================================
-- Travel Saathi: database update 2
--
-- Run this once, after supabase-setup.sql:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
--
-- It already includes everything from update 1, so it works whether or
-- not you ran update 1. Running it twice is also safe.
-- It either finishes completely or changes nothing.
--
-- What it adds:
--   1. Emergency contact and the two profile settings are saved.
--   2. Blocking is saved, and blocked students can't join pools you're in.
--   3. Agreeing to a fare plan only works on the version you saw.
--   4. A cancelled pool can't be reopened (from update 1).
--   5. Pools, chats and fare plans are deleted 30 days after the trip,
--      and reports after a year, as the Privacy policy promises.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Saved settings
-- ---------------------------------------------------------------------

alter table public.profile_private
  add column if not exists emergency_name  text check (emergency_name is null or char_length(emergency_name) <= 30),
  add column if not exists emergency_phone text check (emergency_phone is null or char_length(emergency_phone) <= 20),
  add column if not exists share_default   boolean not null default false,
  add column if not exists email_alerts    boolean not null default true;

grant update (gender, phone, emergency_name, emergency_phone, share_default, email_alerts)
  on public.profile_private to authenticated;

-- ---------------------------------------------------------------------
-- 2. Blocking
-- ---------------------------------------------------------------------

create table if not exists public.blocks (
  blocker_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocks enable row level security;

drop policy if exists "Students see their own blocks" on public.blocks;
create policy "Students see their own blocks"
  on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

drop policy if exists "Students block as themselves" on public.blocks;
create policy "Students block as themselves"
  on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));

drop policy if exists "Students unblock" on public.blocks;
create policy "Students unblock"
  on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
grant insert (blocked_id) on public.blocks to authenticated;

-- The join check from the setup file, plus: nobody joins a pool where
-- they and a member have blocked each other.
create or replace function public.check_join()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p        public.pools%rowtype;
  v_taken  integer;
  v_woman  boolean;
begin
  select * into p from public.pools where id = new.pool_id for update;
  if not found then
    raise exception 'Pool not found';
  end if;
  if p.cancelled then
    raise exception 'This pool was cancelled';
  end if;
  if p.departs_at <= now() then
    raise exception 'This pool has already left';
  end if;

  select count(*) into v_taken from public.pool_members where pool_id = new.pool_id;
  if v_taken >= p.seats then
    raise exception 'This pool is full';
  end if;

  if p.women_only then
    select (pp.gender = 'woman') into v_woman from public.profile_private pp where pp.id = new.user_id;
    if not coalesce(v_woman, false) then
      raise exception 'This pool is for women students only';
    end if;
  end if;

  if exists (
    select 1
    from public.blocks b
    join public.pool_members m on m.pool_id = new.pool_id
    where (b.blocker_id = m.user_id and b.blocked_id = new.user_id)
       or (b.blocker_id = new.user_id and b.blocked_id = m.user_id)
  ) then
    raise exception 'You can''t join this pool';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Cancelled pools stay cancelled (same as update 1)
-- ---------------------------------------------------------------------

create or replace function public.guard_pool_update()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if old.cancelled and not new.cancelled then
    raise exception 'A cancelled pool cannot be reopened';
  end if;
  return new;
end;
$$;

drop trigger if exists pools_guard_update on public.pools;
create trigger pools_guard_update
before update on public.pools
for each row execute function public.guard_pool_update();

-- ---------------------------------------------------------------------
-- 4. Shared fare plan, now with a version number
-- ---------------------------------------------------------------------

create table if not exists public.fare_plans (
  pool_id      uuid primary key references public.pools (id) on delete cascade,
  total        integer not null check (total between 1 and 100000),
  amounts      jsonb not null,
  proposed_by  uuid not null references public.profiles (id) on delete cascade,
  accepted     uuid[] not null default '{}',
  updated_at   timestamptz not null default now()
);

alter table public.fare_plans add column if not exists version integer not null default 1;
alter table public.fare_plans enable row level security;

drop policy if exists "Members see their pool's fare plan" on public.fare_plans;
create policy "Members see their pool's fare plan"
  on public.fare_plans for select to authenticated
  using (public.is_pool_member(pool_id));

revoke all on public.fare_plans from anon, authenticated;
grant select on public.fare_plans to authenticated;

create or replace function public.propose_fare_plan(p_pool uuid, p_total integer, p_amounts jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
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

-- The old version of "agree" did not check which plan you saw.
drop function if exists public.accept_fare_plan(uuid);

create or replace function public.accept_fare_plan(p_pool uuid, p_version integer)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = auth.uid()) then
    raise exception 'Only members of this pool can agree to its fare plan';
  end if;

  update public.fare_plans
  set accepted = array_append(accepted, auth.uid()),
      updated_at = now()
  where pool_id = p_pool
    and version = p_version
    and not (auth.uid() = any (accepted));

  if not found then
    if exists (select 1 from public.fare_plans
               where pool_id = p_pool and version = p_version and auth.uid() = any (accepted)) then
      return;  -- already agreed to this version
    end if;
    raise exception 'The fare plan just changed. Check the new one before agreeing.';
  end if;
end;
$$;

revoke execute on function public.propose_fare_plan(uuid, integer, jsonb) from public, anon;
revoke execute on function public.accept_fare_plan(uuid, integer) from public, anon;
grant execute on function public.propose_fare_plan(uuid, integer, jsonb) to authenticated;
grant execute on function public.accept_fare_plan(uuid, integer) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'fare_plans') then
    alter publication supabase_realtime add table public.fare_plans;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Automatic clean-up (what the Privacy policy promises)
-- ---------------------------------------------------------------------

create or replace function public.cleanup_old_data()
returns void
language sql security definer set search_path = public
as $$
  -- Deleting a pool also deletes its members, chat messages and fare plan.
  delete from public.pools   where departs_at < now() - interval '30 days';
  delete from public.reports where created_at < now() - interval '1 year';
$$;

revoke execute on function public.cleanup_old_data() from public, anon, authenticated;

-- Run it every night at about 3 am India time (21:30 UTC).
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

commit;
