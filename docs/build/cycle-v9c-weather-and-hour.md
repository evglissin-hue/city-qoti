# V9C: Weather and hour

**Iteration**: V9. **Branch**: `cycle/v9c-weather-and-hour`, from the visual hub with all of V8 in it. The round's brief is `cycle-v9-stone-boat-and-beast.md`; the look it belongs to is in `docs/spec/17-presentation.md`, "Visual direction, third pass" and "Leaf and water [V8]".

## Goal

The hour and the weather happen to the valley, not in front of it. Somebody who looks up from the game should be able to say what time it is, what it did this morning and what it is about to do.

## What is wrong now

Looked at on 2026-12-24: the grown village at the default view, a street, a lane at shoulder height, the river and the meadow, at twelve hours of a summer day and at the main hours of the other three seasons.

1. **Only the middle of the day is good.** From 10 to 15 the picture is clean and bright. From 16 on it goes down in steps to brown: at 18:15, which should be the best quarter of an hour of the day, lit grass is khaki, roofs are brown, no shadow is longer than a house is wide and nothing is gold. The ground gets less than a third of the light it has at noon and the haze lays peach over the rest.
2. **Dawn is flat.** The sun rises behind the default camera, so nothing has a lit side and a dark side, and there is no moment when the light has reached one thing and not another.
3. **There is no blue hour.** At 19:30 the valley is dark green under gray, and the windows are pale yellow chips.
4. **Night is a veil.** From 20:30 to 4:30 one slate color lies over everything: grass, water, hill and sky within a few percent of each other. A full moon and a new one differ by a fifth.
5. **A bright point can bloom into a ball** half as wide as a house (a glint of low sun on a pane or a well).
6. **Weather is a filter.** Rain darkens the picture and streaks fall in front of it. There is no before (a rain day rains from midnight) and little after: the ground darkens by a tenth and nothing shines.
7. **Snow lies on whatever faces up**, the same on the north of a roof as on the south, the same on the first day as on the sixth, the same on a busy street as in a field.
8. **Fog is a gradient by distance**, so a clock tower fades like the street at its foot.
9. **Falling leaves are specks in a box round the camera**, from no tree in particular.

## What to build, in this order

1. **The day.** One light table with a low sun at both ends of the day: shadows as long as a street, warm light only where the sun reaches, blue in the shade and the hollows. First light comes down the valley from the hilltops to the roofs to the street; last light goes back up the same way. Mist lies along the river and is gone by nine. Then a blue hour with every window a coal, and a night with a dark country, a moon that lights by its phase, and stars.
2. **Rain that lands**: a shelf of cloud and a rising wind before it; slanted strokes, splashes on stone and running eaves during; roofs and setts that shine toward the light, puddles that hold the sky and dry from the edge, and a bow over a shower that is still on the hills, after.
3. **Snow that knows where it is**: by facing, by hour, by day of the winter, by who walks on it.
4. **Wind one can see coming**: a pale band over the hay, the wood and the washing; leaves and petals that leave a tree and settle near it.
5. **Storm, fog, frost**: a blink of white and violet; a bank of fog with a top that roofs and the tower stand out of; glints on a clear winter morning.
6. **The festival night**: lanterns, a fire that lights faces, sparks, fireworks in the river.

## What this track owns

`apps/client/src/render/{lighting,air,frost,wind,look,moon}.ts` and `render/layers/{sky,weather,lights,effects,horizon,festival,festivalFx}.ts`. Elsewhere small, named, additive edits: `render/material.ts` (shared with the other three tracks), `render/env.ts`, `render/renderer.ts` (the light step), `render/post.ts`, the wet and the snow in `render/ground.ts` and `render/snowfield.ts`.

Nothing in the sim, the content, the contracts or the save. What the sky does follows from the calendar, the weather the Mirror shows and a hash, so both laptops see one sky.

## Budgets

- No new full screen pass, no new target. The grown village at the default view on Medium stays within 300 draws. At most two new draws in all, each only while its weather or its season is on.
- A moving, a still and an idle frame within 10 percent of the branch this one started from, measured with `cpu.mjs` in clear weather by day and at night; rain, snow and fog within 15.
- Low keeps a cheaper version of everything. With reduced motion or Calm motion nothing flashes, blows across or falls faster than it does now.

## Acceptance

- Before and after of the same views at every hour above, in four seasons, and the after is the one anybody would rather live in. The evening walk's hours (17:00 to 19:00, shoulder height) are judged first.
- Both lenses still read at noon, at golden hour and at night.
- Pure functions for everything the hour and the weather decide, with tests: the light stays continuous round the clock, shade keeps a color, the moon's phase shows, a shower has a before and an after, nothing flashes with motion off.
- "Weather and hour [V9]" in `docs/spec/17-presentation.md`.

## As built

What it looks like and the numbers of the light are in `docs/spec/17-presentation.md`, "Weather and hour [V9]". Nothing in the sim, the content, the contracts or the save changed. What follows is where things are and what the brief did not foresee.

