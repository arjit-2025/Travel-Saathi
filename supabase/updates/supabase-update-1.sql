-- =====================================================================
-- Travel Saathi: database update 1
--
-- Run this once, after supabase-setup.sql:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- It either finishes completely or changes nothing.
--
-- What it adds:
--   1. A cancelled pool can no longer be reopened.
--   2. One shared fare plan per pool, which members can propose and agree to.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. A cancelled pool stays cancelled
-- ---------------------------------------------------------------------

create function public.guard_pool_update()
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

create trigger pools_guard_update
before update on public.pools
for each row execute function public.guard_pool_update();

-- ---------------------------------------------------------------------
-- 2. Shared fare plan
-- ---------------------------------------------------------------------

create table public.fare_plans (
  pool_id      uuid primary key references public.pools (id) on delete cascade,
  total        integer not null check (total between 1 and 100000),
  amounts      jsonb not null,                       -- {"<person id>": amount, ...}
  proposed_by  uuid not null references public.profiles (id) on delete cascade,
  accepted     uuid[] not null default '{}',         -- who has agreed so far
  updated_at   timestamptz not null default now()
);

alter table public.fare_plans enable row level security;

create policy "Members see their pool's fare plan"
  on public.fare_plans for select to authenticated
  using (public.is_pool_member(pool_id));

revoke all on public.fare_plans from anon, authenticated;
grant select on public.fare_plans to authenticated;

-- Propose (or replace) the plan. Replacing it clears everyone else's agreement.
create function public.propose_fare_plan(p_pool uuid, p_total integer, p_amounts jsonb)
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

  insert into public.fare_plans (pool_id, total, amounts, proposed_by, accepted, updated_at)
  values (p_pool, p_total, p_amounts, auth.uid(), array[auth.uid()], now())
  on conflict (pool_id) do update
    set total = excluded.total,
        amounts = excluded.amounts,
        proposed_by = excluded.proposed_by,
        accepted = excluded.accepted,
        updated_at = now();
end;
$$;

-- Agree to the current plan.
create function public.accept_fare_plan(p_pool uuid)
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
    and not (auth.uid() = any (accepted));
end;
$$;

revoke execute on function public.propose_fare_plan(uuid, integer, jsonb) from public;
revoke execute on function public.accept_fare_plan(uuid) from public;
grant execute on function public.propose_fare_plan(uuid, integer, jsonb) to authenticated;
grant execute on function public.accept_fare_plan(uuid) to authenticated;

-- Live updates when a plan changes.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.fare_plans;
  end if;
end;
$$;

commit;
