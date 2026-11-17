# CodeStreak Plan 3 — Study Groups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learners create and join study groups (max 5) with an invite code, see a shared group streak (everyone-but-one rule, pause once then reset), who finished today, a weekly group XP leaderboard, and can nudge groupmates in-app; owners can remove members; ownership passes on when the owner leaves.

**Architecture:** Group rules are pure TypeScript (`src/rules/group-streak.ts`). There is no scheduler on localhost, so group days are evaluated **lazily**: whenever a group is read or a member finishes an activity, every not-yet-evaluated past group day is evaluated in order and stored, so results are identical whenever they are computed. Group tables are written only by a server module using the service-role client; clients have no direct access. Nudges are in-app only (no email/push in this plan).

**Tech Stack:** As Plans 1–2. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-16-codestreak-design.md` §5.7

**Before executing:** Plan 2 is on the same branch (head 49e05e5). Re-read `src/server/lesson-service.ts`, `src/server/session-service.ts`, `src/rules/dates.ts` and the latest migrations; adjust table/column names below if Plan 2 renamed anything.

## Global Constraints

- Localhost only (dev project `pvafsryaqqflqpaefbom`), fix-forward migrations, RLS on every table, no client select/insert/update/delete on group tables (all reads go through server components/actions with ownership checks), security-definer functions execute-only for service_role.
- Group size: at most 5 active members. A user may belong to several groups.
- Group day = calendar day in the group's `time_zone`, fixed to the creator's profile time zone at creation and never changed (also not when ownership passes).
- Activity counted for a group day = any lesson attempt or review session (except placement, and except sessions closed as stale — i.e. require `completed_local_date is not null`) whose `completed_at` falls within that group day in the group time zone. Leaderboard XP uses `xp_earned` of the same rows.
- Eligible roster for group day D = members whose `joined_at` is before the start of D (group tz) and who had not left before the start of D. Joining or leaving during D never changes D's roster.
- Needed finishers for a roster of n: n ≤ 2 → n; n ≥ 3 → n − 1. A day with an empty roster is skipped (no change).
- Streak transition per evaluated day, in order: met → `streak + 1`, `paused = false`; not met and not paused → `paused = true` (value kept); not met and already paused → `streak = 0`, `paused = false`.
- Displayed streak = stored streak + 1 if today is already met; page shows "At risk" when paused, plus today's deadline (midnight group tz) and the eligible roster.
- Leaderboard: sum of XP earned by each current member from activities completed in the current week (Monday 00:00 group tz → now).
- Nudge: a member can nudge another member who hasn't finished today; at most once per (sender, recipient, group day); recipient sees a banner on `/learn` until they finish today.
- Leaving/removal/ownership: any member can leave; the owner can remove members; if the owner leaves (or deletes their account in Plan 4), ownership passes to the longest-standing remaining member; when the last member leaves, the group is deleted.
- Non-members opening `/groups/<id>` see "You're not in this group" with a join-by-code field and no group data.
- Invite codes: 8 characters from an unambiguous alphabet (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), unique, case-insensitive on input.
- UI rules as Plan 2. Commit on the worktree branch only.

## Review Focus

1. **Join mid-day:** a member who joins at 15:00 is not eligible until the next group day; today's requirement is unchanged — Task 2 test.
2. **Lazy evaluation gap:** a group nobody opens for 4 days then opened → all 4 days evaluated in order (e.g. met, missed, missed, met → streak 1) — Task 2 test.
3. **Time-zone mismatch:** a member in Asia/Kolkata finishing at 01:00 local counts for the group day in the creator's America/Toronto zone — Task 2 test.
4. **Data exposure:** a non-member cannot get any group data by URL or by calling an action with the group id — Task 3 test.
5. **Owner leaves while alone with 1 other member:** ownership transfers; group survives; the remaining member's view still works — Task 4 test.

---

## File Structure

```
src/rules/group-streak.ts           # pure: needed(n), evaluateDays(state, days)
src/rules/invite-code.ts            # pure: generate/normalise codes
supabase/migrations/20261118000000_groups.sql
src/server/group-service.ts         # create/join/leave/remove, evaluation, views, nudges
src/app/actions/group.ts
src/app/groups/page.tsx             # my groups + create + join
src/app/groups/[groupId]/page.tsx   # group page
src/components/{GroupCard,GroupRoster,Leaderboard,NudgeBanner}.tsx
src/app/learn/page.tsx              # MODIFY: groups link, nudge banner
tests/unit/{group-streak,invite-code}.test.ts
tests/integration/group-service.test.ts
tests/e2e/groups.spec.ts
```

---

### Task 0: Plan 2 carry-overs

**Files:** Modify `src/server/session-service.ts`, `src/server/lesson-service.ts`, `src/app/level-test/[level]/page.tsx` (+ `LevelTestFlow.tsx`); Test `tests/integration/{session-service,practice,level-test}.test.ts`

- **Stale placement session:** a placement session closed by `discardIfStale` (completed with xp 0, `completed_local_date` null) must not count as the finished placement: delete stale placement sessions instead of closing them (answers cascade), so `assertOffered`/`getPlacementResult`/`choosePlacementLevel` only ever see a genuinely finished placement. Test: open placement with 1 answer + a bogus question id → start again → fresh session offered and resumable; result uses only the new session.
- **Close-with-0-XP branch** of `discardIfStale` (practice/mistakes/level_test with answers): add the missing integration test (no profile change, fresh session starts).
- **`CourseStats.practiceAvailable`** must also respect "practice done today" (same value as `PathView.practiceAvailable`).
- **Level-test count:** after the session starts, `LevelTestFlow` shows `session.questions.length` (pass mark from it), not the pool size.
- **`level_unlocked` banner:** decide it from the RPC result path (re-read `unlocked_level` after the claim and compare with the value before) so a concurrent unlock can't show it twice.

- [ ] Failing tests → fix → GREEN (full gate) → commit `fix: plan 2 carry-overs`.

---

### Task 1: Group streak and invite-code rules

**Files:** Create `src/rules/group-streak.ts`, `src/rules/invite-code.ts`; Test `tests/unit/group-streak.test.ts`, `tests/unit/invite-code.test.ts`

**Interfaces:**
- `neededFinishers(rosterSize: number): number`
- `type GroupStreakState = { streak: number; paused: boolean; lastEvaluatedDate: string | null }`
- `type GroupDay = { date: string; rosterSize: number; finishers: number }`
- `evaluateDays(state: GroupStreakState, days: GroupDay[]): GroupStreakState` (days in ascending order; skips rosterSize 0; sets lastEvaluatedDate to the last day passed)
- `generateInviteCode(random: () => number = Math.random): string`; `normaliseInviteCode(input: string): string | null` (uppercase, strip spaces/dashes, null if not 8 valid chars)

- [ ] **Step 1: Failing tests:** `neededFinishers` 1→1, 2→2, 3→2, 4→3, 5→4; evaluate [met] from 0 → 1; [met, missed] → 1 paused; [met, missed, met] → 2; [met, missed, missed] → 0 not paused; empty roster skipped; code alphabet/length; normalise `'abcd-efgh'` → `'ABCDEFGH'`, `'ABCD0FGH'` (has 0) → null.
- [ ] **Step 2–4:** RED → implement → GREEN. **Step 5:** Commit `feat: group streak and invite code rules`.

---

### Task 2: Groups schema and evaluation

**Files:** Create migration `20261118000000_groups.sql`, `src/server/group-service.ts` (evaluation + data access); Test `tests/integration/group-service.test.ts`, `tests/integration/rls.test.ts`

**Interfaces:**
- Tables: `groups(id uuid pk, name text not null check (char_length(name) between 1 and 40), invite_code text unique not null, owner_id uuid references profiles on delete set null, time_zone text not null, streak int not null default 0, paused boolean not null default false, last_evaluated_date date, created_at timestamptz default now())`; `group_members(group_id uuid references groups on delete cascade, user_id uuid references profiles on delete cascade, joined_at timestamptz not null default now(), left_at timestamptz, primary key (group_id, user_id, joined_at))` (rejoining creates a new row); `nudges(group_id, from_user, to_user, group_date date, created_at, primary key (group_id, from_user, to_user, group_date))`. RLS on, no client grants.
- `evaluateGroup(db, groupId, now: Date): Promise<GroupStreakState>` — for each group date from `last_evaluated_date + 1` (or the creation date) to yesterday (group tz): compute roster (Global Constraints) and finishers (activity timestamps across `lesson_attempts` and `review_sessions` excluding placement), run `evaluateDays`, persist with a conditional update on `last_evaluated_date` (if another request already advanced it, re-read instead of overwriting).
- `todayStatus(db, groupId, now)`: `{ date, deadline: string, roster: { userId, username, finished: boolean }[], needed: number, met: boolean }`.

- [ ] **Step 1: Failing tests:** Review Focus 1, 2, 3 using fixed `now` values and activities inserted via admin with chosen `completed_at`; concurrent `evaluateGroup` calls produce the same stored state; RLS: an authenticated client gets 42501 selecting `groups`, `group_members`, `nudges`.
- [ ] **Step 2–4:** RED → implement → GREEN. **Step 5:** Commit `feat: groups schema and lazy group-day evaluation`.

---

### Task 3: Create, join and view a group

**Files:** Modify `src/server/group-service.ts`; Create `src/app/actions/group.ts`, `src/app/groups/page.tsx`, `src/app/groups/[groupId]/page.tsx`, components; Test integration + `tests/e2e/groups.spec.ts`

**Interfaces:**
- `createGroup(db, userId, name): Promise<{ groupId, inviteCode }>` (creator's profile time zone; creator becomes owner + member; retry code generation on unique violation)
- `joinGroup(db, userId, code): Promise<{ groupId }>` — errors `invalid_code`, `group_full`, `already_member`
- `getGroupView(db, userId, groupId, now): Promise<GroupView | { notMember: true }>` where `GroupView = { id, name, inviteCode, isOwner, timeZone, streak: number (displayed), paused, today: todayStatus, leaderboard: { userId, username, xp }[] }` — calls `evaluateGroup` first.
- `listMyGroups(db, userId, now)` → `{ id, name, streak, finishedToday: number, rosterSize: number }[]`
- Actions validate input with zod and always derive `userId` from `requireUser()`.

- [ ] **Step 1: Failing tests:** create → code 8 chars; join with lowercase/dashed code works; 6th member → `group_full`; non-member `getGroupView` → `{ notMember: true }` and no other fields (Review Focus 4); leaderboard sums only this week's XP. E2E: user A creates a group, user B joins via code, B finishes a lesson, A's group page shows B ✓ and B on the leaderboard; a third user opening the URL sees "You're not in this group".
- [ ] **Step 2–4:** RED → implement → GREEN (full gate). **Step 5:** Commit `feat: create, join and view study groups`.

---

### Task 4: Leave, remove, ownership

**Files:** Modify group service/actions/page; Test integration + e2e

**Interfaces:** `leaveGroup(db, userId, groupId, now)`, `removeMember(db, ownerId, groupId, memberId, now)` (owner only; `not_owner` otherwise; owner can't remove self — use leave). Leaving sets `left_at`; ownership transfer and empty-group deletion per Global Constraints, inside one security-definer function `leave_group(p_group_id, p_user_id, p_now)` so transfer/delete is atomic.

- [ ] **Step 1: Failing tests:** member leaves mid-day → still on today's roster, gone tomorrow; owner leaves → longest-standing member is owner, time zone unchanged (Review Focus 5); last member leaves → group row gone; non-owner remove → `not_owner`.
- [ ] **Step 2–4:** RED → implement → GREEN. **Step 5:** Commit `feat: leave, remove and ownership transfer`.

---

### Task 5: Nudges

**Files:** Modify group service/actions; Create `src/components/NudgeBanner.tsx`; Modify `src/app/learn/page.tsx`, group page; Test integration + e2e

**Interfaces:** `nudge(db, fromUser, groupId, toUser, now)` — errors `not_member`, `already_finished`, `already_nudged`; `pendingNudges(db, userId, now)` → `{ groupName, fromUsername }[]` for nudges on the user's current group days when the user hasn't finished today.

- [ ] **Step 1: Failing tests:** nudge once ok, twice same day → `already_nudged`; nudging someone who finished → `already_finished`; recipient sees banner on `/learn`; banner disappears after they finish a lesson.
- [ ] **Step 2–4:** RED → implement → GREEN (full gate). **Step 5:** Commit `feat: in-app nudges`.
