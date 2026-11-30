# P4C: Signs over buildings

**Iteration**: P4 (`cycle-p4-quality-immersion.md`). **Wave**: parallel. **Branch**: `cycle/p4c-signs` (a worktree; first merge `claude/quirky-ramanujan-j4u3ow`).
**Runs alongside**: P4A to P4G.

## Goal

The owner, 2026-11-29: "When buildings progress in their levels, they have some strange flags that start appearing next to them ... it just looks really off. So we need to remove it." And: "When building doesn't have workers, or if there's some other notifications that a player should know about, we could use gentle icons over the actual buildings and stuff like this, rather than doing text notifications a lot." When this track is done, the level pole is gone, and a building's own lasting trouble shows as a small, soft sign floating over its roof, with no overlay chosen, that appears only once the trouble has lasted, fades when it is fixed, and never shouts.

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: Visual direction (the painted miniature), UI (paper and ink), Residents on screen (bubbles)
- `apps/client/src/render/icons.ts` (the atlas, `badge`, `STATUS_ICONS`, `IconSprites`), `render/layers/overlays.ts` (`statusIcons`, `shownStatusBits`, `STATUS_ORDER`, `STATUS_PRIORITY`, `ALWAYS_SHOWN`, `SITE_MARKERS`), `render/kitGeometry.ts`, `packages/art/src/kits/levelPole.ts`, `packages/art/src/specializedLevels.test.ts`
- `packages/sim/src` for `BuildingStatus` (the bits and what sets them)

## You own

- `apps/client/src/render/icons.ts`, the status signs in `render/layers/overlays.ts` (`statusIcons` and its helpers; leave the other overlays alone), `render/kitGeometry.ts` (the pole's call), `packages/art/src/kits/levelPole.ts` (delete) and its export in `packages/art/src/index.ts`, `packages/art/src/specializedLevels.test.ts`, their tests
- a new pure module for the signs' rules (`render/signs.ts` or beside the layer) with its test

Outside these paths: only small, necessary edits, listed in your report. P4B removes the matching per-building lines from the feed; P4A's peek card shows the words when the pointer rests on the building.

## Design (decided)

**The level pole goes.** `withLevelPole` is no longer applied (`render/kitGeometry.ts`); `levelPole.ts`, its export and its tests go; whatever passes the level to the kit as `params.pole` goes if nothing else reads it. R3H's level looks stay. Check that a specialized building at each level still draws as before minus the pole (the level looks test).

**Which troubles show, unasked.** A building's own trouble that the player can act on: no hands (`noWorkers`), an input missing (`missingInput`), shelves full (`outputFull`), no road (`noRoad`), no porters (`noPorters`), disrepair, a site waiting for materials or builders, no trees, no fields. Never `paused` (the player's own choice). The Status overlay keeps showing everything, as today.

**Only once it has lasted.** A sign appears after its trouble has held for two game hours (a site's waits: four), measured in sim ticks from the Mirror, not frames, so it never flickers through a passing gap between deliveries; it fades out over half a second when the bit clears. A building shows one sign at a time, its most pressing trouble by today's `STATUS_PRIORITY`; the Status overlay may still show two.

**Gentle.** About two thirds of today's badge size (0.62 to about 0.42 tiles), a paper disc with a thin ring in a muted tone (ochre for a wait, a soft brick for a blocker, never the alarm red), a simple ink glyph, a slow bob of a few centimeters on a long period (each building its own phase), a fade in over 0.6 s. Signs hide beyond the default camera's far distance (they read as noise from on high), in photo mode and during a tea break (the interface steps back), and on the endpaper map. By lamplight the paper is the paper the panels use at night, not a light source.

**Answered on hover.** The pointer resting on a sign or its building shows P4A's peek card (no work here: just make sure `pickEntity` returns the building when the pointer is over its sign).

## Tasks

1. Before shots of the grown village (`?debug&fixture=grown`) at the default camera and closer, by day and by lamplight, with and without the Status overlay; a specialized building at levels 1 to 3 with its pole (`p4c-before-*`).
2. Remove the pole.
3. The signs' rules as a pure function of the Mirror's buildings, a per-building "since" tick map and the current tick (which bit, when, and the fade), tested without a renderer.
4. Redraw `STATUS_ICONS` in the gentler style (keep the glyphs' meaning; the Status overlay uses the same atlas), the bob and fade in the sprites' shader or per-instance alpha.
5. Hit testing: the sign counts as its building for `pickEntity`.
6. After shots (`p4c-after-*`) and a check of the overlays layer's CPU cost in the grown village (`window.__qoti.layerCpu('overlays')` before and after; it must not grow by more than 0.1 ms a frame).

## Acceptance criteria

- [ ] No level pole on any building at any level; the specialized level looks test passes without it.
- [ ] With no overlay out, a building whose trouble has lasted two game hours shows one gentle sign; a trouble that clears within the two hours never shows; `paused` never shows; signs hide when zoomed far out, in photo mode and in a tea break.
- [ ] The overlays layer's frame cost grows by no more than 0.1 ms in the grown village.
- [ ] Before and after shots; typecheck, lint, unit tests pass.

## Notes

- Render only: no sim change, no new status bit. The bits are in `BuildingView.rt.status`.
- `ALWAYS_SHOWN` and `SITE_MARKERS` become the general rule above; keep `shownStatusBits` exported if tests use it, or update them.
- Ports for this checkout: client 5263, relay 8873.
