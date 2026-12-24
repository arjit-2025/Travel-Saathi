-- =====================================================================
-- Travel Saathi: database update 22
--
-- Run this once, after update 21. It works with the website as it is now
-- (app v61) and with the next one (app v62), so run it first:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it does:
--   "Your data" in Profile: students can download what Travel Saathi keeps
--   about them, and delete their own account.
--   This is what happens when an account is deleted, in the app or by you
--   (Authentication > Users > Delete user):
--   * The profile, number, emergency contact, messages, ride history, thanks
--     and the sign-in are gone at once.
--   * Their pools still to come are cancelled and the riders are told. In
--     other pools their seat opens up, and the host is told.
--   * Rides they shared stay with the others who were on them, without a
--     name, note, train number or exact address. Until now a host's account
--     took the whole pool along, chat and fare plan included.
--   * Reports stay. Until now a student's reports went with their account.
--   * For safety a little is kept that only you can reach: the name and email
--     for 30 days, or as long as a report about them; and for a year a
--     scrambled note, so that blocks, a suspension and the rule for
--     women-only pools still count when they sign up again.
-- Running it deletes no accounts, pools, messages or reports, and changes none.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null
     or coalesce((public.db_features() ->> 'version')::integer, 0) < 21 then
    raise exception 'Run supabase-update-21.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. What a deleted account leaves to others
-- ---------------------------------------------------------------------

-- A pool, a report and a fare plan outlive the account they came from; its name is simply gone from them.
alter table public.pools alter column host_id drop not null;
alter table public.pools drop constraint if exists pools_host_id_fkey;
alter table public.pools add constraint pools_host_id_fkey
  foreign key (host_id) references public.profiles (id) on delete set null;

alter table public.reports alter column reporter_id drop not null;
alter table public.reports drop constraint if exists reports_reporter_id_fkey;
alter table public.reports add constraint reports_reporter_id_fkey
  foreign key (reporter_id) references public.profiles (id) on delete set null;

alter table public.fare_plans alter column proposed_by drop not null;
alter table public.fare_plans drop constraint if exists fare_plans_proposed_by_fkey;
alter table public.fare_plans add constraint fare_plans_proposed_by_fkey
  foreign key (proposed_by) references public.profiles (id) on delete set null;

-- A suspension hangs on the profile from now on, so that it's still there when section 2 looks. (Accounts without a profile can't do
-- anything, and are deleted after a week.)
delete from private.suspensions s where not exists (select 1 from public.profiles p where p.id = s.user_id);
alter table private.suspensions drop constraint if exists suspensions_user_id_fkey;
alter table private.suspensions add constraint suspensions_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;

-- ---------------------------------------------------------------------
-- 2. Deleting an account
-- ---------------------------------------------------------------------

-- What's kept for a while after an account was deleted. Only the functions below reach it.
create table if not exists private.deleted_accounts (
  id              bigint generated always as identity primary key,
  user_id         uuid          not null,               -- the number it had; nobody has it any more
  at              timestamptz   not null default now(),
  -- for cleanupDays, or as long as a report about them is kept; empty when they never shared a pool with anybody
  name            text,
  email           text,
  pools           jsonb         not null default '{}',  -- {"<pool>": "host" | "rider" | "left"}: the pools they shared
  reports         bigint[]      not null default '{}',  -- reports about them
  -- for reportKeepDays, a suspension as long as it lasts. All of it counts again when they sign up with the same email
  salt            text          not null,
  email_mark      text,                                 -- scrambled (see below): it can't be read, only compared
  gender_mark     text,
  blocked         uuid[]        not null default '{}',  -- whom they had blocked
  blocked_by      uuid[]        not null default '{}',  -- who had blocked them
  gender_changes  timestamptz[] not null default '{}',
  suspended_since timestamptz
);
create index if not exists deleted_accounts_user_idx on private.deleted_accounts (user_id);
alter table private.deleted_accounts enable row level security;   -- no rules on purpose: only the functions below reach it
revoke all on private.deleted_accounts from public, anon, authenticated;

-- Words that can't be read any more, only compared with the same words. Every account has a salt of its own.
create or replace function public.scrambled(p_salt text, p_words text)
returns text
language sql immutable
as $$ select encode(sha256(convert_to(p_salt || ':' || p_words, 'UTF8')), 'hex') $$;
revoke execute on function public.scrambled(text, text) from public, anon, authenticated;

