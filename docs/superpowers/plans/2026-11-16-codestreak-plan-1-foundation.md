# CodeStreak Plan 1 — Foundation & Core Lesson Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed, free-hosted CodeStreak where a person signs up (Google or email/password), picks a username, opens a lesson path, completes 3-question Python review lessons with server-checked answers and explanations, and earns XP and a personal streak.

**Architecture:** Next.js App Router app on Vercel. Supabase provides Auth and Postgres with Row Level Security. Browsers read content and their own rows through RLS; all writes that award XP or check answers go through server-side TypeScript services using the service-role client. Rules (dates, streaks, XP, answer checking) are pure TypeScript modules with unit tests. Questions are YAML files in `content/`, validated in CI and synced into Postgres.

**Tech Stack:** Next.js (latest, App Router, TypeScript, Tailwind), `@supabase/supabase-js` + `@supabase/ssr`, Supabase CLI (migrations only, no Docker), `zod`, `yaml`, `tsx`, Vitest, Playwright, GitHub Actions, Vercel.

**Spec:** `docs/superpowers/specs/2026-11-16-codestreak-design.md`

**Roadmap (later plans, written after this one ships):**
- Plan 2 — Placement quiz, level tests, unlocking from a start level, streak freezes, Practice sessions, mistakes review, celebrations (incl. course complete), sound/vibration feedback.
- Plan 3 — Study groups: create/join, group streak (all-but-one, pause-then-reset), leaderboard, nudges, leaving/ownership.
- Plan 4 — Email reminders (Gmail via Supabase scheduler), installable PWA + install guide, push notifications, settings, account deletion, data export.
- Plan 5 — Remaining course content (Levels 1–5, ~180–200 questions) in reviewed batches.

## Global Constraints

- Everything stays free: Vercel Hobby, Supabase free plan (two projects: `codestreak-dev`, `codestreak-prod`), Gmail SMTP, Google sign-in, no domain (`*.vercel.app`).
- Solo build: every task lands as a short-lived branch + pull request the owner reviews before merging.
- Python is the only challenge language. Questions are answered by tapping/choosing; no code is executed.
- Answers are checked on the server. The correct answer and explanation are never sent to the browser before the learner submits.
- Every table has RLS enabled. The service-role key is used only in server-only modules and CI secrets; never in client code, never committed.
- Mobile first: every screen works at 375 px wide. Tap targets at least 44×44 CSS px. Code is at least 14 px, shows line numbers, and scrolls horizontally inside its own box.
- Answer feedback appears within 500 ms of submit.
- All colours, fonts, radii and spacing come from CSS variables in `src/app/theme.css` so a later design pass can restyle without behaviour changes. Screens are plain but tidy.
- Personal "day" = the learner's `time_zone`; server time decides. A lesson counts for the day on which it is **finished**.
- Personal streak: becomes 1 on first completion or after a missed day; +1 if the previous local day was completed; never increases twice for the same local day.
- Replaying a completed lesson is review-only: no XP, no streak.
- Real personal data: collect only email, username, time zone and learning activity. Show a short privacy note at sign-up.
- The two PDFs in the repo root contain other people's personal details and must never be committed.

## Review Focus

1. **Double taps / retries:** submitting the same answer twice or tapping "Finish" twice (or a network retry) must not award XP or streak twice — Task 8 tests idempotency of `submitAnswer` and `finishLesson`.
2. **Lesson that crosses midnight:** started 23:58 and finished 00:01 local counts for the new day — Task 8 test.
3. **Time-zone change:** a learner who moves their time zone backwards must not gain a second streak increment for a date at or before `last_completed_date` — Task 2 test.
4. **Answer-key leakage:** the payload sent to the browser for a lesson must contain no `answer` or `explanation` fields, and a signed-in user cannot `select` from `question_keys` — Tasks 5 and 8 tests.
5. **Long code lines on a phone:** a 120-character line at 375 px scrolls inside the code box, the page itself never scrolls sideways, and each tappable line remains a ≥44 px tall keyboard-focusable button — Task 9 Playwright test.

---

## File Structure

