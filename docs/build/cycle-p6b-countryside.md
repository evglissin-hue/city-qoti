# P6B: The land around the village

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Fable. **Branch**: `cycle/p6b-countryside` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6A, P6C to P6E.

## Goal

Beyond the houses the opening camera shows a large, flat, even green. The owner said "yes, go for it" (2026-12-05) to making it read as countryside: field boundaries of hedgerows and dry-stone walls, wildflower patches, a rock outcrop or a lone tree in a hedge, worn tracks between farms and the village. It is about visual taste first: apply yours, and keep the restraint P5C kept (the owner: "just don't overdo it").

When this track is done the land around a village reads as a lived-in English-ish valley seen from a hill: a patchwork with edges, texture and a few landmarks, quieter than the village and never cluttered.

## What exists

- The painted ground (`render/ground.ts`), the meadow carpet (`render/layers/meadow.ts`; P5D owns its sway, P5C added verges), nature scatter (`render/layers/nature.ts`: tufts, flowers, bushes, ferns, rocks, reeds; P5B's leaf-card bushes and hedgerows), crops and fields (P5C), the horizon and far hills (`render/layers/horizon.ts`), the forest (P5B).
- The sim owns the terrain, the trees and what is built; everything here is look only, from the Mirror through seeded hashes, and must give way wherever the player builds a road, a field or a building (the nature layer already rebuilds its chunks when the map changes).
- The opening camera on Low is what CI draws in software: keep Low within 10% of today's there.

## Direction (the master's)

Study the countryside around a model village and aerial photographs of old field systems; choose what earns its place:

1. **Field edges**: hedgerows with the odd hedge tree and dry-stone walls with a stile or a gate, drawn along a seeded patchwork that follows the terrain and keeps clear of the village (a band round it stays open, so building is never blocked by look-only clutter, and a wall gives way where a road or a building comes).
2. **Texture inside the fields**: some mown, some long grass with seed heads, a wildflower meadow or two, a few haystacks or hay rows in summer, the odd rock outcrop on stony ground.
3. **Tracks**: a few worn tracks from the village's edge out to farms and the forest, as P4's worn paths are drawn.
4. **Distance**: at the opening camera the patchwork reads as color and line, not objects; close up the pieces hold.

## You own

- A new countryside layer (for example `render/layers/countryside.ts`, one registry line) and its kit (`packages/art/src/kits/countryside.ts`, one export line), the ground paint it needs for tracks and field tones, their tests
- shots `docs/build/screenshots/p6b-*`

Not yours: the meadow's sway (P5D), the trees and the hedgerow's art (P5B's; you may place them), crops (P5C), water (P6D), wildlife (P6E), the sim.

## Tasks

1. **Before**: the opening camera over the grown village and a fresh hamlet, a field edge at 20 tiles and close, by day and golden hour, in summer and winter; Low and Medium numbers.
2. Prototype the field edges at the opening camera and at 20 tiles; **direction check** in `docs/build/p6b-report.md` with the shots. Then the rest, kept or cut by what the shots say.
3. Tests: placement (never on roads, plots, fields, water or the band round the village; gives way when the map changes; the same on both seats), budgets.
4. **After**: the same shots, a sheet, the numbers.

## Acceptance criteria

- [ ] The land around a village reads as countryside at the opening camera and holds up close; nothing blocks or clutters building.
- [ ] Medium within budget (up to 15% more triangles where it pays); Low at the opening camera within 10% of today's; at rest the still frame holds.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.
