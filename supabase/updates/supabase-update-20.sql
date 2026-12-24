-- =====================================================================
-- Travel Saathi: database update 20
--
-- Run this once, after update 19. It works with the website as it is now
-- (app v57) and with the next one (app v58), so run it first:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it does:
--   1. Messages ring on the phone, for students who have phone notifications
--      on. One notification for each pool, with what they haven't read yet:
--      once in five minutes at most, and at every message from an hour before
--      the ride until two hours after its time. Never for what they wrote
--      themselves or have read already. Profile gets a switch for it.
--   2. The phone also rings two hours before a ride, when the email goes out.
--   3. The host can move a pool to another time, three times at most. Every
--      rider is told at once, with the old and the new time, and says yes or
--      leaves; the host sees who has answered. An earlier time needs two
--      hours' notice, so in the last two hours a pool can only move later.
--      Reminders follow the new time, and alerts that fit it ring. The way
--      and the fare can't be changed.
--   4. An email about the new time, for riders who have trip emails on.
-- 1 starts within ten minutes after the newest send-push.ts is in Supabase
-- (Edge Functions), 4 after the newest send-emails.ts is. Until then nothing
-- changes there.
-- It deletes nothing, and changes no pools, messages or profiles.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null
     or coalesce((public.db_features() ->> 'version')::integer, 0) < 19 then
    raise exception 'Run supabase-update-19.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. All limits in one place (four new ones)
-- ---------------------------------------------------------------------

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
    'reminderHours',         2,    -- trip reminders (email and phone) go out this long before departure
    'maxJoinsPerDay',        10,   -- pools one person can join in a day
    'maxPoolsPerDay',        10,   -- pools one person can start in a day (cancelled ones count)
    'rejoinQuietHours',      12,   -- leaving and rejoining the same pool within this time sends the host no new notice
    'maxAlertNoticesPerDay', 5,    -- "new pool for your alert" notices one person gets in a day
    'planNoticeMinutes',     10,   -- co-riders hear about fare plan changes at most this often
    'maxPlanNoticesPerDay',  5,    -- fare plan notices one person gets in a day for one pool
    'maxBlocksPerDay',       20,   -- students one person can block in a day
    'messageRingMinutes',    5,    -- a pool's messages ring a phone at most this often ...
    'messageBusyMinutes',    60,   -- ... until this long before departure: then every message rings
    'maxTimeChanges',        3,    -- how often a host can move one pool to another time
    'timeNoticeHours',       2     -- the notice riders get when a pool moves to an earlier time
  );
$$;

-- "4:30 pm" and "Thu 24 Dec", in India.
create or replace function public.clock_words(p_at timestamptz)
returns text
language sql stable
as $$ select to_char(p_at at time zone 'Asia/Kolkata', 'FMHH12:MI am') $$;
revoke execute on function public.clock_words(timestamptz) from public, anon, authenticated;

create or replace function public.day_words(p_at timestamptz)
returns text
language sql stable
as $$ select to_char(p_at at time zone 'Asia/Kolkata', 'Dy DD Mon') $$;
revoke execute on function public.day_words(timestamptz) from public, anon, authenticated;

-- Where a pool starts ('from') or goes ('to'), short and cleaned, as in every notice.
create or replace function public.pool_end(p public.pools, p_which text)
returns text
language sql stable
as $$
  select public.short_place(public.plain_words(case when p_which = 'from'
    then coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end))
    else coalesce(p.to_name,   public.place_name(case when p.direction = 'out' then p.hub else p.campus end)) end));
