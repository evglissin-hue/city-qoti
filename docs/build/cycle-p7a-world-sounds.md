# P7A: Sounds for the world, and the street

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Opus. **Branch**: `cycle/p7a-world-sounds` from the integration branch after P7.0. **Wave**: one, alongside P7B to P7F.

## Goal

P5 and P6 filled the valley with life under a rule of no sound: dogs, sheep, cows and hens, children at their games, folk sweeping and beating rugs, deer, a fox, a heron and starlings. None of it makes a sound today, and the camera now comes down to 4.5 tiles while hearing still reaches 12. When this track is done, what you see is what you hear: a dog barks when its family comes home, hens fuss in the farmstead, children's laughter carries from the green, the heron croaks as it lifts off, and at street level your own little world closes in: footsteps on cobbles or snow, a cart's wheels and hooves, a door latch, two neighbors talking. Rare things stay rare, and nothing nags.

## What exists

- **Ambience** (`audio/scene.ts`, `audio/ambience.ts`, `audio/synth/ambience.ts`): 14 ids (anvil, birds, crickets, crowd, frogs, hammer, hearth, murmur, night-air, owl, rain, river, saw, wind), each recorded in M1 with the synth as fallback. `sampleScene` reads terrain, water, trees, buildings and patterns every 0.5 s, never residents or animals. `hearingRadius(zoom)` is `clamp(zoom * 0.5, 12, 48)`. Voices are capped at `MAX_VOICES` 8, shared with the town musicians. `cueAt(id, x, z)` plays a positioned one-off (the fireworks).
- **What is drawn**: P5E's doings (`render/doingPoses.ts`: sweep, laundry, tend, pipe, chat; children's tag, ball, rope, skip, hopscotch, snowballs, snowman), dogs (`render/layers/pets.ts`, 32% of households), farm animals (`render/layers/animals.ts`: sheep, cows, hens; their wander runs on local timers), P6E's wildlife (`render/layers/wildlife.ts`, `planWildlife`: deer, rabbits, a fox, a heron, starlings), critters (`render/layers/critters.ts`: songbirds, ducks, swans and the rest), the carts and the carrier, paths and their surfaces (`render/groundPaths.ts`, `render/ground.ts`), snow cover (`render/seasons.ts`).
- **P7.0** (the master): sound spots (`render/soundSpots.ts` to publish, `audio/spots.ts` to play), the `spot` track kind and its gates, a voice budget of up to 12, the file budgets.

## Direction (the master's)

1. **Sounds come from what is drawn.** Each layer publishes the sound spots of what it draws, from the plan it already uses (both seats share the plan; motion may differ a little, and sound is per seat). Rare things are as rare in sound as they are to see, and every one-off has a cooldown per key so a dog barks now and then, never on a loop.
2. **The list** (your draft; the direction check freezes it with the master):
   - Farm animals: sheep, a cow, hens fussing, a rooster at first light (05:00 to 07:00 only).
   - Dogs: a bark or two when the family comes home or someone passes the gate, a yip at play; rarer at night.
   - Children: laughter and calls by game (tag, ball, rope with its tick, hopscotch, snowballs), heard from about 15 tiles.
   - Doings: a broom, a rug beaten and washing wrung, a watering can, a close murmur when two neighbors chat.
   - Wildlife: the heron's croak and wingbeats when it lifts, a fox's bark on a night now and then, the starlings' rush as the flock turns, a twig snap when the deer bolt (rabbits stay silent).
   - Critters: ducks quacking, a swan's wingbeats; the visible songbirds raise the `birds` bed where they are.
   - The street: footsteps by surface (stone and cobbles, earth paths, grass, snow, a wooden bridge), cart wheels and hooves, a door latch.
3. **Street level.** Below about 20 tiles (P6C's street curve) hearing narrows with the zoom, to about 5 tiles at 4.5 (lower `hearingRadius`'s floor along the curve). Near sources come forward, and the valley-wide beds (wind, river, birds) settle back by a few dB. Footsteps play from the walkers nearest the camera (three at most), stepping in time with the walk cycle where cheap.
4. **Levels.** Spots sit within the beds around them (`spot` targets from P7.0); nothing sharp or startling; indoor sounds muffled like the musicians. The rain bed drowns small sounds as rain would.
5. **Cost.** The audio update stays under 1.5 ms; the voice budget holds; files load when their kind first comes within hearing.

## You own

- `audio/scene.ts`, `audio/ambience.ts`, `audio/synth/ambience.ts` (fallback synths for new ids where a synth is cheap; none is required), a footsteps module (`audio/footsteps.ts`)
- The sound-spot lines in `render/layers/pets.ts`, `animals.ts`, `wildlife.ts`, `critters.ts`, `render/doingPoses.ts` and the carts' layer, and their tests
- Your sound list and prompts (in the report), the listening log

Not yours: the spot plumbing and the engine (the master's), music and musicians (P7B to P7D), P5G's moments (P7D), P7E's birds (they publish their own spots), the tool and the files (the master generates and commits them).

## Tasks

1. **Before**: a listening log of a grown village by day, dusk and night, the street at 4.5 tiles, a winter morning, a farmstead: what plays today.
2. **The list** with prompts, lengths, loop or one-off and bands, in `docs/build/p7a-report.md`: the **direction check**. The master generates the first batch.
3. The spots in each layer, then street level and footsteps.
4. Tests: spots follow the drawn plan (a dog's bark only from its own door, at most once in its cooldown); the rooster only at dawn; children only where a game is drawn; hearing narrows along the street curve; the voice budget holds with a busy farmstead and a green full of children; the e2e audio spec passes, and again with `/audio/sound/` blocked (silence where there is no synth, no errors).
5. **After**: the same log, and the cost per update.

## Acceptance criteria

- [ ] Every sound on the frozen list plays where and when its thing is drawn, as rarely as it is seen.
- [ ] At street level hearing narrows and footsteps, wheels and latches come in; from afar the valley sounds as it did.
- [ ] Audio update under 1.5 ms; the voice budget and P7.0's file budgets hold.
- [ ] Typecheck, lint, unit tests, the audio e2e spec (with sounds blocked too) pass; the listening log in the report.

## As built (2026-12-07, before the takes)

- Every layer on the list publishes its spots (`pets`, `animals`, `doings`, `wildlife`, `critters`, `carts`, `footsteps`), each from a pure function over what the layer already draws, as `docs/spec/17-presentation.md` (Audio, As built P7A) says. Changes from the direction check: the hens and the rooster hang on farmsteads (the kit draws hens in every farmstead's yard; no pen keeps them), the two nearest yards' hens and the nearest rooster only, since farmsteads cluster; the beds keep their 12-tile sampling at the street and settle back instead (narrowing their square too silenced the birds and the market at 4.5 tiles).
- `audio/street.ts` holds the curve (equal to `input/camera.ts`'s, a test keeps them so), `streetHearing`, `spotRange` and `wetDamp`; `audio/footsteps.ts` the surfaces and the nearest walkers. The master's `spots.ts` `hearingRadius` still collects over 14 tiles at the street; the spots' own ranges close in, so only the reach of other tracks' spots is untouched (the direction check's ask 1).
- The 29 sounds are listed in `docs/build/p7a-report.md`; until their files land every spot is heard (`__qoti.audio.playing().spots`) and silent.
- Tests: `audio/worldSounds.test.ts`; e2e `p7a-world-sounds.spec.ts` (the grown village's street with `/audio/sound/` blocked) beside `audio.spec.ts`; the listening log script `e2e/p7a-listen.mjs`.
