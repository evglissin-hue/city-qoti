# P5E: A living village

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Opus. **Branch**: `cycle/p5e-village-life` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5A to P5D, P5F to P5H.

## Goal

The owner asked for more richness (2026-12-04) and picked this idea: "Villagers doing small things by the hour that you see rather than read: sweeping a doorstep, hanging laundry on fine mornings, chatting over a fence, an old-timer on a bench, children's games you can recognize, snowball fights in winter; dogs walking with their owners. All of it comes from the game state both players share, so you both see the same thing."

When this track is done a village street at any hour has folk doing something you recognize, without a word on screen, and the village reads as lived in between the buildings.

## What exists

- The agents layer (`apps/client/src/render/layers/agents.ts`): draws the residents in the sim's agent frame (outdoors only: a resident inside a building is not in the frame, `packages/sim/src/view/agents.ts`), with walking, carrying, hopping, working (four work motions by trade: `look.work`, 1 dig, 2 stir, 3 sweep), sitting on benches and seats (R2), talking and nodding in pairs, waving to people they know, the festival's dance, clap and play (P4F's rig, `MOTION` in `packages/art/src/materials.ts`: talk 16, wave 17, waveStill 18, sit 19, dance 20, clap 21, play 22; `AgentAnim` in `packages/sim/src/constants.ts`). Bubbles (V2), a lamplit rim at night.
- The sim's outings (`packages/sim/src/systems/residents/outings.ts`): children play at play places and near home, leisure, visits, strolls, the evening round (R2).
- The contract (P5.0, `render/poses.ts`): a pose provider stages residents (`pose`), and with `extras` draws residents the sim has indoors as figures outdoors (the agents layer appends them to the frame; the same provider poses them). Registry: `render/poseProviders.ts`, one line. Priorities: festival 0, P5G's moments 10, **yours 20**.
- The Mirror: residents (`ResidentView`: stage, household, home, job, traits, partner), households, buildings, the tick, the season and weather; `agentsLayer().positionOf(id)` for where a resident is drawn.
- Farm animals (`render/layers/animals.ts`, `kits/animals.ts`: sheep, cows, ponies, hens), critters (`render/layers/critters.ts`: butterflies, bees, fireflies, songbirds, ducks, dragonflies).

## Direction (the master's)

1. **Doings by the hour** (a provider `doings`, priority 20, in its own file): who does what comes from the shared state through seeded hashes (resident id, household, the sim's hour and day, season, weather), so both seats see the same.
   - At home, with `extras` (residents the sim has indoors whose day allows it: an elder or a young child at home in daytime, a grown-up before work or after it): sweeping the doorstep, hanging laundry on a fine morning (with P5F's laundry line where there is one), tending a pot or a window box, a pipe on the doorstep at dusk. They step out of the door and back in, never popping into place in view.
   - Outdoors already (in the frame, idle): chatting over a fence or at a gate in twos and threes, an old-timer on a bench with a pipe or a newspaper, children's games you can recognize at play places (tag that chases, a ball passed, hopscotch on a chalked grid, a skipping rope), snowball throws and a snowman being built in winter, umbrellas or hoods in the rain.
   - Keep it believable: a handful at a time in a village view, more on fine evenings, fewer in rain and at night.
2. **New motions and held props** where needed: a reach up (laundry), a throw (snowballs, a ball), a skip, a puff; props (a broom, a basket, laundry, a ball, a pipe, an umbrella, a newspaper) as small instanced meshes attached in the agents layer. Extend the rig's motion set in `packages/art` (additive ids).
3. **Dogs**: some households keep a dog (seeded by household): it trots beside its owner on a walk, waits at the door, flops in the sun, sleeps on the step at night. A pets layer of its own following `positionOf`, a dog kit in `kits/animals.ts` in the same family as the sheep and cows (a few breeds and coats).

## You own

- `apps/client/src/render/doingPoses.ts` (the provider) and its registry line, additions in `render/layers/agents.ts` for props and the new motions (additions, not rewrites; P5G adds a provider too, in its own file), `render/layers/pets.ts` (one registry line)
- `packages/art/src/materials.ts` (`MOTION` and the resident's vertex motion: additive), `packages/art/src/rig.ts`, props in `packages/art/src/kits/residents.ts`, a dog in `kits/animals.ts`, their tests
- shots `docs/build/screenshots/p5e-*`

Not yours: the festival's and the moments' providers, P5F's laundry lines and doorsteps (use them where they stand), the sim (no sim change: everything derives from the shared Mirror), audio (never).

## Tasks

1. **Before**: a residential street at 8:00, 13:00, 18:00 and 21:00 by day and dusk, a play place with children, a bench, a winter street with snow, a rainy street; close (6 tiles) and mid (20 tiles); Medium; the agents layer's cost (`__qoti.layerCpu('agents')`) and triangles.
2. The provider with two doings (sweeping with `extras`, chatting over a fence) and one game, close and mid; **direction check** to the master with the shots. Then the rest, props, motions and dogs.
3. Tests: the provider (who is chosen, seeded and the same for the same Mirror; nobody posed into a building or the river; extras step out of their own door), the new motions' ids, the dog's placement rules.
4. **After**: the same shots (`p5e-after-*`), a before and after sheet, the agents layer's cost (within 30% of today's in the grown village) and triangles.

## Acceptance criteria

- [ ] At any hour a village street shows a few recognizable doings; children's games read as games; winter and rain have their own; dogs walk with their owners; nothing pops into view.
- [ ] Both seats see the same doings (seeded from the shared Mirror; a unit test shows it); the festival and moments outrank doings.
- [ ] The agents layer's cost within 30% of today's in the grown village; Medium within budget; Low at the opening camera within 10% of today's.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## As built

- Doings by the hour: `apps/client/src/render/doingPoses.ts`, a pose provider at priority 20, seeded only from the shared Mirror (household and resident ids, the sim's tick, season, weather). Doorstep doings (`planDoorsteps`): one 45-minute slot at a time a home may send one free member out of its own door (sweep, laundry on a short line, watering the pots, a pipe at dusk), or two neighbors meet halfway for a chat; nobody at night or in the rain; about one home in eight on average. Children's games (`planGames`): tag, ball, rope, solo skip, hopscotch; snowballs and a snowman in winter. `standable` keeps everyone off buildings and water. Extras walk out of the door and back in.
- Agents layer: held props from `StagedPose.prop` (an additive field), free props from `doingFreeProps`, staged walks bob, staged figures leave benches; old-timers on benches read or smoke (the seated rig's kinds 1 and 2); umbrellas (`HOLD_UP`) and hoods in the rain.
- `@qoti/art`: `MOTION` reach 23 to hold 28, `HOLD_UP`, `propGeometry` and `PROP_KINDS`, `dogArt` (four breeds, two coats).
- Dogs: `render/layers/pets.ts`, about a third of households (`dogOf`), following `positionOf` within 8 tiles, otherwise on the step by the hour; drawn out to 30 tiles.
- Debug: `__qoti.doings()`, `__qoti.doingsShowcase(games)`, `__qoti.p5eSpots()`; shots with `apps/client/e2e/p5e-shots.mjs`. Numbers and shots in `docs/build/p5e-report.md`.