$$;
revoke execute on function public.pool_end(public.pools, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Messages ring on the phone
-- ---------------------------------------------------------------------

-- The switch in Profile, right under "Phone notifications".
alter table public.profile_private add column if not exists push_messages boolean not null default true;
grant update (push_messages) on public.profile_private to authenticated;

-- Which version of the send-push function is in Supabase. From version 2 on it knows messages; until then nothing is kept for it.
alter table private.email_worker add column if not exists push_version smallint not null default 1;

-- One line for each student and pool: when the phone is told next (due_at; nothing waits when it's empty) and when it last rang.
-- The messages themselves stay where they are: what is sent is looked up at that moment, so what was read meanwhile doesn't ring.
create table if not exists private.chat_rings (
  user_id  uuid        not null references public.profiles (id) on delete cascade,
  pool_id  uuid        not null references public.pools (id) on delete cascade,
  due_at   timestamptz,
  rang_at  timestamptz,
  attempts smallint    not null default 0,
  primary key (user_id, pool_id)
);
create index if not exists chat_rings_pool_idx on private.chat_rings (pool_id);
create index if not exists chat_rings_due_idx on private.chat_rings (due_at) where due_at is not null;
alter table private.chat_rings enable row level security;   -- no rules on purpose: only the functions below reach it
revoke all on private.chat_rings from public, anon, authenticated;

-- Wakes the send-push function. If that fails, the timer tries again within a minute.
create or replace function public.wake_push()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_secret text;
begin
  select secret into v_secret from private.email_worker;
  if v_secret is null then
    return;
  end if;
  perform net.http_post(
    url                  := 'https://euffabiywfsfnfcwvjjg.supabase.co/functions/v1/send-push',
    body                 := '{}'::jsonb,
    headers              := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', v_secret),
    timeout_milliseconds := 25000);
exception when others then
  raise warning 'send-push was not called: %', sqlerrm;
end;
$$;
revoke execute on function public.wake_push() from public, anon, authenticated;

-- A new notice wakes it (same as update 10).
create or replace function public.push_kick()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from new_rows r join public.push_subscriptions s on s.user_id = r.user_id) then
    perform public.wake_push();
  end if;
  return null;
exception when others then
  return null;
end;
$$;
revoke execute on function public.push_kick() from public, anon, authenticated;

-- A new message. The phone is told four seconds later: by then a co-rider who has the chat open has read it, two messages in a row
-- ring once, and a pool that is cancelled right after the host's reason rings only as cancelled. Whatever goes wrong here, the
-- message itself still arrives.
create or replace function public.on_message_sent()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p      public.pools%rowtype;
  r      record;
  v_busy boolean;
  v_due  timestamptz;
  v_wake boolean := false;
begin
  begin
    select * into p from public.pools where id = new.pool_id;
    if not found or p.cancelled or not exists (select 1 from private.email_worker where push_version >= 2) then
      return null;
    end if;
    v_busy := now() between p.departs_at - make_interval(mins => public.setting_int('messageBusyMinutes')) and p.departs_at + interval '2 hours';
    for r in
      select m.user_id, c.due_at
      from public.pool_members m
      join public.profile_private pp on pp.id = m.user_id and pp.push_messages
      left join private.chat_rings c on c.user_id = m.user_id and c.pool_id = m.pool_id
      where m.pool_id = new.pool_id and m.user_id <> new.user_id
        and exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
        and not public.blocked_either_way(m.user_id, new.user_id)
        -- a new fare plan has just rung by itself, so the message with its numbers needn't
        and not (new.body like 'Fare plan: %'
                 and exists (select 1 from public.notifications n
                             where n.user_id = m.user_id and n.pool_id = m.pool_id and n.kind = 'plan'
                               and n.created_at > now() - interval '2 minutes'))
      order by m.user_id   -- always in the same order, so that two messages at once never wait for each other
    loop
      insert into private.chat_rings as c (user_id, pool_id, due_at)
      values (r.user_id, new.pool_id, now() + interval '4 seconds')
      on conflict (user_id, pool_id) do update
        set attempts = 0,
            -- an earlier time stays, unless it's long past: then nobody was there to ring, and this message starts afresh
            due_at   = least(case when c.due_at > now() - interval '2 minutes' then c.due_at end,
                             case when v_busy or c.rang_at is null then excluded.due_at
                                  else greatest(excluded.due_at, c.rang_at + make_interval(mins => public.setting_int('messageRingMinutes'))) end)
      returning c.due_at into v_due;
      -- one call for all of them, and none when one is on its way already; what is due later is the timer's job
      v_wake := v_wake or (v_due is distinct from r.due_at and v_due <= now() + interval '5 seconds');
    end loop;
    if v_wake then
      perform public.wake_push();
    end if;
  exception when others then
    raise warning 'No phone was told about message %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function public.on_message_sent() from public, anon, authenticated;

drop trigger if exists messages_ring on public.messages;
create trigger messages_ring after insert on public.messages
  for each row execute function public.on_message_sent();

-- The push function takes its work here. Version 1 (update 10) gets the list of notices, as before. Version 2 gets the notices, the
-- chats that are due, and how many milliseconds to wait for the next one.
drop function if exists public.push_queue_take(text);
create or replace function public.push_queue_take(p_secret text, p_version integer default 1)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_version integer := coalesce(p_version, 1);
  v_notices jsonb;
  v_chats   jsonb;
  v_wait    integer;
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;

  update private.email_worker set push_version = v_version where push_version < v_version;

  with picked as (
    select n.id
    from public.notifications n
    where n.pushed_at is null and not n.read
      and n.created_at > now() - interval '1 hour'
      and n.push_attempts < 3
      and (n.push_failed_at is null or n.push_failed_at < now() - interval '2 minutes')
      and exists (select 1 from public.push_subscriptions s where s.user_id = n.user_id)
    order by n.created_at
    limit 100
    for update of n skip locked
  ), sent as (
    update public.notifications n
    set pushed_at = now()
    from picked
    where n.id = picked.id
    returning n.id, n.user_id, n.kind, n.body, n.pool_id, n.created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',      s.id,
           'kind',    s.kind,
           'body',    s.body,
           'pool',    s.pool_id,
           'at',      s.created_at,
           'departs', p.departs_at,
           'subs',    (select coalesce(jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)), '[]'::jsonb)
                       from public.push_subscriptions ps
                       where ps.user_id = s.user_id))), '[]'::jsonb)
  into v_notices
  from sent s
  left join public.pools p on p.id = s.pool_id;

  if v_version < 2 then
    return v_notices;
  end if;

  with picked as (
    select c.user_id, c.pool_id
    from private.chat_rings c
    where c.due_at <= now()
    order by c.due_at
    limit 50
    for update skip locked
  ), news as (
    -- what each of them hasn't read yet, the newest five first; nothing when it was all read, or when the newest is an hour old
    select k.user_id, k.pool_id, p.departs_at, public.pool_end(p, 'to') as to_name, x.lines, x.unread, x.newest
    from picked k
    join public.pools p on p.id = k.pool_id and not p.cancelled and p.departs_at > now() - public.chat_grace()
    join public.pool_members m on m.pool_id = k.pool_id and m.user_id = k.user_id
    join public.profile_private pp on pp.id = k.user_id and pp.push_messages
    left join public.chat_reads r on r.pool_id = k.pool_id and r.user_id = k.user_id
    cross join lateral (
      select jsonb_agg(jsonb_build_object('by', u.by_name, 'text', u.words) order by u.id desc) filter (where u.nth <= 5) as lines,
             count(*) as unread, max(u.created_at) as newest
      from (select g.id, g.created_at, public.clean_words(g.body) as words, row_number() over (order by g.id desc) as nth,
                   coalesce(nullif(split_part(public.plain_words(pr.name), ' ', 1), ''), 'A co-rider') as by_name
            from public.messages g
            left join public.profiles pr on pr.id = g.user_id
            where g.pool_id = k.pool_id and g.user_id <> k.user_id
              -- the app notes the time of the last message it showed in whole milliseconds, the database is more exact
              and g.created_at > greatest(m.joined_at, coalesce(r.last_read_at + interval '1 millisecond', '-infinity'))
              and not public.blocked_either_way(g.user_id, k.user_id)) u
    ) x
    where x.newest > now() - interval '1 hour'
  ), told as (
    update private.chat_rings c
    set due_at  = null,
        rang_at = case when exists (select 1 from news n where n.user_id = c.user_id and n.pool_id = c.pool_id) then now() else c.rang_at end
    from picked k
    where c.user_id = k.user_id and c.pool_id = k.pool_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user',    n.user_id,
           'pool',    n.pool_id,
           'to',      n.to_name,
           'departs', n.departs_at,
           'at',      n.newest,
           'lines',   n.lines,
           'more',    greatest(n.unread - 5, 0),
           'subs',    (select coalesce(jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)), '[]'::jsonb)
                       from public.push_subscriptions ps
                       where ps.user_id = n.user_id))), '[]'::jsonb)
  into v_chats
  from news n;

  select ceil(extract(epoch from min(c.due_at) - now()) * 1000)::integer into v_wait
  from private.chat_rings c
  where c.due_at > now() and c.due_at <= now() + interval '6 seconds';

  return jsonb_build_object('notices', v_notices, 'chats', v_chats, 'wait', coalesce(v_wait, 0));
