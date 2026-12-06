# P6C: A closer camera

**Iteration**: P6 (`cycle-p6-quality.md`; P5's Common rules with P6's changes). **Model**: Opus. **Branch**: `cycle/p6c-camera` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P6A, P6B, P6D, P6E.

## Goal

P5 filled the streets with life (doings, games, weddings, dogs, washing, doorsteps), but the play camera stops 12 tiles out at 30 degrees or more, so most of it is tiny. The owner said "yes!" (2026-12-05) to a camera that comes down to street level.

When this track is done a player can roll the wheel in until they stand in a lane among the cottages, the view tilting toward the horizon as they come in, and watch the village go about its day, then roll back out to the familiar view, all smooth and inside the budget.

## What exists

- The camera (`apps/client/src/input/camera.ts`): FOV 30, play pitch 30 to 65 degrees (default 45), distance 12 to 320 tiles, smooth damping, clamped to the valley; photo mode's free camera (pitch 8 to 85, distance 3 to 420) shows the closer views are drawable. The rig, the follow-a-resident camera, the tea break's orbit (`app/teaBreakHost.ts`), the minimap's jump.
- The renderer's near detail and its levels (residents, buildings, trees, the meadow near the focus), the haze and fog (`render/lighting.ts`), depth of field at rest (`render/post.ts`), the still frame (`render/cache.ts`).
- The sky (P5D): the moon, stars and clouds mostly out of view at today's pitch.

## Direction (the master's)

1. **A zoom curve**: distance down to about 4 to 5 tiles, the pitch easing from the player's angle toward about 20 to 25 degrees as the camera comes in (a curve, not a step), back up as it goes out; a player's own tilt still works inside the curve's range. The sky and the far valley come into view at street level.
2. **Never inside things**: the camera stays above the ground and roofs (a clearance from the height of what is under it), and eases up rather than clipping.
3. **Near detail where it shows**: the full resident and building levels near the camera (the meadow and ground props round the focus moved to P6F on 2026-12-06); a soft depth of field and the haze tuned so the street reads as a miniature (the Painted Miniature's tilt-shift), sharp where the player looks.
4. **Inputs and helpers**: the wheel and keys, the follow camera and the tea break use the new range sensibly; a double-click or a key to come down to street level at a point is welcome if it feels natural.

## You own

- `apps/client/src/input/camera.ts` and its input, the follow camera's and the tea break's use of it, near detail and haze where the closer view needs them (`render/lighting.ts`, `render/post.ts`, level distances), their tests, the camera e2e specs
- shots `docs/build/screenshots/p6c-*`

Not yours: what the tracks draw (P5's and P6's layers), the sky's content (P5D's), audio (never).

## Tasks

1. **Before**: the closest play view today over a street, a play place and the green, by day, golden hour and night; frame numbers moving and at rest.
2. The zoom curve and clearance; **direction check** in `docs/build/p6c-report.md` with shots at 12, 8 and 5 tiles over a street. Then near detail, depth of field, inputs.
3. Tests: the curve (pitch by distance, monotone, the limits), clearance (never below a roof or the ground), the follow camera and the tea break inside the new limits; the e2e camera specs.
4. **After**: the same shots at the new close range, a sheet, numbers at street level on Low and Medium.

## Acceptance criteria

- [ ] The wheel brings the camera down to street level with the view tilting toward the horizon, smoothly, and back out; it never clips into the ground or a building.
- [ ] Street-level views on Medium within 300 draws and 3 M triangles (up to 15% more than today's closest view where it pays); Low within 10% at the opening camera; at rest the still frame holds.
- [ ] Typecheck, lint, unit tests pass; camera, tea break and follow e2e specs pass alone.