-- "12/3 Rajpur Road" becomes "Rajpur Road".
create or replace function public.without_house_number(p_name text)
returns text
language sql immutable
as $$ select regexp_replace(p_name, '^\s*\d[^\s,]*[\s,]+(?=\S)', '') $$;
revoke execute on function public.without_house_number(text) from public, anon, authenticated;

-- Runs just before a profile is deleted, whoever deletes the account: the student in the app, or you in Supabase.
create or replace function public.before_account_deleted()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_by      text := coalesce(current_setting('travel_saathi.removed_by_admin', true), '');
  v_salt    text := replace(gen_random_uuid()::text, '-', '');
  v_email   text;
  v_gender  text;
  v_name    text;
  v_pools   jsonb;
  v_reports bigint[];
begin
  select lower(pp.email), pp.gender into v_email, v_gender from public.profile_private pp where pp.id = old.id;

  -- pools with nobody else in them go completely (host_id is empty when the host's account was deleted before)
  delete from public.pools p
  using public.pool_members me
  where me.pool_id = p.id and me.user_id = old.id and (p.host_id = old.id or p.host_id is null)
    and not exists (select 1 from public.pool_members m where m.pool_id = p.id and m.user_id <> old.id)
    and not exists (select 1 from private.left_riders l where l.pool_id = p.id and l.user_id <> old.id)
    and not exists (select 1 from public.reports r where r.pool_id = p.id);

  -- pools still to come: their own are cancelled, in the others the seat opens up. Riders and hosts are told
  perform set_config('travel_saathi.removed_by_admin', '', true);
  update public.pools set cancelled = true where host_id = old.id and not cancelled and departs_at > now();
  perform set_config('travel_saathi.removed_by_admin', 'suspended', true);   -- "A rider left your pool", without a name
  delete from public.pool_members m using public.pools p
  where p.id = m.pool_id and m.user_id = old.id and p.host_id is distinct from old.id and not p.cancelled and p.departs_at > now();
  perform set_config('travel_saathi.removed_by_admin', v_by, true);

  -- what stays for a while
  select coalesce(jsonb_object_agg(x.pool_id, x.part), '{}') into v_pools
  from (
    select m.pool_id, case when p.host_id = old.id then 'host' else 'rider' end as part
    from public.pool_members m join public.pools p on p.id = m.pool_id where m.user_id = old.id
    union
    select l.pool_id, 'left' from private.left_riders l
    where l.user_id = old.id and not exists (select 1 from public.pool_members m where m.pool_id = l.pool_id and m.user_id = old.id)
  ) x;
  v_reports := array(select r.id from public.reports r where r.about_id = old.id);
  insert into private.deleted_accounts (user_id, name, email, pools, reports, salt, email_mark, gender_mark, blocked, blocked_by, gender_changes, suspended_since)
  select old.id, case when k.needed then old.name end, case when k.needed then v_email end, v_pools, v_reports,
         v_salt, public.scrambled(v_salt, v_email), public.scrambled(v_salt, v_email || ' ' || v_gender),
         array(select b.blocked_id from public.blocks b where b.blocker_id = old.id),
         array(select b.blocker_id from public.blocks b where b.blocked_id = old.id),
         array(select g.at from private.gender_changes g where g.user_id = old.id order by g.at),
         (select s.since from private.suspensions s where s.user_id = old.id)
  from (select v_pools <> '{}' or cardinality(v_reports) > 0 as needed) k;

  -- others keep their notices, without the name of somebody who isn't here any more
  foreach v_name in array array[old.name, coalesce(public.plain_words(old.name), old.name)] loop
    update public.notifications n
    set body = 'A student' || substr(n.body, char_length(v_name) + 1)
    where n.user_id <> old.id and n.kind in ('joined', 'left', 'plan', 'moved', 'agreed', 'thanks')
      and exists (select 1 from unnest(array['joined your pool', 'left your pool', 'proposed a fare plan', 'moved the pool', 'in your pool', 'thanked you for']) w
                  where starts_with(n.body, v_name || ' ' || w));
  end loop;
  update public.notifications n set body = regexp_replace(n.body, ', with .*$', '.')   -- "Your pool to ... leaves at ..., with Aman and Riya."
  where n.kind = 'reminder' and n.user_id <> old.id
    and n.pool_id in (select m.pool_id from public.pool_members m where m.user_id = old.id union select l.pool_id from private.left_riders l where l.user_id = old.id);
  -- nor do they keep the number of a house where one of their pools began or ended
  update public.notifications n set body = replace(replace(n.body, x.a, x.a_now), x.b, x.b_now)
  from (select p.id, public.pool_end(p, 'from') as a, public.short_place(public.plain_words(public.without_house_number(p.from_name))) as a_now,
               public.pool_end(p, 'to') as b, public.short_place(public.plain_words(public.without_house_number(p.to_name))) as b_now
        from public.pools p where p.host_id = old.id) x
  where n.user_id <> old.id and (x.a <> x.a_now or x.b <> x.b_now)
    and (n.pool_id = x.id or position(x.a || ' → ' || x.b in n.body) > 0);

  -- the rides they hosted stay with the others who were on them, without what only the host wrote there. Where such a ride began or ended
  -- may be their home, unless it's one of our common places: the house number goes, and the point on the map is rounded to about a
  -- kilometre, as visitors see it. The others' ride history has a copy of both
  update public.pools set from_name = public.without_house_number(from_name), from_lat = round(from_lat::numeric, 2), from_lng = round(from_lng::numeric, 2)
  where host_id = old.id and not public.common_place(from_lat, from_lng);
  update public.pools set to_name = public.without_house_number(to_name), to_lat = round(to_lat::numeric, 2), to_lng = round(to_lng::numeric, 2)
  where host_id = old.id and not public.common_place(to_lat, to_lng);
  update public.ride_history set from_name = public.without_house_number(from_name), from_lat = round(from_lat::numeric, 2), from_lng = round(from_lng::numeric, 2)
  where pool_id in (select h.pool_id from public.ride_history h where h.user_id = old.id and h.was_host) and not public.common_place(from_lat, from_lng);
  update public.ride_history set to_name = public.without_house_number(to_name), to_lat = round(to_lat::numeric, 2), to_lng = round(to_lng::numeric, 2)
  where pool_id in (select h.pool_id from public.ride_history h where h.user_id = old.id and h.was_host) and not public.common_place(to_lat, to_lng);
  update public.pools set host_id = null, note = '', stops = '{}', trip_code = '', from_address = null, to_address = null where host_id = old.id;
  return old;
end;
$$;
revoke execute on function public.before_account_deleted() from public, anon, authenticated;

drop trigger if exists profiles_before_delete on public.profiles;
create trigger profiles_before_delete before delete on public.profiles
  for each row execute function public.before_account_deleted();

-- "Delete my account" in Profile. Asked a second time, when the first answer got lost, it's simply done.
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_left timestamptz;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;
  if public.is_suspended(v_uid) then
    raise exception 'Your account is suspended, so it can only be deleted by email. Write to us from the Contact page.';
  end if;
  if public.is_admin() then
    raise exception 'Travel Saathi is run from this account, so it can’t be deleted here.';
  end if;
  -- nobody disappears in the middle of a ride: the others still need their number and the chat
  select max(p.departs_at) into v_left
  from public.pools p
  join public.pool_members m on m.pool_id = p.id and m.user_id = v_uid
  where not p.cancelled and p.departs_at <= now() and p.departs_at > now() - interval '2 hours'
    and exists (select 1 from public.pool_members o where o.pool_id = p.id and o.user_id <> v_uid);
  if v_left is not null then
    raise exception 'You’re on a ride with others right now. You can delete your account from %.', public.clock_words(v_left + interval '2 hours');
  end if;
  delete from auth.users where id = v_uid;   -- everything else hangs on this one
  if exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Your account couldn’t be deleted here. Email us from the Contact page, and we do it by hand.';
  end if;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------
-- 3. Rides somebody on them has deleted their account since
-- ---------------------------------------------------------------------

-- Someone left a pool (same as update 18). New: nothing is told about a ride that has left already; no seat opens up there.
create or replace function public.on_member_removed()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p       public.pools%rowtype;
  v_name  text;
begin
  select * into p from public.pools where id = old.pool_id;
  if not found or p.cancelled or p.departs_at <= now() then
    return null;
  end if;
  if coalesce(current_setting('travel_saathi.removed_by_admin', true), '') = 'suspended' then
    insert into public.notifications (user_id, kind, body, pool_id)
    values (p.host_id, 'left', 'A rider left your pool ' || public.pool_route(p) || '. A seat is open again.', p.id);
  elsif auth.uid() is not null and auth.uid() <> old.user_id then
    insert into public.notifications (user_id, kind, body, pool_id)
    values (old.user_id, 'removed', 'You were removed from the pool ' || public.pool_route(p) || '.', null);
  elsif auth.uid() = old.user_id and old.user_id <> p.host_id and not public.rejoined_recently(old.user_id, old.pool_id) then
    select name into v_name from public.profiles where id = old.user_id;
    insert into public.notifications (user_id, kind, body, pool_id)
    values (p.host_id, 'left', coalesce(v_name, 'A student') || ' left your pool ' || public.pool_route(p) || '. A seat is open again.', p.id);
  end if;
  return null;
end;
$$;

-- The number of riders (same as setup). New: a ride that has left keeps its number when an account is deleted, so the history and the
-- CO2 of the others stay right. (Pools still to come were left before that, in before_account_deleted.)
create or replace function public.refresh_members_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_pool uuid;
begin
  if tg_op = 'DELETE' then
    v_pool := old.pool_id;
    if not exists (select 1 from public.profiles where id = old.user_id) then
      return null;
    end if;
  else
    v_pool := new.pool_id;
  end if;

  update public.pools
  set members_count = (select count(*) from public.pool_members where pool_id = v_pool)
  where id = v_pool;

  return null;
end;
$$;

-- Every trip that has left goes into the history (same as update 13). New: a pool may have no host any more.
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
         p.cab, p.members_count, p.fare, coalesce(p.host_id = m.user_id, false), p.women_only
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

-- A student's own rides (same as update 12). New: a pool may have no host any more.
create or replace function public.my_rides()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with mine as (
    select p.id as pool_id, p.departs_at,
           coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end)) as from_name,
           coalesce(p.to_name,   public.place_name(case when p.direction = 'out' then p.hub else p.campus end)) as to_name,
           p.from_lat, p.from_lng, p.to_lat, p.to_lng, p.cab, p.members_count as riders, p.fare,
           coalesce(p.host_id = auth.uid(), false) as was_host, p.women_only
    from public.pools p
    join public.pool_members m on m.pool_id = p.id and m.user_id = auth.uid()
    where not p.cancelled and p.departs_at < now()
    union all
    select h.pool_id, h.departs_at, h.from_name, h.to_name, h.from_lat, h.from_lng, h.to_lat, h.to_lng,
           h.cab, h.riders, h.fare, h.was_host, h.women_only
    from public.ride_history h
    where h.user_id = auth.uid()
      and not exists (select 1 from public.pools p2 where p2.id = h.pool_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'pool', pool_id, 'departs', departs_at, 'from_name', from_name, 'to_name', to_name,
           'from_lat', from_lat, 'from_lng', from_lng, 'to_lat', to_lat, 'to_lng', to_lng,
           'cab', cab, 'riders', riders, 'fare', fare, 'host', was_host, 'women', women_only)
           order by departs_at desc), '[]'::jsonb)
  from mine
  where auth.uid() is not null;
