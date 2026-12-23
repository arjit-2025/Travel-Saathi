-- =====================================================================
-- Travel Saathi: database update 18
--
-- Run this once, after update 17. It works with the website as it is now
-- (app v54) and with the next one (app v55), so run it first:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it does: tighter safety rules (security check of 23 December 2026).
--   1. Pools. Signed-in students see upcoming pools they could join, and the
--      pools they are in. Blocking works both ways: neither of you sees the
--      other's pools any more. Past and cancelled pools stay with the people
--      who were in them. Visitors no longer see women-only pools.
--   2. Names. A student sees the names of hosts on the board and of people
--      they share a pool with, not of every student.
--   3. One account per student: UPES emails with a "+" part are refused.
--   4. Phone numbers show only while the pool's chat is open, never to
--      someone you blocked or who blocked you, and only to people who have
--      added their own number.
--   5. Notices. Fare plan, alert and thanks notices never come from someone
--      you blocked or from a suspended student, and fare plan notices are
--      limited to 5 a day for each pool.
--   6. People who leave a pool can still be reported and blocked. You can
--      report or block only people you shared a pool with.
--   7. Suspending a student also cancels their upcoming pools and takes them
--      out of other people's upcoming pools. The other riders are told.
--   8. Names and place names can't hold links, phone numbers or invisible
--      characters, or look like an official Travel Saathi account.
--   9. The admin page shows how often a student changed the gender in their
--      profile, and when last (only the dates are kept, for a year).
--  10. A host can no longer change the fare or the note after posting.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null
     or coalesce((public.db_features() ->> 'version')::integer, 0) < 17 then
    raise exception 'Run supabase-update-17.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. The two new limits, in the same place as every other limit
-- ---------------------------------------------------------------------

-- Every limit, in one place (same as update 17, plus maxBlocksPerDay and maxPlanNoticesPerDay).
create or replace function public.app_settings()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object(
    'chatGraceHours',        6,    -- pool chat stays open this long after departure
    'boardingMinutes',       45,   -- "Boarding" shows this long before departure
    'boardDays',             7,    -- how long a finished ride stays in My rides: co-riders can say thanks and settle the fare
    'cancelNoticeDays',      1,    -- how long after departure a cancel notice is still shown
    'cleanupDays',           30,   -- pools, chats, fare plans and notifications are deleted this long after the trip
    'reportKeepDays',        365,  -- reports (and the dates of gender changes) are deleted after this
    'unfinishedSignupDays',  7,    -- accounts with no profile are deleted after this
    'alertDays',             30,   -- an alert with no date expires after this
    'maxAlerts',             10,   -- alerts one person can have at a time
    'matchKm',               3,    -- "near" means within this many km (search and alerts)
    'maxOpenPools',          5,    -- upcoming pools one person can host at a time
    'maxMessagesPerMinute',  20,   -- chat messages one person can send per minute
    'maxReportsPerDay',      10,   -- reports one person can send per day
    'maxDaysAhead',          60,   -- how far ahead a pool can be posted
    'reminderHours',         2,    -- trip reminder email goes out this long before departure
    'maxJoinsPerDay',        10,   -- pools one person can join in a day
    'maxPoolsPerDay',        10,   -- pools one person can start in a day (cancelled ones count)
    'rejoinQuietHours',      12,   -- leaving and rejoining the same pool within this time sends the host no new notice
    'maxAlertNoticesPerDay', 5,    -- "new pool for your alert" notices one person gets in a day
    'planNoticeMinutes',     10,   -- co-riders hear about fare plan changes at most this often
    'maxPlanNoticesPerDay',  5,    -- fare plan notices one person gets in a day for one pool
    'maxBlocksPerDay',       20    -- students one person can block in a day
  );
$$;

-- ---------------------------------------------------------------------
-- 2. Two small private records
-- ---------------------------------------------------------------------

