-- Atomic leave: mark the active membership left, then delete the empty group or pass ownership
-- to the longest-standing remaining active member (tie: lowest user_id).
create or replace function public.leave_group(p_group_id uuid, p_user_id uuid, p_now timestamptz)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_next uuid;
begin
  select g.owner_id into v_owner from public.groups g where g.id = p_group_id for update;
  if not found then
    return 'not_member';
  end if;

  update public.group_members m
  set left_at = p_now
  where m.group_id = p_group_id and m.user_id = p_user_id and m.left_at is null;
  if not found then
    return 'not_member';
  end if;

  select m.user_id into v_next
  from public.group_members m
  where m.group_id = p_group_id and m.left_at is null
  order by m.joined_at, m.user_id
  limit 1;

  if v_next is null then
    delete from public.groups g where g.id = p_group_id;
    return 'deleted';
  end if;

  if v_owner is null or v_owner = p_user_id then
    update public.groups g set owner_id = v_next where g.id = p_group_id;
  end if;
  return 'left';
end;
$$;

revoke all on function public.leave_group(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.leave_group(uuid, uuid, timestamptz) to service_role;
