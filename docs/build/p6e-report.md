# P6E report: wildlife

## Direction check (2026-12-06)

- **Deer and rabbits are in**, a new moving layer `render/layers/wildlife.ts` with its kit `packages/art/src/kits/wildlife.ts` (the farm animals' family: soft blobs, parts moved by instance matrices). Where they are is a pure, seeded plan from the Mirror (tiles, hour, day, season, the focus) so both seats match; the local clock only moves them.
- **Deer** keep to quiet forest edges (trees within 3 tiles, none overhead, no road or building within 4) at dawn and dusk, two to four with now and then a fawn; they graze, lift their heads, and bound for the trees when a walker comes within 3 tiles. On the grown fixture they graze the wood's edge by the river meadow, not the village grove (the edge-dawn camera, `forestEdge()`, sits in the grove, so its mid shot is honestly empty).
- **Rabbits** sit about meadows and grass by a field's hedgerow or the trees, by day, more in spring; they hop, sit up tall, wash, and dart into cover when folk come within 2.5 tiles. The heron is in too (first look: it stands in the river's shallows in the meadow shots).
- **Cost**: counts follow the critters' preset (none on Low, so Low is untouched; Medium at most 4 deer, 5 rabbits, a fox, a heron), a few instanced draws near the focus only. Before numbers: village Medium 158 draws, 0.87 M moving; Low 103, 0.36 M. After numbers come with the done report.
- **Close-ups** use photo mode's free camera (3.5 tiles), standing in for P6C's street level: the play clamp is 12 tiles, so the shots' "close" (7) draws at 12.

Shots (befores `p6e-before-*`, afters `p6e-after-*`): `edge-dawn-close|mid`, `meadow-day-close|mid` (a rabbit and the heron), `near-deer`, `near-rabbit`.
Next: the fox, the heron's strike and flight, the starlings at dusk, then the numbers and the sheet.

## Done (2026-12-06)

All five are in: deer, rabbits, a fox, a heron and starlings, each where and when it belongs, seeded from the shared Mirror and shy of passing folk. Since the direction check: the fox (a seeded run over open ground at night, there and back about every minute and a half, on seven half hours in ten), the heron's slow step, strike and flight, the starlings (a dense flock that stretches, folds and turns over the nearest field at dusk in autumn and winter), deer moved out from under the canopy (no tree overhead, a road or building no nearer than 5 tiles), pointed ears and a slimmer neck on the deer, rabbits a little larger and warmer.

**Sheets**: `docs/build/screenshots/p6e-sheet-before-after.jpg` (the same cameras before and after: the forest edge at dawn, a meadow by day, the river by day, a field at night and at dusk in autumn) and `p6e-sheet-near.jpg` (deer, a rabbit, the fox, the heron at photo mode's 3.5 tiles). Every shot is `p6e-before-*` and `p6e-after-*`; the field shots run with `&season=autumn&day=3`.

**Numbers** (`v4-perf.mjs`, `QOTI_PRESETS=low,medium QOTI_HOLD=1 QOTI_FIXEDRES=1`, software renderer, held at 11:00 so rabbits and a heron are out):

| Scene | Preset | Moving draws, triangles before | after | Idle ms before | after | Rest frames still / idle / sample after |
|---|---|---|---|---|---|---|
| village | low | 103, 0.36 M | 104, 0.37 M | 38.5 | 40.1 | moving only (Low has no still cache) |
| village | medium | 158, 0.87 M | 160, 0.87 M | 61.1 | 63.1 | 19 / 53 / 10 |
| street | low | 80, 0.34 M | 83, 0.37 M | 45.1 | 45.8 | moving only |
| street | medium | 134, 0.77 M | 136, 0.76 M | 45.0 | 56.8 | 18 / 57 / 8 |

The layer's own triangles (`__qoti.layerTriangles().wildlife`, the village at 30 tiles): **0 on Low** at every hour (it follows the critters' preset, so the Low differences above are run to run noise), 730 on Medium at 11:00 (rabbits and the heron), 2,008 at dawn (four deer, five rabbits), 2,458 at dusk in autumn (deer, rabbits and 90 starlings). At most nine instanced draws when every kind is out, usually two to four. At rest the frame settles to idle on Medium (the rest columns), the wildlife drawing in the idle pass like the critters.

**Checks**: typecheck, lint, the unit tests (`wildlife.test.ts`: hours, the same plan on both seats, deer at the edge and nobody on water or in a building but the heron in the river, the count near the focus and none on Low, rarity, wandering on open ground, folk noticed) and the build pass (the full unit run: 506 files, one contract list gained `wildlife` among the moving layers). End to end, alone on free ports: `c5e-seasons` (the critters, photo mode, a resting valley drawing idle frames) and `determinism`, 12 passed.

**Edits outside my paths**: `apps/client/src/app/debug.ts` (`__qoti.wildlife()`, `wildlifeSpots()`, `wildlifePlanned()`, `wildlifeSkip(seconds, hold)`), one line in `render/layers/index.ts`, one export line in `packages/art/src/index.ts`, `CHANGELOG.md`, an As built paragraph in `docs/spec/17-presentation.md`.

**Notes for the master**: the close-ups need photo mode (the play clamp is 12 tiles), so P6C's street level is where the near level shows. Photo mode appears to hold the moving layers still, so `p6e-shots.mjs` finds an animal first and enters photo mode after. In the software renderer the wildlife's clock crawls (a frame a second), hence `wildlifeSkip`.

## Second round, on the master's notes (2026-12-06)

- **P6C merged** (`origin/claude/quirky-ramanujan-j4u3ow` into this branch; one `CHANGELOG.md` conflict, both sides kept). The close shots now use the play camera at 4.5 tiles (the fox at street level by the lamps, the rabbit, the heron); only `near-deer` keeps photo mode, for a higher look over the wood's edge. The wildlife does not cull by `env.detailDistance` (only the legs drop beyond 45 tiles of the camera), so street level's shorter detail distance hides nothing.
- **The deer, a modest pass** (the finer make is P6G's later): a rounder barrel of three overlapping blobs with a darker back, a pale belly, a pale muzzle, a darker eye, legs thicker to the knee, then a slim shank.
- **Mid shots where they are**: `p6e-after-mid-deer.jpg` (16 tiles: a herd and a fawn on the river meadow by the wood) and `p6e-after-mid-heron.jpg` (13 tiles: the heron standing in the shallows by the fisheries, by day). Both are on `p6e-sheet-near.jpg` with the close-ups.
- **Rarer**: a seeded chance per day and per 24 tiles of land now gates each kind, and only one herd shows at a time. Near a given focus with a forest edge, a meadow and a river in reach (the unit test valley, Medium, 200 days): deer at dawn on **49% of mornings** (2.9 when out), rabbits on **85% of spring days** and **28% of winter days** (one or two groups, 3.7 to 4.0 rabbits when out), the fox planned on **68% of night half hours** (and on screen for about 15 seconds of each minute and a half), the heron on **64% of days**, starlings on **25% of summer evenings** (every autumn and winter dusk). A unit test holds deer between 20% and 65% of mornings and rabbits at six or fewer.
- Because of that, the fixture's own spring day 2 has no deer by the wood and the edge and meadow afters show rabbits and the heron only; the close and mid shots of the deer and the heron use a later day's plan (`__qoti.wildlifeSkip(0, undefined, days)`, debug only, which the shot script steps through until the animal is out).
