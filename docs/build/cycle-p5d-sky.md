# P5D: Sky and light, and the one wind

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Opus. **Branch**: `cycle/p5d-sky` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5A to P5C, P5E to P5H.

## Goal

The owner asked for more quality and richness (2026-12-04) and picked this idea: "Cloud shadows drifting over the valley, wind gusts rolling through the meadow and the treetops, low mist on the river at dawn, light shafts at golden hour, a rainbow after a shower, a clear moonlit night."

When this track is done the air over the valley has weather and time in it: the light moves (a cloud's shadow crossing the fields, a gust rolling through the grass and on into the trees), the hours have their own atmospheres (mist at dawn, shafts at golden hour, a starry moonlit night), and the weather leaves a moment behind it (a rainbow after a shower).

## What exists

- Lighting and time of day: `render/lighting.ts` (sun, sky colors, haze, the moon), `render/look.ts`, the post passes `render/post.ts` (bloom, the lens at rest, depth of field), the sky `render/layers/sky.ts` (clouds and stars on `env.clouds`, `env.staticTime`), the long view `render/layers/horizon.ts`, weather particles `render/layers/weather.ts` (rain, snow, falling leaves; a wind vector of its own), the light map `render/lightMap.ts` (lamps and windows), seasons and weather looks in the env (`render/env.ts`: `wet`, `fog`, `storm`, `overcast`, `dry`, `snowfall`).
- The meadow's sway (`render/layers/meadow.ts`): its own gust formula (a traveling sine at about 7.5 tiles a second), on `env.staticTime`, which holds still at rest (the still frame).
- The lean renderer's at-rest economy (`docs/spec/20-architecture.md`, Lean renderer; `render/renderer.ts` `drawLean`, `render/cache.ts`): at rest the static scene is drawn once and refined (V4A); a change of light is folded in without restarting, a change of view restarts; moving layers draw over it every frame.
- The contract: `render/wind.ts` (P5.0): `windUniforms(env)`, `WIND_GLSL`, `qGust(xz, t)`, `env.windDir`, `env.windGust`. **You own it now**: its feel, the env's wind as the weather changes (calm days, breezy days, storms), and moving the meadow onto it.

## Direction (the master's)

1. **One wind, seen.** Move the meadow's sway onto `qGust` so its gusts are the shared ones, keeping the meadow's look; tune the gusts so a gust is visible as a soft brightening wave rolling across the grass (blades bending show their lighter side) and on into the crowns (P5B binds the same function; tell them in your direction check what the gust looks like so the trees match). The weather sets the wind: still on calm mornings, a breeze most days, strong gusts in storms (`env.storm`).
2. **Cloud shadows.** Soft, large shadows drifting downwind across the valley on part-cloudy days (none under full overcast or a clear sky), darkening the direct light only. Mind the still frame: at rest the static picture is cached; let the shadows step like the light (folded in, never restarting the development) or drift only while the camera moves, whichever looks right and keeps rest free; never a full redraw every frame at rest.
3. **Mist.** Low mist pooling over the river and in hollows at dawn and after rain, burning off by mid morning; a thin evening mist in autumn.
4. **Light shafts at golden hour** through gaps in the trees and the haze, subtle (a painted look, not a game's god rays).
5. **A rainbow** after a shower in daylight with the sun behind the camera: rare, short, soft.
6. **A clear moonlit night**: the moon's light on roofs, treetops and water (a cool, gentle key), stars on clear nights; overcast nights darker. P5B reads the moonlight for its crowns: keep it in the env's lighting the way the sun's is.

## You own

- `apps/client/src/render/{wind.ts,lighting.ts,look.ts,post.ts}`, `render/layers/{sky,horizon,weather}.ts`, the sway in `render/layers/meadow.ts` (its look stays), the env's weather and wind fields in `render/env.ts` and the renderer's hook that fills them, new layers or passes for clouds' shadows, mist, shafts and the rainbow (one registry line each), their tests
- shots `docs/build/screenshots/p5d-*`

Not yours: trees and their material (P5B: they bind `qGust`), the ground's paint and volume (P5C), audio (never).

## Tasks

1. **Before**: the valley at the opening camera and mid at dawn, noon, golden hour, dusk and night, clear, part-cloudy, rain and after rain; the meadow moving (a short sequence of frames); Medium and a few High; Low at the opening camera; frame numbers moving and at rest.
2. The wind first (the meadow on `qGust`, shots of a gust crossing), then cloud shadows; **direction check** to the master with both. Then mist, shafts, the rainbow, the moonlit night.
3. Tests: the gust's math (`wind.test.ts`), the weather's wind (calm, breeze, storm), the cloud shadow's step at rest (the still frame folds, never restarts: a unit test on the change kind), the rainbow's conditions.
4. **After**: the same shots (`p5d-after-*`), a before and after sheet, the perf numbers moving and at rest.

## Acceptance criteria

- [ ] A gust is seen rolling over the meadow (and, with P5B, into the trees); cloud shadows drift on part-cloudy days; dawn mist, golden-hour shafts, a rare rainbow and a moonlit night read beside the befores.
- [ ] At rest the still frame holds and settles (`__qoti.stats().mode` reaches `idle`; the V4A refine tests pass); Medium within budget; Low at the opening camera within 10% of today's.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report. (The `v4a-refine` lamps test and `v4c-tea-break`'s 88 s fail in a software container the same way on `main`; run them on `main` and on your branch and report both, CI judges them.)