```
content/python/course.yaml                 # course outline: levels → units → lesson ids (order = unlock order)
content/python/lessons/<lesson-id>.yaml    # one lesson: 3 questions with answers + explanations
src/rules/dates.ts                          # local-date math
src/rules/streak.ts                         # personal streak rules
src/rules/xp.ts                             # XP scoring
src/rules/check.ts                          # answer checking
src/content/schema.ts                       # zod schemas + types for content files
src/content/load.ts                         # read YAML from disk
src/content/validate.ts                     # cross-file validation
scripts/validate-content.ts                 # CLI: exit 1 on errors
scripts/sync-content.ts                     # CLI: upsert content into a Supabase project
supabase/migrations/0001_init.sql           # schema + RLS
src/lib/supabase/server.ts                  # cookie-bound server client (RLS as user)
src/lib/supabase/admin.ts                   # service-role client (server-only)
src/lib/supabase/client.ts                  # browser client
src/proxy.ts                                # session refresh + route protection (middleware.ts on Next < 16)
src/server/profile-service.ts               # profile creation / onboarding
src/server/lesson-service.ts                # path, start/resume, submit, finish
src/app/actions/*.ts                        # thin server actions calling services
src/app/(auth)/{login,signup,reset-password,update-password}/page.tsx
src/app/auth/callback/route.ts
src/app/onboarding/page.tsx
src/app/learn/page.tsx                      # lesson path
src/app/lesson/[lessonId]/page.tsx + LessonPlayer.tsx
src/components/{CodeBlock,ChoiceList,ReviewAiPanel,FeedbackPanel,LessonSummary,PathMap}.tsx
src/app/theme.css
tests/unit/**, tests/integration/**, tests/e2e/**
.github/workflows/{ci.yml,deploy-content.yml}
docs/setup.md                               # accounts, keys, deploy checklist
```

---

### Task 1: Project scaffold, tooling and CI

**Files:**
- Create: Next.js app at repo root, `vitest.config.ts`, `playwright.config.ts`, `src/app/theme.css`, `.env.example`, `.github/workflows/ci.yml`, `docs/setup.md`, `tests/unit/smoke.test.ts`
- Modify: `.gitignore`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `lint`, `typecheck`, `test` (Vitest unit), `test:integration` (Vitest, `tests/integration`), `test:e2e` (Playwright). (`content:validate` and `content:sync` are added in Tasks 4 and 6.) Path alias `@/*` → `src/*`. Env names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`.

- [ ] **Step 1:** Create a branch `feat/scaffold`. Scaffold with `npx create-next-app@latest codestreak-tmp --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm` in the scratchpad, then copy its contents into the repo root (the root already holds `docs/` and the PDFs, which create-next-app would refuse).
- [ ] **Step 2:** Add to `.gitignore`: `*.pdf`, `.env*` except `.env.example`, `playwright-report/`, `test-results/`. Run `git status` — expected: no `.pdf` listed.
- [ ] **Step 3:** Install dev deps `vitest @vitest/coverage-v8 tsx @playwright/test` and deps `@supabase/supabase-js @supabase/ssr zod yaml server-only`. Run `npx playwright install chromium`.
- [ ] **Step 4:** Write `tests/unit/smoke.test.ts` asserting `1 + 1 === 2`; configure Vitest so `npm test` runs `tests/unit` only and `npm run test:integration` runs `tests/integration` with `--no-file-parallelism` and loads `.env.test.local`.
- [ ] **Step 5:** Create `src/app/theme.css` with tokens (`--color-bg`, `--color-surface`, `--color-text`, `--color-muted`, `--color-primary`, `--color-correct`, `--color-incorrect`, `--color-border`, `--font-sans`, `--font-mono`, `--radius`, `--space-1..6`, `--tap-min: 44px`, `--code-size: 14px`), light and `prefers-color-scheme: dark` values meeting 4.5:1 text contrast; import it in `src/app/layout.tsx`; replace the starter page with a plain "CodeStreak" heading.
- [ ] **Step 6:** Write `.github/workflows/ci.yml`: on pull_request and push to main, Node 24, `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (dummy public env values are fine for build). Task 4 adds `npm run content:validate` to this workflow.
- [ ] **Step 7:** Write `docs/setup.md` section "Local development": create Supabase project `codestreak-dev`, copy URL/anon/service-role keys into `.env.local` and `.env.test.local`, in dev project Auth settings turn **off** "Confirm email" (prod keeps it on).
- [ ] **Step 8:** Run `npm run lint && npm run typecheck && npm test && npm run build`. Expected: all pass.
- [ ] **Step 9:** Commit `chore: scaffold Next.js app, tooling and CI`, push, open PR, merge after review. Create the GitHub repo first with `gh repo create` if it has no remote (ask the owner for the repo name/visibility).

---

