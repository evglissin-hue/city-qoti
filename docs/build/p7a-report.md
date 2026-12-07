# P7A report: Sounds for the world, and the street

Newest last. Branch `cycle/p7a-world-sounds`, from the integration branch at `e757927d`.

## Direction check (2026-12-07)

### Before: the listening log

`apps/client/e2e/p7a-listen.mjs` on the grown fixture (Medium off, Low preset, `?audio`), the game clock pinned per situation (the fixture's clock stands paused, so the script sets the Mirror's clock and the debug hour together), 5 s to settle, then `__qoti.audio.playing()`. Year 3, spring unless said.

| Situation | Clock | Beds (gain) | Spots | Cost (ms) |
|---|---|---|---|---|
| The green (129, 90), 24 tiles | 11:00 | murmur 0.59, birds 0.33, wind 0.15 | none | 0.84 |
| The green, dusk | 19:30 | murmur 0.29, birds 0.17, wind 0.15 | none | 0.59 |
| The green, night | 23:00 | night-air 0.16, wind 0.15, crickets 0.13 | none | 0.51 |
| The village from 60 tiles | 11:00 | murmur 0.56, birds 0.27, wind 0.18, river 0.07 | none | 0.44 |
| The street (126, 94), 4.5 tiles | 11:00 | murmur 0.51, birds 0.35, wind 0.15 | none | 0.32 |
| The street, 4.5 tiles | 19:00 | murmur 0.51, birds 0.35, wind 0.15 | none | 0.27 |
| A farmstead (130, 115), 12 tiles | 11:00 | birds 0.30, wind 0.19, murmur 0.04 | none | 0.23 |
| The farmstead, first light | 06:00 | birds 0.40, wind 0.19 | none | 0.23 |
| The river, 10 tiles | (a rain day came in) | rain 0.60, wind 0.29, river 0.26, frogs 0.06 | none | 0.14 |
| A winter morning on the street, 6 tiles | 09:00, winter | hearth 0.70, murmur 0.51, wind 0.15, birds 0.09 | none | 1.07 |

What it says: nothing P5 and P6 added is heard. The farmstead at dawn is birdsong and wind, no hens, no rooster; the green by day is the market's murmur; the street at 4.5 tiles sounds exactly as the green at 24 (the scene's `hearingRadius` floor is 12 tiles, the spots' 14), with no footsteps, no doors and no carts. The cost per update sits between 0.1 and 1.1 ms on SwiftShader, so there is room under 1.5 ms but not much to waste.

### The plan

**Sounds come from the plan each layer already draws** (one provider per layer, `registerSoundSpots` on attach, taken down on dispose), each a few lines over the arrays the layer already keeps, nothing allocated per frame beyond the returned list:

- `pets`: a dog at home that goes out to meet one of its family coming home publishes a `once` bark (`pets:greet:<household>`, every [90, 180] s); a dog at home, sitting (not asleep), with a passer-by within 2 tiles of its door publishes `every` [45, 120] s; a dog out at heel yips now and then (`every` [60, 180]). Asleep dogs are silent; after 21:30 the gaps double.
- `animals`: per pen, not per beast: one sheep spot per flock (`every` [25, 70]), one cow spot per herd ([35, 90]), the hens' fuss as a `loop` at the farmstead's yard (quiet, range 10), the rooster as a `once` per farmstead between 05:00 and 07:00 only (every [600, 900]: one crow per approach, and the gap makes it once in the morning).
- `doingPoses`: one spot per game group (`games` by `key`) at the group's middle, the game's loop, range 15; one per doorstep doing (`doors`): the broom as a loop, the rug and the wringing as `every` [8, 20] while it is drawn, the watering can `every` [10, 25], a chat pair one murmur loop at their middle (range 6). `pipe` stays silent.
- `wildlife`: from its flights and plan: a heron's lift publishes a `once` croak with wingbeats for the flight's first 3 s; the deer's bolt a `once` twig snap and thuds; the fox (night, crossing) `every` [240, 600]: a bark on a night now and then; the starlings' flock a `once` rush when the murmuration turns (keyed by the flock and its turn, cooldown [40, 90]). Rabbits stay silent.
- `critters`: ducks `every` [20, 60] where they swim (one spot per raft of them, not per duck), a swan's wingbeats `once` when one flies over; the songbirds feed the `birds` bed (the scene sampler gets their count near the focus; a small additive input, see below).
- The carts' layer: each cart near the camera a `loop` of wheels and hooves (range 10, the three nearest), and, at street level only, the footsteps provider (`audio/footsteps.ts`, registered from the carts layer, which already reads the agent frames).
- Every provider scales its spots' level by the rain (rain 0.6, a storm 0.4) so the rain bed drowns the small sounds, and passes the street's narrowed range (below).