end;
$$;
revoke execute on function public.push_queue_take(text, integer) from public, anon, authenticated;
grant execute on function public.push_queue_take(text, integer) to service_role;

-- The push function reports back after sending (same as update 11, plus p_chats):
--   p_retry  notices where no phone got it because of a temporary problem
--   p_gone   phones the push service says no longer exist
--   p_failed phones that refused this time (forgotten after 5 in a row)
--   p_ok     phones that got it (their failure count starts again)
--   p_chats  chats no phone got because of a temporary problem: [{"user": …, "pool": …}], tried again up to 3 times
drop function if exists public.push_report(text, bigint[], text[], text[], text[]);
create or replace function public.push_report(p_secret text, p_retry bigint[], p_gone text[], p_failed text[], p_ok text[], p_chats jsonb default '[]')
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;
  update public.notifications
  set pushed_at = null, push_attempts = push_attempts + 1, push_failed_at = now()
  where id = any(coalesce(p_retry, '{}'::bigint[]));
  update private.chat_rings c
  set attempts = c.attempts + 1, rang_at = null,
      due_at   = case when c.attempts < 2 then coalesce(c.due_at, now() + interval '2 minutes') else c.due_at end
  from jsonb_array_elements(coalesce(p_chats, '[]'::jsonb)) x
  where c.user_id = (x ->> 'user')::uuid and c.pool_id = (x ->> 'pool')::uuid;
  delete from public.push_subscriptions where endpoint = any(coalesce(p_gone, '{}'::text[]));
  update public.push_subscriptions set fail_count = fail_count + 1 where endpoint = any(coalesce(p_failed, '{}'::text[]));
  delete from public.push_subscriptions where endpoint = any(coalesce(p_failed, '{}'::text[])) and fail_count >= 5;
  update public.push_subscriptions set fail_count = 0 where endpoint = any(coalesce(p_ok, '{}'::text[])) and fail_count > 0;
