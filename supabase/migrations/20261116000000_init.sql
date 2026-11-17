-- CodeStreak initial schema. Content tables are synced by the service role;
-- progress writes (attempts, answers, XP, streaks) are service-role only.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  time_zone text not null default 'UTC',
  xp_total int not null default 0,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_completed_date date,
  created_at timestamptz default now()
);

create table public.levels (
  number int primary key,
  title text
);

create table public.units (
  id text primary key,
  level_number int references public.levels (number),
  position int,
  title text
);

create table public.lessons (
  id text primary key,
  unit_id text references public.units (id),
  position int,
  title text
);

create table public.questions (
  id text primary key,
  lesson_id text references public.lessons (id) on delete cascade,
  position int,
  type text,
  prompt text,
  code text,
  choices jsonb
);

create table public.question_keys (
  question_id text primary key references public.questions (id) on delete cascade,
  answer jsonb not null,
  explanation text not null
);

create table public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  lesson_id text references public.lessons (id),
  started_at timestamptz default now(),
  completed_at timestamptz,
  completed_local_date date,
  xp_earned int not null default 0
);

create unique index lesson_attempts_one_open
  on public.lesson_attempts (user_id, lesson_id) where completed_at is null;
create unique index lesson_attempts_one_completed
  on public.lesson_attempts (user_id, lesson_id) where completed_at is not null;

create table public.attempt_answers (
  attempt_id uuid references public.lesson_attempts (id) on delete cascade,
  question_id text references public.questions (id),
  answer jsonb not null,
  is_correct boolean not null,
  created_at timestamptz default now(),
  primary key (attempt_id, question_id)
);

-- New auth user -> profile row.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row Level Security on every table.
alter table public.profiles enable row level security;
alter table public.levels enable row level security;
alter table public.units enable row level security;
alter table public.lessons enable row level security;
alter table public.questions enable row level security;
alter table public.question_keys enable row level security;
alter table public.lesson_attempts enable row level security;
alter table public.attempt_answers enable row level security;

-- Grants: anon gets nothing; authenticated gets read-only except two profile columns.
revoke all on all tables in schema public from anon;
revoke all on public.question_keys from authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.profiles, public.levels, public.units, public.lessons,
     public.questions, public.lesson_attempts, public.attempt_answers
  from authenticated;
grant update (username, time_zone) on public.profiles to authenticated;

-- The trigger function is only for the auth trigger, never callable via the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Policies (all to authenticated; none for anon; none for question_keys).
create policy "levels readable" on public.levels
  for select to authenticated using (true);
create policy "units readable" on public.units
  for select to authenticated using (true);
create policy "lessons readable" on public.lessons
  for select to authenticated using (true);
create policy "questions readable" on public.questions
  for select to authenticated using (true);

create policy "own profile select" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "own profile update" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "own attempts select" on public.lesson_attempts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own answers select" on public.attempt_answers
  for select to authenticated
  using (exists (
    select 1 from public.lesson_attempts a
    where a.id = attempt_id and a.user_id = (select auth.uid())
  ));