### Task 2: Date and personal-streak rules

**Files:**
- Create: `src/rules/dates.ts`, `src/rules/streak.ts`
- Test: `tests/unit/dates.test.ts`, `tests/unit/streak.test.ts`

**Interfaces:**
- Produces:
  - `toLocalDate(instant: Date, timeZone: string): string` — `YYYY-MM-DD` in that zone (use `Intl.DateTimeFormat('en-CA', { timeZone })`).
  - `addDays(date: string, days: number): string`
  - `type StreakState = { current: number; longest: number; lastCompletedDate: string | null }`
  - `applyCompletion(state: StreakState, today: string): { state: StreakState; increased: boolean }`
  - `displayStreak(state: StreakState, today: string): number` — `current` if `lastCompletedDate` is `today` or yesterday, else `0`.

- [ ] **Step 1: Write the failing tests**

```ts
// dates.test.ts
expect(toLocalDate(new Date('2026-12-01T04:30:00Z'), 'America/Toronto')).toBe('2026-11-30');
expect(toLocalDate(new Date('2026-12-01T04:30:00Z'), 'Asia/Kolkata')).toBe('2026-12-01');
expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
expect(addDays('2027-03-01', -1)).toBe('2027-02-28');

// streak.test.ts
const fresh = { current: 0, longest: 0, lastCompletedDate: null };
test('first completion → 1', () =>
  expect(applyCompletion(fresh, '2026-12-05')).toEqual({ state: { current: 1, longest: 1, lastCompletedDate: '2026-12-05' }, increased: true }));
test('consecutive day → +1', () =>
  expect(applyCompletion({ current: 4, longest: 4, lastCompletedDate: '2026-12-04' }, '2026-12-05').state.current).toBe(5));
test('missed day → back to 1, longest kept', () =>
  expect(applyCompletion({ current: 9, longest: 9, lastCompletedDate: '2026-12-02' }, '2026-12-05').state).toEqual({ current: 1, longest: 9, lastCompletedDate: '2026-12-05' }));
test('same day twice → unchanged', () => {
  const s = { current: 3, longest: 5, lastCompletedDate: '2026-12-05' };
  expect(applyCompletion(s, '2026-12-05')).toEqual({ state: s, increased: false });
});
test('date before last completion (time-zone moved back) → unchanged', () => {
  const s = { current: 3, longest: 5, lastCompletedDate: '2026-12-05' };
  expect(applyCompletion(s, '2026-12-04')).toEqual({ state: s, increased: false });
});
test('displayStreak', () => {
  const s = { current: 6, longest: 6, lastCompletedDate: '2026-12-04' };
  expect(displayStreak(s, '2026-12-05')).toBe(6);
  expect(displayStreak(s, '2026-12-06')).toBe(0);
});
```

- [ ] **Step 2:** Run `npx vitest run tests/unit/dates.test.ts tests/unit/streak.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement the five exports. Compare dates as `YYYY-MM-DD` strings (lexical order is date order).
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add local-date and personal streak rules` via branch + PR.

---

### Task 3: XP scoring and answer checking

**Files:**
- Create: `src/rules/xp.ts`, `src/rules/check.ts`, `src/rules/types.ts`
- Test: `tests/unit/xp.test.ts`, `tests/unit/check.test.ts`

**Interfaces:**
- Produces (`src/rules/types.ts`):
  ```ts
  export type QuestionType = 'predict_output' | 'tap_bug' | 'pick_fix' | 'breaking_input' | 'review_ai';
  export type Answer =
    | { kind: 'choice'; choiceId: string }
    | { kind: 'line'; line: number }
    | { kind: 'review'; verdict: 'approve' | 'request_changes'; reasonId?: string };
  export type AnswerKey = Answer;
  export const ANSWER_KIND: Record<QuestionType, Answer['kind']> =
    { predict_output: 'choice', pick_fix: 'choice', breaking_input: 'choice', tap_bug: 'line', review_ai: 'review' };
  ```
- `isCorrect(key: AnswerKey, answer: Answer): boolean`
- `scoreLesson(results: boolean[]): number` — 10 XP per correct; +5 for each correct answer that is the 3rd or later in an unbroken run of correct answers; +10 if every answer is correct.

- [ ] **Step 1: Write the failing tests**

