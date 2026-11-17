# CodeStreak Plan 2 — Learning Extras Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the placement quiz, level-based unlocking, level tests, streak freezes, daily Practice and mistakes review, celebrations (incl. course complete), and sound/vibration feedback on top of Plan 1, running on localhost against `codestreak-dev`.

**Architecture:** Builds on Plan 1. Rules stay pure TypeScript in `src/rules/`. New "sessions" (placement, level test, practice, mistakes review) share one table pair (`review_sessions`, `review_answers`) and one generic server module, separate from lesson attempts. Non-lesson questions live in the same `questions` table, tagged by `pool`. All XP/streak writes go through security-definer SQL functions that do claim + profile update in one transaction. The client lesson player is generalised into a `SessionPlayer` used by lessons and every session kind.

**Tech Stack:** As Plan 1 (Next.js 16 App Router with `cacheComponents`, Supabase, zod, yaml, Vitest, Playwright). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-16-codestreak-design.md` (§5.2–5.6)

**Before executing:** re-read `src/server/lesson-service.ts`, `src/content/*`, `src/app/lesson/[lessonId]/LessonPlayer.tsx` and the three migrations; names below match the code at commit `5bae449`.

## Global Constraints

- Localhost only: dev Supabase project `pvafsryaqqflqpaefbom`; never touch any other project. No deploy work, no reminders, no push notifications.
- Fix forward: every schema change is a NEW migration in `supabase/migrations/`, pushed with `npx supabase@3.2.0 db push --remote --yes -p "$SUPABASE_DB_PASSWORD"`. Never edit an applied migration.
- Every new table: RLS enabled, `revoke all ... from anon`, clients get `select` on own rows at most; all writes via the service-role server modules or security-definer functions (execute revoked from public/anon/authenticated, granted to service_role). Add `alter default privileges in schema public revoke all on tables from anon, authenticated;` and the same `on functions` in this plan's first migration (deferred finding from Plan 1).
- Answers are checked on the server; no answer key or explanation reaches the browser before the learner submits — for every session kind.
- Personal "day" = profile `time_zone`; a session counts for the day it is **finished**; a day's streak credit is granted at most once.
- Streak freezes: earn 1 each time `current` reaches a multiple of 7; hold at most 2; used automatically for missed days (one freeze per missed day). Freezes protect only the personal streak.
- Placement: 8 questions (2 each for levels 1–4); recommends a start level never above the highest level with published lessons; learner may accept or pick any lower level; skipping = Level 1.
- Level test: 8 questions; pass mark 80% (≥ 7 of 8 is 87.5%, 6 of 8 = 75% fails); passing unlocks that level; counts as the day's activity; XP only on the first pass (10 per correct); unlimited retries, no penalty.
- Practice: offered only when the learner has no available new lesson; 3 questions — outstanding mistakes first, then random questions from completed lessons; counts for the day; XP = 5 per correct, no bonuses.
- Mistakes review: a question answered wrong (in any lesson/session except placement) becomes an outstanding mistake; it is cleared when answered correctly in Practice or Mistakes review. A "Review mistakes" session (up to 3 outstanding mistakes) is offered on `/learn` whenever any exist; it counts for the day; XP 5 per correct.
- Celebrations: unit complete, level complete, streak 7/30/100, course complete — shown on the session summary.
- Course complete: every published lesson in every level ≥ the learner's start level is completed. Shown once (`profiles.course_completed_at`).
- Every lesson file still has exactly 3 questions; Plan 1 content rules still apply. New content is drafted then answer keys verified by running the Python.
- UI: plain but tidy, CSS variables from `src/app/theme.css`, tap targets ≥ `var(--tap-min)`, works at 375 px; focus/announcement behaviour of Plan 1's player is preserved.
- Commit on the worktree branch only; no push/PR.

## Review Focus

1. **Double credit across session kinds:** finishing a lesson and a Practice session on the same local day must give one streak increment — test in Task 3.
2. **Freeze edge cases:** missed exactly 2 days with 2 freezes continues; missed 3 days with 2 freezes resets to 1 and keeps both freezes (unused); freezes never exceed 2 — Task 1 tests.
3. **Unlocking regressions:** a Plan 1 user (no placement row) must still see Level 1 lesson 1 available, not a blank path — Task 4 test.
4. **Leaking keys in non-lesson sessions:** placement/level-test/practice session payloads contain no `answer`/`explanation` before submit — Task 5–7 tests.
5. **Placement cap:** a perfect placement score recommends at most the highest level that has lessons (Level 2 after this plan) — Task 5 test.

---

## File Structure

```
src/rules/streak.ts                 # MODIFY: freezes in StreakState/applyCompletion/displayStreak
src/rules/path.ts                   # NEW: pure path/unlock computation
src/rules/placement.ts              # NEW: placement scoring
src/rules/xp.ts                     # MODIFY: scorePractice, scoreLevelTest
src/rules/celebrations.ts           # NEW: which celebrations a completion triggers
src/content/schema.ts               # MODIFY: PoolFile (placement / level test) types + schemas
src/content/load.ts, validate.ts, sync.ts   # MODIFY: load/validate/sync pools
content/python/placement.yaml       # NEW: 8 questions, 2 per level 1–4
content/python/level-tests/level-2.yaml     # NEW: 8 questions
content/python/lessons/l2-u1-lesson{1..4}.yaml  # NEW: Level 2 Unit 1
supabase/migrations/2026111700xxxx_learning_extras.sql   # NEW
src/server/session-service.ts       # NEW: placement / level test / practice / mistakes sessions
src/server/lesson-service.ts        # MODIFY: path via rules/path, freezes, mistakes, celebrations
src/app/actions/session.ts          # NEW: thin actions
src/components/SessionPlayer.tsx    # NEW (extracted from LessonPlayer)
src/components/Celebration.tsx, src/lib/feedback-fx.ts  # NEW: celebration UI, sound+vibration
src/app/placement/page.tsx, src/app/level-test/[level]/page.tsx,
src/app/practice/page.tsx, src/app/mistakes/page.tsx       # NEW routes
src/app/learn/page.tsx, src/components/PathMap.tsx         # MODIFY
tests/unit/{streak,path,placement,xp,celebrations}.test.ts
tests/integration/{session-service,lesson-service,sync}.test.ts
tests/e2e/{placement,practice}.spec.ts
```

---

### Task 1: Streak freezes in the rules

**Files:** Modify `src/rules/streak.ts`; Test `tests/unit/streak.test.ts`

**Interfaces:**
- Produces: `StreakState = { current: number; longest: number; lastCompletedDate: string | null; freezes: number }`
  - `applyCompletion(state, today) → { state: StreakState; increased: boolean; freezesUsed: number; freezeEarned: boolean }`
  - `displayStreak(state, today): number` — current if `lastCompletedDate >= addDays(today, -1 - state.freezes)`, else 0.
  - `MAX_FREEZES = 2`

- [ ] **Step 1: Failing tests** (keep all existing tests passing; existing callers pass `freezes: 0`):
  - missed 1 day with 1 freeze: `{current:5, longest:5, last:'2026-12-03', freezes:1}` on `'2026-12-05'` → current 6, freezes 0, freezesUsed 1, increased true.
  - missed 2 days with 2 freezes → continues, freezes 0.
  - missed 3 days with 2 freezes → current 1, freezes 2 (unused — not consumed when they can't save the streak), freezesUsed 0.
  - reaching current 7 → freezeEarned true, freezes +1; reaching 14 with freezes 2 → stays 2, freezeEarned false.
  - same day / earlier date → unchanged, freezesUsed 0, freezeEarned false.
  - `displayStreak({current:6,..., last:'2026-12-02', freezes:2}, '2026-12-05')` → 6; with freezes 1 → 0.
- [ ] **Step 2:** Run `npx vitest run tests/unit/streak.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Update `src/server/lesson-service.ts` callers to pass `freezes` from the profile (column added in Task 3; until then read `freezes ?? 0`).
- [ ] **Step 4:** `npm test` → PASS. **Step 5:** Commit `feat: streak freezes in streak rules`.

---

### Task 2: Question pools (placement and level tests) in content

**Files:** Modify `src/content/{schema,load,validate}.ts`; Create `content/python/placement.yaml`, `content/python/level-tests/level-2.yaml`, `content/python/lessons/l2-u1-lesson1..4.yaml`; Modify `content/python/course.yaml`; Test `tests/unit/content.test.ts` + fixtures

**Interfaces:**
- Produces: `type PoolQuestion = QuestionFile & { level: number }`; `type PoolFile = { id: string; kind: 'placement' | 'level_test'; level?: number; questions: PoolQuestion[] }`; `LoadedCourse` gains `placement: PoolFile | null` and `levelTests: Map<number, PoolFile>`.
- Placement file: `id: placement`, `kind: placement`, 8 questions, exactly 2 with each `level` 1–4. Level-test file: `id: level-test-<n>`, `kind: level_test`, `level: n`, 8 questions all with `level: n`.

- [ ] **Step 1: Failing tests:** real content validates; fixtures produce errors containing `placement needs exactly 2 questions for level 3`, `level test level-test-2 needs 8 questions`, `level test for level 6 has no such level`, `duplicate question id` (across lessons and pools).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement loader/validator (pool question ids globally unique alongside lesson questions; same per-type answer rules as lessons).
- [ ] **Step 4: Content.** Draft Level 2 Unit 1 "Classic Python bugs" (`l2-u1`, 4 lessons × 3: off-by-one, `=` vs `==`/`is` vs `==`, mutating a list while iterating, mutable default arguments), the placement quiz (2 per level 1–4: L1 predict output; L2 spot classic bug; L3 breaking input/edge case; L4 invented function or misleading AI code), and the Level 2 test (8 questions on Level 2 topics). Verify every predict_output/breaking_input key by running the Python in a temp dir; list each with verdict in the report.
- [ ] **Step 5:** `npm test && npm run content:validate` → PASS (`Content OK: 8 lessons, 24 questions, placement 8, level tests 1`). **Step 6:** Commit `feat: placement and level-test question pools; Level 2 Unit 1`.

---

### Task 3: Schema for sessions, mistakes, freezes and unlocking

**Files:** Create `supabase/migrations/20261117000000_learning_extras.sql`; Modify `src/content/sync.ts`; Test `tests/integration/{rls,sync,complete-lesson}.test.ts`

**Interfaces:**
- Tables/columns:
  - `profiles` add `unlocked_level int not null default 1`, `placed_at timestamptz`, `streak_freezes int not null default 0 check (streak_freezes between 0 and 2)`, `course_completed_at timestamptz`.
  - `questions`: `lesson_id` becomes nullable; add `pool text not null default 'lesson' check (pool in ('lesson','placement','level_test'))`, `level_number int references levels`; check `(pool = 'lesson') = (lesson_id is not null)`.
  - `review_sessions(id uuid pk default gen_random_uuid(), user_id uuid not null references profiles on delete cascade, kind text not null check (kind in ('placement','level_test','practice','mistakes')), level_number int, question_ids text[] not null, started_at timestamptz not null default now(), completed_at timestamptz, completed_local_date date, xp_earned int not null default 0, score int, passed boolean)`; unique index one open session per `(user_id, kind, coalesce(level_number,0)) where completed_at is null`.
  - `review_answers(session_id uuid references review_sessions on delete cascade, question_id text references questions, answer jsonb not null, is_correct boolean not null, created_at timestamptz default now(), primary key (session_id, question_id))`.
  - `mistakes(user_id uuid references profiles on delete cascade, question_id text references questions, created_at timestamptz default now(), cleared_at timestamptz, primary key (user_id, question_id))`.
  - RLS on all three: select own rows only; no client writes. Default-privilege revokes (Global Constraints).
- Functions (security definer, `search_path=''`, execute only service_role):
  - Replace `complete_lesson_attempt` with a version that also takes `p_expected_freezes int, p_freezes int` and writes `streak_freezes` (drop old signature in the same migration).
  - `complete_review_session(p_session_id uuid, p_user_id uuid, p_completed_at timestamptz, p_local_date date, p_xp int, p_score int, p_passed boolean, p_counts_for_streak boolean, p_expected_current int, p_expected_longest int, p_expected_last_completed date, p_expected_freezes int, p_current int, p_longest int, p_last_completed date, p_freezes int, p_unlock_level int) returns boolean` — same claim-then-profile pattern; when `p_counts_for_streak` is false only the session is claimed; `p_unlock_level` (nullable) sets `unlocked_level = greatest(unlocked_level, p_unlock_level)`.
- `syncCourse` writes pool questions with `pool`, `level_number`, `lesson_id null`, keys in `question_keys`; deletion scope extends to pool questions of the course's levels (guard: refuse to delete a pool question that has `review_answers`).

- [ ] **Step 1: Failing tests:** RLS — user B cannot read A's `review_sessions`/`review_answers`/`mistakes`; clients cannot insert/update them (42501); clients cannot execute either function (42501). Sync — after sync, `select count(*) from questions where pool='placement'` = 8 and `pool='level_test' and level_number=2` = 8. complete-lesson — existing tests pass with freezes params; a new test: lesson finished with a missed day and 1 freeze → profile `streak_freezes` 0, `current_streak` continued.
- [ ] **Step 2:** Run integration → FAIL. **Step 3:** Write migration, push to dev, update `sync.ts` and `lesson-service.ts` (pass freezes to the RPC; read `streak_freezes`). **Step 4:** `npm run test:integration && npm run content:sync` → PASS. **Step 5:** Commit `feat: schema for sessions, mistakes, freezes and level unlocking`.

---

### Task 4: Path and unlocking rules

**Files:** Create `src/rules/path.ts`; Modify `src/server/lesson-service.ts` (`getLearningPath`, `startLesson`); Test `tests/unit/path.test.ts`, `tests/integration/lesson-service.test.ts`

**Interfaces:**
- `type CourseShape = { levels: { number: number; units: { id: string; lessons: string[] }[] }[] }`
- `computePath(course: CourseShape, completed: Set<string>, unlockedLevel: number): { status: Map<string, LessonStatus>; nextLessonId: string | null; levelTestLevel: number | null; courseComplete: boolean }`
  - Levels with no lessons are ignored. Level L is *open* if `L <= unlockedLevel` or every lesson of the previous non-empty level is completed.
  - In levels `< unlockedLevel`: every lesson `available` unless completed. In open levels `>= unlockedLevel`: sequential (first available; next when previous completed). Closed levels: `locked`.
  - `nextLessonId`: first available non-completed lesson in course order at or above `unlockedLevel`; if none, first available below it; else null.
  - `levelTestLevel`: the next non-empty level above the highest open level, if a level test exists for it (pass `hasLevelTest: (n) => boolean` as 4th param); else null.
  - `courseComplete`: every lesson in non-empty levels `>= startLevel` completed (pass `startLevel` as 5th param = level placed at, default 1).
- `PathView` gains `levelTestLevel: number | null`, `courseComplete: boolean`, `freezes: number`, `mistakesCount: number`, `practiceAvailable: boolean` (= no available non-completed lesson), `placed: boolean`.

- [ ] **Step 1: Failing unit tests** for: fresh user unlocked 1 → l1 lesson1 available, l2 locked; unlocked 2 → all l1 available, l2 lesson1 available; finishing all l1 opens l2; levelTestLevel 2 for a fresh user when test-2 exists; courseComplete true only when all lessons ≥ start completed. Integration: an existing Plan-1-style user (unlocked_level 1, no placement) still gets l1-u1-lesson1 as next.
- [ ] **Step 2–4:** RED → implement (replace Plan 1's sequential logic with `computePath`) → GREEN (`npm test && npm run test:integration`). **Step 5:** Commit `feat: level-based unlocking`.

---

### Task 5: Placement quiz

**Files:** Create `src/rules/placement.ts`, `src/server/session-service.ts` (placement part), `src/app/actions/session.ts`, `src/app/placement/page.tsx`, `src/components/SessionPlayer.tsx` (extracted from `LessonPlayer.tsx`, which then wraps it); Modify `src/proxy.ts` / onboarding redirect; Test `tests/unit/placement.test.ts`, `tests/integration/session-service.test.ts`, `tests/e2e/placement.spec.ts`

**Interfaces:**
- `recommendLevel(correctByLevel: Map<number, number>, perLevel: number, highestPublished: number): number` — `1 + count of consecutive levels from 1 with all perLevel correct`, capped at `highestPublished` and at least 1.
- Session service (generic for all kinds, admin client + verified userId like lesson-service):
  - `type SessionKind = 'placement' | 'level_test' | 'practice' | 'mistakes'`
  - `type SessionView = { sessionId: string; kind: SessionKind; level: number | null; questions: PublicQuestion[]; answered: Record<string, { answer: Answer } & AnswerResult> }`
  - `startSession(db, userId, kind, opts: { level?: number }, now: Date): Promise<SessionView>` (resumes an open session of the same kind/level; throws `not_available` when the kind isn't offered)
  - `submitSessionAnswer(db, userId, sessionId, questionId, answer): Promise<AnswerResult>` (idempotent; records/clears mistakes per Global Constraints; placement never records mistakes)
  - `finishSession(db, userId, sessionId, now): Promise<SessionSummary>` where `SessionSummary = { kind; correctCount; total; xpEarned; passed: boolean | null; recommendedLevel: number | null; streak: { current; longest; increased; freezesUsed; freezeEarned } | null; celebrations: Celebration[] }`
  - `choosePlacementLevel(db, userId, level: number): Promise<void>` — allowed only if `1 <= level <= recommended` (from the user's finished placement) or the user has no placement (then only 1); sets `unlocked_level`, `placed_at`.
- Actions: `startSessionAction(kind, level?)`, `submitSessionAnswerAction(sessionId, questionId, answer)`, `finishSessionAction(sessionId)`, `choosePlacementLevelAction(level)`, `skipPlacementAction()` (sets level 1 + placed_at). zod-validate inputs (`z.string().uuid()` for ids).
- Routing: after onboarding, users with `placed_at` null go to `/placement` (intro: "8 quick questions to find your starting level" + Start + "Skip — start at Level 1"). Users who already have completed lessons from Plan 1 and no placement are treated as placed at 1 (migration backfill in this task's code: set `placed_at = now()` where they have any completed attempt — do it in a NEW migration).
- Placement result screen: "We recommend Level N" + buttons for N and every lower level.

- [ ] **Step 1: Failing tests:** unit `recommendLevel` (all wrong → 1; L1 both right, L2 one wrong → 2; perfect → capped at 2 with highestPublished 2). Integration: start → 8 public questions with no answer/explanation keys; submit/finish → recommendedLevel; `choosePlacementLevel(3)` when recommended 2 → throws `level_not_allowed`; placement awards no XP and no streak. E2E: new user → onboarding → `/placement` → answer all correctly (answers from YAML) → "We recommend Level 2" → choose Level 2 → `/learn` shows Level 2 lesson 1 available and Level 1 lessons available.
- [ ] **Step 2–4:** RED → implement → GREEN (`npm test && npm run typecheck && npm run lint && npm run build && npm run test:integration && npm run test:e2e`). **Step 5:** Commit `feat: placement quiz`.

---

### Task 6: Level tests

**Files:** Modify `src/server/session-service.ts`, `src/app/learn/page.tsx`, `src/components/PathMap.tsx`; Create `src/app/level-test/[level]/page.tsx`; Test integration + `tests/e2e/practice.spec.ts` (level test part)

**Interfaces:** `startSession(..., 'level_test', { level })` only when `level === path.levelTestLevel`; `finishSession` computes `score`, `passed = correct/total >= 0.8`, XP `scoreLevelTest(results, firstPass)` (10 per correct on the first pass, 0 otherwise), counts for the streak, and on pass sets `unlock_level = level`. Path shows a "Level N test — skip ahead" card when `levelTestLevel` is set.

- [ ] **Step 1: Failing tests:** 8/8 → passed, unlocked_level updated, XP 80; second pass → XP 0; 6/8 → not passed, unlocked unchanged, streak still counts for the day; starting a test for a level that isn't `levelTestLevel` → `not_available`; level-test payload has no keys before submit.
- [ ] **Step 2–4:** RED → implement → GREEN. **Step 5:** Commit `feat: level tests`.

---

### Task 7: Practice and mistakes review

**Files:** Modify `src/server/session-service.ts`, `src/server/lesson-service.ts` (record mistakes on lesson answers), `src/rules/xp.ts`; Create `src/app/practice/page.tsx`, `src/app/mistakes/page.tsx`; Test integration + e2e

**Interfaces:** `scorePractice(results: boolean[]): number` (5 per correct). Practice available iff `path.practiceAvailable`; picks outstanding mistakes (oldest first) then random questions from the user's completed lessons, 3 total, excluding duplicates; Mistakes review available iff `mistakesCount > 0`, up to 3 oldest outstanding mistakes. Both count for the streak. Lesson `submitAnswer` with a wrong answer inserts a `mistakes` row (`on conflict do update set cleared_at = null`). A correct answer in practice/mistakes sets `cleared_at`.

- [ ] **Step 1: Failing tests:** wrong lesson answer → mistakesCount 1; mistakes session shows that question; correct answer → cleared, mistakesCount 0; practice not available while a new lesson is available; practice after all lessons done → 3 questions, XP 5/correct, streak counts; doing a lesson and a practice the same day → streak increased once (Review Focus 1).
- [ ] **Step 2–4:** RED → implement → GREEN. **Step 5:** Commit `feat: practice sessions and mistakes review`.

---

### Task 8: Celebrations, course complete, sound and vibration

**Files:** Create `src/rules/celebrations.ts`, `src/components/Celebration.tsx`, `src/lib/feedback-fx.ts`; Modify lesson/session summaries, `finishLesson`/`finishSession` to return `celebrations`, `/learn` header (freezes count, mute toggle); Test unit + e2e

**Interfaces:**
- `type Celebration = 'unit_complete' | 'level_complete' | 'streak_7' | 'streak_30' | 'streak_100' | 'freeze_earned' | 'course_complete'`
- `celebrationsFor(input: { unitCompleted: boolean; levelCompleted: boolean; streakBefore: number; streakAfter: number; freezeEarned: boolean; courseCompleteFirstTime: boolean }): Celebration[]` (milestone fires only when crossing it).
- `LessonSummary` gains `celebrations: Celebration[]`. Course complete first time sets `course_completed_at` (inside the same RPC call — add `p_course_complete boolean` to both functions in a NEW migration) and the summary shows a full congratulations screen: total XP, longest streak, questions answered, "Practice keeps your streak going".
- `feedback-fx.ts`: `playFeedback(correct: boolean)` — short Web Audio tone (no asset files) + `navigator.vibrate?.(correct ? 30 : [40, 60, 40])`; respects a mute flag in `localStorage['codestreak:muted']` (wrap in try/catch) and `prefers-reduced-motion` for the celebration animation.

- [ ] **Step 1: Failing tests:** unit `celebrationsFor` (6→7 gives streak_7; 7→7 none; unit+level complete both); e2e: finishing the last lesson of `l1-u1` shows "Unit complete"; a seeded user who completes the final lesson sees the course-complete screen once, not on a later lesson replay.
- [ ] **Step 2–4:** RED → implement → GREEN (full gate). **Step 5:** Commit `feat: celebrations, course complete, sound and vibration`.
