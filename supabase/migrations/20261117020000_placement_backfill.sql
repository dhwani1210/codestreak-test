-- Plan 1 learners who already completed a lesson are treated as placed (at Level 1).
update public.profiles
set placed_at = now()
where placed_at is null
  and exists (
    select 1 from public.lesson_attempts a
    where a.user_id = profiles.id and a.completed_at is not null
  );