```ts
expect(scoreLesson([true, true, true])).toBe(45);   // 30 + 5 combo + 10 perfect
expect(scoreLesson([true, false, true])).toBe(20);
expect(scoreLesson([false, false, false])).toBe(0);
expect(scoreLesson([true, true, true, true])).toBe(60); // practice/level tests may be longer

expect(isCorrect({ kind: 'choice', choiceId: 'b' }, { kind: 'choice', choiceId: 'b' })).toBe(true);
expect(isCorrect({ kind: 'line', line: 4 }, { kind: 'line', line: 3 })).toBe(false);
expect(isCorrect({ kind: 'review', verdict: 'approve' }, { kind: 'review', verdict: 'approve', reasonId: 'x' })).toBe(true);
expect(isCorrect({ kind: 'review', verdict: 'request_changes', reasonId: 'c' }, { kind: 'review', verdict: 'request_changes', reasonId: 'a' })).toBe(false);
expect(isCorrect({ kind: 'choice', choiceId: 'b' }, { kind: 'line', line: 2 })).toBe(false); // kind mismatch
```

- [ ] **Step 2:** Run `npx vitest run tests/unit/xp.test.ts tests/unit/check.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `types.ts`, `scoreLesson`, `isCorrect`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add XP scoring and answer checking` via branch + PR.

---

### Task 4: Content format, loader, validator and first unit of content

**Files:**
- Create: `src/content/schema.ts`, `src/content/load.ts`, `src/content/validate.ts`, `scripts/validate-content.ts`, `content/python/course.yaml`, `content/python/lessons/l1-u1-lesson1.yaml` … `l1-u1-lesson4.yaml`, `tests/fixtures/content-bad/…`
- Test: `tests/unit/content.test.ts`

**Interfaces:**
- Consumes: `QuestionType`, `AnswerKey`, `ANSWER_KIND` (Task 3).
- Produces:
  - `type Choice = { id: string; text: string }`
  - `type QuestionFile = { id: string; type: QuestionType; prompt: string; code: string; choices?: Choice[]; answer: AnswerKey; explanation: string }`
  - `type LessonFile = { id: string; title: string; questions: QuestionFile[] }`
  - `type CourseFile = { id: string; title: string; levels: { number: number; title: string; units: { id: string; title: string; lessons: string[] }[] }[] }`
  - `type LoadedCourse = { course: CourseFile; lessons: Map<string, LessonFile> }`
  - `loadCourse(dir?: string): Promise<LoadedCourse>` (default `content/python`)
  - `validateCourse(c: LoadedCourse): string[]` (empty = valid)
  - `type PublicQuestion = Omit<QuestionFile, 'answer' | 'explanation'>`

Lesson file format (exact):

```yaml
id: l1-u1-lesson1
title: What does it print?
questions:
  - id: l1-u1-lesson1-q1
    type: predict_output
    prompt: What does this code print?
    code: |
      total = 0
      for n in range(1, 4):
          total += n
      print(total)
    choices:
      - { id: a, text: "6" }
      - { id: b, text: "10" }
      - { id: c, text: "3" }
    answer: { kind: choice, choiceId: a }
    explanation: range(1, 4) gives 1, 2, 3 — the stop value is excluded — so total is 6.
  - id: l1-u1-lesson1-q2
    type: tap_bug
    prompt: The AI wrote this to average a list. Tap the line with the bug.
    code: |
      def average(nums):
          total = 0
          for n in nums:
              total += n
          return total / len(nums) - 1
    answer: { kind: line, line: 5 }
    explanation: "`- 1` subtracts one from the average; it should be total / len(nums)."
```

- [ ] **Step 1: Write the failing tests** (`content.test.ts`): `loadCourse()` on the real content returns 4 lessons for unit `l1-u1` and `validateCourse` returns `[]`; for fixtures in `tests/fixtures/content-bad/` `validateCourse` returns errors containing each of: `duplicate question id`, `answer choice "z" not in choices`, `line 9 out of range (5 lines)`, `answer kind line does not match type predict_output`, `lesson "missing" listed in course.yaml has no file`, `lesson must have exactly 3 questions`, `review_ai request_changes answer needs reasonId`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/content.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement zod schemas in `schema.ts`, `loadCourse` (parse `course.yaml`, then each `lessons/*.yaml`), and `validateCourse` producing exactly the messages above. `scripts/validate-content.ts` prints errors and exits 1 if any; wire `content:validate` to `tsx scripts/validate-content.ts` and add it as a step in `.github/workflows/ci.yml`.
- [ ] **Step 4:** Draft content: `course.yaml` (course `python`, title "Don't Trust, Verify", 5 levels with the spec §5.2 titles; only Level 1 Unit `l1-u1` "Reading loops and functions" lists lessons for now) and 4 lessons × 3 questions for Level 1, mixing all five question types. Each explanation is one or two sentences and states *why*.
- [ ] **Step 5:** Run `npx vitest run tests/unit/content.test.ts && npm run content:validate`. Expected: PASS, "Content OK: 4 lessons, 12 questions".
- [ ] **Step 6:** Commit `feat: add content format, validator and Level 1 Unit 1` via PR. **Owner reviews every question and answer key in this PR before merging.**

