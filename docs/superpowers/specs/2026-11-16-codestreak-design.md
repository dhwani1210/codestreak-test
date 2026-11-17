# CodeStreak — Version 1 Design

**Date:** 2026-11-16
**Owner:** Dhwani Patel — solo build (DIGT1161 context)
**Sources:** `CodeStreak — App Summary.pdf`, `A+ Monsters - DIGT1161 Project Proposal.pdf`, and the design conversation of 2026-11-16.
**Status:** Draft for approval

Items marked **(our call)** were proposed by Claude and not explicitly decided by the owner; they can be changed.

---

## 1. Intent and why

AI assistants now write much of the code students submit. That code often looks right but hides bugs, missed edge cases, invented functions and security flaws. Courses teach writing code, not reviewing it, and students who practise alone lose the habit within weeks.

CodeStreak is a mobile-first, installable web app that builds a **daily habit of reviewing code**, especially AI-written Python, through 5-minute lessons. It borrows the habit mechanics that make apps like Duolingo addictive (a lesson path, instant feedback, XP, streaks, celebrations, reminders) and adds **study groups** with a shared streak and group leaderboard, because the target learner is motivated more by friends than by solo goals.

**Primary user:** CS students who know Python basics (loops, functions, basic data structures) and use AI coding assistants. They study in short gaps, mostly on their phone. Bootcamp grads and junior developers are secondary.

**Version 1 goal:** a working app that the owner, the instructor, classmates and other invited students can sign up for with real accounts and use daily. Final course submission: **4 April 2027**. Build 1 (all core features) runs **5 Dec 2026 – 30 Jan 2027**.

## 2. Goals, non-goals, anti-goals

### Goals (version 1)
1. Real sign-up with email + password, email verification and password reset.
2. A placement quiz that recommends a starting level (e.g. Level 3 for a fluent learner, Level 1 for a beginner).
3. A structured Python course (5 levels) delivered as short lessons on a visual path.
4. A daily lesson of 3 questions, answered by tapping or choosing — no code execution.
5. An explanation after every answer.
6. XP, personal streak with streak freezes, daily goal, celebrations, mistakes-review.
7. Study groups: create/join with invite code, shared group streak, who-finished-today, nudges, weekly group XP leaderboard.
8. Reminders: email for everyone, phone push notifications for those who installed the app.
9. Installable to the home screen (PWA) on iPhone and Android, with an in-app "how to install" guide.