**Street level** (mine, in `audio/scene.ts` and `audio/ambience.ts`): one helper `streetHearing(distance)` following P6C's curve (`streetShare`): hearing as today from 20 tiles out, narrowing to about 5 tiles at 4.5. The scene's `hearingRadius` floor follows it; `mixAmbience` settles the valley-wide beds (wind, river, birds, the market's murmur) by up to 4 dB along the same share, so the near sources come forward. Footsteps: the three walkers nearest the camera within the street's hearing, each a `loop` of steps by the surface under them (cobbles and stone where the walk layer says paved or an apron, earth on worn paths and lanes, grass elsewhere, snow when snow lies, wood on a bridge tile); a loop at an easy walking pace rather than steps in time with each figure's cycle (one voice per walker instead of a shot every half second; it reads as theirs at that distance). A door latch: a `once` at a door when one of its household steps out or in (the doorstep outings' start and end), street level only, range 6.

**Levels**: one-offs at gains 0.35 to 0.7 so they sit inside the beds around them (a cow at 10 tiles about as loud as the birds bed there); loops at 0.3 to 0.5; a priority order of dogs and children above farm one-offs above footsteps, so a busy farmstead and a full green stay inside the voice cap.

### Asks of the master (one line each in your files)

1. **`audio/spots.ts` `hearingRadius`**: follow the street curve, 5 tiles at 4.5 instead of 14 (I will export `streetHearing(distance)` from `audio/scene.ts`; the line becomes `Math.min(<today's>, streetHearing(distance))`, or I make the edit if you prefer). Until then my providers pass a shortened `range` at street level themselves, so the effect is there for my spots either way.
2. **The songbirds**: `sampleScene` gains an optional `songbirds` presence the critters layer publishes (a count and a center); no engine change, I note it here since it crosses the render and audio sides.
3. Nothing else: `SoundSpot` as P7.0 built it covers every sound below.

### The list (for you to generate)

Prompts follow M1's lessons: the source first and close, the setting light, no wind or distance words. "Band" is the median frequency the gate should hold, Hz. One-offs end with a clean fall; loops hold steady with no quiet gap.