end;
$$;
revoke execute on function public.push_report(text, bigint[], text[], text[], text[], jsonb) from public, anon, authenticated;
grant execute on function public.push_report(text, bigint[], text[], text[], text[], jsonb) to service_role;

-- "Send a test" in Profile (same as update 10, with messages in its words).
create or replace function public.send_test_notification()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Sign in first.';
  end if;
  if exists (select 1 from public.notifications
             where user_id = v_uid and kind = 'test' and created_at > now() - interval '1 minute') then
    raise exception 'Wait a minute before sending another test.';
  end if;
  insert into public.notifications (user_id, kind, body)
  values (v_uid, 'test', 'Phone notifications are working. You’ll get one like this when someone joins your pool or writes in its chat.');
end;
$$;
revoke execute on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;

-- ---------------------------------------------------------------------
-- 3. The phone rings two hours before a ride
-- ---------------------------------------------------------------------

alter table public.pool_members add column if not exists rung_at timestamptz;   -- the reminder on the phone; reminded_at is the email

-- For the same rides as the reminder email, and only for students with a phone that can ring. The notice also stands in the app.
create or replace function public.ring_reminders()
returns void
language sql security definer set search_path = public
as $$
  with due as (
    update public.pool_members m
    set rung_at = now()
    from public.pools p
    where p.id = m.pool_id and m.rung_at is null and not p.cancelled
      and p.departs_at > now() + interval '10 minutes'
      and p.departs_at <= now() + make_interval(hours => public.setting_int('reminderHours'))
      and m.joined_at <= p.departs_at - make_interval(hours => public.setting_int('reminderHours'))
      and exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
    returning m.user_id, m.pool_id
  )
  insert into public.notifications (user_id, kind, body, pool_id)
  select d.user_id, 'reminder',
         'Your pool to ' || public.pool_end(p, 'to') || ' leaves at ' || public.clock_words(p.departs_at) || ' from ' || public.pool_end(p, 'from')
         || coalesce(', with ' || regexp_replace(w.names, ', ([^,]*)$', ' and \1') || '.', '. Nobody has joined yet.'),
         p.id
  from due d
  join public.pools p on p.id = d.pool_id
  cross join lateral (
    select string_agg(split_part(public.plain_words(pr.name), ' ', 1), ', ' order by m2.joined_at) as names
    from public.pool_members m2
    join public.profiles pr on pr.id = m2.user_id
    where m2.pool_id = d.pool_id and m2.user_id <> d.user_id) w;
$$;
revoke execute on function public.ring_reminders() from public, anon, authenticated;

-- Every minute: reminders that are due, and whatever still waits for a phone (update 11, plus reminders and messages).
create or replace function public.push_retry()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  begin
    perform public.ring_reminders();
  exception when others then
    raise warning 'No reminders on the phone this time: %', sqlerrm;
  end;
  if exists (
       select 1
       from public.notifications n
       where n.pushed_at is null and not n.read
         and n.created_at > now() - interval '1 hour'
         and n.push_attempts < 3
         and (n.push_failed_at is null or n.push_failed_at < now() - interval '2 minutes')
         and (n.created_at < now() - interval '30 seconds' or n.push_failed_at is not null)
         and exists (select 1 from public.push_subscriptions s where s.user_id = n.user_id))
     or exists (select 1 from private.chat_rings where due_at <= now() and due_at > now() - interval '1 hour')
     -- until the function that knows messages has said so (version 2), it's asked once every ten minutes: it may be there by now
     or (extract(minute from now())::integer % 10 = 0
         and exists (select 1 from private.email_worker where push_version < 2)
         and exists (select 1 from public.push_subscriptions)) then
    perform public.wake_push();
  end if;
end;
$$;
revoke execute on function public.push_retry() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. The host can move a pool to another time
-- ---------------------------------------------------------------------

-- What the time was before each move, oldest first: [{"at": when it was moved, "was": the time until then}].
alter table public.pools add column if not exists moves jsonb not null default '[]'::jsonb;
-- The time a rider has agreed to: the one they joined for, or the one they said yes to. When the pool leaves at another time, they
-- haven't answered yet. Empty for riders of a pool that has never moved since this update.
alter table public.pool_members add column if not exists time_ok timestamptz;
-- The app sends the time it showed at the tap on "Join": the host may have moved the pool in that very moment.
grant insert (time_ok) on public.pool_members to authenticated;

-- May someone join? (Same as update 18, plus the time they join for.)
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

  -- they join for the time the pool has now, unless the app says that they saw one it had before
  if new.time_ok is null
     or not exists (select 1 from jsonb_array_elements(p.moves) x where (x ->> 'was')::timestamptz = new.time_ok) then
    new.time_ok := p.departs_at;
  end if;
  return new;
end;
$$;