### Non-goals (not in version 1)
- Native iOS/Android apps or app-store distribution (Apple's fee is a reason).
- Hearts / lives.
- Global leaderboards or leagues.
- Live AI generation of questions inside the app.
- Running code in the browser (sandbox) — proposal stretch goal.
- Languages other than Python.
- Admin screen for editing questions (possible later; see §5).
- Polished visual design — screens will be plain but tidy; a design pass with the frontend-design plugin comes later.
- GitHub sign-in, anti-spam/CAPTCHA, user-management admin tools.
- Instructor/class features.
- **Deferred by owner (2026-11-17):** email reminders, push notifications and production deployment. Version 1 is built and tested on localhost first (Plans 2–5); §5.8 and the production steps return later.

### Anti-goals (would be a failure even if it technically works)
- **Wrong answer keys.** A question that marks a correct answer as wrong destroys trust. Every question must be human-reviewed.
- **Punishing streaks.** The group streak must motivate, not shame — hence streak freezes, no hearts, and clear rules.
- **Leaking personal data.** Real accounts mean real emails; one user must never see another's answers or email.
- **Long sessions.** A daily lesson that takes much more than 5 minutes on a phone misses the point.

## 3. Constraints

- **Tech stack (from proposal):** Next.js (React, App Router, TypeScript), Supabase (Auth, Postgres, Row Level Security), Vercel hosting, GitHub. **Everything must stay free:** Vercel Hobby, Supabase free plan, Gmail, Google sign-in, no domain. Supabase free projects pause after ~1 week idle and have no automatic backups, so the plan includes a simple data-export script.
- **Email:** a dedicated Gmail account for the app sends all email (verification, password reset, reminders, nudges) via Gmail SMTP with an app password, configured as Supabase's custom SMTP and used by the reminder job. No domain is bought for version 1; switching to a domain + Resend later is a settings change only. Gmail allows about 500 emails/day.
- **Built with Claude Code**, starting from scratch. GitHub repo exists but is empty.
- **Process:** solo build. Short-lived branches and pull requests on GitHub, reviewed by the owner before merging; Definition of Done includes acceptance criteria passing, works at 375 px wide, and every new table has an RLS policy.
- **Non-functional targets (proposal §4.3):** WCAG 2.2 AA for core flows (tap targets ≥ 24 px, aim 44 px; contrast 4.5:1; keyboard usable; code readable by screen readers); code ≥ 14 px with visible line numbers, scrolling in its own box; Core Web Vitals "good"; answer feedback within 500 ms; answers retry on bad connections and partial lessons resume.
- **Privacy:** collect only email, username, time zone and learning activity. Secrets in environment variables only. Short privacy note at sign-up.
- **Course note:** the proposal said "public registration and real personal data are outside the initial MVP." Version 1 changes that; the owner should tell the instructor.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Rules (streaks, XP, answer checking) in server-side TypeScript with automated tests; questions authored as files in the GitHub repo and synced into the database on deploy. | Simplest to build and test; question review happens through pull requests, so every question is human-reviewed before going live. Only GitHub users can add questions. |
| B | Same rules; questions edited in an in-app admin screen with approval. | No GitHub needed for authors, but more to build and a weaker review record. |
| C | Rules inside Postgres (SQL functions); questions as files. | Strongest guarantees under heavy concurrent load, but harder to read, test and change; the app doesn't have that load. |

**Chosen: A.** It is designed to evolve: the app reads questions only from the database (so an admin screen can be added later without changing the rest), and all rules live in one isolated, tested module (so they can move into the database later if needed).

Platform choice: an **installable web app (PWA)** was chosen over a native/Expo app because iPhone distribution requires a US$99/year Apple Developer account, and over a plain website because it allows home-screen install and push notifications.

## 5. What has been decided

### 5.1 Accounts
- Two ways to sign up/sign in: **Continue with Google** (Supabase Google OAuth, basic name + email scopes only) and **email + password**. Email/password accounts must verify their email before use and can reset their password by email. Every account picks a unique **username** on first sign-in. If a Google account and an email/password account share an email address, they are the same user (Supabase identity linking).
- Time zone captured from the browser at sign-up, editable in settings. **(our call)**
- Group members see only each other's username, daily completion, streak and weekly group XP.
- Users can delete their account and data from settings. **(our call — good practice with real data)**
- Short privacy note shown at sign-up.

### 5.2 Course structure
**Course → Levels → Units → Lessons → Questions.** One Python course, 5 levels, each with 3–4 units, each unit ~4 lessons of 3 questions (~180–200 questions total). Levels 1–2 are written first; the rest filled in during Build 1. **(our call on sizes)**

| Level | Theme | Practises |
|---|---|---|
| 1. Read it | Predict the output | Variables, conditionals, loops, functions, lists, dicts |
| 2. Spot the bug | Classic Python mistakes | Off-by-one, `=` vs `==`, `is` vs `==`, mutating a list while looping, mutable default arguments, integer division, scope |
| 3. Break it | Edge cases | Empty input, `None`, zero, negatives, duplicates, wrong types, large input |
| 4. Don't trust the AI | AI-specific failures | Invented functions/imports, misused libraries, misleading comments, plausible-but-wrong logic |
| 5. Ship it safely | Pull-request-style review | SQL injection, `eval`, hard-coded secrets, slow nested loops, readability, approve vs request changes |

Each level ends with a **level test**; passing lets a learner skip ahead.

### 5.3 Question types (no code execution)
1. **Predict the output** — multiple choice.
2. **Tap the bug** — tap the faulty line.
3. **Pick the fix** — choose the correct change from 3.
4. **Find the breaking input** — choose the input that makes the code fail.
5. **Review the AI** — a mock AI assistant presents code; learner chooses Approve or Request changes, then the reason.

Every question has an explanation shown after answering. Answers are checked **on the server**; the correct answer is never sent to the browser before the learner submits.

### 5.4 Placement
After sign-up, a short placement quiz (~6–8 questions spanning levels 1–5) recommends a starting level. The learner can accept it or choose a lower level. Levels below the starting level count as unlocked; learners can always go back to review. **(our call on length)**

### 5.5 Daily loop and progress
- **Lesson path:** a visual map of the learner's lessons with the next one highlighted; one tap to start.
- **Lesson:** 3 questions, ~5 minutes. Instant correct/incorrect feedback (colour, sound, phone vibration where supported) + explanation.
- **Daily goal:** completing 1 lesson keeps the streak. "Keep going" lets learners do more lessons and earn more XP.
- **Resuming:** closing mid-lesson and returning the same day resumes at the next unanswered question.
- **Repeats:** replaying an already-completed lesson is review only — no XP or streak.
- **Bad connection:** a failed answer submit shows "not saved" and can be retried without losing place.
- **Mistakes review:** questions answered wrong reappear in later lessons.
- **Celebrations:** unit complete, level complete, streak milestones (7, 30, 100 days).
- **When new lessons run out (our call):** a learner who has finished every available lesson gets a daily **Practice** session (3 questions drawn from their mistakes, then mixed review of completed lessons). It counts for the daily goal and streaks and earns reduced XP. This prevents the streak from becoming impossible while content is still being written.
- **Level test (our call):** available from the path at any time for the learner's next level. ~8–10 questions; pass mark 80%. Passing unlocks the next level (skipping the rest of the current one). It counts as the day's lesson for streaks and earns XP on the first pass only. A failed test can be retried any time without penalty.
- **Course complete:** when a learner has completed every lesson and level test in the course, show a course-complete congratulations screen (celebration, total XP, longest streak, questions answered). Daily Practice continues afterwards so streaks can go on.
- **Placement limit (our call):** placement never recommends a level higher than the highest level that has published content.

### 5.6 XP and streaks
- XP per correct answer, plus a combo bonus for consecutive correct answers and a perfect-lesson bonus. Exact numbers left to the builder.
- **Personal streak** (from proposal acceptance criteria): becomes 1 on first completion or after a missed day; +1 if the previous local calendar day was completed; never increases twice on the same day. "Day" = the learner's time zone; server timestamps decide.
- **Streak freeze:** earned by keeping streaks (e.g. one per 7-day streak, hold at most 2); automatically used on a missed day. **(our call on earning rule)**

### 5.7 Study groups
- Sign-up is open to anyone with the link (owner decision); the link is shared only with the instructor and invited classmates/students.
- Create a group → get an invite code; join with the code. Max 5 members (proposal). A user may be in more than one group. **(our call)**
- Group page shows: group streak, a check mark for each member who finished today, group time zone, deadline, eligible roster, weekly XP leaderboard (resets weekly in group time zone).
- **Group streak rules (owner decision, replaces the proposal's "all members" rule):** a group day counts as *met* when **every eligible member except at most one** finishes a lesson within the group day (group of 2: both; 3: 2; 4: 3; 5: 4). The group streak goes up by 1 on each met day. **Pause once, then reset:** the first unmet day *pauses* the streak (it keeps its value and the group page shows it as at risk); if the next group day is also unmet, it **resets to 0**. A met day after a pause continues counting from the paused value. A group with only one member needs that member to finish (our call). Personal streak freezes do not affect the group streak.
- Other group-day rules from the proposal §4.2 stay: the group day uses the creator's fixed time zone; members who join become eligible from the next group day; the eligible roster is fixed at the start of each group day; duplicate submissions can't double-increment; server timestamps decide.
- **Leaving and ownership (our call):** any member can leave at any time; the group owner (creator) can remove members. A member who leaves or is removed stays on today's eligible roster (it is fixed for the day) and drops off from the next group day. If the owner leaves or deletes their account, ownership passes to the longest-standing member; the group time zone stays as it was. When the last member leaves, the group is deleted. Deleting an account removes the user from all groups.
- **Nudge:** a member can nudge someone who hasn't finished today; delivered as a push notification if installed, otherwise email. Limited to once per member per day. **(our call)**
- Non-members opening a group URL see a join prompt and no group data.

### 5.8 Reminders
- **Email** (the app's Gmail account) for all users who haven't finished today: an evening reminder in their time zone, e.g. "Your 12-day streak ends at midnight." Built first.
- **Scheduling (our call):** Vercel's free plan only allows daily cron jobs, so the hourly reminder job (to hit each time zone's evening) runs on Supabase's scheduler (pg_cron calling a function).
- **Sending limits:** Gmail allows about 500 emails/day, shared by verification, password reset, nudges and reminders. Google sign-in users need no verification email. Reminders are sent at most once per user per day and skipped for users who have already finished.
- **Push notifications** for users who installed the app and allowed notifications. Built after the core app.
- Users can turn each kind off in settings.

### 5.9 Installable web app
- Web app manifest and service worker so it can be added to the home screen and opens full-screen.
- An in-app "Install CodeStreak" guide with steps for iPhone (Safari → Share → Add to Home Screen) and Android.

### 5.10 Question content
- Each question is a file in the repository (e.g. YAML: level, unit, lesson, type, code, choices/lines, correct answer, explanation).
- Content drafting is part of the build plan (our call): Claude drafts questions in batches alongside development, staying ahead of where learners are; Levels 1–2 before launch.
- Drafted with Claude before launch; **the owner reviews every question by pull request** before it is merged.
- A validation script checks every file (required fields, the correct answer exists among choices, line numbers in range) and runs in CI.
- On deploy, a sync script copies questions into Supabase. The app reads questions only from the database.

### 5.11 Visual design
Plain but tidy for now. Colours, fonts and spacing live in one shared theme so a later design pass (frontend-design plugin) can restyle everything without changing behaviour.

### 5.12 Quality
- Automated tests for the rules module: streaks across midnight and two time zones, missed days, freezes, duplicates, group joins mid-day, XP.
- RLS tests: a second account cannot read the first account's rows.
- The proposal's accessibility and performance targets (§3) are checked in Build 2.

## 6. Left to the builder or still open

**Left to the builder:**
- Exact XP values and combo/perfect bonuses.
- Database schema, file/folder layout, testing libraries, UI component library.
- Reminder send time (e.g. ~8 pm local) and email wording.
- How mistakes-review chooses when a missed question reappears.
- Placement scoring rule that maps quiz results to a level.

## 7. How it gets built (owner decision)

- **Solo:** Dhwani builds everything with Claude Code. Every change is a small pull request on GitHub that Dhwani reviews before merging.
- **Scope of the plan:** Build 1, all core features, by 30 Jan 2027. Accessibility/performance/RLS hardening and extras follow in Build 2 per the proposal timeline.
- **Build order (our call):** project setup → accounts (Google + email/password) → one end-to-end lesson with saved results → lesson path, progress, XP, personal streak → placement quiz and level tests → groups, group streak, leaderboard, nudges → email reminders → PWA install + push notifications → remaining content.
