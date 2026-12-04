# P5G: Moments you can see

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Opus. **Branch**: `cycle/p5g-moments` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5A to P5F, P5H.

## Goal

The owner asked for more richness (2026-12-04) and picked this idea: "Turn things the game already tracks into moments in the world: a wedding walk to the hall, bunting on a house with a new baby, a harvest supper on long tables, the first snow day with everyone outside."

When this track is done the village's life events happen on the map, where you can watch them, instead of only as a line in the news: you notice a little procession, a house in bunting, long tables in a field at harvest, and the first snow brings everyone out.

## What exists

- Life events: the sim emits `life.event` (`packages/sim/src/systems/residents/life.ts`: `couple`, `wedding`, `birth`, ...; `LifeEventKind` in `packages/sim/src/contracts/views.ts`), which reach the client in the Mirror's change as `change.life` (`apps/client/src/state/mirror.ts`: kind, residents, text), with the tick they happened. A wedding gives the couple a hop flag and friends a mood; births add a baby (`bornDay`).
- Harvest: fields ripen and are brought in (`packages/sim/src/systems/production/fields.ts`, `SeasonDef.harvest`); the fields layer draws the crop by growth (`render/layers/fields.ts`).
- Seasons and weather: the Mirror's season and weather views; snow in the env (`env.snow`, `env.snowfall`).
- The festival (P4G) as the model of a staged scene: `render/festivalDance.ts`, `render/festivalGround.ts` (open ground only: no piece or dancer on a building, the river or a road), `render/layers/festival.ts`.
- The contract (P5.0, `render/poses.ts`): a pose provider stages residents, and with `extras` draws residents the sim has indoors as figures outdoors (they join the frame; the same provider poses them). Registry `render/poseProviders.ts`, one line. Priorities: festival 0, **yours 10**, P5E's doings 20.

## Direction (the master's)

1. **A wedding walk.** The day of a wedding, in the afternoon: the couple walk from their home to the town hall (or the green if there is none) with a few friends behind, a short pause at the door, then back; petals or a flower arch at the hall's door for the day. Extras bring guests out of their homes; nobody walks through a building (follow roads or open ground).
2. **A new baby.** Bunting across the front of the house for a few days and a cradle or a pram by the door on fine days; a neighbor or two stop by.
3. **A harvest supper.** On the evening the last field is brought in, long tables on open ground by the farms (or the green), the farmers and their families seated (the sim's seats are its own: these are your tables and your poses), lanterns strung over them, gone by morning.
4. **The first snow day.** The first morning with snow lying: children out in the snow (P5E draws snowball throws as a doing: ask them, or pose your own for that morning), a snowman or two by homes with children, footprints. Only the first.

All of it derives from the shared Mirror (the event's tick, ids, tiles) through seeded hashes, so both seats see the same moment at the same game hour; nothing writes sim state, and the news feed is unchanged.

## You own

- `apps/client/src/render/momentPoses.ts` (the provider) and its registry line, `render/layers/moments.ts` (props: bunting, a cradle, tables and lanterns, petals, a snowman; one layer registry line), a kit for the props (`packages/art/src/kits/moments.ts`, one export line), their tests
- shots `docs/build/screenshots/p5g-*`

Not yours: the agents layer itself (a provider and extras are enough; ask the master if they are not), P5E's doings, the festival, the sim (no sim change), audio (never).

## Tasks

1. **Before**: where each moment would happen in the grown village (`?debug&fixture=grown`): a couple's home and the hall, a house with a baby, the farms at harvest, a street on a snowy morning; close and mid; Medium.
2. A debug hook to start each moment now (as `__qoti.festivalLive` does), for shots and e2e. The wedding walk first, close and mid; **direction check** to the master with the shots. Then the rest.
3. Tests: each moment's trigger from the Mirror's change and the tick (and its end), seeded and the same for the same Mirror, guests posed only on open ground or roads, props only on open ground.
4. **After**: the same shots (`p5g-after-*`), a before and after sheet, triangles and draws while a moment is on.

## Acceptance criteria

- [ ] A wedding, a birth, the harvest and the first snow each show as a moment on the map at the right game hour, and end on time.
- [ ] Both seats see the same moment (tests); nobody walks through buildings; the festival outranks a moment, a moment outranks a doing.
- [ ] Medium within budget while a moment is on; Low at the opening camera within 10% of today's; at rest the still frame holds (moving figures are the moving layer's).
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.