---

### Task 5: Database schema and Row Level Security

**Files:**
- Create: `supabase/config.toml` (via `npx supabase init`), `supabase/migrations/0001_init.sql`, `tests/integration/helpers.ts`
- Test: `tests/integration/rls.test.ts`

**Interfaces:**
- Produces tables (all with RLS enabled):
  - `profiles(id uuid pk references auth.users on delete cascade, username text unique null check (username ~ '^[a-z0-9_]{3,20}$'), time_zone text not null default 'UTC', xp_total int not null default 0, current_streak int not null default 0, longest_streak int not null default 0, last_completed_date date, created_at timestamptz default now())`
  - `levels(number int pk, title text)`, `units(id text pk, level_number int references levels, position int, title text)`, `lessons(id text pk, unit_id text references units, position int, title text)`
  - `questions(id text pk, lesson_id text references lessons on delete cascade, position int, type text, prompt text, code text, choices jsonb)`
  - `question_keys(question_id text pk references questions on delete cascade, answer jsonb not null, explanation text not null)`
  - `lesson_attempts(id uuid pk default gen_random_uuid(), user_id uuid references profiles on delete cascade, lesson_id text references lessons, started_at timestamptz default now(), completed_at timestamptz, completed_local_date date, xp_earned int not null default 0)` + unique index on `(user_id, lesson_id) where completed_at is null` + unique index on `(user_id, lesson_id) where completed_at is not null` (one finished attempt per lesson in Plan 1)
  - `attempt_answers(attempt_id uuid references lesson_attempts on delete cascade, question_id text references questions, answer jsonb not null, is_correct boolean not null, created_at timestamptz default now(), primary key (attempt_id, question_id))`
  - Trigger on `auth.users` insert → insert `profiles(id)`.
- Policies: `levels/units/lessons/questions` select to `authenticated`; `question_keys` **no policies**; `profiles` select own row; `update` granted only on columns `username, time_zone` for own row; `lesson_attempts`, `attempt_answers` select own rows only (writes via service role).
- `tests/integration/helpers.ts`: `admin()` service-role client; `createTestUser(): Promise<{ id: string; email: string; client: SupabaseClient }>` (admin `createUser` with `email_confirm: true`, then sign in with password); `deleteTestUser(id)`.

- [ ] **Step 1: Write the failing test** (`rls.test.ts`), with users A and B:
  - A's `profiles` select returns only A's row.
  - A cannot select from `question_keys` (returns 0 rows).
  - A `update profiles set xp_total = 999` → error; `update ... set time_zone = 'Asia/Kolkata'` → succeeds.
  - Admin inserts an attempt for A; B selecting `lesson_attempts` gets 0 rows; A gets 1.
  - A cannot insert into `lesson_attempts` (error).
  - A new auth user automatically has a `profiles` row with `username` null.