-- Who left a pool, so co-riders can still report or block them. Deleted with the pool.
create table if not exists private.left_riders (
  id        bigint generated always as identity primary key,
  pool_id   uuid        not null references public.pools (id) on delete cascade,
  user_id   uuid        not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null,
  left_at   timestamptz not null default now()
);
create index if not exists left_riders_pool_idx on private.left_riders (pool_id);
create index if not exists left_riders_user_idx on private.left_riders (user_id);
alter table private.left_riders enable row level security;   -- no rules on purpose: only the functions below reach it
revoke all on private.left_riders from public, anon, authenticated;

-- When a student changed the gender in their profile: only the date, not what it was. Deleted after reportKeepDays.
create table if not exists private.gender_changes (
  id      bigint generated always as identity primary key,
  user_id uuid        not null references public.profiles (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists gender_changes_user_idx on private.gender_changes (user_id);
alter table private.gender_changes enable row level security;   -- no rules on purpose: only the functions below reach it
revoke all on private.gender_changes from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Small questions the rules below ask (not reachable from the website)
-- ---------------------------------------------------------------------

create or replace function public.is_suspended(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from private.suspensions s where s.user_id = p_user);
$$;
revoke execute on function public.is_suspended(uuid) from public, anon, authenticated;

-- Has one of these two blocked the other?
create or replace function public.blocked_either_way(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.blocks b
                 where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a));
$$;
revoke execute on function public.blocked_either_way(uuid, uuid) from public, anon, authenticated;

-- Is this person in the pool, or were they in it before they left?
create or replace function public.was_in_pool(p_user uuid, p_pool uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = p_user)
      or exists (select 1 from private.left_riders l where l.pool_id = p_pool and l.user_id = p_user);
$$;
revoke execute on function public.was_in_pool(uuid, uuid) from public, anon, authenticated;

-- Were these two in the same pool at the same time, now or before one of them left?
create or replace function public.rode_together(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  with stays as (
    select m.pool_id, m.user_id, m.joined_at as came, 'infinity'::timestamptz as went
    from public.pool_members m where m.user_id in (p_a, p_b)
    union all
    select l.pool_id, l.user_id, l.joined_at, l.left_at
    from private.left_riders l where l.user_id in (p_a, p_b)
  )
  select exists (select 1 from stays x join stays y on y.pool_id = x.pool_id
                 where x.user_id = p_a and y.user_id = p_b and x.came < y.went and y.came < x.went);
$$;
revoke execute on function public.rode_together(uuid, uuid) from public, anon, authenticated;

-- A student: finished sign-up, and still signs in with a UPES student email.
create or replace function public.is_student()
returns boolean
language sql stable security definer set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) like '%@stu.upes.ac.in'
     and exists (select 1 from public.profiles where id = auth.uid());
$$;
revoke execute on function public.is_student() from public, anon;
grant execute on function public.is_student() to authenticated;

-- ---------------------------------------------------------------------
-- 4. One account per student
-- ---------------------------------------------------------------------

-- Sign-up (same as setup, but an email with a "+" part is refused: it is the same mailbox as the one without it).
create or replace function public.create_profile(p_name text, p_campus text, p_gender text, p_adult boolean)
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
  if v_email !~ '^[^+\s@"]+@stu\.upes\.ac\.in$' then
    raise exception 'Use your UPES email exactly as the university gave it, without a “+” part.';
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

-- The sign-up check Supabase asks before it makes an account (Authentication > Hooks > Before User Created).
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
as $$
declare
  v_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if v_email ~ '^[^+\s@"]+@stu\.upes\.ac\.in$' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Use your UPES student email, ending in @stu.upes.ac.in, without a “+” part.'));
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Names and place names: no links, no numbers to call, nothing hidden, no fake "Travel Saathi"
-- ---------------------------------------------------------------------

-- One line of text without invisible or direction-changing characters. (The two joiners Hindi and emoji need stay.)
create or replace function public.clean_words(p_text text)
returns text
language sql immutable
as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(p_text,
           '[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF9-\uFFFC]', '', 'g'),
           '[\u0001-\u001F\u007F-\u009F\u2028\u2029]', ' ', 'g'),
           '\s+', ' ', 'g'));
$$;
revoke execute on function public.clean_words(text) from public, anon, authenticated;

