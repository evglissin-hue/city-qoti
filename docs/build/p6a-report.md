# P6A report

## Direction check (2026-12-05)

Branch `cycle/p6a-icons`. A pure rule, `apps/client/src/render/calm.ts` (unit tested in `calm.test.ts`), now picks which signs and gap pins show:

- **Budget by distance**: at the opening camera (60 tiles and out) 4 groups of signs and 2 of gap pins, more each step in, every mark at 16 tiles and closer. Only marks inside the frame spend it.
- **Rank, then group**: blocking troubles first (no road, disrepair, no hands, an input missing), then the newest, then the nearest the view's middle. Gaps rank the Ledger's (goods short, nothing on the shelf) before the Hearth's, then the newest evening. Neighbors within 1.5 to 6 tiles (by distance) merge into one mark with a small count (a paper tab on the sign's shoulder, a badge on the pin).
- **Always shown**: any group near the view's middle. **Opens**: a group under the resting pointer (0.3 s over its area, or on its mark or pin).
- **Quiet**: marks fade in and out (signs 0.6 s and 0.5 s as before, pins 0.5 s); hidden pins take no clicks or tab stops. The Status overlay, photo mode and the tea break are untouched.

Counts of marks on screen over the grown village (`docs/build/screenshots/p6a-counts.md`; the before rows counted signs drawn off screen too, so the before sign column was corrected by eye from the shots):

| Camera | Before: signs + pins | After: signs (groups) + pins |
|---|---|---|
| 60 tiles | 7 + 17 = **24** | 4 (1) + 3 = **7** |
| 30 tiles | 3 + 11 = **14** | 3 + 6 = **9** |
| 12 tiles | 0 + 6 = **6** | 0 + 6 = **6** |

Shots (day; dusk alongside): `docs/build/screenshots/p6a-before-60-day.jpg` / `p6a-after-60-day.jpg`, `p6a-before-30-day.jpg` / `p6a-after-30-day.jpg`, `p6a-before-12-day.jpg` / `p6a-after-12-day.jpg`.

Edits outside my paths (small, additive): `app/session.ts` (a `hoverSpot` signal and the pointer passed to the renderer), `render/renderer.ts` (`setHover`, not added to the `RenderApi` contract), `ui/village.css` (the pin fade and count badge).

Next: the sheet, the e2e specs that read signs and pins (`r2d-evening`), perf on Low, docs (CHANGELOG, `17-presentation.md`, As built).

## Done (2026-12-06)

- Branch `cycle/p6a-icons` pushed; the sheet is `docs/build/screenshots/p6a-sheet.jpg` (before and after at 60, 30 and 12 tiles by day; the dusk shots sit beside them). Counts: 24, 14, 6 marks before; 7, 9, 6 after.
- Fixed since the direction check: a group's count now sits on its own pin (it floated beside a pin spread sideways), and the slips on one tile spread among those on show only, so a group's pin stands on its tile.
- Checks: typecheck, `npm run lint`, client unit tests (1553, including 10 in `calm.test.ts`), `npm run build`, and `e2e/r2d-evening.spec.ts` alone (4 passed) pass. No other spec reads signs or pins.
- Perf: not measured with `v4-perf.mjs` (to save the shared budget). The change adds one instanced batch of count tabs (one draw, two triangles a group, only while a group shows) and draws fewer signs; no geometry elsewhere, and the at-rest behavior is unchanged (signs already kept the frame live while they bob; a resting pointer keeps it live 0.35 s more). Say if you want the Low numbers.
- Edits outside my paths: `app/session.ts` (`hoverSpot`, pointer to the renderer), `render/renderer.ts` (`setHover`), `ui/village.css` (pin fade and count badge), `ui/mocks/session.ts` (the stand-in carries `hoverSpot`), `CHANGELOG.md` (one line), `docs/spec/17-presentation.md` (one As built paragraph after P4C's).

## Round two, on the master's notes (2026-12-06)

- **Steadiness**: the rule takes the marks it showed last time (`CalmView.showing`). A group with one of them keeps showing one place past the budget's edge and 1.4 times past the middle's reach; ranking and grouping never read it (a first try that ranked shown marks first let two views chase each other, flipping every frame). Test: the view drifting back and forth by a tile and a half at 21 spots across the town; without the hold the shown set flipped on all 40 steps at five of them, with it at most once (`calm.test.ts`, steadiness).
- **Legibility**: the sign's count tab is drawn 1.5 times the sign's cell with a 44 px numeral (it was a 4 px digit at the opening camera); the pin badge is 16 px with a 0.72 rem numeral. Checked at 60 tiles at dusk, 1366 wide: `screenshots/p6a-after-60-dusk.jpg` (the "2" on the sign by the river, the pins' "2" and "3").
- **Low numbers** (`v4-perf.mjs village`, Low, 1440 x 900, held at 11:00): before (the integration branch) 107 draws, 0.42 M triangles; after 103 draws, 0.42 M triangles. Fewer signs drawn more than pay for the count batch.
- Checks again: typecheck, lint, client unit tests (12 in `calm.test.ts`) pass; `r2d-evening` passed alone before this round and nothing it reads changed shape.
