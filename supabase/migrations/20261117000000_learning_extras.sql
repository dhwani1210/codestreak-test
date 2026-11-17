-- Plan 2: placement/level-test pools, review sessions, mistakes, streak freezes, level unlocking.

-- New tables/functions in public get no implicit client privileges (deferred Plan 1 finding).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

alter table public.profiles
  add column unlocked_level int not null default 1,
  add column placed_at timestamptz,
  add column streak_freezes int not null default 0 check (streak_freezes between 0 and 2),
  add column course_completed_at timestamptz;

alter table public.questions
  alter column lesson_id drop not null,
  add column pool text not null default 'lesson' check (pool in ('lesson', 'placement', 'level_test')),
  add column level_number int references public.levels (number),
  add constraint questions_pool_lesson check ((pool = 'lesson') = (lesson_id is not null));

create table public.review_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('placement', 'level_test', 'practice', 'mistakes')),
  level_number int,
  question_ids text[] not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  completed_local_date date,
  xp_earned int not null default 0,
  score int,
  passed boolean
);

create unique index review_sessions_one_open
  on public.review_sessions (user_id, kind, coalesce(level_number, 0))
  where completed_at is null;

create table public.review_answers (
  session_id uuid references public.review_sessions (id) on delete cascade,
  question_id text references public.questions (id),
  answer jsonb not null,
  is_correct boolean not null,
  created_at timestamptz default now(),
  primary key (session_id, question_id)
);

create table public.mistakes (
  user_id uuid references public.profiles (id) on delete cascade,
  question_id text references public.questions (id),
  created_at timestamptz default now(),
  cleared_at timestamptz,
  primary key (user_id, question_id)
);

alter table public.review_sessions enable row level security;
alter table public.review_answers enable row level security;
alter table public.mistakes enable row level security;

revoke all on public.review_sessions, public.review_answers, public.mistakes from anon, authenticated;
grant select on public.review_sessions, public.review_answers, public.mistakes to authenticated;

create policy "own sessions select" on public.review_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own review answers select" on public.review_answers
  for select to authenticated
  using (exists (
    select 1 from public.review_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));
create policy "own mistakes select" on public.mistakes
  for select to authenticated using (user_id = (select auth.uid()));

-- complete_lesson_attempt, now also tracking streak freezes.
drop function public.complete_lesson_attempt(
  uuid, uuid, timestamptz, date, int, int, int, date, int, int, date
);

create function public.complete_lesson_attempt(
  p_attempt_id uuid,
  p_user_id uuid,
  p_completed_at timestamptz,
  p_local_date date,
  p_xp int,
  p_expected_current int,
  p_expected_longest int,
  p_expected_last_completed date,
  p_expected_freezes int,
  p_current int,
  p_longest int,
  p_last_completed date,
  p_freezes int
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current int;
  v_longest int;
  v_last date;
  v_freezes int;
begin
  select p.current_streak, p.longest_streak, p.last_completed_date, p.streak_freezes
    into v_current, v_longest, v_last, v_freezes
    from public.profiles p
    where p.id = p_user_id
    for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  if v_current is distinct from p_expected_current
     or v_longest is distinct from p_expected_longest
     or v_last is distinct from p_expected_last_completed
     or v_freezes is distinct from p_expected_freezes then
    raise exception 'profile_changed';
  end if;

  update public.lesson_attempts a
    set completed_at = p_completed_at,
        completed_local_date = p_local_date,
        xp_earned = p_xp
    where a.id = p_attempt_id
      and a.user_id = p_user_id
      and a.completed_at is null;
  if not found then
    return false;
  end if;

  update public.profiles p
    set xp_total = p.xp_total + p_xp,
        current_streak = p_current,
        longest_streak = p_longest,
        last_completed_date = p_last_completed,
        streak_freezes = p_freezes
    where p.id = p_user_id;

  return true;
end;
$$;

revoke execute on function public.complete_lesson_attempt(
  uuid, uuid, timestamptz, date, int, int, int, date, int, int, int, date, int
) from public, anon, authenticated;
grant execute on function public.complete_lesson_attempt(
  uuid, uuid, timestamptz, date, int, int, int, date, int, int, int, date, int
) to service_role;

-- Atomic completion of a placement / level-test / practice / mistakes session.
create function public.complete_review_session(
  p_session_id uuid,
  p_user_id uuid,
  p_completed_at timestamptz,
  p_local_date date,
  p_xp int,
  p_score int,
  p_passed boolean,
  p_counts_for_streak boolean,
  p_expected_current int,
  p_expected_longest int,
  p_expected_last_completed date,
  p_expected_freezes int,
  p_current int,
  p_longest int,
  p_last_completed date,
  p_freezes int,
  p_unlock_level int
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current int;
  v_longest int;
  v_last date;
  v_freezes int;
begin
  select p.current_streak, p.longest_streak, p.last_completed_date, p.streak_freezes
    into v_current, v_longest, v_last, v_freezes
    from public.profiles p
    where p.id = p_user_id
    for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  if v_current is distinct from p_expected_current
     or v_longest is distinct from p_expected_longest
     or v_last is distinct from p_expected_last_completed
     or v_freezes is distinct from p_expected_freezes then
    raise exception 'profile_changed';
  end if;

  update public.review_sessions s
    set completed_at = p_completed_at,
        completed_local_date = p_local_date,
        xp_earned = p_xp,
        score = p_score,
        passed = p_passed
    where s.id = p_session_id
      and s.user_id = p_user_id
      and s.completed_at is null;
  if not found then
    return false;
  end if;

  if p_counts_for_streak then
    update public.profiles p
      set xp_total = p.xp_total + p_xp,
          current_streak = p_current,
          longest_streak = p_longest,
          last_completed_date = p_last_completed,
          streak_freezes = p_freezes
      where p.id = p_user_id;
  end if;

  if p_unlock_level is not null then
    update public.profiles p
      set unlocked_level = greatest(p.unlocked_level, p_unlock_level)
      where p.id = p_user_id;
  end if;

  return true;
end;
$$;

revoke execute on function public.complete_review_session(
  uuid, uuid, timestamptz, date, int, int, boolean, boolean,
  int, int, date, int, int, int, date, int, int
) from public, anon, authenticated;
grant execute on function public.complete_review_session(
  uuid, uuid, timestamptz, date, int, int, boolean, boolean,
  int, int, date, int, int, int, date, int, int
) to service_role;
