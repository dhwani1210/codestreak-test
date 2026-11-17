-- Atomic lesson completion: claiming the attempt and awarding XP/streak happen in ONE
-- transaction, so a crash between the two can no longer lose a learner's XP or streak.
--
-- The app computes XP and the new streak state from the profile it read. To avoid lost
-- updates when two different lessons finish at once, the profile row is locked and the
-- streak fields the app based its computation on are re-checked. If they changed, the
-- function raises 'profile_changed' (nothing is written) and the app re-reads and retries.
--
-- Returns true if this call claimed the attempt (and wrote the profile), false if the
-- attempt was already completed or does not belong to p_user_id.

create function public.complete_lesson_attempt(
  p_attempt_id uuid,
  p_user_id uuid,
  p_completed_at timestamptz,
  p_local_date date,
  p_xp int,
  p_expected_current int,
  p_expected_longest int,
  p_expected_last_completed date,
  p_current int,
  p_longest int,
  p_last_completed date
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
begin
  select p.current_streak, p.longest_streak, p.last_completed_date
    into v_current, v_longest, v_last
    from public.profiles p
    where p.id = p_user_id
    for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  if v_current is distinct from p_expected_current
     or v_longest is distinct from p_expected_longest
     or v_last is distinct from p_expected_last_completed then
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

  -- Any failure here rolls back the claim above as well.
  update public.profiles p
    set xp_total = p.xp_total + p_xp,
        current_streak = p_current,
        longest_streak = p_longest,
        last_completed_date = p_last_completed
    where p.id = p_user_id;

  return true;
end;
$$;

revoke execute on function public.complete_lesson_attempt(
  uuid, uuid, timestamptz, date, int, int, int, date, int, int, date
) from public, anon, authenticated;
grant execute on function public.complete_lesson_attempt(
  uuid, uuid, timestamptz, date, int, int, int, date, int, int, date
) to service_role;
