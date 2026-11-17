-- Study groups. No client access at all: every read/write goes through service-role server modules.

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  invite_code text unique not null,
  owner_id uuid references public.profiles (id) on delete set null,
  time_zone text not null,
  streak int not null default 0,
  paused boolean not null default false,
  last_evaluated_date date,
  created_at timestamptz default now()
);

create table public.group_members (
  group_id uuid references public.groups (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (group_id, user_id, joined_at)
);

create index group_members_user_id_idx on public.group_members (user_id);

create table public.nudges (
  group_id uuid references public.groups (id) on delete cascade,
  from_user uuid references public.profiles (id) on delete cascade,
  to_user uuid references public.profiles (id) on delete cascade,
  group_date date,
  created_at timestamptz default now(),
  primary key (group_id, from_user, to_user, group_date)
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.nudges enable row level security;

revoke all on public.groups, public.group_members, public.nudges from anon, authenticated;