$$;

-- Set or change the fare plan (same as update 18). New: whoever has deleted their account since still has a share of that ride.
create or replace function public.propose_fare_plan(p_pool uuid, p_total integer, p_amounts jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  k text;
  v jsonb;
  v_gone integer;
begin
  if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = auth.uid()) then
    raise exception 'Only members of this pool can set its fare plan';
  end if;
  if public.is_suspended(auth.uid()) then
    raise exception 'Your account is suspended, so you can''t change fare plans. Email us from the Contact page to talk about it.';
  end if;
  if not exists (select 1 from public.pools p where p.id = p_pool and not p.cancelled
                   and p.departs_at > now() - make_interval(days => public.setting_int('boardDays'))) then
    raise exception 'A fare plan can be changed until % days after the ride.', public.setting_int('boardDays');
  end if;
  if p_total is null or p_total < 1 or p_total > 100000 then
    raise exception 'Enter the total fare';
  end if;
  if p_amounts is null or jsonb_typeof(p_amounts) <> 'object' then
    raise exception 'The fare plan is not valid';
  end if;
  select p.members_count - (select count(*) from public.pool_members m where m.pool_id = p.id) into v_gone from public.pools p where p.id = p_pool;
  for k, v in select * from jsonb_each(p_amounts) loop
    if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id::text = k) then
      v_gone := v_gone - 1;
      if v_gone < 0 or char_length(k) > 60 then
        raise exception 'The fare plan includes someone who isn’t in this pool';
      end if;
    end if;
    if jsonb_typeof(v) <> 'number' then
      raise exception 'Each amount must be a number';
    end if;
    if (v #>> '{}')::numeric < 0 or (v #>> '{}')::numeric > 100000 then
      raise exception 'Each amount must be between ₹0 and ₹100000';
    end if;
  end loop;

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

-- ---------------------------------------------------------------------
-- 4. Signing up again after deleting an account
-- ---------------------------------------------------------------------

-- Blocking (same as update 18). New: the blocks of an account that comes back are put back without asking.
create or replace function public.limit_blocks()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(current_setting('travel_saathi.coming_back', true), '') = 'yes' then
    return new;   -- create_profile, below
  end if;
  if exists (select 1 from public.blocks b where b.blocker_id = new.blocker_id and b.blocked_id = new.blocked_id) then
    return new;   -- blocked already: the table itself answers that
  end if;
  if not public.rode_together(new.blocker_id, new.blocked_id) then
    raise exception 'You can block people you’ve shared a pool with.';
  end if;
  if (select count(*) from public.blocks b
      where b.blocker_id = new.blocker_id and b.created_at > now() - interval '1 day') >= public.setting_int('maxBlocksPerDay') then
    raise exception 'You’ve blocked a lot of people today. If something is wrong, email us from the Contact page.';
  end if;
  return new;
end;
$$;

-- Signing up (same as update 18). New: whoever deleted an account and comes back with the same email starts with an empty profile, but
-- blocks, reports, the dates of gender changes and a suspension count again. And a page that is still open on another device, after the
-- account was deleted, says so.
create or replace function public.create_profile(p_name text, p_campus text, p_gender text, p_adult boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_gender text := coalesce(p_gender, 'other');
  d        private.deleted_accounts%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_uid) then
    raise exception 'This account was deleted, so this sign-in is over. To start again, sign out and sign in once more.';
  end if;
  if v_email not like '%@stu.upes.ac.in' then
    raise exception 'Use your UPES student email';
  end if;
  if v_email !~ '^[^+\s@"]+@stu\.upes\.ac\.in$' then
    raise exception 'Use your UPES email exactly as the university gave it, without a “+” part.';
  end if;
  if not coalesce(p_adult, false) then
    raise exception 'Travel Saathi is for students aged 18 and over';
  end if;

  insert into public.profiles (id, name, campus)
  values (v_uid, btrim(p_name), p_campus);

  insert into public.profile_private (id, email, gender, adult_confirmed)
  values (v_uid, v_email, v_gender, true);

  for d in select * from private.deleted_accounts x where x.email_mark = public.scrambled(x.salt, v_email) order by x.at for update loop
    perform set_config('travel_saathi.coming_back', 'yes', true);
    insert into public.blocks (blocker_id, blocked_id, created_at)   -- dated back, so that they don't count for today's limit
    select b.one, b.other, now() - interval '2 days'
    from (select x as one, v_uid as other from unnest(d.blocked_by) x union select v_uid, x from unnest(d.blocked) x) b
    where exists (select 1 from public.profiles where id = b.one) and exists (select 1 from public.profiles where id = b.other)
    on conflict do nothing;
    perform set_config('travel_saathi.coming_back', '', true);
    insert into private.gender_changes (user_id, at) select v_uid, x from unnest(d.gender_changes) x;
    if d.gender_mark is distinct from public.scrambled(d.salt, v_email || ' ' || v_gender) then
      insert into private.gender_changes (user_id) values (v_uid);
    end if;
    update public.reports set about_id = v_uid where id = any (d.reports) and about_id is null;
    if d.suspended_since is not null then
      insert into private.suspensions (user_id, since) values (v_uid, d.suspended_since) on conflict (user_id) do nothing;
      insert into public.notifications (user_id, kind, body)
      values (v_uid, 'account', 'Your account is suspended, because the one you had before was. Email us from the Contact page to talk about it.');
    end if;
    update private.deleted_accounts   -- all of that is with the new account now
    set email_mark = null, gender_mark = null, blocked = '{}', blocked_by = '{}', gender_changes = '{}', reports = '{}', suspended_since = null
    where id = d.id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. "Download my data"
-- ---------------------------------------------------------------------

-- Everything about the student who asks; the app makes a page of it that anybody can read. Not in it: what others wrote or sent about
-- them (reports, who blocked them, others' messages), because that would put those people at risk. Co-riders' names stand only in the
-- notices the student got.
create or replace function public.my_data()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_signs jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'There’s no profile for this sign-in any more.';
  end if;
  begin   -- the sign-in service's own list of the devices you're signed in on
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''since'', s.created_at, ''used'', s.updated_at, ''browser'', s.user_agent, ''address'', host(s.ip)) order by s.created_at desc), ''[]'')
             from auth.sessions s where s.user_id = $1' into v_signs using v_uid;
  exception when others then
    v_signs := null;
  end;
  return jsonb_build_object(
    'at', now(),
    'signs', v_signs,
    'profile', (select jsonb_build_object('name', pr.name, 'campus', pr.campus, 'since', pr.created_at, 'email', pp.email, 'gender', pp.gender,
                  'phone', pp.phone, 'adult', pp.adult_confirmed, 'emergencyName', pp.emergency_name, 'emergencyPhone', pp.emergency_phone,
                  'share', pp.share_default, 'joins', pp.email_joins, 'alerts', pp.email_alerts, 'reminders', pp.email_reminders, 'chats', pp.push_messages)
                from public.profiles pr left join public.profile_private pp on pp.id = pr.id where pr.id = v_uid),
    'genders', (select coalesce(jsonb_agg(g.at order by g.at), '[]') from private.gender_changes g where g.user_id = v_uid),
    'suspended', (select s.since from private.suspensions s where s.user_id = v_uid),
    'phones', (select coalesce(jsonb_agg(jsonb_build_object('since', s.created_at, 'through', split_part(s.endpoint, '/', 3)) order by s.created_at), '[]')
               from public.push_subscriptions s where s.user_id = v_uid),
    -- of pools somebody else started only the way and the time: the rest is what the host wrote
    'pools', (select coalesce(jsonb_agg(jsonb_build_object('at', p.departs_at, 'from', public.pool_end(p, 'from'), 'to', public.pool_end(p, 'to'),
                  'host', coalesce(p.host_id = v_uid, false), 'cancelled', p.cancelled, 'joined', x.joined_at, 'left', x.left_at, 'share', x.share_phone)
                || case when p.host_id = v_uid then jsonb_build_object('posted', p.created_at, 'fromAddress', p.from_address, 'toAddress', p.to_address,
                  'cab', p.cab, 'seats', p.seats, 'fare', p.fare, 'bags', p.bags, 'note', p.note, 'stops', p.stops, 'trip', p.trip_code, 'women', p.women_only) else '{}' end
                order by p.departs_at desc, x.joined_at desc), '[]')
              from (select m.pool_id, m.joined_at, null::timestamptz as left_at, m.share_phone from public.pool_members m where m.user_id = v_uid
                    union all
                    select l.pool_id, l.joined_at, l.left_at, null from private.left_riders l where l.user_id = v_uid) x
              join public.pools p on p.id = x.pool_id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('at', g.created_at, 'to', public.pool_end(p, 'to'), 'ride', p.departs_at, 'text', g.body) order by g.created_at desc), '[]')
                 from public.messages g join public.pools p on p.id = g.pool_id where g.user_id = v_uid),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('ride', p.departs_at, 'to', public.pool_end(p, 'to'), 'total', f.total, 'share', f.amounts -> v_uid::text,
                  'mine', coalesce(f.proposed_by = v_uid, false), 'agreed', v_uid = any (f.accepted)) order by p.departs_at desc), '[]')
              from public.fare_plans f join public.pools p on p.id = f.pool_id where f.amounts ? v_uid::text or f.proposed_by = v_uid),
    'rides', (select coalesce(jsonb_agg(jsonb_build_object('at', h.departs_at, 'from', h.from_name, 'to', h.to_name, 'cab', h.cab, 'riders', h.riders,
                  'fare', h.fare, 'host', h.was_host, 'women', h.women_only) order by h.departs_at desc), '[]')
              from public.ride_history h where h.user_id = v_uid),
    'thanked', (select coalesce(jsonb_agg(jsonb_build_object('ride', t.departs_at, 'kinds', t.kinds) order by t.departs_at desc), '[]') from public.thanks t where t.to_id = v_uid),
    'thanks', (select coalesce(jsonb_agg(jsonb_build_object('ride', t.departs_at, 'kinds', t.kinds) order by t.departs_at desc), '[]') from public.thanks t where t.from_id = v_uid),
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('set', a.created_at,
                  'from', coalesce(a.from_name, public.place_name(case when a.direction = 'out' then a.campus else a.hub end)),
                  'to', coalesce(a.to_name, public.place_name(case when a.direction = 'out' then a.hub else a.campus end)),
                  'day', a.on_date, 'slot', a.slot, 'until', a.expires_at) order by a.created_at desc), '[]')
               from public.pool_alerts a where a.user_id = v_uid),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('at', n.created_at, 'text', n.body) order by n.created_at desc), '[]') from public.notifications n where n.user_id = v_uid),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('name', pr.name, 'since', b.created_at) order by b.created_at desc), '[]')
               from public.blocks b join public.profiles pr on pr.id = b.blocked_id where b.blocker_id = v_uid),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('at', r.created_at, 'reason', r.reason, 'details', r.details) order by r.created_at desc), '[]')
                from public.reports r where r.reporter_id = v_uid));