- [ ] **Step 2:** `npx supabase link --project-ref <dev-ref>` then `npm run test:integration -- rls`. Expected: FAIL (tables missing).
- [ ] **Step 3:** Write `0001_init.sql` as specified; `npx supabase db push`.
- [ ] **Step 4:** Run `npm run test:integration -- rls`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add database schema with RLS` via PR.

---

### Task 6: Content sync

**Files:**
- Create: `scripts/sync-content.ts`, `src/content/sync.ts`
- Test: `tests/integration/sync.test.ts`

**Interfaces:**
- Consumes: `loadCourse`, `validateCourse` (Task 4); tables (Task 5).
- Produces: `syncCourse(db: SupabaseClient, c: LoadedCourse): Promise<{ upserted: number; deleted: number }>` — refuses (throws `invalid content`) if `validateCourse` returns errors; upserts levels/units/lessons/questions/question_keys with positions from file order; deletes questions no longer in files **only if** they have no `attempt_answers`, else throws `cannot remove answered question <id>`. Running twice is a no-op.

- [ ] **Step 1: Write the failing tests:** sync real content → `select count(*) from questions where lesson_id like 'l1-u1-%'` = 12 and `question_keys` count = 12; second sync → same counts; changing a fixture explanation then syncing updates it; removing an answered question throws `cannot remove answered question`.
- [ ] **Step 2:** Run `npm run test:integration -- sync`. Expected: FAIL.
- [ ] **Step 3:** Implement `syncCourse` and the CLI (`content:sync` → `tsx scripts/sync-content.ts`, reads URL/service key from env).
- [ ] **Step 4:** Run tests, then `npm run content:sync`. Expected: PASS; CLI prints `Synced 12 questions`.
- [ ] **Step 5:** Commit `feat: sync content files into Supabase` via PR.

---

### Task 7: Sign-up, sign-in, onboarding

**Files:**
- Create: `src/lib/supabase/{server,admin,client}.ts`, `src/proxy.ts`, `src/server/profile-service.ts`, `src/app/actions/auth.ts`, `src/app/actions/profile.ts`, `src/app/(auth)/{login,signup,reset-password,update-password}/page.tsx`, `src/app/auth/callback/route.ts`, `src/app/onboarding/page.tsx`, `src/components/PrivacyNote.tsx`
- Test: `tests/integration/profile.test.ts`, `tests/e2e/auth.spec.ts`

**Interfaces:**
- Produces:
  - `createServerSupabase(): Promise<SupabaseClient>` (cookie session, RLS as user); `createAdminSupabase(): SupabaseClient` (imports `server-only`); `createBrowserSupabase(): SupabaseClient`.
  - `requireUser(): Promise<{ id: string; email: string }>` in `server.ts` — redirects to `/login` if no session.
  - `completeOnboarding(db: SupabaseClient, userId: string, input: { username: string; timeZone: string }): Promise<{ ok: true } | { ok: false; error: 'username_taken' | 'username_invalid' | 'timezone_invalid' }>` — lowercases username; validates time zone with `Intl.supportedValuesOf('timeZone')`.
  - Routing: unauthenticated `/learn`, `/lesson/*`, `/onboarding` → `/login`; authenticated user with null `username` → `/onboarding`; `/` → `/learn` if signed in, else `/login`.

- [ ] **Step 1: Write the failing integration tests:** `completeOnboarding` with `'Ana_Dev'`, `'America/Toronto'` → ok and stored as `ana_dev`; second user same name → `username_taken`; `'a!'` → `username_invalid`; `'Mars/Base'` → `timezone_invalid`.
- [ ] **Step 2:** Run `npm run test:integration -- profile`. Expected: FAIL.
- [ ] **Step 3:** Implement clients, `requireUser`, `completeOnboarding`, proxy redirects.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Build pages: sign-up (email, password ≥ 8 chars, privacy note: "We store your email, username, time zone and lesson activity to run CodeStreak. Group members see only your username and progress. You can delete your account at any time."), log-in, "Continue with Google" button on both (`signInWithOAuth({ provider: 'google', options: { redirectTo: `${NEXT_PUBLIC_SITE_URL}/auth/callback` } })`), reset-password (sends email), update-password (from email link), callback route (exchanges code, redirects to `/onboarding` or `/learn`), onboarding (username field + time zone pre-filled from `Intl.DateTimeFormat().resolvedOptions().timeZone`, editable select).
- [ ] **Step 6: Write e2e test** `auth.spec.ts`: sign up with a random `@example.com` email (dev project has confirmations off) → lands on `/onboarding` → submit username → lands on `/learn`; signing out then visiting `/learn` → `/login`. Run `npm run test:e2e -- auth`. Expected: PASS.
- [ ] **Step 7:** Manual check at 375 px: forms usable, buttons ≥ 44 px. Commit `feat: sign-up, sign-in and onboarding` via PR. (Google sign-in is verified in Task 10 once the OAuth client exists.)

---

### Task 8: Lesson service (path, start/resume, submit, finish)

**Files:**
- Create: `src/server/lesson-service.ts`, `src/app/actions/lesson.ts`
- Test: `tests/integration/lesson-service.test.ts`

**Interfaces:**
- Consumes: `toLocalDate`, `applyCompletion`, `displayStreak` (Task 2); `isCorrect`, `scoreLesson`, `Answer`, `AnswerKey` (Task 3); `PublicQuestion` (Task 4).
- Produces (all take the admin client and an already-verified `userId`; actions in `actions/lesson.ts` call `requireUser()` then these):
  ```ts
  type LessonStatus = 'locked' | 'available' | 'completed';
  type PathView = {
    levels: { number: number; title: string; units: { id: string; title: string;
      lessons: { id: string; title: string; status: LessonStatus }[] }[] }[];
    nextLessonId: string | null; doneToday: boolean; streak: number; xpTotal: number };
  type AnswerResult = { correct: boolean; correctAnswer: AnswerKey; explanation: string };
  type LessonSession = { attemptId: string | null; lessonId: string; title: string;
    mode: 'learn' | 'review'; questions: PublicQuestion[];
    answered: Record<string, { answer: Answer } & AnswerResult> };
  type LessonSummary = { correctCount: number; total: number; xpEarned: number;
    streak: { current: number; longest: number; increased: boolean } };

  getLearningPath(db, userId: string, now: Date): Promise<PathView>
  startLesson(db, userId: string, lessonId: string): Promise<LessonSession>      // throws 'lesson_locked'
  submitAnswer(db, userId: string, attemptId: string, questionId: string, answer: Answer): Promise<AnswerResult>
  finishLesson(db, userId: string, attemptId: string, now: Date): Promise<LessonSummary> // throws 'lesson_incomplete'
  ```
- Rules: lessons unlock in course order (first lesson available; each next one when the previous is completed). `startLesson` on a completed lesson returns `mode: 'review'`, `attemptId: null`, with the stored answers. On an in-progress attempt it returns it (resume). `submitAnswer` is idempotent: a repeat for the same question returns the first stored result unchanged. `finishLesson` sets `completed_at` with `update … where completed_at is null returning`; only the call that wins applies XP (`scoreLesson` in question order) and `applyCompletion` with `toLocalDate(now, profile.time_zone)`; a losing/repeated call returns the stored summary with `increased: false`.

- [ ] **Step 1: Write the failing tests** (sync content first in `beforeAll`):
  - new user: path has `l1-u1-lesson1` available, `lesson2` locked, `doneToday` false.
  - `startLesson('l1-u1-lesson2')` → throws `lesson_locked`.
  - session JSON (`JSON.stringify(session)`) contains no `"explanation"` and no `"answer"` keys before answering.
  - answer q1 correctly → `{ correct: true }`; re-submit q1 with a wrong answer → still `correct: true` (idempotent).
  - start again before finishing → same `attemptId`, `answered` has q1 (resume).
  - `finishLesson` before all answered → throws `lesson_incomplete`.
  - finish with 3/3 correct at `2026-12-05T15:00:00Z`, zone `America/Toronto` → `xpEarned` 45, streak `{ current: 1, increased: true }`; profile `xp_total` 45.
  - calling `finishLesson` again → `xpEarned` 45, `increased: false`, profile `xp_total` still 45.
  - next lesson finished same local day → XP added, streak stays 1, `increased: false`.
  - midnight: start lesson 3 at `2026-12-07T04:58:00Z` (23:58 Toronto on Dec 6), finish at `2026-12-07T05:01:00Z` (00:01 Dec 7) after completing on Dec 6 → streak counts for Dec 7.
  - `startLesson` on a completed lesson → `mode: 'review'`, `attemptId: null`, all 3 answered with explanations.
  - path after lesson1 → lesson1 `completed`, lesson2 `available`, `doneToday` true.
- [ ] **Step 2:** Run `npm run test:integration -- lesson-service`. Expected: FAIL.
- [ ] **Step 3:** Implement the service and thin server actions (`startLessonAction`, `submitAnswerAction`, `finishLessonAction`, each `requireUser()` first and passing `new Date()`).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: lesson service with server-checked answers, XP and streaks` via PR.

---

### Task 9: Lesson path and lesson player UI

**Files:**
- Create: `src/app/learn/page.tsx`, `src/components/PathMap.tsx`, `src/app/lesson/[lessonId]/page.tsx`, `src/app/lesson/[lessonId]/LessonPlayer.tsx`, `src/components/{CodeBlock,ChoiceList,ReviewAiPanel,FeedbackPanel,LessonSummary}.tsx`
- Test: `tests/e2e/lesson.spec.ts`

**Interfaces:**
- Consumes: `getLearningPath` (server component), `startLessonAction`, `submitAnswerAction`, `finishLessonAction` (Task 8).
- Produces: `CodeBlock({ code, selectableLines?: boolean, selectedLine?: number, onSelectLine?: (line: number) => void, highlightLine?: number })` — `<pre>`-style box with line numbers, `overflow-x: auto`, font size `var(--code-size)`; when `selectableLines`, each line is a `<button>` with `aria-label="Line N: <text>"` and min-height `var(--tap-min)`.

- [ ] **Step 1:** `/learn`: header with streak (🔥 N) and XP; a "Today's challenge" card when `doneToday` is false showing "3 questions · about 5 minutes" and a Start button for `nextLessonId`; the path as a vertical list of levels → units → lessons with locked/available/completed states (available lesson visually highlighted). Done-today state shows "Daily goal done ✓ — keep going" with the next lesson.
- [ ] **Step 2:** Lesson player: progress "Question n of 3"; renders by type — `ChoiceList` for choice types, `CodeBlock selectableLines` for `tap_bug`, `ReviewAiPanel` (mock assistant bubble "Here's your function!", Approve / Request changes, then reason choices) for `review_ai`; Check button disabled until an answer is chosen; after submit `FeedbackPanel` shows Correct/Not quite with the correct answer highlighted and the explanation, then Continue. On last question Continue calls finish and shows `LessonSummary` (score, XP earned, streak, "Back to path"). Review mode shows stored answers read-only.
- [ ] **Step 3:** Offline handling: if `submitAnswerAction` throws or the network fails, keep the chosen answer, show "Not saved — check your connection" with a Retry button; never advance until saved. Disable Check while a submit is in flight (prevents double taps).
- [ ] **Step 4: Write e2e test** `lesson.spec.ts` (fresh signed-up user):
  - `/learn` shows "Today's challenge" and "about 5 minutes".
  - complete lesson 1 answering correctly (answers read from the content YAML in the test) → summary shows "+45 XP" and streak 1; back on `/learn` lesson 2 is available and "Daily goal done" shows.
  - reload mid-lesson after answering q1 → resumes at "Question 2 of 3".
  - offline: `context.setOffline(true)`, click Check → "Not saved" visible, still on same question; `setOffline(false)`, Retry → feedback shows.
  - viewport 375×740 on a `tap_bug` question whose code has a 120-character line: `document.documentElement.scrollWidth <= 375`, the code box `scrollWidth > clientWidth`, each line button `boundingBox().height >= 44`, and a line button can be focused with Tab and chosen with Enter.
- [ ] **Step 5:** Run `npm run test:e2e -- lesson`. Expected: PASS. Manually time feedback on DevTools "Fast 4G": appears ≤ 500 ms.
- [ ] **Step 6:** Commit `feat: lesson path and lesson player` via PR.

---

### Task 10: Production setup and deploy

**Files:**
- Create: `.github/workflows/deploy-content.yml`
- Modify: `docs/setup.md` (production section)

**Interfaces:**
- Consumes: migrations (Task 5), `content:sync` (Task 6).
- Produces: live app at `https://<project>.vercel.app`.

- [ ] **Step 1:** Write `deploy-content.yml`: on push to `main`, `npx supabase db push` (linked to prod via `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROD_REF` secrets) then `npm run content:sync` with prod URL/service-role secrets.
- [ ] **Step 2:** Document and do (owner, in browsers): create Supabase project `codestreak-prod`; create Gmail account for the app, turn on 2-step verification, create an app password; in prod Auth → SMTP set host `smtp.gmail.com`, port 465, the Gmail address and app password, sender name "CodeStreak"; keep "Confirm email" **on**; set Site URL and redirect URL `https://<project>.vercel.app/auth/callback`.
- [ ] **Step 3:** Google Cloud: create a project, OAuth consent screen (External, app name CodeStreak, scopes email/profile/openid, publish to production), OAuth client (Web) with redirect URI `https://<prod-ref>.supabase.co/auth/v1/callback`; paste client ID/secret into Supabase prod → Auth → Google. Repeat redirect setup for the dev project so Google works locally.
- [ ] **Step 4:** Vercel: import the GitHub repo (Hobby), set the four env vars for Production; add GitHub secrets for the workflow.
- [ ] **Step 5:** Merge to main. Verify: workflow green; on a phone at the Vercel URL — sign up with email (verification email arrives from the Gmail account, link works), sign in with Google, onboarding, complete a lesson, streak 1 and XP shown; password reset email arrives.
- [ ] **Step 6:** Commit `chore: production deploy workflow and setup guide` via PR.
