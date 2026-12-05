# P5G reports to the master

Newest last. Branch `cycle/p5g-moments`.

## Round three (after the master's second readability note)

Round two (`e3432813`) had already taken in most of the first note: the couple dressed (a flower crown and a posy; a buttonhole), walking closer and slower; petals in the air and a toss at the door; a drift of petals at the hall's door for the day; a brighter arch with satin bows; mid shots at 20 tiles. This round takes in the rest of the second note:

- **Wedding**: the hall's camera is raised above the roof (`p5g-after-wedding-hall.jpg`: the couple under the arch, the bride crowned, the friends round them, the petals). Arm in arm needs a rig motion we do not have, so they walk side by side, close. A veil was tried in round two and dropped: at the figures' size it read as a white board.
- **Baby**: bunting round three sides of the house plus a second string in two swags across the front, bigger pennants (round two). The debug pick now prefers a home with a cradle spot and the fewest trees in front of its door, though in the grown fixture it still lands on the same house. At 20 tiles the pennants read as a band across the front (`p5g-after-baby-mid.jpg`). Not done: bunting along a fence or gate (the Mirror does not say where a plot's fence runs).
- **Supper**: a wider table with a full white cloth hanging over every edge, benches set out so the cloth shows between the two rows of folk, and the spread drawn at every distance and bigger (golden loaves, pies, jugs, bowls of apples, pumpkins, the last sheaf tied with a red ribbon). The lantern strings overhead glow by the kit material's night light (`p5g-after-supper-dusk.jpg`, `-night`, `-mid`).
- **Snow**: the children wear a knit hat and a scarf in a bright wool (red, blue, gold, green, pink, orange, by a hash of their id) over or in place of their own, so they read on white; the snowmen are at a grown-up's height (round two). This adds `StagedPose.wearTint` (additive), and the agents layer now swaps a resident's own hat for any staged head piece and their own scarf for a staged one.

Shots: the same cameras, `docs/build/screenshots/p5g-after-*.jpg` and `p5g-before-*.jpg`; the sheet `p5g-sheet.jpg`.

Numbers (`apps/client/e2e/p5g-perf.mjs`, headless, draws and triangles only), Medium with a moment on at 16 tiles: wedding 157 draws and 0.71 M triangles (props 2,118, petals one draw); baby 148 and 1.04 M; supper 154 and 0.89 M (props 2,018); snow 151 and 1.03 M (862). Low at the opening camera: 124 draws, 0.67 M triangles, of which the moments layer is 518 (the fixture's real newborn's bunting); the total moves between runs with the live village (0.58 M last run). At rest the view settles to still.

Edits outside my paths since round two: `render/poses.ts` (`wearTint`), `render/layers/agents.ts` (the tint, and the hat and scarf swap).

Checks for round three: typecheck, lint, 4,559 unit tests and the build pass; end to end `c5e-seasons.spec.ts` and `village.spec.ts` pass (5 of 5) with the agents layer's changes.
