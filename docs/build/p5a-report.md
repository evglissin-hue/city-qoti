# P5A report to the master

Newest last.

## 2026-12-05: one row, whole coins, done

- **Branch**: `cycle/p5a-interface` (pushed; no PR).
- **One row**: the top bar is one 52 px row at 1250 to 2000 in both lenses. Left: town over valley, coins, rank badge, goal glyph. Middle: the lens strip, composed (label-over-figure columns capped at 8rem for the Ledger and 10rem for the Hearth; the four slim "Wanted" bars). Right: the sky dial (time over date and weather), one segmented speed control, the menu. The panels below move up.
- **Width ladder** (`ui/topbar/ladder.ts`, unit tested): words return in this order as the bar widens: "jobs" 1366, date and weather 1440, cover days and rank name 1600, valley and good icons 1700, flavor pips 1800, zoning words 1900, goal line 2000. These were measured against the grown village (`p5a-shots.mjs measure`). The goal's line could not fit with everything else before 2000 px. Its glyph and tooltip carry it below that, and so does the open Charter.
- **Cards**: as approved. Profit is in whole coins ("+69", "−18", one decimal under 10), with the exact figure on hover.
- **Shots**: `docs/build/screenshots/p5a-sheet-bar.jpg` (two rows against one row, at 1250, 1366, 1440 and 2000, Ledger by day and Hearth by lamplight). The two-row shots are kept as `p5a-tworow-bar-*`; the one-row ones are `p5a-after-bar-*`.
- **Checks**: typecheck, lint and client unit tests pass. `p2-topbar` passes at 1250, 1366, 1440, 1728 and 2000 in both lenses (one row, in order, no overlap, the strip within its room, nothing under the bar). `calm.test.ts` fails only when run from `apps/client`, because it reads a path relative to the repo root; it passes in `npm test` from the root.
- **Edits outside my paths**: `app/debug.ts` (`pinnedSkyHour`); `ui/panels/Thread.tsx`; `ui/panels/Day.tsx`; `businesses.test.ts`; `inspectors.test.ts`; `CHANGELOG.md`; `docs/spec/17-presentation.md`.