-- The same, and nothing a phone or mail app would turn into a link: "site.com" becomes "site. com".
create or replace function public.plain_words(p_text text)
returns text
language sql stable
as $$
  select public.clean_words(regexp_replace(regexp_replace(replace(public.clean_words(p_text),
           '@', ' at '),
           '\.(?=[[:alpha:]])', '. ', 'g'),
           '/(?=/)', '/ ', 'g'));
$$;
revoke execute on function public.plain_words(text) from public, anon, authenticated;

-- A place name short enough for a notice.
create or replace function public.short_place(p_text text)
returns text
language sql immutable
as $$
  select case when char_length(p_text) > 42 then rtrim(left(p_text, 40)) || '…' else p_text end;
$$;
revoke execute on function public.short_place(text) from public, anon, authenticated;

-- Plain small letters without accents, joiners or signs, to compare a name with ours.
create or replace function public.bare_letters(p_text text)
returns text
language sql immutable
as $$
  select regexp_replace(regexp_replace(lower(normalize(p_text, NFKD)),
           '[\u0300-\u036F\u200C\u200D\uFE00-\uFE0F]', '', 'g'),
           '[^[:alnum:]]+', ' ', 'g');
$$;
revoke execute on function public.bare_letters(text) from public, anon, authenticated;

-- "Travel Saathi" in any spelling, or "Saathi team", "Saathi support", …
create or replace function public.mentions_us(p_text text)
returns boolean
language sql stable
as $$
  select public.bare_letters(p_text) ~ 'tr[a4]v[e3][l1i] *[s5]?[a4]+th[i1l]|s[a4]+th[i1l] *(team|help|care|support|official|admin)';
$$;
revoke execute on function public.mentions_us(text) from public, anon, authenticated;

-- A person's name that looks like the site, its staff or the university, or mixes alphabets to look like it.
create or replace function public.looks_official(p_name text)
returns boolean
language sql stable
as $$
  select public.mentions_us(p_name)
      or public.bare_letters(p_name) ~ '\m(admin|administrator|moderator|official|support|help ?desk|staff|upes)\M'
      or (lower(p_name) ~ '[a-z]' and p_name ~ '[\u0370-\u03FF\u0400-\u052F]');
$$;
revoke execute on function public.looks_official(text) from public, anon, authenticated;

-- Readable route for notices (same as update 7, but plain words, and long place names are shortened).
create or replace function public.pool_route(p public.pools)
returns text
language sql stable
as $$
  select public.short_place(public.plain_words(coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end))))
         || ' → ' ||
         public.short_place(public.plain_words(coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end))))
         || ' (' || to_char(p.departs_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI am') || ')';
$$;
revoke execute on function public.pool_route(public.pools) from public, anon, authenticated;

-- A student's name, checked at sign-up and whenever it changes. Names already in use stay until they are changed.
create or replace function public.clean_profile_name()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_name text;
begin
  if tg_op = 'UPDATE' then
    if new.name is not distinct from old.name then
      return new;
    end if;
    if public.is_suspended(new.id) then
      raise exception 'Your account is suspended, so your name can’t be changed now.';
    end if;
  end if;
  v_name := btrim(left(coalesce(public.plain_words(new.name), ''), 30));
  if v_name !~ '[^[:space:][:punct:][:digit:]]' then
    raise exception 'Add the name co-riders will see.';
  end if;
  if char_length(regexp_replace(v_name, '[^0-9]', '', 'g')) >= 8 then
    raise exception 'Leave your phone number out of your name. You can share it with co-riders inside a pool.';
  end if;
  if public.looks_official(v_name) then
    raise exception 'Use your own name. This one looks like an official account.';
  end if;
  new.name := v_name;
  return new;
end;
$$;
revoke execute on function public.clean_profile_name() from public, anon, authenticated;

drop trigger if exists profiles_clean_name on public.profiles;
create trigger profiles_clean_name before insert or update of name on public.profiles
  for each row execute function public.clean_profile_name();