| # | Id | What it is | Prompt | Length | Loop | Band (Hz) |
|---|---|---|---|---|---|---|
| 1 | `sheep-bleat` | a sheep in a flock | A single sheep bleating twice, close, in a grassy pasture, soft and natural | 2 to 3 s | no | 400 to 1500 |
| 2 | `cow-low` | a cow in a field | One cow lowing once, a long gentle moo, close, outdoors on a farm | 2.5 to 4 s | no | 150 to 500 |
| 3 | `hens-fuss` | hens in a farmstead yard | A few hens clucking and scratching in a farmyard, contented, steady, no rooster | 15 s | yes | 800 to 3000 |
| 4 | `rooster-crow` | the rooster at first light | A rooster crowing once, full and clear, close, in a quiet farmyard at dawn | 3 to 4 s | no | 700 to 2500 |
| 5 | `dog-bark` | a dog greets its family, or minds its gate | A medium-sized friendly dog barking twice, close, outdoors, cheerful not aggressive | 1 to 2 s | no | 400 to 1500 |
| 6 | `dog-yip` | a dog at play | A small happy yip from a playful dog, once, close | 0.6 to 1.2 s | no | 800 to 2500 |
| 7 | `children-tag` | children playing tag on the green | Children laughing and calling out as they run playing tag outdoors, a small group, cheerful, no words clearly heard | 15 s | yes | 600 to 2500 |
| 8 | `children-ball` | children with a ball | A leather ball thumping on grass and being kicked, children calling to each other, a small group outdoors | 15 s | yes | 300 to 2000 |
| 9 | `children-rope` | skipping rope and skip | A skipping rope ticking on cobbles in a steady rhythm, children chanting softly and laughing, outdoors | 12 s | yes | 600 to 3000 |
| 10 | `children-hopscotch` | hopscotch | Children's light hops landing on stone, a small pebble tossed, quiet giggles, outdoors | 12 s | yes | 600 to 3000 |
| 11 | `children-snow` | snowballs and the snowman | Children playing in snow, soft snowball thumps, squeals and laughter, muffled snowy outdoors | 15 s | yes | 600 to 3000 |
| 12 | `broom-sweep` | a broom on the doorstep | A stiff straw broom sweeping a stone doorstep in slow even strokes, close | 10 s | yes | 2000 to 6000 |
| 13 | `rug-beat` | a rug beaten | A rug hung on a line beaten three times with a wicker beater, dull thwacks, close, outdoors | 2 to 3 s | no | 200 to 1200 |
| 14 | `washing-wring` | washing wrung out | Wet cloth twisted and wrung out by hand over a tub, water dripping and splashing, close | 2 to 3 s | no | 500 to 3000 |
| 15 | `watering-can` | a watering can on a garden | A metal watering can pouring onto leaves and soil, a short gentle shower, close | 3 to 4 s | no | 1500 to 5000 |
| 16 | `neighbors-chat` | two neighbors chatting | Two adults chatting quietly and warmly outdoors, indistinct words, an easy laugh, close | 15 s | yes | 200 to 1200 |
| 17 | `heron-croak` | the heron lifts off | A grey heron's harsh croak as it takes off from shallow water, followed by a few slow deep wingbeats | 2 to 3 s | no | 300 to 1200 |
| 18 | `fox-bark` | a fox on a night | A red fox giving two short sharp barks at night, close, in a quiet field | 1.5 to 2.5 s | no | 600 to 2000 |
| 19 | `starlings-rush` | the murmuration turns | A large flock of starlings turning together overhead, a soft rushing whoosh of many wings with faint chatter | 3 to 5 s | no | 1000 to 5000 |
| 20 | `deer-bolt` | the deer bolt | A twig snapping under a hoof, then a few quick hoof thuds through grass and brush as deer bolt | 1.5 to 2.5 s | no | 300 to 2500 |
| 21 | `ducks-quack` | ducks on the water | Two or three ducks quacking on a pond, a little paddling splash, close | 2 to 3 s | no | 500 to 1800 |
| 22 | `swan-wings` | a swan flies over | A mute swan's wings beating overhead, the rhythmic throbbing whoosh of its flight passing | 3 to 4 s | no | 400 to 1500 |
| 23 | `steps-stone` | footsteps on cobbles | One person walking at an easy pace on cobblestones in leather shoes, steady steps, close | 8 s | yes | 1000 to 5000 |
| 24 | `steps-earth` | footsteps on a path | One person walking at an easy pace on a packed earth path, soft steady steps, close | 8 s | yes | 400 to 2500 |
| 25 | `steps-grass` | footsteps on grass | One person walking at an easy pace on short grass, soft swishing steps, close | 8 s | yes | 800 to 4000 |
| 26 | `steps-snow` | footsteps in snow | One person walking at an easy pace in fresh snow, crisp crunching steps, close | 8 s | yes | 1000 to 5000 |
| 27 | `steps-wood` | footsteps on a bridge | One person walking at an easy pace across a wooden plank bridge, hollow knocking steps, close | 8 s | yes | 300 to 2000 |
| 28 | `cart-roll` | a cart and its pony | A small wooden cart's iron-rimmed wheels rolling on a dirt lane, a pony's hooves at a slow walk, a faint harness creak | 12 s | yes | 200 to 2000 |
| 29 | `door-latch` | a cottage door | An iron thumb latch lifted and a wooden cottage door opening and closing with a soft knock, close | 1 to 1.5 s | no | 400 to 3000 |