- **The light is one table and one road** (`lighting.ts`, `LIGHT_KEYS`, `SUN_ROAD`). Each key gained the sky's band and how far a low sun bends round a form. The shadow of the hills, the shade of a shower's cloud and the shine of wet things are all one patch of the lights chunk (`qCloudSun`, `qWetShine`), so every lit material has them and none of their files changed. On a dry clear noon the patch costs a few comparisons and one more dot product a pixel.
- **A low sun was three problems.** Flat ground took nothing from it (so grass bends the light, and walls do not); whatever it grazed striped itself with its own shadow (so the bias follows the filter and the sun's height, `normalBiasFor`); and it cannot swing past the camera quickly, because the light steps every quarter of an hour (so the road is a compromise: it passes behind the default camera at nine, when the sun is high enough for things to have a lit side anyway).
- **The mist is a bank and not a wash.** The first one was a gradient by distance; one with a top, worked out from how much of the look runs under it, gave the fog day its towers and dawn its river for the same two texture reads.
- **A rain day used to rain from midnight.** It has a morning now, and what follows the weather by ear or by hand asks `weatherAtTick` and not the day: the audio's two reads (`audio/engine.ts`) and the umbrellas (`layers/agents.ts`).
- **The weather's one draw does eleven things.** Rain, snow, splashes, eaves, leaves, petals, a gust on hay, a gust in a crown, frost, dew and a bolt are instances of the same quad (`layers/weather.ts`), placed by `weatherPlaces.ts` when the view has moved five tiles. That is also how a wind can be seen while the still frame holds: the meadow and the crowns stand still in it, and the gust crosses them in the moving layer.
- **Two old faults went with it.** One hot point (I saw it at half past six in the evening and at four in the morning, in two places) bloomed into a ball half a house wide, because the blur averages a value far over white: both chains hold such a value back now (`post.ts`), and the balls are gone. Which surface throws it I did not find out. And the night's blacks were lifted twice, by the haze and by the grade.
- **Lined paper.** Level lines ruled right across the picture, most plainly over snow, were the pen's, and as old as the pen (V7). It read depth 0.9 of a CSS pixel to either side of a point; when the dynamic resolution draws a moving frame smaller than the canvas, some rows then read one neighbor and themselves, and the slope of flat ground passed for an edge. So a player saw it only while moving, and only on a laptop slow enough for the resolution to step down; never at rest. `qPenAt` now looks at the middle of a texel and steps whole texels, the same number both ways (`penLooks`; `pen.test.ts` holds it to a plane at every step, screen and distance). Rows ruled across the default view in winter, 1,280 by 800 on Medium:

  | Moving frames drawn at | Before | After |
  |---|---|---|
  | 1 | 0 | 0 |
  | 0.85 | 37 | 0 |
  | 0.72 | 91 | 0 |
  | 0.6 | not measured (156 at 800 by 500) | 0 |

  A lane at shoulder height and the whole valley from 135 tiles are at 0 at all four steps as well.
- **Shared code touched**: `packages/art/src/materials.ts` (one optional uniform, `uSnowLie`, and the snow that reads it), `render/material.ts` (panes, wet, snow), `render/ground.ts` (puddles, wet, gutters, slush), `layers/roads.ts` (`gQPave`, what the rain asks of a road), `render/snowfield.ts`, `render/shadows.ts`, `render/post.ts`, `render/pen.ts`, `render/groundPaths.ts` (a shower's puddles through its evening), `layers/water.ts` (the bursts in it), `layers/agents.ts` and `audio/engine.ts` (one line each), `render/env.ts` (`calm`), `app/title/backdropMath.ts` (the title's dusk is the blue hour, 19:45).
- **A quick way to look.** `r.loop()` called by hand with the page's own frames held draws one picture in two to five seconds where waiting for rest takes thirty to sixty, and a bundle of the light's modules put into the open page (three's chunks reset, every uniform kept) shows a change of shader in fifteen seconds where a reload takes four minutes.

**Checked.** Types (client, art, gallery), lint and format on every file touched, and the 39 test files that touch them (396 tests, among them new ones for the sun's road, the line of light, the storm's slate, the shower, the snow, the thunder, the places the weather touches and the pen). A fresh open on Medium logs no shader that fails to link. Not run here: the browser suite, and a fresh open on Low, High and Ultra, whose shaders are compiled with other switches.

**Not built, and what I would do next.** The light still steps every quarter of an hour, so a low sun's shadows are redrawn a tenth longer at a time; a short crossfade of two still frames would take the last of the clockwork out of the evening. Gutters, and the rings a drop leaves in a puddle, belong to the ground and hold still while the camera rests; only the splashes over them move. Leaves and the meadow go darker in the rain but do not shine. There is no hoarfrost on twigs before the first snow. The festival's lanterns and its fire keep V5's light on faces and ground; what is new there is the sparks and the river.
