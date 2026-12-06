# P5F reports to the master

Newest last. Branch `cycle/p5f-homes`, from `claude/quirky-ramanujan-j4u3ow` at 15f45726.

## 1. Direction check (6b975c22)

- Shutters and laundry run in the world material from glow codes the kits write (6 and 7: open and
  shut leaves at a phase per window; 8: washing): no geometry rebuild, no per-building CPU. Shut
  leaves carry a diamond cut so a lit room shows through. Washing (the dressing's lines and the lines
  baked into grown gardens) goes out 7:30 to 9:30, comes in 15:30 to 18:00, none in rain, snow or a
  storm, fewer under cloud or fog, few in winter; homes take turns by day and by where the line
  stands; it lifts with `qGust`.
- Already in: doorsteps by season (pots, pumpkins and a sheaf, a wreath on the door and a lantern at
  midwinter), boots in the wet, toys, a swing and small washing for children, a bench and a pipe for
  elders, a handcart for four or more; weathering by age (moss on north slopes, grime at the wall's
  foot, ivy when old; age is the buildings raised after it, as the Mirror has no built tick). Yard
  pieces keep off the players' planters.
- Shots: `screenshots/p5f-direction-sheet.jpg`, `p5f-after-summer-{close,mid,yard}-*`, befores
  `p5f-before-*`.

## 2. Round two, on the master's answers (04c1963b, approved)

- Shutters now stay open through the lamplit evening and close as households go to bed, staggered
  22:00 to midnight (85% shut by 0:00, all in a storm, a third on a hot afternoon), opening 5:30 to
  8:00. Shut leaves sit on a seam (code 9) that burns warm at night round them, with the diamond.
- Washing: brighter cloth (whites, a red, a blue, a yellow, a green, a pink) and five or six pieces a
  line: a sheet, a striped shirt, a red dress, trousers, a shirt; with children a sheet, small shirts,
  a dress, socks and a striped shirt. The far level keeps one cloth a piece within its 40 triangles.
- Tests: `packages/art/src/homes.test.ts` (codes round-trip, a shuttered cottage's open, shut and seam
  codes at one phase per window and the same on a rebuild, washing coded and posts not, weathering by
  age and by the world's north, the rules by season, weather and household, seeded), and
  `apps/client/src/render/homes.test.ts` (shutters by the hour and storm, washing by hour, weather and
  season, wash days, still frame only on a visible step, the same shares on two seats, ages from the
  Mirror).

## 3. Done

Branch pushed (see the last commit). Everything from rounds one and two, plus:

- **The seam** round shut leaves is softer (0.55 of a pane's glow, a thinner rim) and dims with the
  share of rooms still lit at the hour, so it reads as light leaking, not a neon frame.
- **The dressing follows the season the picture shows** (`env.shown.season`): a photo or debug pin
  of midwinter now has its wreaths and lanterns (before, doorsteps followed the sim's calendar while
  the snow followed the pin). On the calendar both seats see the same.
- **Shots** (`docs/build/screenshots/`): `p5f-sheet.jpg` (before and after: a family yard at 13:00
  and dusk, the lane at 22:30, mid distance, along the lane with old homes beside new, autumn,
  midwinter, rain), `p5f-sheet-doorsteps.jpg` (doorsteps in each season, the lane at 23:45 shut for
  the night, the yard at bedtime), and every frame as `p5f-after-*` beside `p5f-before-*`. The
  autumn doorstep in the shot happens to draw no pumpkins (a 60% chance per home, seeded); the
  rules' shares are tested in `packages/art/src/homes.test.ts`.
- **Numbers** (grown village, software renderer, 1440 x 900):
  - Low at the opening camera, at rest: 84 draws, 382,875 triangles before and after (unchanged:
    Low draws none of the new rules, and the far levels gained nothing).
  - Medium at the opening camera, at rest: 200 draws before and after; 1,278,617 to 1,285,327
    triangles (+0.5%).
  - The dressing layer on Medium: street mid 5,943 to 9,746 triangles, street close 9,563 to
    15,345, along the lane 4,787 to 8,515 (budget 300,000); one draw, as before. Scene totals:
    mid 150 to 151 draws, 0.89 M to 0.93 M; close 174 to 175 draws, 1.43 M to 1.44 M.
  - v4-perf (street, village; low, medium): moving draws and triangles within noise of the base
    (street low 99 / 0.44 M to 97 / 0.43 M; street medium 127 / 0.72 M to 116 / 0.64 M; village
    medium 167 / 0.89 M both; the moving part samples only two to five frames in software, so the
    at-rest counts above are the ones to trust). At rest the frame settles to still/idle as before:
    shutters and washing change only when the hour steps (shares in sixtieths), folded into the
    light's own redraw.
- **Checks**: typecheck, lint, the build and the unit tests pass (1377 in art, content and render;
  the full `npm test`: 4575 passed, 3 skipped). No end to end spec covers the dressing or the kits; none was
  run.
- **Edits outside my paths**: `render/material.ts` (the homes patch; `vCloth` only for glow 5),
  `render/layers/buildings.ts` (the age reader), `render/kitGeometry.ts` (age params, weathering),
  `packages/art/src/geometry.ts` (`glowNow`; AO skips only lit glow below 5.5), kit parts
  (`parts.ts` shutters, `district.ts` and `grown.ts` ivy by age, `details.ts` and `yard.ts` washing),
  registry lines (`kits/index.ts`, `art/src/index.ts`), `apps/gallery/src/main.ts` (codes above 5
  never glow; shut leaves hidden), and the dressing test's setup (`env.shown.season`).
- Not done: no villager hangs the washing (P5E may look for `yard-washing-line` placements and the
  baked lines, both coded 8); the house (sandbox) kit does not weather.