-- The words of a new pool. (Runs before pools_fill_route, which adds place names to pools posted by a very old copy of the app.)
create or replace function public.clean_pool_words()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.from_name    := left(public.plain_words(new.from_name), 120);
  new.to_name      := left(public.plain_words(new.to_name), 120);
  new.from_address := left(public.plain_words(new.from_address), 300);
  new.to_address   := left(public.plain_words(new.to_address), 300);
  new.note         := left(public.clean_words(new.note), 200);
  new.trip_code    := left(public.clean_words(new.trip_code), 20);
  new.stops        := array(select left(w.word, 40)
                            from unnest(new.stops) with ordinality as s (stop, n)
                            cross join lateral (select public.plain_words(s.stop) as word) w
                            where w.word <> ''
                            order by s.n);
  if public.mentions_us(new.from_name) or public.mentions_us(new.to_name) then
    raise exception 'That place name can’t be used. Pick another place nearby.';
  end if;
  if regexp_replace(coalesce(new.from_name, '') || '|' || coalesce(new.to_name, ''), '[ ().+-]', '', 'g') ~ '[0-9]{10,}' then
    raise exception 'A place name can’t hold a phone number. Pick another place nearby.';
  end if;
  return new;
end;
$$;
revoke execute on function public.clean_pool_words() from public, anon, authenticated;

drop trigger if exists pools_clean_words on public.pools;
create trigger pools_clean_words before insert on public.pools
  for each row execute function public.clean_pool_words();

-- ---------------------------------------------------------------------
-- 6. Who sees which pools
-- ---------------------------------------------------------------------

-- An upcoming pool on this student's board: not cancelled, its host isn't suspended, and nobody in it has blocked them or is
-- blocked by them (the same check as when joining). A suspended student sees only the pools they are in.
create or replace function public.pool_on_my_board(p_pool uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_student()
     and not public.is_suspended(auth.uid())
     and exists (select 1 from public.pools p
                 where p.id = p_pool and not p.cancelled and p.departs_at > now() and not public.is_suspended(p.host_id))
     and not exists (select 1 from public.pool_members m
                     where m.pool_id = p_pool and public.blocked_either_way(m.user_id, auth.uid()));
$$;
revoke execute on function public.pool_on_my_board(uuid) from public, anon;
grant execute on function public.pool_on_my_board(uuid) to authenticated;

drop policy if exists "Signed-in students see pools" on public.pools;
drop policy if exists "Students see open pools and their own" on public.pools;
create policy "Students see open pools and their own"
  on public.pools for select to authenticated
  using (
    host_id = (select auth.uid())
    or (not cancelled and departs_at > now() and public.pool_on_my_board(id))
    or public.is_pool_member(id)
  );

drop policy if exists "Students start their own pools" on public.pools;
create policy "Students start their own pools"
  on public.pools for insert to authenticated
  with check (
    host_id = (select auth.uid())
    and (select public.is_student())
    and departs_at > now()
    and (not women_only or public.is_woman())
  );

drop policy if exists "Students join as themselves" on public.pool_members;
create policy "Students join as themselves"
  on public.pool_members for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_student()));

-- After posting, a host can only cancel. Riders joined with the fare and note they saw, so those can't be changed under them.
revoke update (note, fare) on public.pools from authenticated;

-- The board for signed-out visitors (same as update 14, but upcoming pools only, and none that are women-only).
create or replace function public.visitor_pools(p_since timestamptz default null)
returns table (id uuid, direction text, campus text, hub text, departs_at timestamptz, cab text, seats integer,
               fare integer, bags text, stops text[], women_only boolean, members_count integer, created_at timestamptz,
               from_name text, from_lat double precision, from_lng double precision,
               to_name text, to_lat double precision, to_lng double precision)
language sql stable security definer set search_path = public
as $$
  select p.id, p.direction, p.campus, p.hub, p.departs_at, p.cab, p.seats, p.fare, p.bags, p.stops, p.women_only,
         p.members_count, p.created_at,
         p.from_name, round(p.from_lat::numeric, 2)::double precision, round(p.from_lng::numeric, 2)::double precision,
         p.to_name, round(p.to_lat::numeric, 2)::double precision, round(p.to_lng::numeric, 2)::double precision
  from public.pools p
  where not p.cancelled
    and not p.women_only
    and p.departs_at > now()
    and p.departs_at >= coalesce(p_since, now())
    and not public.is_suspended(p.host_id)
  order by p.departs_at
  limit 300;
