# CodeStreak — Visual Design Pass

Owner instruction (2026-11-17): "start the frontend design … Don't ask for my opinion … Create it yourself." No approvals expected, so this doc records the decisions for later review.

## Subject, audience, job
- **Subject:** daily practice in *reviewing AI-written Python*: reading code, spotting the buggy line, approving or requesting changes.
- **Audience:** CS students, mostly on phones, 5 minutes a day, often between classes.
- **Primary job of the UI:** get the student into today's lesson in one tap, keep code perfectly legible, and make the streak feel worth keeping.

## Design idea
The visual language comes from **code review on paper**: a printed listing, a reviewer's highlighter, and diff green and red. The one bold element is the **learning path drawn as a commit graph**. A vertical branch rail has a node per lesson, and each level is a labelled stretch of the branch. Everything else stays quiet.

## Tokens
| Token | Light | Dark | Role |
|---|---|---|---|
| `--color-bg` (paper) | `#F3F5F2` | `#12161B` | page |
| `--color-surface` | `#FFFFFF` | `#1A2027` | code listings, panels |
| `--color-text` (ink) | `#16202A` | `#E6ECEF` | text |
| `--color-muted` | `#56616B` | `#9AA6B0` | secondary text (≥4.5:1 on bg) |
| `--color-border` (rule) | `#CBD3D0` | `#2C353E` | rules, outlines |
| `--color-primary` (review blue) | `#1E5BD8` | `#7FA6FF` | actions, links, current node |
| `--color-highlight` (marker) | `#FFD84D` | `#F2C230` | streak, selected line, XP, always with ink text on top |
| `--color-correct` (added) | `#1E8A4F` | `#4CC38A` | correct, done nodes |
| `--color-incorrect` (removed) | `#C23A3A` | `#FF7A7A` | wrong |
Plus tinted backgrounds `--color-correct-bg` / `--color-incorrect-bg` (diff-row tints).

**Type**
- **Atkinson Hyperlegible** for all UI text. It was designed to tell apart easily confused glyphs (I/l/1, O/0), which matters when the job is reading code.
- **JetBrains Mono** for code only.
- Both are loaded with `next/font/google` and exposed as `--font-sans` and `--font-mono`.
- Scale: 14 / 16 / 20 / 26 / 40. Body is 16/1.5, and headings are bold with tight leading.
- The streak number is the only large display type (40).

**Radius hierarchy:** buttons 10px, panels 14px, code listings 8px, nodes are circles. Shadows are none, except a 1px rule plus a 2px offset "pressed" edge on primary buttons (a tactile tap target).

## Layout
- Single column, left-aligned, max-width 640px, with a 16px gutter on phones. Desktop gets the same column, centred, with more air.
- **/learn:** the streak header comes first. It shows the streak number set on a highlighter swash, with freezes and XP as plain text beside it. Today's action button follows, and then the commit-graph path.
  ```
  [ 5 ] day streak       Freezes 2     XP 905
  ┌ Continue: Sets and lookups ┐
  │
  ● Loops and range          done
  ● Functions and returns    done
  ◉ Lists and dicts          ← next (blue ring, larger)
  ○ Strings and numbers
  ┊ Level 2: … (locked: dashed rail, hollow grey nodes)
  ```
  - Levels are a heading on the rail, and units are small muted subheads.
  - Status is shown by node style plus visible text: "Done", "Up next", "Locked".
- **Lesson:**
  - The prompt sits above a listing. The listing is a white surface with a line-number gutter, as in a diff.
  - The selected line gets a marker-yellow background. The correct line gets a green left bar and green tint, and a wrong pick gets a red tint.
  - Choices are full-width rows with a visible radio.
  - Feedback reads like a review comment, with a coloured left bar and a "Correct" or "Not quite" title.
  - The action button is sticky at the bottom on phones, above the safe area.
- **Group:** the streak is shown the same way as on /learn, and the roster is a plain list with rules (not cards). The leaderboard is a list with XP right-aligned in tabular figures.
- **Celebration:** the one orchestrated motion, a highlighter sweep (scaleX 0 to 1, 500ms) behind the main line. It respects `prefers-reduced-motion`.

## Principles
1. Code is the hero of every lesson screen. Nothing competes with the listing.
2. Colour carries meaning: blue means act, yellow means yours/selected/streak, green and red mean review outcome. No decorative colour or gradients.
3. Rules and spacing do the structuring. The roster, leaderboard and settings use no card grids.
4. There is one bold move, the commit-graph path. Everything else is restrained.
5. Avoid template tells: no all-caps eyebrow labels, no middle-dot meta strings, no '→' on buttons, no mono for non-code labels, no gradients.
6. Quality floor:
   - Every state is readable in light and dark, with ≥4.5:1 text contrast.
   - Focus rings are visible (2px primary, 2px offset).
   - Tap targets are ≥44px.
   - Pages work at 320px with no horizontal scroll.
   - Reduced motion is respected.

## Constraints for the build
- Visual only. Keep every accessible name, role, `data-testid`, route and visible string that tests rely on. The full test suite (unit, integration, e2e) must stay green.
- `.sr-only` stays.
- No new runtime dependencies beyond next/font.
