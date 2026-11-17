-- Race-safe join: lock the group row, enforce the 5-active-member cap, insert.
create or replace function public.join_group(p_group_id uuid, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  perform 1 from public.groups g where g.id = p_group_id for update;
  if not found then
    return 'not_found';
  end if;

  if exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = p_user_id and m.left_at is null
  ) then
    return 'already_member';
  end if;

  select count(*) into v_count
  from public.group_members m
  where m.group_id = p_group_id and m.left_at is null;
  if v_count >= 5 then
    return 'group_full';
  end if;

  insert into public.group_members (group_id, user_id) values (p_group_id, p_user_id);
  return 'ok';
end;
$$;

revoke all on function public.join_group(uuid, uuid) from public, anon, authenticated;
grant execute on function public.join_group(uuid, uuid) to service_role;
