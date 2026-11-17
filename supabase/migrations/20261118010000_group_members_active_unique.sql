-- At most one active membership per (group, user); rejoining creates a new row after left_at is set.
create unique index group_members_one_active
  on public.group_members (group_id, user_id) where left_at is null;

alter table public.groups alter column created_at set not null;
