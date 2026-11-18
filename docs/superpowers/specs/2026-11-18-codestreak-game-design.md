# CodeStreak — Game Design Pass ("Bug Hunt")

Supersedes `2026-11-18-codestreak-visual-design.md`, which the owner rejected on 2026-11-18. Owner feedback, verbatim: "there is no option to switch light and dark mode and I didn't like the design and colors. It should be fun and feels like a game but you are actually studying."

## Concept
You are a **bug hunter**. The course is a quest through **5 worlds**, one per level, each with its own colour. Lessons are stops on a winding trail, and catching a bug earns XP.

The mascot, **Bugsy**, is an original inline-SVG ladybug made of simple shapes. Bugsy shows up in a few places:
- cheering on celebrations;
- on empty states;
- next to the "Start" bubble on the current lesson.

The tone is playful but never in the way of studying. Code and questions stay perfectly readable, and the fun lives in the frame around them: HUD, path, feedback and celebrations.

It must look original. Map-style paths, XP and streaks are genre mechanics, but there are no owls, no green-on-white Duolingo look and no copied layouts.

## Theme switch (required)
- **Placement:** a theme control in the top bar on every signed-in page, plus a "Theme" row in Settings.
  - The top-bar control is one icon button that cycles Light → Dark → System. Its accessible name is "Theme: Light", "Theme: Dark" or "Theme: System".
  - The Settings row is a 3-option radio group: Light / Dark / Match device.
- **Storage:** the choice is saved in `localStorage` under `codestreak-theme`, wrapped in try/catch, and applied as `data-theme="light|dark"` on `<html>`.
- **Before paint:** a tiny inline script in the root layout `<head>` applies the theme so there's no flash. It must be compatible with this Next.js version; read `node_modules/next/dist/docs` for script/head guidance.
- **System:** with no `data-theme` set, follow `prefers-color-scheme`.
- **Signed-out pages** (login, signup) follow the stored choice too.

## Tokens
Define them on `:root`, override them under `:root[data-theme="dark"]`, and also under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) … }`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-bg` | `#F5F3FF` lilac | `#15122B` night | page |
| `--color-surface` | `#FFFFFF` | `#211D3F` | panels, tiles |
| `--color-text` | `#1E1B3A` | `#F4F2FF` | text |
| `--color-muted` | `#5B5778` | `#B4AFD6` | secondary text |
| `--color-border` | `#E3DEFA` | `#352F63` | tile outlines |
| `--color-primary` | `#6D28D9` grape | `#8B5CF6` | main buttons (white text) |
| `--color-primary-depth` | `#4C1D95` | `#5B21B6` | button "3D" bottom edge |
| `--color-xp` | `#F59E0B` gold | `#FBBF24` | XP gem, stars |
| `--color-streak` | `#F97316` flame | `#FB923C` | streak flame |
| `--color-freeze` | `#38BDF8` ice | `#7DD3FC` | frozen streak chip and note |
| `--color-correct` / `-depth` | `#16A34A` / `#15803D` | `#22C55E` / `#15803D` | correct |
| `--color-incorrect` / `-depth` | `#E11D48` / `#9F1239` | `#FB7185` / `#BE123C` | wrong |
| `--world-1..5` | `#10B981` `#0EA5E9` `#8B5CF6` `#EC4899` `#F97316` | lighter variants | world colours |

- Text on any coloured fill must reach ≥4.5:1. Add `-text` variants where a colour is used as text (e.g. dark gold text for XP on light).
- **Code listings** use a dark "console" card in both themes: bg `#1B1834`, text `#EDEBFF`, gutter `#8E88C0`. Code stays the calm centre of the screen.

## Type
- **Rubik** for all UI text (one family, variable `--font-rubik`): 700 for headings, HUD numbers and buttons; 400 for body and question text; 500/600 for emphasis. Rubik is wider than the previous Fredoka/Lexend pair, so check headings, buttons and the 320px width for overflow.
- **JetBrains Mono** for code only.
- Load both via `next/font/google`, using the documented Tailwind v4 variable pattern (`--font-*` mapped in `@theme inline`).
- Scale: 14 / 16 / 18 / 22 / 28 / 44.

