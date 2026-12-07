-- =====================================================================
-- Travel Saathi: database setup for Supabase
--
-- How to use: Supabase > SQL Editor > New query > paste this whole file > Run.
-- It either finishes completely or changes nothing (it runs as one transaction).
-- Run it once, on a new project.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- What other signed-in students may see about a person.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 30),
  campus      text not null check (campus in ('bidholi', 'kandholi')),
  created_at  timestamptz not null default now()
);

-- What only the person themself (and you, in the dashboard) may see.
create table public.profile_private (
  id               uuid primary key references public.profiles (id) on delete cascade,
  email            text not null,
  gender           text not null default 'other' check (gender in ('woman', 'man', 'other')),
  phone            text check (phone is null or char_length(phone) <= 20),
  adult_confirmed  boolean not null default false,
  created_at       timestamptz not null default now()
);

create table public.pools (
  id             uuid primary key default gen_random_uuid(),
  host_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  direction      text not null check (direction in ('out', 'in')),          -- out = leaving campus, in = coming back
  campus         text not null check (campus in ('bidholi', 'kandholi')),
  hub            text not null check (hub in ('isbt', 'rail', 'airport')),
  departs_at     timestamptz not null,
  cab            text not null check (cab in ('auto', 'sedan', 'suv')),
  seats          integer not null check (seats between 2 and 6),
  fare           integer check (fare is null or fare between 0 and 100000),
  bags           text not null default 'one' check (bags in ('light', 'one', 'two')),
  note           text not null default '' check (char_length(note) <= 200),
  stops          text[] not null default '{}',
  trip_code      text not null default '' check (char_length(trip_code) <= 20),  -- train or flight number
  women_only     boolean not null default false,
  cancelled      boolean not null default false,
  members_count  integer not null default 0,                                -- kept up to date automatically
  created_at     timestamptz not null default now()
);

create table public.pool_members (
  pool_id      uuid not null references public.pools (id) on delete cascade,
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  share_phone  boolean not null default false,
  joined_at    timestamptz not null default now(),
  primary key (pool_id, user_id)
);

create table public.messages (
  id          bigint generated always as identity primary key,
  pool_id     uuid not null references public.pools (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 300),
  created_at  timestamptz not null default now()
);

create table public.reports (
  id           bigint generated always as identity primary key,
  reporter_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  pool_id      uuid references public.pools (id) on delete set null,
  about_id     uuid references public.profiles (id) on delete set null,
  reason       text not null check (char_length(reason) between 1 and 80),
  details      text not null default '' check (char_length(details) <= 500),
  created_at   timestamptz not null default now()
);

create index pools_departs_at_idx on public.pools (departs_at);
create index pools_host_idx on public.pools (host_id);
create index pool_members_user_idx on public.pool_members (user_id);
create index messages_pool_idx on public.messages (pool_id, created_at);

-- ---------------------------------------------------------------------
-- 2. Helper functions
-- ---------------------------------------------------------------------

create function public.is_pool_member(p_pool uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.pool_members m
    where m.pool_id = p_pool and m.user_id = auth.uid()
  );
$$;

create function public.is_woman()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profile_private pp
    where pp.id = auth.uid() and pp.gender = 'woman'
  );
$$;

