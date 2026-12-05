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
