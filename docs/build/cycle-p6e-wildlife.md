# P6E: Wildlife

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Opus. **Branch**: `cycle/p6e-wildlife` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6A to P6D.

## Goal

The valley's small life is butterflies, bees, fireflies, songbirds, ducks and dragonflies (C5E's critters) and farm animals in their pens. The owner said "wildlife too" (2026-12-05): larger, rarer creatures that make the land feel wild beyond the village.

When this track is done a player who looks at the forest's edge at dawn may see deer grazing, rabbits sit up in the meadows and dart for a hedge, a fox trots across a field at night, a heron stands in the river's shallows, and starlings wheel over the fields at dusk; all rare enough to be a small delight, never a zoo.

## What exists

- Critters (`apps/client/src/render/layers/critters.ts`, C5E): cosmetic, client-side, near the habitats that would draw them (`habitats.updated` scores per chunk; the sim's sightings still decide the Field Guide), seeded so both seats see the same; farm animals (`render/layers/animals.ts`, `kits/animals.ts`: sheep, cows, ponies, hens; P5E's dog).
- The Field Guide and its sightings (the sim's), seasons and the hour in the env, P5E's villagers (where folk walk), P5B's forest edge (`__qoti.forestEdge()`).

## Direction (the master's)

1. **Deer** at forest edges at dawn and dusk: a few grazing, heads up now and then, bounding back into the trees when folk come near.
2. **Rabbits** in meadows and field edges: hop, sit up, wash, dart into a hedge; more in spring.
3. **A fox** crossing open ground at night or at dusk, now and then.
4. **A heron** standing in the river's shallows by day, a slow step, a strike; flying off with slow wingbeats when disturbed.
5. **Starlings** at dusk over the fields: a murmuration, a flock that folds and turns, seeded so both seats see the same shape.
6. All of it looks only, seeded from the shared Mirror (habitats, tiles, the hour, the day), cheap: a moving layer drawn each frame at rest too, so it must stay small (a handful of animals near the focus, nothing far), and art in the farm animals' family.

## You own

- A wildlife layer (for example `render/layers/wildlife.ts`, one registry line) or an extension of `render/layers/critters.ts`, art for the new animals (`packages/art/src/kits/animals.ts` or a new kit, one export line), their tests
- shots `docs/build/screenshots/p6e-*`

Not yours: the Field Guide and the sim's sightings, the farm animals' and the dog's behavior, audio (never).

## Tasks

1. **Before**: a forest edge at dawn, a meadow by day, a field at night, the river's shallows, fields at dusk; close and at 20 tiles; Low and Medium numbers, the moving layers' cost at rest.
2. Deer and rabbits first, close and at 20 tiles; **direction check** in `docs/build/p6e-report.md` with the shots. Then the fox, the heron and the starlings.
3. Tests: placement by habitat and hour, seeded and the same on both seats, nobody inside a building or on water (but the heron in the shallows), the count near the focus kept small, flight when folk come near.
4. **After**: the same shots, a sheet, the numbers (the wildlife's cost at rest and moving).

## Acceptance criteria

- [ ] Deer, rabbits, a fox, a heron and starlings appear where and when they belong, rare enough to delight; both seats see the same.
- [ ] The wildlife's cost small at rest and moving; Medium within budget; Low at the opening camera within 10% of today's.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## As built

A new moving layer, `apps/client/src/render/layers/wildlife.ts` (one registry line), and its kit, `packages/art/src/kits/wildlife.ts` (one export line in `packages/art/src/index.ts`), with `wildlife.test.ts`. The layer plans who is where with `planWildlife`, a pure function of the Mirror's tiles (trees, water, roads, buildings, the tended fields), the shown hour, day and season, the focus and the preset, seeded with `hash2`, so both seats agree; the local clock only moves them. Deer (quiet forest edges, dawn and dusk), rabbits (meadows and grass by hedgerows or trees, by day, more in spring), a fox (a seeded run over open ground at night, seven half hours in ten), a heron (a river tile by the bank, by day) and a starling flock (over the nearest field at dusk, autumn and winter, three summer evenings in ten). Deer, rabbits and the heron flee from the sim's walkers. A seeded chance per day and per 24 tiles keeps them rare: deer on about half the mornings near a wood, rabbits on most spring days and a quarter of winter ones, the heron on two days in three. None on Low (it follows `QualityPreset.critters`); on Medium at most 4 deer, 5 rabbits, a fox, a heron and 90 starlings within 22 tiles of the focus. The near level is photo mode's 3.5 tiles, which P6C's street level will reach.

Edits outside the owned paths: `apps/client/src/app/debug.ts` (`__qoti.wildlife`, `wildlifeSpots`, `wildlifePlanned`, `wildlifeSkip`), the layers registry line, the art index export, `CHANGELOG.md`, `docs/spec/17-presentation.md` (an As built paragraph under Critters). Shots: `apps/client/e2e/p6e-shots.mjs`; numbers and sheets in `docs/build/p6e-report.md`.