29 sounds: 15 one-offs (about 10 credits a take) and 14 loops (8 to 15 s; about 30 to 50 a take), so about 1,000 credits for a take each, perhaps 2,000 with retakes, inside the plan's 2,500 to 3,000. Loops that are 8 to 15 s want their seam gate; one-offs their 40 dB fall. None needs a synth fallback: with a file blocked the spot is silent and the beds play as today.

### Next, while you generate

The providers in each layer and their tests (the drawn plan in, spots out: a bark only from its own door and once in its cooldown, the rooster only at dawn, children only where a game is drawn), then street level and footsteps, then the voice-budget test with a busy farmstead and a full green. I will merge the integration branch when you say the files are in.

## Progress (2026-12-07, before the takes)

Built and pushed (two commits after the direction check), waiting on the files:

- **The spots in each layer**, as the plan says, with two changes found while listening: the hens are part of every farmstead's yard in the kit (not beasts in a pen), so the hens and the rooster hang on farmsteads, and since farmsteads stand in clusters only the two nearest yards' hens are heard and only the nearest rooster crows (six crowed at once on the grown fixture's dawn). Until the files land every spot is heard and silent (`__qoti.audio.playing().spots` lists them).
- **Street level**: `audio/street.ts` (the curve, `streetHearing`, `spotRange`, `wetDamp`); the scene's `hearingRadius` floor follows the curve (5 tiles at 4.5) for the buildings heard, while the beds keep their 12-tile sampling and settle about 4 dB (narrowing the beds' square too made the birds and the market vanish at the street, which reads as a fault, not a closer world). Footsteps (`audio/footsteps.ts`), carts and the door latch as planned.
- **Cost**: each provider measured on its own in the page (a temporary probe, not committed) at 0.1 ms or less per mix after one fix (the dogs looked over every walker for every dog: 1.4 to 5 ms; now one pass over the walkers near the focus). The engine's update on SwiftShader with a long settle: green 0.86 ms (0.60 without P7A), street 0.65 (0.48), farmstead 0.45 (0.31), winter morning 0.67 to 0.92 (1.13 in the baseline run; startup noise dominates that page).
- **Tests**: `audio/worldSounds.test.ts` (20: the curve matches the camera's, hearing narrows monotonically, beds settle about 4 dB, a dog barks from its door only with someone passing and greets once in its cooldown, the rooster only 05:00 to 07:00 from the nearest yard, children only where a game is drawn and one loop per group, the latch only at the street, flights only, footsteps by surface and the nearest three, the nearest rolling carts, the voice budget with a busy farmstead, a full green, four dogs and ten walkers); the client's 1,795 unit tests pass. E2E: `audio.spec.ts` passes (4 of 4); the new `p7a-world-sounds.spec.ts` comes down to the grown village's street with `/audio/sound/` blocked, hears footsteps, no errors, cost under 1.5 ms.

Still to do: the after log once the takes are in (merge the integration branch), levels by ear against the beds, the docs (changelog, As built).

## Answers taken (the master's check-in, 01:45 UTC)

The list and plan are accepted; `spots.ts` `hearingRadius` stays, my spots keep passing the street's range (`spotRange`); the songbirds input is in `scene.ts`; the beds settle rather than narrow. Typecheck, lint, the build, the client's unit tests and both audio e2e specs pass on the branch. Waiting for the files: then I merge the integration branch, set levels by ear against the beds, and take the after log.