end;
$$;
revoke execute on function public.my_data() from public, anon;
grant execute on function public.my_data() to authenticated;

-- ---------------------------------------------------------------------
-- 6. The nightly clean-up
-- ---------------------------------------------------------------------

-- Same as update 18. New: deleted accounts. The name goes first; the scrambled note later, unless they were suspended.
create or replace function public.cleanup_old_data()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.archive_departed_rides();
  delete from public.pools         where departs_at < now() - make_interval(days => public.setting_int('cleanupDays'));
  delete from public.reports       where created_at < now() - make_interval(days => public.setting_int('reportKeepDays'));
  delete from private.gender_changes where at < now() - make_interval(days => public.setting_int('reportKeepDays'));
  update private.deleted_accounts d set name = null, email = null, pools = '{}'
  where d.at < now() - make_interval(days => public.setting_int('cleanupDays'))
    and not exists (select 1 from public.reports r where r.id = any (d.reports));
  delete from private.deleted_accounts d
  where d.name is null and d.suspended_since is null
    and (d.email_mark is null or d.at < now() - make_interval(days => public.setting_int('reportKeepDays')));
  delete from public.notifications where created_at < now() - make_interval(days => public.setting_int('cleanupDays'));
  delete from public.pool_alerts   where expires_at < now();
  delete from public.ride_history  where departs_at < now() - interval '400 days';
  delete from public.thanks        where departs_at < now() - interval '400 days';
  begin
    delete from auth.users u
    where u.created_at < now() - make_interval(days => public.setting_int('unfinishedSignupDays'))
      and not exists (select 1 from public.profiles p where p.id = u.id);
  exception when others then
    raise notice 'Unfinished sign-ups were not removed: %', sqlerrm;
  end;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. The admin page
