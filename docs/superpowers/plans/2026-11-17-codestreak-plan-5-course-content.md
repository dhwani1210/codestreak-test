# CodeStreak Plan 5 — Course Content Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fill the 5-level course to about 180–200 questions, add level tests for Levels 3–5, and verify every answer key, so learners can practise daily for weeks.

**Architecture:** Content-only. Each task adds one unit (4 lessons × 3 questions) or one level test as YAML in `content/python/`, validated by `npm run content:validate` and synced to dev with `npm run content:sync`. No app code changes unless a content type exposes a validator gap (then fix the validator with a test first).

**Spec:** §5.2 (levels), §5.3 (question types), §5.10 (content review), anti-goal "wrong answer keys".

**Before executing:** Plans 2–4 are on the branch (head f342e55). Execution batches units by level (Ruling AA): Task A = l1-u2 + l1-u3; B = l2-u2 + l2-u3; C = l3-u1..3; D = l4-u1..3; E = l5-u1..3; F = Task 14. Owner review: every batch is a commit the owner reads; the reviewer subagent must run every predict_output and breaking_input snippet with `python3` and reason through every tap_bug/pick_fix/review_ai key.

## Global Constraints

- Python 3 only; no code needs to run to answer. Every lesson exactly 3 questions; each unit uses at least 4 of the 5 question types; review_ai questions frame code as written by an AI assistant.
- Phone-friendly: code ≤ 12 lines, lines ≤ 60 characters where possible.
- Explanations: 1–2 sentences, state *why*.
- No ambiguity: exactly one defensible answer; distractors plausible but clearly wrong once understood.
- IDs: `l<level>-u<unit>-lesson<n>`, question ids `<lesson-id>-q<n>`; level tests `level-test-<n>`.
- Answer-key verification evidence (command + output or reasoning) goes in each task's report as a table, one row per question.
- Run `npm run content:validate && npm test && npm run content:sync` after each task. Commit on the worktree branch only.

## Course map (units to add)

| Level | Units (existing → add) |
|---|---|
| 1 Read it | l1-u1 (done) → **l1-u2** strings & slicing, **l1-u3** dicts, sets & comprehensions |
| 2 Spot the bug | l2-u1 (Plan 2) → **l2-u2** scope & closures, integer/float division and rounding, **l2-u3** exceptions & control flow mistakes |
| 3 Break it | **l3-u1** empty / None / zero inputs, **l3-u2** types, duplicates, large inputs, **l3-u3** off-by-one at boundaries & unicode |
| 4 Don't trust the AI | **l4-u1** invented functions, methods and imports, **l4-u2** misused libraries (datetime, json, random, re), **l4-u3** misleading comments and plausible-but-wrong logic |
| 5 Ship it safely | **l5-u1** injection & `eval`/`exec`, **l5-u2** secrets, paths and unsafe defaults, **l5-u3** performance & readability, approve vs request changes |

That is 13 new units × 12 = 156 questions + 24 existing lesson questions (Plan 1 + Plan 2) + level tests 2–5 at 12 each (48) + placement (8) = **236 questions in total** (180 in lessons).

## Review Focus

1. **Wrong keys:** every predict_output/breaking_input executed; mismatch is Critical.
2. **Version-specific behaviour:** no question whose answer differs between Python 3.9 and 3.13.
3. **Security questions teach the safe fix** (parameterised queries, `secrets`, `pathlib` resolution), not just "bad".
4. **Difficulty ramps within a level** (unit 1 easiest).
5. **No duplicate concepts** across units.

---

### Tasks 1–13: One unit each

For each unit in the course map, in order (l1-u2, l1-u3, l2-u2, l2-u3, l3-u1, l3-u2, l3-u3, l4-u1, l4-u2, l4-u3, l5-u1, l5-u2, l5-u3):

**Files:** Create `content/python/lessons/<unit>-lesson{1..4}.yaml`; Modify `content/python/course.yaml`.

- [ ] **Step 1:** Draft 4 lessons × 3 questions on the unit topic following Global Constraints.
- [ ] **Step 2:** Verify every key (run snippets in a temp dir outside the repo with `python3`); record the verification table in the report.
- [ ] **Step 3:** `npm run content:validate` → `Content OK: …`; `npm test` → PASS; `npm run content:sync` → `Synced … questions`.
- [ ] **Step 4:** Commit `content: <unit id> <unit title>`.

### Task 14: Level tests (12 questions each) and placement refresh

**Files:** Create `content/python/level-tests/level-{3,4,5}.yaml`; Modify `content/python/placement.yaml` if any placement question now duplicates a lesson question.

- [ ] Validator change (test first): level tests need **at least 8** questions (sessions sample 8 at random — Plan 2 Ruling J). Extend `level-test-2.yaml` to 12 questions and draft `level-3/4/5` with 12 each, covering the level's units → verify keys → validate/test/sync → commit `content: level tests 3–5`.
- [ ] Manual check on localhost: a perfect placement now recommends Level 4 (placement covers levels 1–4); passing the Level 5 test from Level 4 unlocks Level 5.