$$;
revoke execute on function public.visitor_pools(timestamptz) from public;
grant execute on function public.visitor_pools(timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Whose name a student can see
-- ---------------------------------------------------------------------

-- Hosts of pools on your board, people in a pool with you (also after they left, and whoever wrote in its chat) and people you blocked.
create or replace function public.can_see_name(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select p_user = auth.uid()
      or exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = p_user)
      or (public.is_student() and (
            exists (select 1 from public.pools p
                    where p.host_id = p_user and not p.cancelled and p.departs_at > now() and public.pool_on_my_board(p.id))
         or exists (select 1 from public.pool_members me join public.pool_members them on them.pool_id = me.pool_id
                    where me.user_id = auth.uid() and them.user_id = p_user)
         or exists (select 1 from public.pool_members me join public.messages g on g.pool_id = me.pool_id
                    where me.user_id = auth.uid() and g.user_id = p_user)
         or exists (select 1 from public.pool_members me join private.left_riders l on l.pool_id = me.pool_id
                    where me.user_id = auth.uid() and l.user_id = p_user and l.left_at > me.joined_at)));
$$;
revoke execute on function public.can_see_name(uuid) from public, anon;
grant execute on function public.can_see_name(uuid) to authenticated;

drop policy if exists "Students can see names" on public.profiles;
drop policy if exists "Students see names of people they ride with" on public.profiles;
create policy "Students see names of people they ride with"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.can_see_name(id));

-- When someone signed up is nobody else's business.
revoke select on public.profiles from authenticated;
grant select (id, name, campus) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- 8. People who left a pool can still be reported and blocked
-- ---------------------------------------------------------------------

-- Remember who left (not when the pool or the account itself is being deleted).
create or replace function public.on_member_left()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into private.left_riders (pool_id, user_id, joined_at)
  select old.pool_id, old.user_id, old.joined_at
  where exists (select 1 from public.pools p where p.id = old.pool_id)
    and exists (select 1 from public.profiles pr where pr.id = old.user_id);
  return null;
end;
$$;
revoke execute on function public.on_member_left() from public, anon, authenticated;

drop trigger if exists pool_members_remember_left on public.pool_members;
create trigger pool_members_remember_left after delete on public.pool_members
  for each row execute function public.on_member_left();

-- For someone in the pool: who left it since they joined. The Safety centre lists them.
create or replace function public.riders_who_left(p_pool uuid)
returns table (user_id uuid, name text)
language sql stable security definer set search_path = public
as $$
  select l.user_id, min(pr.name)
  from private.left_riders l
  join public.pool_members me on me.pool_id = l.pool_id and me.user_id = auth.uid()
  join public.profiles pr on pr.id = l.user_id
  where l.pool_id = p_pool
    and l.user_id <> auth.uid()
    and l.left_at > me.joined_at
    and not exists (select 1 from public.pool_members m where m.pool_id = l.pool_id and m.user_id = l.user_id)
  group by l.user_id
  order by max(l.left_at) desc
  limit 20;
$$;
revoke execute on function public.riders_who_left(uuid) from public, anon;
grant execute on function public.riders_who_left(uuid) to authenticated;

