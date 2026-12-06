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

## As built

- **Plans** (`apps/client/src/render/moments.ts`): `momentsAt(mirror, tick)` plans every moment on at a tick from the shared Mirror alone, cached by today, the weddings and births in reach, the weather and the Mirror's revisions. A wedding reads the chronicle's `wedding` entry (its tick, 18:00, and the couple in its refs); a baby reads a child's `bornDay`; the harvest supper is autumn's fifth evening (the eve of the Harvest Supper fair; the sim has no "last field in" event, and the harvest runs on as room allows, so a fixed evening is the one both seats can agree on); the first snow is winter's second morning (snow settles through the first, `render/seasons.ts`). Ways are a cheapest path over roads and open ground (roads preferred; never a building, open water or a step of two levels); props stand only on open, level ground off roads and fields (`propTile`).
- **Poses** (`render/momentPoses.ts`, priority 10, one registry line): the couple and up to four friends on the walk, a caller and a parent at a baby's door, the farm families seated (`MOTION.sit` lifted onto the bench), the children round the snowmen and a grown-up watching. Timing is the game tick, smoothed between turns with the local clock; residents the sim has indoors join as extras where their pose is. Babies are never staged.
- **Props** (`render/layers/moments.ts`, one layer line; kit `packages/art/src/kits/moments.ts`, one export block): the flower arch (the festival's kit) and petals at the hall's door, pastel bunting, a cradle or a pram, long trestle tables with the spread and lantern strings on posts (lit by the light map), snowmen with footprints. Static: looks once a second and rebuilds only when what shows changes.
- **Round two (the master's review)**: the couple dressed for it (new rig extras `crown`, `bouquet`, `buttonhole` in `packages/art/src/kits/residents.ts`; the additive `StagedPose.wear` in `render/poses.ts`, drawn by `layers/agents.ts`, where a crown also takes off the wearer's hat), walking slower and closer; petals in the air round them and tossed by the friends at the door (`layers/momentPetals.ts`, a moving layer, hidden and frameless at rest); a brighter wedding arch with satin bows and a drift of 420 petals from the step into the street; the baby's bunting wrapped round three sides with a second string across the front; snowmen at a grown-up's height. A veil was tried and dropped (at the figures' scale it read as a white board). Mid shots now at 20 tiles.
- **Round three**: the supper's table wider under a full white cloth, benches set out, the spread bigger and drawn at every distance; the children in bright knit hats and scarves in the snow (`StagedPose.wearTint`, additive; a staged head piece replaces the resident's hat, a staged scarf theirs); the hall's camera above the roof. Reports to the master go in `docs/build/p5g-report.md`.
- **Debug**: `__qoti.moment(kind, ago)` starts a moment `ago` ticks back in this client (null stops it); `__qoti.moments()` lists the plans with a camera spot. Shots: `apps/client/e2e/p5g-shots.mjs`.
- **Edits outside the owned paths**: `apps/client/src/app/debug.ts` (the two hooks), `apps/client/src/render/poseProviders.ts` and `render/layers/index.ts` (a line each, two for the layers), `render/poses.ts` (the additive `wear` field), `render/layers/agents.ts` (draws `wear`; a crown hides the hat), `packages/art/src/kits/residents.ts` (three extras in `ExtraKind` and `EXTRA_KINDS`), `render/v1contracts.test.ts` (the new moving layer listed), `packages/art/src/index.ts` (the kit's exports), `CHANGELOG.md`, `docs/spec/17-presentation.md`.
- **Shots**: `docs/build/screenshots/p5g-before-*.jpg` and `p5g-after-*.jpg` (the wedding walk close, the couple under the arch, the hall mid; the baby's house close and mid; the supper at dusk, by night and mid; the snow morning close and mid), the sheet `p5g-sheet.jpg`. Grown village, Medium, 1366 x 768.
- **Numbers** (`apps/client/e2e/p5g-perf.mjs`, headless software rendering, so draws and triangles only): the props are one merged mesh (at most one draw) and the petals one instanced mesh (one draw while a walk is on). With a moment on at 16 tiles (Medium): wedding 154 draws, 0.81 M triangles (the layer 2,118); baby 150, 1.04 M (1,036); supper 159, 0.87 M; snow 157, 1.01 M (862), all well within 300 and 3 M. The opening camera on Low: 124 draws, 0.58 M triangles, of which the layer is 518 (the grown fixture's real newborn's bunting), under 0.1%. At rest the view settles to `still`.
- **Checks**: typecheck, lint, 4,559 unit tests (9 new in `render/moments.test.ts`), build; end to end `c5e-seasons.spec.ts` and `village.spec.ts` pass.