## Components
- **Buttons:** chunky, 14px radius, with a 4px solid bottom edge in the `-depth` colour. On press they move down 2px (`:active`) and the edge shrinks.
  - Primary is grape; secondary is a white or surface tile with a border-depth edge.
  - Tap targets are ≥48px.
- **Top bar HUD,** sticky on signed-in pages:
  - two pill chips: 🔥 streak in flame and ⚡ XP in gold with a visible "XP" label (e.g. "⚡ 135 XP"). There is no separate freezes chip;
  - **Frozen streak:** when the learner missed at least yesterday but held freezes keep the streak alive (`isStreakFrozen(state, today)` in `src/rules/streak.ts`), the streak chip turns ice (`--color-freeze` tokens, ❄️ instead of 🔥), its accessible text reads "Streak: N days — frozen. Do a lesson today to keep it.", and /learn shows the same message as a note under the header. The freeze count stays in the chip's screen-reader description ("You have N streak freezes.") and in the /learn freezes explanation ("You have N freezes.");
  - then the nav: Learn / Groups / Settings, the theme button and Sign out.
  - On phones the nav moves to a **bottom tab bar** with icons and labels: Learn, Groups, Settings.
  - Keep the existing accessible names and sr-only text that tests use.
- **/learn path = world map:**
  - Each level is a **world banner**: a full-width rounded tile in its world colour, showing "World N" plus the level title, and the progress "x of y lessons".
  - Under the banner, lessons are **big round stones** (64px circles with a 6px depth edge) in a **zig-zag** (offset left/centre/right in a repeating pattern), joined by a dotted trail.
    - Completed: filled world colour with a ★.
    - Current: world colour with a pulsing ring (reduced-motion: static ring), a "Start" speech bubble and Bugsy beside it.
    - Available: white with a world-colour edge.
    - Locked: grey with 🔒.
  - The lesson title shows as a label under each stone.
  - The visible status words must stay where tests need them ("Available", "Completed ✓", "Locked"). They can be small, but must be visible.
  - The level test appears at the start of a locked world as a **"Skip ahead" chest tile**.
- **Today card:** a big quest card at the top: "Today's quest", a progress ring or bar, and a big Start button.
- **Lesson / session:**
  - A **progress bar** across the top fills per question, in world colour, with a ✕ back to path.
  - Answer choices are chunky tiles with a depth edge; the selected one turns grape-tinted with a grape edge.
  - After Check, a **feedback sheet** slides up from the bottom:
    - green "Nice catch! +XP" with a ✓ badge, or red "Not quite" with the explanation;
    - the Continue button sits inside the sheet.
    - Motion is answer-triggered and reduced-motion safe.
  - Correct: a small bounce on the tile. Wrong: a short shake.
  - Tap-the-line code uses the dark console card. The selected line is highlighted in gold, the correct line green and a wrong pick red. Tags sit on their own row under the line and never cover code.
- **Lesson summary / celebrations:**
  - The XP count rolls up, the streak flame grows, and CSS confetti bursts (≤1.2s; none under reduced motion).
  - Unit, level and course complete get a trophy card with Bugsy.
  - Course complete is the biggest moment: a trophy, "Course complete!" and stats tiles.
- **Groups:**
  - The group page header is a **team banner** with the group streak flame.
  - The roster shows avatar circles (initials on world colours) with ✓ done or 💤 not yet.
  - The leaderboard is a podium for the top 3, then a list.
  - The Nudge button is a small 👋 chip-button.
- **Settings:** grouped rounded tiles, including the Theme radio group.
- **Empty states:** Bugsy with one line of direction and a button.

## Motion
- Everything is user-triggered: button press, feedback sheet, tile bounce/shake, celebration confetti, XP roll-up.
- The only ambient motion is the current-lesson ring pulse.
- Everything respects `prefers-reduced-motion`.

## Constraints
- Visual and theme only. No server, data or logic changes beyond the theme preference (client-only). Do not change the meaning of any rule or copy.
- Keep every accessible name, role, `data-testid`, route and asserted string; grep `tests/e2e` before renaming anything. Typecheck, lint, unit, build and the full e2e must stay green.
- No new runtime deps beyond next/font. Emoji and inline SVG only for illustrations.
- Quality floor:
  - ≥4.5:1 text contrast in both themes and visible focus rings;
  - 320px wide with no horizontal scroll;
  - the bottom tab bar must not cover the page's own sticky action or content (safe area plus padding).
