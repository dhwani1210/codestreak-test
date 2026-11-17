# CodeStreak Plan 4 — Settings, Account and Install Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A settings page (username, time zone, sound), account deletion and "download my data" for learners, an owner backup-export script, and an installable app (manifest, icons, minimal service worker, install guide). Reminders and push notifications are **out of scope** (owner decision, 2026-11-17).

**Architecture:** Settings changes go through server actions using the service-role client (clients have no profile write grants since Plan 1's fix wave). Account deletion is one security-definer function that leaves all groups (reusing Plan 3's `leave_group` for ownership transfer) and then the server deletes the auth user (cascades remove the rest). Installability uses Next's metadata `manifest` route plus a small hand-written service worker that only caches the app shell — no offline lessons.

**Tech Stack:** As before. No new dependencies (icons generated as PNG files committed to `public/icons/`).

**Spec:** §5.1, §5.9 (install), §3 (backups). Push/email reminders (§5.8) deferred.

**Before executing:** Plans 2 and 3 are on the branch (head d3aab38); re-read `src/server/profile-service.ts`, `src/server/group-service.ts`, `src/app/learn/page.tsx`, `src/lib/feedback-fx.ts`.

## Global Constraints

- Localhost only; fix-forward migrations; RLS rules as before.
- Username rules unchanged (`^[a-z0-9_]{3,20}$`, unique); time zone validated with `isValidTimeZone` and stored canonicalised (`new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone`) — this also fixes Plan 1's deferred "offsets/aliases stored raw" finding, including in onboarding.
- Changing time zone never re-dates past completions; a change that moves "today" backwards cannot grant a second streak increment (streak rules already guarantee this — keep a test).
- Account deletion: requires typing the username to confirm; runs `evaluateGroup(now)` for each of the user's groups first (so deleting their history can't rewrite unevaluated group days), then leaves every group (ownership transfer per Plan 3), then deletes the auth user; signs out; shows "Your account has been deleted". Privacy note text returns to "You can delete your account at any time in Settings."
- Data export: JSON download of the user's own profile, attempts, answers, sessions, mistakes, group memberships (no other users' data, no answer keys for questions the user never answered).
- Owner backup script `scripts/export-data.ts`: dumps every table to `backups/<timestamp>/<table>.json` using the service-role key; `backups/` is git-ignored; refuses to run if `NEXT_PUBLIC_SUPABASE_URL` doesn't contain the dev ref unless `--allow-any-project` is passed.
- Install: web app manifest (name "CodeStreak", short_name "CodeStreak", `display: standalone`, theme/background colours from theme tokens, 192/512 PNG icons + maskable), apple-touch-icon, service worker registered only in production builds **and** on `localhost` when `NEXT_PUBLIC_ENABLE_SW=true`; `/install` page with iPhone (Safari → Share → Add to Home Screen) and Android (Chrome menu → Install app) steps; `/learn` shows a dismissible "Install CodeStreak" card on mobile browsers not already in standalone mode.
- UI rules as before. Commit on the worktree branch only.

## Review Focus

1. **Deleting a group owner:** groups they owned survive with a new owner; groups where they were alone are deleted — Task 3 test.
2. **Export privacy:** export for user A contains nothing about user B even when they share a group — Task 4 test.
3. **Username change collision** maps to `username_taken`, not a 500 — Task 1 test.
4. **Service worker never caches authenticated HTML or server-action responses** (only `/_next/static/*`, icons and the manifest) — Task 5 test.
5. **Backup script safety:** running it with a non-dev URL and no flag exits non-zero without writing files — Task 4 test.

---

### Task 0: Plan 3 carry-overs

**Files:** `src/components/{GroupRoster,GroupCard,GroupManage}.tsx`, `src/app/globals.css`, `src/app/groups/[groupId]/page.tsx`, `src/rules/group-streak.ts`, `src/server/group-service.ts`; Tests `tests/unit/group-streak.test.ts`, `tests/integration/group-leave.test.ts`, `tests/e2e/groups.spec.ts`

- 375 px: roster rows and group names wrap (`min-width: 0; overflow-wrap: anywhere` / `flex-wrap`); e2e at 375×740 with a 20-char username and a 40-char unspaced group name asserts `scrollWidth <= 375`.
- A missed day with streak 0 does not pause (no "At risk" next to "Group streak: 0"); unit test.
- Progress line reads "N of M done · K needed".
- `todayStatus` roster gains `active: boolean`; Nudge hidden for members who left today.
- Leave confirm for the last member says the group and its streak will be deleted.
- Integration test: authenticated client calling `rpc('join_group')` gets 42501.

- [ ] Failing tests → fix → GREEN (full gate) → commit `fix: plan 3 carry-overs`.

---

### Task 1: Settings page

**Files:** Create `src/app/settings/page.tsx`, `src/components/SettingsForm.tsx`; Modify `src/server/profile-service.ts` (`updateSettings`), `src/app/actions/profile.ts`, onboarding (canonical tz); Test `tests/integration/profile.test.ts`, `tests/e2e/settings.spec.ts`

**Interfaces:** `updateSettings(db, userId, input: { username?: string; timeZone?: string }): Promise<{ ok: true } | { ok: false; error: 'username_taken' | 'username_invalid' | 'timezone_invalid' }>`; sound on/off uses Plan 2's `localStorage['codestreak:muted']`.

- [ ] Failing tests (rename, collision → `username_taken`, `asia/kolkata` stored as canonical, invalid tz rejected; e2e change username and see it on the group page) → implement → GREEN → commit `feat: settings page`.

### Task 2: Install support

**Files:** Create `src/app/manifest.ts`, `public/icons/*`, `public/sw.js`, `src/components/{InstallCard,RegisterSW}.tsx`, `src/app/install/page.tsx`; Modify `src/app/layout.tsx` metadata; Test `tests/e2e/install.spec.ts`

- [ ] Failing e2e (manifest served with required fields and icons reachable; `/install` shows both platform guides; install card hidden when `display-mode: standalone` is emulated) → implement → GREEN → commit `feat: installable app and install guide`.

### Task 3: Account deletion

**Files:** Migration `20261119000000_delete_account.sql` (`prepare_account_deletion(p_user_id)` calling `leave_group` for each active membership); Modify profile service/actions, settings page, `PrivacyNote.tsx`; Test integration + e2e

- [ ] Failing tests (Review Focus 1; deleted user can't sign in; their attempts are gone; wrong confirmation text → error) → implement → GREEN → commit `feat: account deletion`.

### Task 4: Data export and owner backups

**Files:** Create `src/app/settings/export/route.ts` (GET, `requireUser`, `Content-Disposition: attachment; filename=codestreak-data.json`), `scripts/export-data.ts`, npm script `data:export`; Modify `.gitignore` (`backups/`); Test integration + unit

- [ ] Failing tests (Review Focus 2 and 5; export contains the user's attempts) → implement → GREEN → commit `feat: data export and owner backup script`.

### Task 5: Service worker caching rules

**Files:** Modify `public/sw.js`; Test `tests/e2e/install.spec.ts`

- [ ] Failing test (Review Focus 4: with the SW active, fetch `/learn` twice while signed in → second response is not served from SW cache; `/_next/static` asset is) → implement → GREEN (full gate) → commit `feat: safe service worker caching`.
