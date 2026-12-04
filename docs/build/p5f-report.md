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

## 2. Round two, on the master's answers (in progress)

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