-- ---------------------------------------------------------------------

-- All pools (same as update 15). New: who was on a ride and has deleted their account since, as long as their name is kept.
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
               (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'joined', w.joined, 'host', w.host, 'gone', w.gone)
                                          order by (not w.host), w.joined nulls last), '[]'::jsonb)
                from (select m.user_id as id, coalesce(pr.name, 'Deleted account') as name, m.joined_at as joined,
                             coalesce(m.user_id = p.host_id, false) as host, false as gone
                      from public.pool_members m left join public.profiles pr on pr.id = m.user_id
                      where m.pool_id = p.id
                      union all
                      select g.user_id, coalesce(g.name, 'Deleted account'), null, g.pools ->> p.id::text = 'host', true
                      from private.deleted_accounts g
                      where g.pools ->> p.id::text in ('host', 'rider')) w) as riders,
               (select count(*) from public.reports r where r.pool_id = p.id) as reports
        from public.pools p
        where (case when p_tab = 'up' then not p.cancelled and p.departs_at > now()
                    else p.cancelled or p.departs_at <= now() end)
          and (q is null or p.from_name ilike '%' || q || '%' or p.to_name ilike '%' || q || '%'
               or exists (select 1 from public.pool_members m join public.profiles pr on pr.id = m.user_id
                          where m.pool_id = p.id and pr.name ilike '%' || q || '%')
               or exists (select 1 from private.deleted_accounts g
                          where g.pools ->> p.id::text in ('host', 'rider') and g.name ilike '%' || q || '%'))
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