-- Does an alert's day and time of day fit this time?
create or replace function public.alert_fits(p_date date, p_slot text, p_at timestamptz)
returns boolean
language sql stable
as $$
  select (p_date is null or p_date = (p_at at time zone 'Asia/Kolkata')::date)
     and (p_slot = 'any' or p_slot = case when extract(hour from p_at at time zone 'Asia/Kolkata') < 6  then 'night'
                                          when extract(hour from p_at at time zone 'Asia/Kolkata') < 12 then 'morning'
                                          when extract(hour from p_at at time zone 'Asia/Kolkata') < 18 then 'afternoon'
                                          else 'evening' end);
$$;
revoke execute on function public.alert_fits(date, text, timestamptz) from public, anon, authenticated;

-- Tells students whose alert fits this pool (update 18). p_was: the pool has moved from that time. Then only those whose alert didn't
-- fit before (or p_again: who hadn't read the notice with the old time yet), who aren't in it and haven't heard of it, and only
-- while there's a seat.
create or replace function public.tell_alerts(p_pool public.pools, p_was timestamptz default null, p_again uuid[] default '{}')
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_km double precision := coalesce(public.setting_int('matchKm'), 3);
begin
  if p_was is not null and p_pool.members_count >= p_pool.seats then
    return;
  end if;
  insert into public.notifications (user_id, kind, body, pool_id)
  select distinct a.user_id, 'alert', 'New pool for your alert: ' || public.pool_route(p_pool) || '.', p_pool.id
  from public.pool_alerts a
  left join public.profile_private pp on pp.id = a.user_id
  where a.expires_at > now()
    and a.user_id <> p_pool.host_id
    and public.km_between(a.from_lat, a.from_lng, p_pool.from_lat, p_pool.from_lng) <= v_km
    and public.km_between(a.to_lat, a.to_lng, p_pool.to_lat, p_pool.to_lng) <= v_km
    and public.alert_fits(a.on_date, a.slot, p_pool.departs_at)
    and (p_was is null
         or (a.user_id = any(p_again) or not public.alert_fits(a.on_date, a.slot, p_was))
            and not exists (select 1 from public.pool_members m where m.pool_id = p_pool.id and m.user_id = a.user_id)
            and not exists (select 1 from public.notifications n where n.user_id = a.user_id and n.kind = 'alert' and n.pool_id = p_pool.id))
    and (not p_pool.women_only or pp.gender = 'woman')
    and not public.is_suspended(a.user_id)
    and not public.blocked_either_way(a.user_id, p_pool.host_id)
    and (select count(*) from public.notifications n
         where n.user_id = a.user_id and n.kind = 'alert'
           and n.created_at > now() - interval '1 day') < public.setting_int('maxAlertNoticesPerDay');
end;
$$;
revoke execute on function public.tell_alerts(public.pools, timestamptz, uuid[]) from public, anon, authenticated;

create or replace function public.on_pool_posted()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.tell_alerts(new);
  return null;
end;
$$;
revoke execute on function public.on_pool_posted() from public, anon, authenticated;

-- The host moves the pool. p_was: the time it had on the host's screen. Asking twice for the same time does it once.
create or replace function public.change_pool_time(p_pool uuid, p_was timestamptz, p_to timestamptz)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid    uuid        := auth.uid();
  v_to     timestamptz := date_trunc('minute', p_to);
  v_notice interval    := make_interval(hours => public.setting_int('timeNoticeHours'));
  v_soon   timestamptz;
  p        public.pools%rowtype;
  q        public.pools%rowtype;
  v_name   text;
  v_again  uuid[];
begin
  select * into p from public.pools where id = p_pool and host_id = v_uid for update;
  if not found or not public.is_student() then
    raise exception 'Only the host can change the time of this pool.';
  end if;
  if p.cancelled then
    raise exception 'This pool was cancelled.';
  end if;
  if v_to is null then
    raise exception 'Pick the new time.';
  end if;
  if date_trunc('minute', p.departs_at) = v_to then
    return;   -- there already: an earlier try whose answer got lost
  end if;
  if public.is_suspended(v_uid) then
    raise exception 'Your account is suspended, so you can''t change pools. Email us from the Contact page to talk about it.';
  end if;
  if p.departs_at <= now() then
    raise exception 'This pool has already left, so its time can’t change any more.';
  end if;
  if date_trunc('minute', p_was) is distinct from date_trunc('minute', p.departs_at) then
    raise exception 'The time of this pool has changed meanwhile. Close this box and look at the new one first.';
  end if;
  if v_to <= now() then
    raise exception 'That time has passed. Pick a later one.';
  end if;
  if v_to > now() + make_interval(days => public.setting_int('maxDaysAhead')) then
    raise exception 'Pick a date within the next % days.', public.setting_int('maxDaysAhead');
  end if;
  if jsonb_array_length(p.moves) >= public.setting_int('maxTimeChanges') then
    raise exception 'This pool has moved % times already, and that’s the limit. If the time doesn’t work any more, cancel it and start a new one.', public.setting_int('maxTimeChanges');
  end if;
  if v_to < p.departs_at and v_to < now() + v_notice and exists (select 1 from public.pool_members where pool_id = p.id and user_id <> v_uid) then
    if p.departs_at <= now() + v_notice then
      raise exception 'It leaves in less than % hours, so it can only move later. Nobody should miss the cab.', public.setting_int('timeNoticeHours');
    end if;
    raise exception 'An earlier time needs % hours’ notice, so that nobody misses the cab.', public.setting_int('timeNoticeHours');
  end if;

  update public.pools
  set departs_at = v_to,
      moves      = moves || jsonb_build_array(jsonb_build_object('at', now(), 'was', p.departs_at))
  where id = p.id
  returning * into q;

  -- the reminders go out again, two hours before the new time; when that is less than two hours away, this notice is the reminder
  v_soon := case when v_to <= now() + make_interval(hours => public.setting_int('reminderHours')) then now() end;
  update public.pool_members m
  set time_ok            = case when m.user_id = v_uid then v_to else coalesce(m.time_ok, p.departs_at) end,
      reminded_at        = v_soon,
      rung_at            = v_soon,
      reminder_attempts  = 0,
      reminder_failed_at = null
  where m.pool_id = p.id;

  -- what nobody has read yet and names the old time goes; who was in it hears the new one now
  delete from public.notifications where pool_id = p.id and kind in ('moved', 'agreed', 'reminder') and not read;
  with gone as (
    delete from public.notifications where pool_id = p.id and kind = 'alert' and not read returning user_id
  )
  select coalesce(array_agg(user_id), '{}') into v_again from gone;
  select coalesce(public.plain_words(name), 'The host') into v_name from public.profiles where id = v_uid;
  insert into public.notifications (user_id, kind, body, pool_id)
  select m.user_id, 'moved',
         v_name || ' moved the pool ' || public.pool_end(q, 'from') || ' → ' || public.pool_end(q, 'to')
         || ' to ' || public.clock_words(v_to) || ' (' || public.day_words(v_to) || '). It was ' || public.clock_words(k.knew)
         || case when public.day_words(k.knew) <> public.day_words(v_to) then ' (' || public.day_words(k.knew) || ')' else '' end || '.'
         || case when k.asked then ' Does that still work for you?' else '' end,
         q.id
  from public.pool_members m
  -- the time this rider knew; when the pool is back at the time they agreed to, the one it had in between, and nothing is asked
  cross join lateral (select date_trunc('minute', m.time_ok) <> v_to as asked,
                             case when date_trunc('minute', m.time_ok) = v_to then p.departs_at else m.time_ok end as knew) k
  where m.pool_id = p.id and m.user_id <> v_uid;

  perform public.tell_alerts(q, p.departs_at, v_again);
end;
$$;
revoke execute on function public.change_pool_time(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.change_pool_time(uuid, timestamptz, timestamptz) to authenticated;

-- A rider says yes to the new time (saying no is leaving the pool). With the last yes the host hears that it works for everyone.
create or replace function public.agree_to_time(p_pool uuid, p_time timestamptz)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  p      public.pools%rowtype;
  v_name text;
begin
  select * into p from public.pools where id = p_pool and public.is_pool_member(p_pool) for update;
  if not found then
    raise exception 'You’re not in this pool any more.';
  end if;
  if p.cancelled then
    raise exception 'This pool was cancelled.';
  end if;
  if date_trunc('minute', p_time) is distinct from date_trunc('minute', p.departs_at) then
    raise exception 'The time has changed again. Look at the new one first.';
  end if;
  update public.notifications set read = true where user_id = v_uid and pool_id = p.id and kind = 'moved' and not read;
  update public.pool_members set time_ok = p.departs_at
  where pool_id = p.id and user_id = v_uid and time_ok is distinct from p.departs_at;
  if not found or v_uid = p.host_id or p.departs_at <= now() or jsonb_array_length(p.moves) = 0 then
    return;   -- said before, or nothing to tell
  end if;
  if exists (select 1 from public.pool_members m where m.pool_id = p.id and m.user_id <> p.host_id
               and date_trunc('minute', m.time_ok) <> date_trunc('minute', p.departs_at)) then
    return;   -- someone else hasn't answered yet
  end if;
  select case when p.members_count > 2 then 'Everyone in your pool' else coalesce(public.plain_words(name), 'Your co-rider') || ' in your pool' end
  into v_name from public.profiles where id = v_uid;
  insert into public.notifications (user_id, kind, body, pool_id)
  values (p.host_id, 'agreed', v_name || ' ' || public.pool_route(p) || ' is fine with the new time.', p.id);
end;
$$;
revoke execute on function public.agree_to_time(uuid, timestamptz) from public, anon;
grant execute on function public.agree_to_time(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------
-- 5. An email about the new time
-- ---------------------------------------------------------------------

create index if not exists notifications_unsent_moves_idx
  on public.notifications (created_at) where kind = 'moved' and emailed_at is null;

-- Is anything waiting to be emailed? (Same as update 19, plus these.)
create or replace function public.email_work_waiting()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
           select 1
           from public.notifications n
           join public.profile_private pp on pp.id = n.user_id
           where n.kind = 'alert' and n.emailed_at is null
             and n.created_at > now() - interval '1 day'
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
             and pp.email_alerts)
      or exists (
           select 1
           from public.pool_members m
           join public.pools p on p.id = m.pool_id
           join public.profile_private pp on pp.id = m.user_id
           where m.reminded_at is null and not p.cancelled and pp.email_reminders
             and m.reminder_attempts < 3
             and (m.reminder_failed_at is null or m.reminder_failed_at < now() - interval '5 minutes')
             and p.departs_at > now() + interval '10 minutes'
             and p.departs_at <= now() + make_interval(hours => public.setting_int('reminderHours'))
             and m.joined_at <= p.departs_at - make_interval(hours => public.setting_int('reminderHours')))
      or exists (
           select 1
           from public.notifications n
           join public.pools p on p.id = n.pool_id
           join public.profile_private pp on pp.id = n.user_id
           cross join private.email_worker w
           where n.kind = 'joined' and n.emailed_at is null and not n.read
             and w.worker_version >= 2
             and n.created_at > greatest(now() - interval '1 day', w.joins_since)
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
             and not p.cancelled and p.departs_at > now()
             and pp.email_joins)
      or exists (
           select 1
           from public.notifications n
           join public.profile_private pp on pp.id = n.user_id
           cross join private.email_worker w
           where n.kind in ('cancelled', 'removed') and n.emailed_at is null and not n.read
             and w.worker_version >= 3
             and n.created_at > greatest(now() - interval '1 day', w.cancels_since)
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '5 minutes')
             and pp.email_reminders)
      or exists (
           select 1
           from public.notifications n
           join public.pools p on p.id = n.pool_id
           join public.profile_private pp on pp.id = n.user_id
           cross join private.email_worker w
           where n.kind = 'moved' and n.emailed_at is null and not n.read
             and w.worker_version >= 4
             and n.created_at > now() - interval '1 day'
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '5 minutes')
             and not p.cancelled and p.departs_at > now()
             and pp.email_reminders)
      -- until the function that knows these has said so (version 4), it's asked once every ten minutes: it may be there by now
      or (extract(minute from now())::integer % 10 = 0 and exists (select 1 from private.email_worker where worker_version < 4));
