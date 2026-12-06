# P6A: Calmer world icons

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Opus. **Branch**: `cycle/p6a-icons` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6B to P6E.

## Goal

At the opening camera over a grown village about twenty small icons float over the town at once: P4C's signs over buildings (a trouble held two game hours) and P4B's evening gap pins. Each is gentle; together they read as a dashboard laid over the picture and break the immersion P4 was about. The owner agreed to calm them (2026-12-05).

When this track is done the picture at the opening camera carries only the few icons that matter most, a nearby cluster reads as one mark, the rest show as the player looks closer or points at an area, and nothing the player needs is lost.

## What exists

- Signs (P4C): the rule `apps/client/src/render/signs.ts` (which troubles, held how long, `STATUS_PRIORITY`, fade in and out, hidden past 95 to 120 tiles, in photo mode and a tea break), drawn by `render/layers/overlays.ts` (sign sprites, `pickSign`, `setSignsQuiet`), the atlas `render/icons.ts`; the Status overlay still shows every bit.
- Gap pins (P4B): `apps/client/src/ui/GapTags.tsx`, `ui/gaps.ts` (the evening's gaps as glyph pins with their words on hover), the Hearth news line "N gaps this evening".
- The grown village fixture (`?debug&fixture=grown`): 18 gaps open and many signs, the worst case.

## Direction (the master's)

1. **A budget by distance**: at the opening camera (about 60 tiles) a handful of marks at most; more as the camera comes in (the closer camera of P6C goes to street level); every mark within a few tiles of the view's center shows.
2. **Rank, then group**: blocking troubles first (P4C's priority), then the newest and the ones nearest the center; neighbors within a few tiles merge into one mark with a small count, which opens up as the camera comes closer or the pointer rests on it.
3. **Gap pins likewise**: the evening's gaps rank by what the player can do about them now; the rest wait in the Hearth's line and show when the pointer rests over their area.
4. **Quiet transitions**: marks fade in and out as the budget changes; nothing pops; the Status overlay and the tea break behave as now.

## You own

- `apps/client/src/render/signs.ts`, the signs' part of `render/layers/overlays.ts`, `render/icons.ts`, `apps/client/src/ui/GapTags.tsx`, `ui/gaps.ts`, their tests; a pure ranking and grouping module (unit tested)
- shots `docs/build/screenshots/p6a-*`

## Tasks

1. **Before**: the grown village at the opening camera, at 30 tiles and at 12, by day and at dusk, with the count of marks on screen.
2. The budget, ranking and grouping on the signs; **direction check** in `docs/build/p6a-report.md` with the shots. Then the gap pins and the transitions.
3. Tests: ranking (blocking first), grouping (neighbors merge, a group opens closer in), the budget by distance, nothing lost (every mark reachable by coming closer or by hover).
4. **After**: the same shots and counts, a sheet.

## Acceptance criteria

- [ ] At the opening camera over the grown village at most a handful of marks, each worth its place; closer in, the rest appear; hovering an area shows its marks.
- [ ] No trouble or gap becomes unreachable; the Status overlay, photo mode and the tea break behave as before; `p4c` and `p4b` tests updated, not weakened.
- [ ] Typecheck, lint, unit tests pass; the e2e specs that read signs or gap pins pass alone.

## As built

- `apps/client/src/render/calm.ts` is the rule (pure, `calm.test.ts`): `markBudget`, `groupRadius`, `centerRadius`, `hoverRadius`, `rankMarks`, `groupMarks`, `calmMarks` (with an `inSight` test so only marks in the frame spend the budget). Signs use it in `render/layers/overlays.ts` (4 groups at least, blocking icons the first four of `STATUS_PRIORITY`, a second soft sprite batch for the counts from `COUNT_ICONS` in `render/icons.ts`); gap pins in `ui/GapTags.tsx` (`gapMarks`, `PIN_LEAST` 2, `PIN_DWELL_MS` in `ui/gaps.ts`; the slips on a tile spread among those on show).
- Hover: `Session.hoverSpot` (a signal of the pointer's ground point) and `Renderer.setHover` (the ground point and the sign under the pointer, to the overlays layer, opening after 0.3 s at rest).
- Counts over the grown fixture: 24, 14 and 6 marks at 60, 30 and 12 tiles before; 7, 9 and 6 after (`screenshots/p6a-counts.md`, `p6a-sheet.jpg`, the shots `p6a-before-*` and `p6a-after-*`, script `apps/client/e2e/p6a-shots.mjs`).
