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

## As built

Written by the master from `docs/build/p6c-report.md` (the direction check, done, and rounds two and three, all on 2026-12-06).

- **The zoom curve** (`input/camera.ts`): the wheel comes down to 4.5 tiles (was 12), and the pitch eases from the player's angle toward 18 degrees at the nearest (the range is 9 to 30), a curve by distance, monotone both ways. Zooming aims at the cursor measured from where the screen's middle meets the ground, so zooming at the middle never drifts forward. The follow camera and the tea break use the new range.
- **Never inside things**: a clearance from the height of what is under the camera (ground, roofs, trees) eases the camera up instead of clipping, and a sight-line lift raises it until the line to the focus clears every roof between them (sampled every 0.4 tiles from a quarter of the way out, eased, capped at 1.3 times the distance). In a narrow lane behind a long roof the view tips steeply down; turning round brings it back. The gaze lifts by up to 65% of the camera's height as it stands, a raise included, with the focus kept within 11 degrees under the middle of the view, so a band of sky shows over the street (`liftHeight`).
- **Detail where it shows**: at street level the renderer shrinks the building, decor and tree detail distances by up to 60% along the zoom curve, in quarter steps (`renderer.ts` `applyStreetDetail`); standing inside the village no longer puts half of it inside Medium's full-detail distance (the play place went from 1.73 M triangles at rest in the first cut to 1.12 M).
- **Air and lens**: at street level by day the scene's haze leans 30% toward a pale air (`PALE_AIR`, `lighting.ts` `STREET_AIR`) and reaches its full depth at 200 tiles; the rim hills seen from low fade toward the same air, each ridge paler than the one before (`horizon.ts`), golden hour stays warm and night mixes nothing in. The moving frames' tilt-shift band is centered on the focus's screen height (`LeanFrame.setTiltCenter`, 0.2 to 0.8), at a close strength of 0.45; at rest the lens is by depth.
- **Chimney smoke** (`layers/effects.ts`): close in it climbs half as high, is up to 1.9 times as wide, leans further, follows P5D's one wind and breaks into puffs sooner; the wide views are unchanged.
- **Numbers** (Medium, grown village, 5 tiles against the old closest view at 12 tiles, at rest): street 142 draws and 0.51 M triangles (was 158 and 0.99 M), play place 197 and 1.12 M (194 and 1.28 M), green 173 and 0.55 M (186 and 1.29 M); round three drew nothing new. Low at the opening camera is unchanged (123 to 124 draws in the track's runs; nothing changes at 60 tiles).
- **Checks**: typecheck, lint and the unit tests passed on the track (the camera's tests cover the curve, the clearance and the sight line); `p6c-camera.spec.ts` and `v4c-tea-break.spec.ts` pass alone, and in the master's full end-to-end run on the integration branch.
- **Not done**: a "come down here" key (the wheel and the follow camera were enough); a darker night silhouette for the rim hills.

Edits outside the owned paths: `render/batch.ts` (`topOf`), `render/layers/buildings.ts` and `render/layers/index.ts` (the layer's `topOf` and its type), `render/look.ts` (`tiltFor`'s close ramp), `render/post.test.ts` (one distance), `CHANGELOG.md`, `docs/spec/17-presentation.md` (the Camera section).