$$;
revoke execute on function public.email_work_waiting() from public, anon, authenticated;

-- The email function takes its work here (same as update 19, plus these for version 4 of the function).
create or replace function public.email_queue_take(p_secret text, p_version integer default 1)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_alerts    jsonb;
  v_reminders jsonb;
  v_joins     jsonb := '[]'::jsonb;
  v_cancels   jsonb := '[]'::jsonb;
  v_moves     jsonb := '[]'::jsonb;
  v_hours     integer := public.setting_int('reminderHours');
  v_version   integer := coalesce(p_version, 1);
  v_since     timestamptz;
  v_off       timestamptz;
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;

  update private.email_worker set worker_version = v_version where worker_version < v_version;
  select joins_since, cancels_since into v_since, v_off from private.email_worker;

  -- alert emails
  with picked as (
    select n.id
    from public.notifications n
    join public.profile_private pp on pp.id = n.user_id
    where n.kind = 'alert' and n.emailed_at is null
      and n.created_at > now() - interval '1 day'
      and n.email_attempts < 3
      and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
      and pp.email_alerts
    order by n.created_at
    limit 40
    for update of n skip locked
  ), sent as (
    update public.notifications n
    set emailed_at = now()
    from picked
    where n.id = picked.id
    returning n.id, n.user_id, n.body, n.pool_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',   s.id,
           'to',   pp.email,
           'name', pr.name,
           'body', s.body,
           'pool', s.pool_id)), '[]'::jsonb)
  into v_alerts
  from sent s
  join public.profile_private pp on pp.id = s.user_id
  left join public.profiles pr on pr.id = s.user_id;

  -- trip reminders
  with picked as (
    select m.pool_id, m.user_id
    from public.pool_members m
    join public.pools p on p.id = m.pool_id
    join public.profile_private pp on pp.id = m.user_id
    where m.reminded_at is null and not p.cancelled and pp.email_reminders
      and m.reminder_attempts < 3
      and (m.reminder_failed_at is null or m.reminder_failed_at < now() - interval '5 minutes')
      and p.departs_at > now() + interval '10 minutes'
      and p.departs_at <= now() + make_interval(hours => v_hours)
      and m.joined_at <= p.departs_at - make_interval(hours => v_hours)
    order by p.departs_at
    limit 40
    for update of m skip locked
  ), sent as (
    update public.pool_members m
    set reminded_at = now()
    from picked
    where m.pool_id = picked.pool_id and m.user_id = picked.user_id
    returning m.pool_id, m.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'pool',      p.id,
           'user',      s.user_id,
           'to',        pp.email,
           'name',      pr.name,
           'from_name', coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end)),
           'from_addr', p.from_address,
           'from_lat',  p.from_lat,
           'from_lng',  p.from_lng,
           'to_name',   coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end)),
           'departs',   p.departs_at,
           'is_host',   p.host_id = s.user_id,
           'seats',     p.seats,
           'members',   p.members_count,
           'riders',    (select coalesce(jsonb_agg(split_part(btrim(pr2.name), ' ', 1) order by m2.joined_at), '[]'::jsonb)
                         from public.pool_members m2
                         join public.profiles pr2 on pr2.id = m2.user_id
                         where m2.pool_id = p.id and m2.user_id <> s.user_id))), '[]'::jsonb)
  into v_reminders
  from sent s
  join public.pools p on p.id = s.pool_id
  join public.profile_private pp on pp.id = s.user_id
  left join public.profiles pr on pr.id = s.user_id;

  -- "someone joined your pool" emails
  if v_version >= 2 then
    with picked as (
      select n.id
      from public.notifications n
      join public.pools p on p.id = n.pool_id
      join public.profile_private pp on pp.id = n.user_id
      where n.kind = 'joined' and n.emailed_at is null and not n.read
        and n.created_at > greatest(now() - interval '1 day', v_since)
        and n.email_attempts < 3
        and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
        and not p.cancelled and p.departs_at > now()
        and pp.email_joins
      order by n.created_at
      limit 40
      for update of n skip locked
    ), sent as (
      update public.notifications n
      set emailed_at = now()
      from picked
      where n.id = picked.id
      returning n.id, n.user_id, n.body, n.pool_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id',      s.id,
             'to',      pp.email,
             'name',    pr.name,
             'body',    s.body,
             'pool',    p.id,
             'to_name', coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end)),
             'free',    greatest(p.seats - p.members_count, 0))), '[]'::jsonb)
    into v_joins
    from sent s
    join public.pools p on p.id = s.pool_id
    join public.profile_private pp on pp.id = s.user_id
    left join public.profiles pr on pr.id = s.user_id;
  end if;

  -- a ride that is off: the host cancelled it or took this student out, or the site owner removed it
  if v_version >= 3 then
    with picked as (
      select n.id
      from public.notifications n
      join public.profile_private pp on pp.id = n.user_id
      where n.kind in ('cancelled', 'removed') and n.emailed_at is null and not n.read
        and n.created_at > greatest(now() - interval '1 day', v_off)
        and n.email_attempts < 3
        and (n.email_failed_at is null or n.email_failed_at < now() - interval '5 minutes')
        and pp.email_reminders
      order by n.created_at
      limit 40
      for update of n skip locked
    ), sent as (
      update public.notifications n
      set emailed_at = now()
      from picked
      where n.id = picked.id
      returning n.id, n.user_id, n.kind, n.body
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id',   s.id,
             'to',   pp.email,
             'name', pr.name,
             'kind', s.kind,
             'body', s.body)), '[]'::jsonb)
    into v_cancels
    from sent s
    join public.profile_private pp on pp.id = s.user_id
    left join public.profiles pr on pr.id = s.user_id;
  end if;

  -- the host moved the pool to another time, and this rider hasn't read about it or answered yet
  if v_version >= 4 then
    with picked as (
      select n.id
      from public.notifications n
      join public.pools p on p.id = n.pool_id
      join public.profile_private pp on pp.id = n.user_id
      where n.kind = 'moved' and n.emailed_at is null and not n.read
        and n.created_at > now() - interval '1 day'
        and n.email_attempts < 3
        and (n.email_failed_at is null or n.email_failed_at < now() - interval '5 minutes')
        and not p.cancelled and p.departs_at > now()
        and pp.email_reminders
      order by n.created_at
      limit 40
      for update of n skip locked
    ), sent as (
      update public.notifications n
      set emailed_at = now()
      from picked
      where n.id = picked.id
      returning n.id, n.user_id, n.body, n.pool_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id',      s.id,
             'to',      pp.email,
             'name',    pr.name,
             'body',    s.body,
             'pool',    p.id,
             'to_name', public.pool_end(p, 'to'),
             'departs', p.departs_at)), '[]'::jsonb)
    into v_moves
    from sent s
    join public.pools p on p.id = s.pool_id
    join public.profile_private pp on pp.id = s.user_id
    left join public.profiles pr on pr.id = s.user_id;
  end if;

  return jsonb_build_object('alerts', v_alerts, 'reminders', v_reminders, 'joins', v_joins, 'cancels', v_cancels, 'moves', v_moves);
end;
$$;
revoke execute on function public.email_queue_take(text, integer) from public, anon, authenticated;
grant execute on function public.email_queue_take(text, integer) to service_role;

-- ---------------------------------------------------------------------
-- 6. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        20,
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
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
