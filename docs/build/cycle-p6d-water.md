# P6D: Water, second look

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Fable. **Branch**: `cycle/p6d-water` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6A to P6C, P6E.

## Goal

The river is one of the largest surfaces at every camera and still reads as a flat blue band. The owner said yes to a second look at the water (2026-12-05). It is about visual taste: apply yours.

When this track is done water looks like water in the Painted Miniature: it holds the sky and the banks in soft reflection, it visibly flows along the river's course, it foams where it meets stones, banks and piers, it is clear and shallow at the edges and deep in the middle, still ponds mirror a sunset, and lamps glow on it at night.

## What exists

- The water layer (`apps/client/src/render/layers/water.ts`, C3D-1): one surface at the water line over river tiles and banks, following the ground's shoreline; depth gradient, see-through shallows over sand, soft bank foam, moving ripples with sun glints; lamplight on the river at night (V2A, `lampWater`); the frozen river in winter with skaters (I3); floods (`render/layers/flood.ts`); puddles (V3A).
- Ponds: `Water.pond` tiles; P5H's duck pond kit uses a plain surface; P5C's pebbles on the river's sand.
- The still frame at rest (`render/cache.ts`): water's motion holds at rest like the meadow's unless it is a moving layer.

## Direction (the master's)

Study painted and miniature water (model railway resin water, Ghibli rivers, cozy diorama games):

1. **Reflection**: the sky's gradient and a soft, darkened, wobbling reflection of the banks, trees and buildings, cheap (a low-resolution mirrored pass, a screen-space reflection of the static picture, or a painted approximation): choose by what reads and fits the budget.
2. **Flow**: the river visibly flows downstream (a flow direction along its course from the water tiles' shape), with streaks and slow foam lines moving with it; ponds are still.
3. **Edges**: foam and wet darkening where water meets banks, stones, piers and P5C's pebbles; clear shallows; a little sparkle in sun.
4. **Light**: lamps and lit windows glow on it at night (the light map), golden hour lays a warm path across it; winter's ice and the skaters stay.

## You own

- `apps/client/src/render/layers/water.ts` and its shaders, a reflection pass if you add one (budgeted), the ponds' surfaces in their kits (P5H's duck pond: keep its look family), the wet edge of banks, their tests
- shots `docs/build/screenshots/p6d-*`

Not yours: floods' logic, the ground's paint beyond the wet edge, P5C's pebbles (place round them), audio (never).

## Tasks

1. **Before**: the river at the opening camera, at 20 tiles and close, a pond, a bridge, by day, golden hour, night and winter; Low and Medium numbers.
2. Prototype reflection and flow on the river at 20 tiles and close; **direction check** in `docs/build/p6d-report.md` with the shots. Then edges, light, ponds.
3. Tests: flow direction from the river's shape (downstream, continuous), a still pond, the reflection's budget, winter ice unchanged.
4. **After**: the same shots, a sheet, the numbers.

## Acceptance criteria

- [ ] Beside the befores, water reflects, flows, foams at its edges and catches the light by day and at night; ponds are still mirrors; ice in winter works as before.
- [ ] Medium within budget (up to 15% more where it pays); Low at the opening camera within 10%; at rest the still frame holds (the flow may step with the light, never a full redraw every frame at rest).
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## As built

- **Reflection, painted**: `apps/client/src/render/standMap.ts` keeps a 768 x 768 top-down standing map (trees, buildings and bridges by height, the foliage share, the ground above the water line), painted on the CPU from the Mirror; a change to the trees or the town repaints only the tiles round what differs (0.3 ms against 10.6 ms for the whole map), the ground or the water changing paints all of it, at most every 10 s. The water shader marches the mirrored view ray over it in eight taps and paints what it meets as a soft dark tone in the season's colors; the sky's gradient fills the rest. No second pass over the scene, no extra draws or triangles, the same moving or at rest. A mirrored render pass and a screen-space reflection of the kept picture were weighed and not built: the first doubles the scene's draws, the second exists only at rest.
- **Flow**: `courseLine` and `courseAt` (`layers/water.ts`) give every vertex its distance downstream along the smoothed centerline and its signed distance off it (`wcourse`); pale streaks slide downstream in those coordinates. The river flows on the running clock, at rest too (it is a moving layer; the kept picture is untouched).
- **Still water**: ponds, canals and water well off the course carry `still` 1: no flow, a faint ripple, a stronger mirror, a surface that closes over the bed.
- **Light**: a softer highlight, a calm warm path under a low sun, small winking sparks, lamplight read at three reaches. Finer bridge foam.
- **Cut**: drifting foam specks (litter at any size that showed); the old white glint squiggles; a wet darkening of the bank beyond what the ground already paints (the damp sand at the waterline reads well as it is).
- **Low**: the sky's gradient and one streak layer; no map, no sparks' cost beyond a hash.
- **Ice**: C5E's, untouched (the new terms stand down when frozen).
- **The duck pond** (`art/kits/cozy.ts`): the kit's water surface with a deeper middle.
- Tests: `layers/water.test.ts` (the course runs downstream and is continuous across chunks, a pond is still, the ice's gate), `standMap.test.ts` (what is painted where, the same map from the same valley, the tap budget).
- Shots: `docs/build/screenshots/p6d-*` (script `apps/client/e2e/p6d-shots.mjs`, which paints a bridge, a pond and a few bankside trees into its own Mirror, since the grown fixture has none); the report is `docs/build/p6d-report.md`.