-- Reports (same as update 19). New: when the student a report is about has deleted their account, their name still stands there; a report
-- about nobody in particular says who of that pool has deleted theirs.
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
             coalesce(r.about_id, g.user_id) as about, coalesce(ap.name, g.name) as about_name, g.id is not null as about_gone,
             g.suspended_since is not null or exists (select 1 from private.suspensions s where s.user_id = r.about_id) as about_suspended,
             (select coalesce(jsonb_agg(jsonb_build_object('id', o.user_id, 'name', o.name, 'suspended', o.suspended_since is not null) order by o.at), '[]'::jsonb)
              from private.deleted_accounts o
              where r.about_id is null and g.id is null and o.name is not null and o.pools ? r.pool_id::text) as pool_gone,
             r.reporter_id as reporter, rp.name as reporter_name, r.pool_id as pool,
             coalesce(p.from_name, h.from_name) as from_name,
             coalesce(p.to_name, h.to_name) as to_name,
             coalesce(p.departs_at, h.departs_at) as departs_at,
             (select count(*) from public.reports r2
              where (r2.about_id = r.about_id or r2.id = any (g.reports))
                and r2.created_at > r.created_at - interval '30 days' and r2.created_at <= r.created_at) as nth
      from public.reports r
      left join public.profiles ap on ap.id = r.about_id
      left join public.profiles rp on rp.id = r.reporter_id
      left join lateral (select x.* from private.deleted_accounts x
                         where r.about_id is null and r.id = any (x.reports) order by x.at desc limit 1) g on true
      left join public.pools p on p.id = r.pool_id
      left join lateral (select rh.from_name, rh.to_name, rh.departs_at from public.ride_history rh
                         where rh.pool_id = r.pool_id limit 1) h on true
      where r.status = coalesce(nullif(p_status, ''), 'new')
      order by r.created_at desc
      limit 100
    ) x), '[]'::jsonb);