-- Blocking: people you shared a pool with, at most maxBlocksPerDay a day. (Someone in a pool with a person who blocked them
-- can't be joined by the rest, so blocking everybody would keep pools empty.)
create or replace function public.limit_blocks()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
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
revoke execute on function public.limit_blocks() from public, anon, authenticated;

drop trigger if exists blocks_limit on public.blocks;
create trigger blocks_limit before insert on public.blocks
  for each row execute function public.limit_blocks();

-- Reports (same daily limit as update 7): about a pool you were in, and a person who was in it.
create or replace function public.limit_reports()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.reports
      where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= public.setting_int('maxReportsPerDay') then
    raise exception 'You’ve sent a lot of reports today. If it’s urgent, email us.';
  end if;
  if new.pool_id is null or not public.was_in_pool(new.reporter_id, new.pool_id) then
    raise exception 'Reports are for pools you’ve been in. For anything else, email us from the Contact page.';
  end if;
  if new.about_id is not null and (new.about_id = new.reporter_id or not public.was_in_pool(new.about_id, new.pool_id)) then
    raise exception 'That person wasn’t in this pool. Pick someone from the list, or “No specific person”.';
  end if;
  return new;
end;
$$;
revoke execute on function public.limit_reports() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 9. Phone numbers
-- ---------------------------------------------------------------------

-- A co-rider's number shows when you both share, you have added your own number, the pool's chat is still open, neither of you
-- blocked the other and you aren't suspended.
create or replace function public.pool_contacts(p_pool uuid)
returns table (user_id uuid, name text, phone text, shares boolean)
language sql stable security definer set search_path = public
as $$
  with mine as (
    select m.share_phone
           and coalesce(btrim(pp.phone), '') <> ''
           and public.pool_chat_open(p_pool)
           and not public.is_suspended(m.user_id) as may_see
    from public.pool_members m
    left join public.profile_private pp on pp.id = m.user_id
    where m.pool_id = p_pool and m.user_id = auth.uid()
  ), riders as (
    select m.user_id, m.joined_at, m.share_phone and not public.blocked_either_way(m.user_id, auth.uid()) as shares
    from public.pool_members m
    where m.pool_id = p_pool and m.user_id <> auth.uid() and exists (select 1 from mine)
  )
  select r.user_id, pr.name,
         case when r.shares and (select may_see from mine) then pp.phone end,
         r.shares
  from riders r
  join public.profiles pr on pr.id = r.user_id
  left join public.profile_private pp on pp.id = r.user_id
  order by r.joined_at;
$$;
revoke execute on function public.pool_contacts(uuid) from public, anon;
grant execute on function public.pool_contacts(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 10. Notices: never from someone you blocked or a suspended student, and not again and again
-- ---------------------------------------------------------------------

-- Proposing a fare plan (same as update 7, but only while the ride is in My rides, and not while suspended).
create or replace function public.propose_fare_plan(p_pool uuid, p_total integer, p_amounts jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  k text;
  v jsonb;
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
  for k, v in select * from jsonb_each(p_amounts) loop
    if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id::text = k) then
      raise exception 'The fare plan includes someone who isn’t in this pool';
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
revoke execute on function public.propose_fare_plan(uuid, integer, jsonb) from public, anon;
grant execute on function public.propose_fare_plan(uuid, integer, jsonb) to authenticated;

-- A new or changed fare plan (same as update 14, plus the daily limit, and no notice between people where one blocked the other).
create or replace function public.on_fare_plan()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p       public.pools%rowtype;
  v_name  text;
begin
  if tg_op = 'UPDATE' and new.proposed_by = old.proposed_by and new.total = old.total and new.amounts = old.amounts then
    return null;  -- someone agreed; the plan itself didn't change
  end if;
  select * into p from public.pools where id = new.pool_id;
  if not found then
    return null;
  end if;
  select name into v_name from public.profiles where id = new.proposed_by;
  insert into public.notifications (user_id, kind, body, pool_id)
  select m.user_id, 'plan', coalesce(v_name, 'A co-rider') || ' proposed a fare plan for ' || public.pool_route(p) || '. Open the pool to agree.', p.id
  from public.pool_members m
  where m.pool_id = new.pool_id and m.user_id <> new.proposed_by
    and not public.blocked_either_way(m.user_id, new.proposed_by)
    and not exists (select 1 from public.notifications n
                    where n.user_id = m.user_id and n.kind = 'plan' and n.pool_id = new.pool_id
                      and n.created_at > now() - make_interval(mins => public.setting_int('planNoticeMinutes')))
    and (select count(*) from public.notifications n
         where n.user_id = m.user_id and n.kind = 'plan' and n.pool_id = new.pool_id
           and n.created_at > now() - interval '1 day') < public.setting_int('maxPlanNoticesPerDay');
  return null;
end;
$$;

-- A new pool that starts and ends near an alert's places (same as update 14, but not for a suspended student, and not when one of
-- the two blocked the other).
create or replace function public.on_pool_posted()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_hour  integer := extract(hour from new.departs_at at time zone 'Asia/Kolkata');
  v_slot  text;
  v_km    double precision := coalesce(public.setting_int('matchKm'), 3);
begin
  v_slot := case when v_hour < 6 then 'night' when v_hour < 12 then 'morning' when v_hour < 18 then 'afternoon' else 'evening' end;
  insert into public.notifications (user_id, kind, body, pool_id)
  select distinct a.user_id, 'alert', 'New pool for your alert: ' || public.pool_route(new) || '.', new.id
  from public.pool_alerts a
  left join public.profile_private pp on pp.id = a.user_id
  where a.expires_at > now()
    and a.user_id <> new.host_id
    and public.km_between(a.from_lat, a.from_lng, new.from_lat, new.from_lng) <= v_km
    and public.km_between(a.to_lat, a.to_lng, new.to_lat, new.to_lng) <= v_km
    and (a.on_date is null or a.on_date = (new.departs_at at time zone 'Asia/Kolkata')::date)
    and (a.slot = 'any' or a.slot = v_slot)
    and (not new.women_only or pp.gender = 'woman')
    and not public.is_suspended(a.user_id)
    and not public.blocked_either_way(a.user_id, new.host_id)
    and (select count(*) from public.notifications n
         where n.user_id = a.user_id and n.kind = 'alert'
           and n.created_at > now() - interval '1 day') < public.setting_int('maxAlertNoticesPerDay');
  return null;
end;
$$;

-- Thank a co-rider (same as update 17, but not while suspended, and a long place name is shortened).
create or replace function public.thank_rider(p_pool uuid, p_to uuid, p_kinds text[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_me    uuid   := auth.uid();
  v_kinds text[] := coalesce(p_kinds, '{}');
  v_left  timestamptz;
  v_gone  boolean;
  v_to    text;
  v_name  text;
  v_words text;
begin
  if v_me is null then
    raise exception 'Sign in to say thanks.';
  end if;
  if public.is_suspended(v_me) then
    raise exception 'Your account is suspended, so you can''t send thanks. Email us from the Contact page to talk about it.';
  end if;
  if p_to is null or p_to = v_me then
    raise exception 'You can''t thank yourself.';
  end if;
  if not (v_kinds <@ array['on_time', 'friendly', 'fair', 'safe']) then
    raise exception 'Pick from the reasons shown.';
  end if;
  v_kinds := array(select k from unnest(v_kinds) with ordinality as u (k, o) group by k order by min(o));   -- each reason once
  select p.departs_at, p.cancelled,
         coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end))
    into v_left, v_gone, v_to
  from public.pools p where p.id = p_pool;
  if v_left is null or v_gone then
    raise exception 'That ride isn''t there any more.';
  end if;
  if v_left > now() then
    raise exception 'You can say thanks once the pool has left.';
  end if;
  if v_left < now() - make_interval(days => public.setting_int('boardDays')) then
    raise exception 'Thanks can only be sent in the first % days after a ride.', public.setting_int('boardDays');
  end if;
  if not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = v_me)
     or not exists (select 1 from public.pool_members m where m.pool_id = p_pool and m.user_id = p_to) then
    raise exception 'You can only thank someone who rode in the same pool.';
  end if;
  if public.blocked_either_way(v_me, p_to) then
    raise exception 'This thanks can''t be sent.';
  end if;
  insert into public.thanks (from_id, to_id, pool_id, departs_at, kinds)
  values (v_me, p_to, p_pool, v_left, v_kinds)
  on conflict (from_id, to_id, pool_id) do nothing;
  if not found then
    return;
  end if;
  select pr.name into v_name from public.profiles pr where pr.id = v_me;
  select string_agg(case k when 'on_time' then 'on time' when 'friendly' then 'friendly'
                           when 'fair' then 'fair with the fare' else 'felt safe' end, ', ' order by o)
    into v_words
  from unnest(v_kinds) with ordinality as w (k, o);
  insert into public.notifications (user_id, kind, body, pool_id)
  values (p_to, 'thanks',
          coalesce(v_name, 'A co-rider') || ' thanked you for the ride to '
          || coalesce(public.short_place(public.plain_words(v_to)), 'your stop')
          || coalesce(': ' || v_words, '') || '.', null);
