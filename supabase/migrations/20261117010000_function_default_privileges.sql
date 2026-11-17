-- Fix: a per-schema default-privilege revoke cannot remove the built-in global
-- EXECUTE-to-PUBLIC default, so revoke it globally (for the migration role). The
-- per-schema anon/authenticated revoke from the previous migration stays.
alter default privileges revoke execute on functions from public;

-- Sessions that do not count for the streak (e.g. placement) award nothing:
-- xp_earned is stored as 0 regardless of p_xp. Grants on the function persist.
-- Atomic completion of a placement / level-test / practice / mistakes session.
create or replace function public.complete_review_session(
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
        xp_earned = case when p_counts_for_streak then p_xp else 0 end,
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