end;
$$;

-- An email address for the owner (same as update 15). New: of a deleted account too, as long as it's kept.
create or replace function public.admin_email(p_user uuid)
returns text
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can see this.';
  end if;
  return coalesce((select pp.email from public.profile_private pp where pp.id = p_user),
                  (select u.email from auth.users u where u.id = p_user),
                  (select x.email from private.deleted_accounts x where x.user_id = p_user order by x.at desc limit 1));
end;
$$;

-- Suspending (same as update 18). New: a deleted account can be suspended too. It counts as soon as they sign up again.
create or replace function public.admin_suspend(p_user uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_new boolean;
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can do this.';
  end if;
  if p_user = auth.uid() then
    raise exception 'You can''t suspend yourself.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    update private.deleted_accounts set suspended_since = case when p_on then coalesce(suspended_since, now()) end
    where user_id = p_user and email_mark is not null;
    if not found then
      raise exception 'That account isn''t there any more.';
    end if;
    return;
  end if;
  if p_on is not true then
    delete from private.suspensions where user_id = p_user;
    return;
  end if;
  insert into private.suspensions (user_id) values (p_user) on conflict (user_id) do nothing;
  v_new := found;
  perform set_config('travel_saathi.removed_by_admin', 'suspended', true);
  update public.pools set cancelled = true
  where host_id = p_user and not cancelled and departs_at > now();
  delete from public.pool_members m using public.pools p
  where p.id = m.pool_id and m.user_id = p_user and p.host_id <> p_user and not p.cancelled and p.departs_at > now();
  perform set_config('travel_saathi.removed_by_admin', '', true);
  if v_new then
    insert into public.notifications (user_id, kind, body)
    select pr.id, 'account', 'Your account is suspended. Your upcoming pools were cancelled and you left the others. Email us from the Contact page to talk about it.'
    from public.profiles pr where pr.id = p_user;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 8. What the app asks on start
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        22,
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
    'yourData',       to_regprocedure('public.delete_my_account()') is not null and has_table_privilege('auth.users', 'DELETE'),
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

notify pgrst, 'reload schema';

commit;