end;
$$;
revoke execute on function public.thank_rider(uuid, uuid, text[]) from public, anon;
grant execute on function public.thank_rider(uuid, uuid, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- 11. Suspending a student also clears their upcoming pools
-- ---------------------------------------------------------------------

-- A pool was cancelled: by its host, by the site owner (admin_remove_pool), or because its host was suspended (admin_suspend).
create or replace function public.on_pool_cancelled()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_why text := coalesce(current_setting('travel_saathi.removed_by_admin', true), '');
begin
  if new.cancelled and not old.cancelled then
    insert into public.notifications (user_id, kind, body, pool_id)
    select m.user_id, 'cancelled',
           case v_why
             when 'yes' then 'Travel Saathi removed the pool ' || public.pool_route(new) || ' because it broke the rules'
                             || coalesce(': ' || nullif(current_setting('travel_saathi.removed_reason', true), ''), '') || '.'
             when 'suspended' then 'The pool ' || public.pool_route(new) || ' was cancelled. Find or start another one in the app.'
             else 'The host cancelled the pool ' || public.pool_route(new) || '.'
           end, null
    from public.pool_members m
    where m.pool_id = new.id
      and (v_why = 'yes' or m.user_id <> new.host_id);
  end if;
  return null;
end;
$$;

-- Someone left a pool, was removed from it, or was suspended (then the host hears that a seat is open, not why).
create or replace function public.on_member_removed()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p       public.pools%rowtype;
  v_name  text;
begin
  select * into p from public.pools where id = old.pool_id;
  if not found or p.cancelled then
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

-- Joining (same as update 2, but never a suspended student's pool).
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
  if new.user_id <> p.host_id and public.is_suspended(p.host_id) then
    raise exception 'This pool isn’t open any more';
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

-- Suspend a student: their upcoming pools are cancelled (riders are told), they leave other people's upcoming pools (each host is
-- told a seat is open), and they get one notice. Lifting the suspension doesn't bring those pools back.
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
revoke execute on function public.admin_suspend(uuid, boolean) from public, anon;
grant execute on function public.admin_suspend(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 12. Gender changes leave a date
-- ---------------------------------------------------------------------

-- Someone in an upcoming women-only pool can't switch until they leave it (same as update 5), and each change leaves its date.
create or replace function public.guard_gender_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if old.gender = 'woman' and new.gender <> 'woman' and exists (
    select 1
    from public.pool_members m
    join public.pools p on p.id = m.pool_id
    where m.user_id = new.id and p.women_only and not p.cancelled and p.departs_at > now()
  ) then
    raise exception 'You’re in an upcoming women-only pool. Leave it before changing your gender.';
  end if;
  if new.gender is distinct from old.gender then
    insert into private.gender_changes (user_id) values (new.id);
  end if;
  return new;
end;
$$;

-- Admin page, Students (same as update 15, plus how often the gender was changed and when last).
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
             (select count(*) from private.gender_changes g where g.user_id = pr.id) as gender_changes,
             (select max(g.at) from private.gender_changes g where g.user_id = pr.id) as gender_changed_at,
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
revoke execute on function public.admin_students(text) from public, anon;
grant execute on function public.admin_students(text) to authenticated;

-- The nightly clean-up (same as update 17, plus the dates of gender changes older than reportKeepDays).
create or replace function public.cleanup_old_data()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.archive_departed_rides();
  delete from public.pools         where departs_at < now() - make_interval(days => public.setting_int('cleanupDays'));
  delete from public.reports       where created_at < now() - make_interval(days => public.setting_int('reportKeepDays'));
  delete from private.gender_changes where at < now() - make_interval(days => public.setting_int('reportKeepDays'));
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
-- 13. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        18,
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
    'thanks',         to_regprocedure('public.thank_rider(uuid,uuid,text[])') is not null,
    'safety',         to_regprocedure('public.riders_who_left(uuid)') is not null,
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