-- Creates a person's profile after they sign in. Only UPES student emails are accepted.
create function public.create_profile(p_name text, p_campus text, p_gender text, p_adult boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  if v_email not like '%@stu.upes.ac.in' then
    raise exception 'Use your UPES student email';
  end if;
  if not coalesce(p_adult, false) then
    raise exception 'Travel Saathi is for students aged 18 and over';
  end if;

  insert into public.profiles (id, name, campus)
  values (auth.uid(), btrim(p_name), p_campus);

  insert into public.profile_private (id, email, gender, adult_confirmed)
  values (auth.uid(), v_email, coalesce(p_gender, 'other'), true);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Rules that run automatically when someone joins or leaves a pool
-- ---------------------------------------------------------------------

-- Checks a join: pool exists, not cancelled, not left, not full, women-only respected.
create function public.check_join()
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

  return new;
end;
$$;

create trigger pool_members_check_join
before insert on public.pool_members
for each row execute function public.check_join();

-- Keeps pools.members_count correct.
create function public.refresh_members_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_pool uuid;
begin
  if tg_op = 'DELETE' then
    v_pool := old.pool_id;
  else
    v_pool := new.pool_id;
  end if;

  update public.pools
  set members_count = (select count(*) from public.pool_members where pool_id = v_pool)
  where id = v_pool;

  return null;
end;
$$;

create trigger pool_members_refresh_count
after insert or delete on public.pool_members
for each row execute function public.refresh_members_count();

-- The person who starts a pool is its first member.
create function public.add_host_as_member()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.pool_members (pool_id, user_id) values (new.id, new.host_id);
  return null;
end;
$$;

create trigger pools_add_host
after insert on public.pools
for each row execute function public.add_host_as_member();

-- ---------------------------------------------------------------------
-- 4. Who may read and write what (row level security)
-- ---------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.profile_private enable row level security;
alter table public.pools           enable row level security;
alter table public.pool_members    enable row level security;
alter table public.messages        enable row level security;
alter table public.reports         enable row level security;

-- profiles: signed-in students see names; each person edits only their own.
create policy "Signed-in students can see names"
  on public.profiles for select to authenticated
  using (true);

create policy "Students edit their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- profile_private: only the person themself.
create policy "Students see their own private details"
  on public.profile_private for select to authenticated
  using (id = (select auth.uid()));

create policy "Students edit their own private details"
  on public.profile_private for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- pools: anyone can see the board; only signed-in students can post; hosts edit their own.
create policy "Anyone can see pools"
  on public.pools for select to anon, authenticated
  using (true);

create policy "Students start their own pools"
  on public.pools for insert to authenticated
  with check (
    host_id = (select auth.uid())
    and departs_at > now()
    and (not women_only or public.is_woman())
  );

create policy "Hosts edit their own pools"
  on public.pools for update to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

-- pool_members: you see your own memberships and the members of pools you are in.
create policy "Members see who is in their pools"
  on public.pool_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_pool_member(pool_id));

create policy "Students join as themselves"
  on public.pool_members for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Students change their own sharing"
  on public.pool_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Students leave pools"
  on public.pool_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- messages: only members of the pool read and write its chat.
create policy "Members read their pool chat"
  on public.messages for select to authenticated
  using (public.is_pool_member(pool_id));

create policy "Members write in their pool chat"
  on public.messages for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_pool_member(pool_id));

-- reports: students can send them; only you can read them (in the dashboard).
create policy "Students send reports"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 5. Permissions: start from nothing, then allow exactly what the app needs
-- ---------------------------------------------------------------------

revoke all on public.profiles, public.profile_private, public.pools,
              public.pool_members, public.messages, public.reports
  from anon, authenticated;

grant usage on schema public to anon, authenticated;

grant select on public.pools to anon;

grant select on public.profiles to authenticated;
grant update (name, campus) on public.profiles to authenticated;

grant select on public.profile_private to authenticated;
grant update (gender, phone) on public.profile_private to authenticated;

grant select on public.pools to authenticated;
grant insert (direction, campus, hub, departs_at, cab, seats, fare, bags, note, stops, trip_code, women_only)
  on public.pools to authenticated;
grant update (cancelled, note, fare, departs_at) on public.pools to authenticated;

grant select, delete on public.pool_members to authenticated;
grant insert (pool_id) on public.pool_members to authenticated;
grant update (share_phone) on public.pool_members to authenticated;

grant select on public.messages to authenticated;
grant insert (pool_id, body) on public.messages to authenticated;

grant insert (pool_id, about_id, reason, details) on public.reports to authenticated;

revoke execute on function public.create_profile(text, text, text, boolean) from public;
grant execute on function public.create_profile(text, text, text, boolean) to authenticated;
grant execute on function public.is_pool_member(uuid) to authenticated;
grant execute on function public.is_woman() to authenticated;

-- ---------------------------------------------------------------------
-- 6. Two ready-made lists for you (open them in Table Editor, export as CSV)
-- ---------------------------------------------------------------------

create view public.all_profiles with (security_invoker = true) as
select p.id,
       p.name,
       pp.email,
       p.campus,
       pp.gender,
       pp.phone,
       pp.adult_confirmed,
       p.created_at as signed_up_at
from public.profiles p
join public.profile_private pp on pp.id = p.id;

create view public.all_pools with (security_invoker = true) as
select pl.id,
       pr.name        as host_name,
       pp.email       as host_email,
       pl.direction,
       pl.campus,
       pl.hub,
       pl.departs_at,
       pl.cab,
       pl.seats,
       pl.members_count,
       pl.fare,
       pl.women_only,
       pl.trip_code,
       pl.cancelled,
       pl.created_at
from public.pools pl
join public.profiles pr on pr.id = pl.host_id
left join public.profile_private pp on pp.id = pl.host_id;

revoke all on public.all_profiles, public.all_pools from anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Live updates for the board and the pool chat
-- ---------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.pools, public.pool_members, public.messages;
  end if;
end;
$$;

commit;
