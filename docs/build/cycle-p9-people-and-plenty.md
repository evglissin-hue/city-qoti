# P9: people, and plenty for them to do

**Iteration**: after P8, before I4. **Wave**: serial (a master and three waves of executors). **Branch**: `claude/dazzling-cray-8wbj8w`.
**Depends on**: P8 ([evglissin-hue/city-qoti#84](https://github.com/evglissin-hue/city-qoti/pull/84)). **Runs alongside**: nothing.

## Goal

The owner's review (2026-12-09), six notes. When this cycle is done the villagers are people who move well and visibly do things, the soundtrack has twice the pieces and a dance set for each festival, the Ledger's goods read at a glance, land zoned in the morning gets its builders the same day, the town hall's clock looks like a clock at night, and the Hearth has more to plant, dress and host.

## The owner's notes, as a numbered list

Each was traced in the code before it was planned.

1. **"The light on the town hall looks a bit strange at night."** The round dial in `kits/buildings.ts` is a zero-height cylinder lying flat; the player sees the square backing plate, tagged as a lantern flame (glow 2), so it flickers and blooms to a solid square and the hands vanish. (P9A)
2. **"Higher quality villagers: the way they move, more actions and distinct things they do. Make their models less cartoonish."** Seven woodland species on one plush body (head about 37% of the height, blush, bead eyes, mitten paws), a rig of rigid limbs with no knees or elbows, walking that snaps to idle, shop, visit and stroll all drawn as the same walk, four work motions. In the discussion the owner decided: **the villagers become humans** ("better switch now than much later"). (P9E0, P9D, P9E, P9F, P9J, P9K)
3. **"Music is nice; use up the rest of my ElevenLabs credits to add more, maybe increase variety."** Two everyday pieces a time of day, so a piece comes round about every twelve minutes; 31,500 credits left. The owner approved the split in P9M's table. (P9M)
4. **"In ledger mode the resource icons are still a bit ugly."** Line drawings with a 1.6 stroke at 18 px, tinted pale on a blob; timber and stone nearly vanish. (P9B)
5. **"Construction only starts at 1am? Does it have to be restricted?"** Growth picks lots once a day at 01:00 and builders start at 08:00, so land zoned at 10:00 waits about five and a half real minutes. P2's midday pass ships switched off because it moved the tuned years. The owner agreed to a retune. (P9C)
6. **"For the Hearth, even more features."** The owner picked: variety, house dressing, a couple of gatherings. (P9G, P9H, P9I)

## The master's decisions

- **People, and the seven folk.** The sim's seven species stay as ids (contracts are additive, saved valleys hold them, and they drive where a household wants to live). What a player reads and sees is seven kinds of folk, named for what they like near home: `rabbit` Meadowfolk, `badger` Hillfolk, `otter` Riverfolk, `fox` Marketfolk, `mouse` Lanefolk, `hedgehog` Hedgefolk, `squirrel` Woodfolk. Tastes are unchanged. Wildlife stays wildlife.
- **One look per person, kin look alike.** Skin tone, hair color and hair style come from a hash of the household's family name with a small step per person, so a family reads as a family. The two per-instance fur tints become skin and hair. A folk shows as a neckerchief or scarf in its color, nothing more.
- **No pick sheet.** The owner chose humans outright, so P9E builds them; the master reviews the look on sheets and in the game.
- **Day starts borrow from the night.** A site started by day counts against the coming night's allowance, so the town starts no more sites than before, only sooner (P9C).
- **Save version 12** belongs to P9I alone (the gatherings' state). No other track changes the shape of saved state: house dressing and the bandstand's program are new optional keys in `Building.custom`, as `windowFlowers` was, and trees are new values in the saved tree layer.
- **Gatherings are real in the sim** (guests walk there through a schedule override, as festival guests do), not staged over residents the sim has at home, so friendships grow at a picnic by the rules that already count neighbors standing together.

## The tracks

Ground rules for every executor: read `CLAUDE.md`; your worktree may start from `main`, so first `git merge --no-edit claude/dazzling-cray-8wbj8w`, then `npm ci`; stay in your paths (list any small edit outside them); no em dashes anywhere; in-game text warm, dry and witty; US spelling; unit tests for what you change; before reporting run `npm run typecheck`, `npm run lint` and the tests for what you touched. Use your own ports (`QOTI_CLIENT_PORT`, `QOTI_RELAY_PORT`, table below), Chromium at `/opt/pw-browsers/chromium` (`QOTI_CHROMIUM`; never run `playwright install`), and `--trace off`. The machine has four cores for everyone: run the specs you touch, not the whole e2e suite, and leave the bench to P9C and the master. Look at your own work on screen before you report: take screenshots, read them, and save review shots as `docs/build/screenshots/<track>-*.jpg` (JPEG about quality 85, under 400 KB each). Commit in small steps with the session's two attribution lines; do not push. Report: worktree and branch, commits, files changed, what you verified and how (paste the last lines of each check), shots saved, anything undone or doubtful.

| Track | What | Wave | Model | Client port | Relay port |
|---|---|---|---|---|---|
| P9A | The town hall clock | one | Sonnet | 5291 | 8901 |
| P9B | The goods icons | one | Fable | 5292 | 8902 |
| P9C | Builders start by day | one | Opus | none | none |
| P9E0 | The rig's joints and the gait channel | one | Opus | 5293 | 8903 |
| P9F | From species to folk (words and docs) | one | Opus | 5296 | 8906 |
| P9M | More music | one | Opus | none | none |
| P9D | How people move | two | Fable | 5294 | 8904 |
| P9E | The human figure | two | Fable | 5295 | 8905 |
| P9G | Four more trees | two | Opus | 5297 | 8907 |
| P9H | House dressing and the bandstand's program | two | Opus | 5298 | 8908 |
| P9I | Gatherings: a picnic and a tea party | two | Opus | 5299 | 8909 |
| P9J | Things people do (two phases: plans first, motions and props after P9D and P9E) | three | Opus | 5300 | 8910 |
| P9K | Portraits and the folk in the interface | three | Opus | 5301 | 8911 |
| P9M2 | The rest of the credits: sounds for the new doings, more live tunes, more soundtrack | three | Opus | none | none |

Wave one's briefs were given to their executors in full; in short:

- **P9A**: a real round dial with hour ticks standing on the tower, on all four sides; a new glow code for a steady, soft dial light (code 4) with every reader kept in step; hands that read by day and night; a small lantern in the belfry; a test that no kit tags a large flat face as a flame.
- **P9B**: all 26 goods redrawn as two-tone filled marks designed for 20 px, a `--good` color each, no blob; confusable pairs differ in silhouette; a before and after sheet and the Ledger top bar at three widths.
- **P9C**: start-only passes each hour from 09:00 to 16:00 that borrow from the coming night's allowance; baseline tables first; the six bench seeds' targets hold or the change stays behind constants.
- **P9E0**: rig groups `forearmL/R` (9, 10) and `shinL/R` (11, 12) nested under the arms and legs; knees and elbows used in the walk, the run, the seat and the idle; a per-instance `iGait` (walk damp, stride offset, posture; all zeros is today's look) on every mesh of the resident rig.
- **P9F**: the folk names everywhere a player reads; bios and stories rewritten where they lean on being an animal; names and bios keep their counts and order; the principle and the residents spec; a test that no content line calls a villager an animal.
- **P9M**: eight everyday pieces, four season slots, four festival sets, ten loops (six for the bandstand: `bandstand-airs-1/2`, `bandstand-reels-1/2`, `bandstand-waltzes-1/2`), twelve spot sounds (`axe-chop`, `well-draw`, `fishing-cast`, `scythe-swish`, `hoe-earth`, `saw-wood`, `market-haggle`, `tea-clink`, `picnic-chatter`, `duck-feed`, `snore-soft`, `shears-snip`); the director prefers a festival set of the festival's season; the music budget raised to 60 MB. Ledger in `docs/build/p9-takes.md`.

### P9D: how people move (wave two, after P9E0)

**Owns**: the motions in `packages/art/src/materials.ts` (`qRigSetup` and what it feeds; not the paint or tint code), the per-frame motion code in `apps/client/src/render/layers/agents.ts` (about lines 1030 to 1380: playback, heading, bob, lean, idle) and `render/agentPlayback.ts`, a new pure module `apps/client/src/render/gait.ts` with its tests, `apps/gallery/src/figures.ts` (a motion page). Not the body's geometry, not mesh setup, not looks (P9E).

The owner: "the way they move". Read P9E0's report in this file's As built section for the rig's new groups, angles and the `iGait` helper.

1. **Starts and stops.** Walking no longer snaps to idle: the walk damp (`iGait.x`) eases out over about 0.35 s as a figure stops and in over about 0.25 s as it sets off, the last step lands (finish the half stride in hand rather than freezing mid-air), and the body settles with a small weight shift. The drawn position may trail the sim's by a critically damped follow of at most 0.1 tile so setting off and arriving ease; it must never drift, and a staged pose (festival, moments, doings) still wins.
2. **Turning.** The head leads a turn, the shoulders follow, the body rolls a little into it by the turn rate; no pop at the sim's eight headings.
3. **A gait each.** From a hash of the resident's id: stride offset (`iGait.y`, about -0.12 to 0.15, which changes cadence since the phase runs on distance), arm swing, bob, posture (`iGait.z`), head carriage. From the life stage: children quick and bouncy with a skip now and then, the young brisk, elders shorter in the stride, a little stooped, slower in the arms. From mood (keep what exists for unhappy folk) and load: a carried sack or basket shortens the stride and leans the body against the weight.
4. **Joints in every motion.** P9E0 used knees and elbows in the walk, the run, the seat and the idle only. Go through every motion in `qRigSetup` (carry, hop, the four work motions, run, dance, talk, wave, sit with its paper and pipe, clap, the six play kinds, reach, throw, skip, puff, turn, hold, the lamplighter's pole, hand in hand, the umbrella) and use the joints where a person would: hammering from the elbow, digging with bent knees, the fiddle's bow arm, a wave from the elbow, a dance step that lifts the knee. Keep each motion's timing and its props in the hand.
5. **Idles.** After two seconds standing: weight shifts, a look round, hands on hips, a stretch, a glance at the sky when the weather turns, adjusting a hat; chosen by a hash of id and time so a figure is not a metronome and two neighbors never move together.
6. **Feet.** A stance foot stays where it is planted at walk and run speeds (check at 1x and 3x, on slopes, on the keep-left lane and round corners).
7. **Cost.** No new draw calls; the vertex shader stays within its budget (measure the frame time on Medium in a town before and after with the repo's perf panel; say the numbers).

**See it**: the gallery motion page and the game. Contact sheets (eight frames a stride, side and three-quarter) for a child, an adult and an elder; a stop and a start; a turn; six motions before and after. `p9d-*` shots.

**Acceptance**: setting off, stopping and turning read as a person doing them; no two neighbors walk alike; children and elders can be told apart by their walk alone; every motion bends where it should and keeps its prop; frame time on Medium within noise of before; typecheck, lint and the touched tests pass.

### P9E: the human figure (wave two, after P9E0)

**Owns**: `packages/art/src/kits/residents.ts` (the body, hair, faces, hats, clothes, props, `residentLook`, `SPECIES_ART`), `packages/art/src/rig.ts` (pivots for the new proportions only; ids stay), the paint and tint code in `packages/art/src/materials.ts` (not the motions), the mesh setup and look assignment in `apps/client/src/render/layers/agents.ts` (about lines 290 to 400 and where looks, tints, extras and props are chosen), `packages/art/src/kits/instruments.ts` (fit to the new hands), the art tests' caps and species lists, a new gallery page `apps/gallery/src/people.ts`. Not the motions (P9D).

The owner: "we can make their models a bit less cartoonish", then "let's do humans". Style: a storybook miniature, a small painted figurine of a person; warm and a little stylized, never a toy, never grim, never uncanny. The world around them is half-timbered cottages seen from above at 30 to 60 px a figure, and close up in the near level and on the walk.

1. **The body.** One parametric human on the P9E0 rig (upper arm and forearm, thigh and shin, the head group, the eyelid): an adult about five heads tall (the head about 20 to 22% of the height, against 37% today), real shoulders, a waist, hands with a thumb (near level: a mitt with a thumb is enough; no fingers), feet in shoes or boots. Children about four heads tall at the existing 0.7 scale, with a rounder face; babies as today's sling bundle. Elders: a little shorter, a slight stoop the gait can deepen, grey or white hair. Two or three builds (slight, middling, stout) and a height spread of about six percent from the id's hash. Keep the figure's standing height in tiles about what it is today so doors, benches, stools and props still fit; say what you changed.
2. **The face.** Small dark eyes with the existing blink on the near level, brows, a nose that catches the light, a quiet mouth; no blush discs, no painted smile, no catchlight dots at the full level. Beards and mustaches on some men, by hash. It must read from above and at 30 px as a face, not a mask.
3. **Hair.** Six to eight styles (short, a side part, a bob, a bun, a braid, long and tied back, curls, thinning for some elders), as part of the head or as an instanced piece like the hats; the ears group (5) can sway a braid or a ponytail and the tail group (6) a coat's tails, a skirt's hem or a scarf's ends, so nothing in the shader is wasted.
4. **Skin and hair color.** The per-instance tints `iFur` and `iFur2` (paint channels 2 and 3) become skin and hair. A palette of about six skin tones and eight hair colors (plus grey and white for elders), chosen from a hash of the household's family name with a small step per person, so kin look alike; the same function must serve the portraits (P9K), so export it from `@qoti/art` (for example `personLook(id, family, stage)` giving skin, hair, style, build, beard). Keep `residentLook`'s inputs additive.
5. **Clothes.** The existing wardrobe refit to the human body and made to read as garments: shirts with rolled sleeves, waistcoats, coats with hems, aprons, skirts and trousers, shawls, the work clothes by job, the story outfits, winter coats and scarves, rain hoods, the Watch's and the raiders' dress, the eleven hats on real heads with hair under them. A folk shows only as a neckerchief or scarf in its color (seven muted colors; export them for P9K).
6. **Levels.** Full, near, simple and dot, within the tests' triangle caps (`packages/art/src/hamlet.test.ts`, `figuresNear.test.ts`); raise a cap only with a measured reason. The simple level must still read as a person with a head, a body in its clothes' color and legs; dots stay dots. Draw calls: no more instanced meshes than today (bodies were one per species and level: use those seven slots for builds and hair styles as you see fit, or fewer).
7. **Everything that rode the old body.** Hats, extras and props at every level; instruments in the hands; couples' hands; the baby in a sling; the lamplighter's pole; umbrellas; the carried bundle; seats on benches and at the tavern's tables (`MOTION.sit` with P9E0's knees); the festival's ring and band; the watchman, the carolers and anything else drawn with the resident rig; the Wolf is its own mesh and stays.
8. **What goes.** Ears, tails, muzzles, spines and the species tables that fed them. Keep exported names other code imports (`SPECIES_IDS`, `isSpecies`, `residentGeometry(species, detail)`), mapping the id to the new look, so nothing outside your paths breaks.

**See it**: a gallery sheet of twelve people (the three stages, the builds, the skin and hair range, the seven neckerchiefs) from the front, three-quarter and above, at close size and at game size, by day and by lamplight; then the game: a street at 08:00, the market at noon, a bench, the tavern's tables at night, a festival ring, winter coats in snow, rain with umbrellas, the near level on a walk with a villager. `p9e-*` shots, with a before of each from the same camera.

**Acceptance**: nobody would call them cartoon animals or toys; a family looks like a family; at game size a person reads as a person and their job's clothes still tell the trade; nothing floats, clips through a hat or loses its prop; triangle and draw budgets hold; typecheck, lint and the art and client tests pass.

### P9G: four more trees (wave two)

**Owns**: `packages/content/src/trees.ts` and the tree lists in `index.ts`, `types.ts` (the `PatternPiece.tree` union, additive), `streetNames.ts` (`treeWords`); `packages/sim/src/map/layers.ts` (`TREE_SPECIES`), `contracts/ids.ts` (`TreeSpecies`, additive), `map/worldgen.ts` (species choice only), `systems/production/forestry.ts` (`speciesFor`); `packages/art/src/kits/trees.ts`, `kits/index.ts`, `palette.ts`, `trees.test.ts`; `apps/client/src/render/layers/trees.ts`, `render/kitGeometry.ts`, `layers/ghosts.ts`, `treeMaterial.ts`, `layers/forestFloor.ts`, `layers/nearGround.ts`, the paper map (`worker/endpaperDraw.ts`, `endpaperGlyphs.ts`, `endpaper.worker.ts`); `ui/peekWords.ts`, `ui/panels/Inspector.tsx`, `state/undo.ts`, `input/tools/tree.ts`; the gallery's tree page.

The valley has three trees (oak, birch, pine) and the Tree tool always plants an oak. About fifteen places hardcode "1 oak, 2 birch, 3 pine", often as `species === 3` for evergreen.

1. **Four species**, each with its own silhouette from above and from the side, at every growth stage, the far level and the bare winter look, within the tests' triangle caps:
   - **Willow** (4): a low wide crown of hanging fronds that sway more than other leaves; pale green; by the water.
   - **Maple** (5): a round, dense crown; the brightest autumn in the valley, red through orange.
   - **Poplar** (6): tall and narrow, a column; a row of them is an avenue. Yellow in autumn.
   - **Rowan** (7): small and light, white blossom in spring, clusters of red berries from late summer through autumn.
2. **One table instead of fifteen lists.** Content's `TreeDef` gains what the code keeps asking (additive): evergreen or not (it has `deciduous`), the shader's kind, the litter kind, the paper map's glyph, the display name. Replace every hardcoded species list and every `species === 3` with reads of the table, so a ninth species is one row and one kit. Add a test that fails if any species in content lacks a kit, a glyph, a name or a ghost.
3. **The world.** New valleys get the new trees without disturbing anything else: `worldgen.ts` must draw the same number of random numbers in the same order as today (the species choice may use the existing draw and a hash of the tile, never a new draw), so the rest of every seed's map is unchanged. Willows on the fringe trees nearest water; maples among the oaks and birches of the middle heights (about one in seven); rowans among the pines higher up (about one in seven); poplars are planted, not wild. `packages/sim/test/r1b/start-seeds.test.ts` must pass untouched. Saved valleys keep their trees (the layer is saved). The lodge's replanting (`speciesFor`) reads the list from content.
4. **Planting.** The Tree tool gets a species picker (seven cards with a small picture each, the last choice remembered), the ghost shows the chosen tree, drag-to-row still works (an avenue of poplars is the test). Planting stays free. Hover and the inspector name every species.
5. **Seasons.** Spring blossom on the rowan, the maple's and poplar's autumn, berries on the rowan, bare winter looks, snow on the crowns; the willow keeps its leaves latest.
6. Patterns may ask for any species (`PatternPiece.tree`); do not change existing patterns.

**See it**: a gallery sheet of the seven species at the growth stages in the four seasons; in the game a new valley from above and close (willows along the river), an avenue of poplars along a road, a maple wood in autumn, the paper map with the new glyphs. `p9g-*` shots.

**Acceptance**: the seven trees can be told apart from the default camera; a new valley has all but the poplar without planting; no hardcoded species list remains (grep proves it); the start seeds test and the sim goldens pass; triangle caps hold; typecheck, lint and the touched tests pass.

### P9H: house dressing and the bandstand's program (wave two)

**Owns**: `packages/sim/src/contracts/commands.ts` (`BuildingCustom`, additive), `packages/sim/src/commands/customize.ts` and its test; `packages/content/src/dressingRules.ts`; `packages/art/src/kits/homes.ts`, `kits/festival.ts` (reuse the runs), `packages/art/src/dressing.ts`; `apps/client/src/render/layers/dressing.ts`; `apps/client/src/ui/panels/Customize.tsx`, `state/undo.ts` (customize only); a new `apps/client/src/render/bandstand.ts` and `render/layers/bandstand.ts` (one registry line), the bandstand's pose provider. No save version bump: both options are new optional keys in `Building.custom`, as `windowFlowers` was.

**House dressing.** Homes already dress themselves by chance (`dressingRules.ts`: pots in spring and summer, pumpkins and a sheaf in autumn, a wreath and a door lantern in winter, on a share of homes); the players have no say.

1. `BuildingCustom.dressing?: 'plain' | 'door' | 'front' | null` on homes (validate the def houses people). Absent is today's behavior, the household's own whim. `plain`: nothing seasonal, ever. `door`: this season's doorstep set, always. `front`: the doorstep set and the eaves and windows dressed: a blossom garland in spring, bunting in summer, a leaf garland with corn at the door in autumn, an evergreen swag with a candle in each front window and a string of small lanterns along the eaves in winter (lit at night through the dressing layer's lamps; glow codes as the existing door lantern).
2. The dressing layer reads `custom.dressing` (it reads no customization today: this is the first rule that does). It follows the shown season, changes on the season's first morning, and costs no new draw calls beyond the layer's existing batches.
3. Customize gets a "Seasonal dressing" row with the four choices and a small picture of this season's set, and a button **Dress the whole street** that sends the same choice to every home on the home's street or row (find how places and streets group homes, `systems/places`; one command a home is fine). Undo covers both.
4. Free, as the rest of Customize is. No charm, no balance change. A plaque or wish for it is out of scope.

**The bandstand's program.** The bandstand (a landmark from the bandstand project) is silent: nothing in the audio code reads it.

5. `BuildingCustom.tune?: 'airs' | 'reels' | 'waltzes' | 'rest' | null`, valid on the `bandstand` building only. Absent plays airs.
6. A pure plan from the shared Mirror and the tick, the same on both seats (the pattern is `render/musicians.ts`, `planMusicians`): on dry days outside winter, never on a festival evening, a band of three grown residents (chosen by a hash of id and day; the story's musician when she lives here) plays on the bandstand from 15:00 to 18:00, with a fiddle, an accordion and a drum (the rig's play kinds), and a handful of passers-by stop to listen and clap at the end of a tune (a pose provider, priority between the moments and the doings). The band's card says what anyone can see ("Playing on the bandstand").
7. Sound: a live music spot at the bandstand (`render/soundSpots.ts`; the barn dance in `render/layers/projects.ts` is the precedent), the loop `bandstand-<program>-1` or `-2` by the day's parity, range about 22 tiles, so the soundtrack gives way near it. The loops come from P9M; until they land the spot names them and the audio side skips a missing file.
8. Customize on the bandstand shows a "Program" row: Afternoon airs, Dance tunes, Evening waltzes, Rest the band.

**See it**: a street in each season at `door` and `front`, by day and at night in winter; the Customize panel; the bandstand at 16:00 with the band and listeners. `p9h-*` shots.

**Acceptance**: a player can dress one home or a whole street and it follows the seasons; a plain home stays plain; older valleys look as before until someone chooses; the bandstand plays and can be told to rest; no new save version; typecheck, lint and the touched tests pass.

### P9I: gatherings, a picnic and a tea party (wave two)

**Owns**: `packages/sim/src/contracts/` (additive: the command, the state slice, the view, the event, reject reasons), `packages/sim/src/commands/gathering.ts`, `packages/sim/src/systems/gatherings/**`, `state/` (create, serialize, hash, `version.ts`, `migrate12.ts`), `view/` for the gathering view and the resident's doing, the sim tests and the golden save; `packages/content/src/gatherings.ts` with its registry line and chronicle lines; `packages/art/src/kits/gatherings.ts` with its registry line; `apps/client/src/input/tools/gather.ts`, `render/gatherings.ts`, `render/layers/gatherings.ts`, the pose provider, `ui/messages.ts` (reject text), the news lines; one e2e spec. Registry lines one sorted line each.

The players set up a small gathering and their neighbors come. Two kinds; a third is a row of content.

**Rules** (constants in content, all *(tune)*):

| | Picnic | Tea party |
|---|---|---|
| When | 12:00 to 15:00 | 15:00 to 18:00 |
| Guests | up to 8, children welcome | up to 5, grown and elder |
| From the stores | 6 of the food family | 4 of the treats family |
| Dressing | two gingham blankets, baskets, a pie | a long table with a cloth, teapot, cups, a cake stand, stools, a string of bunting |

1. **Command** `gathering.host { kind: 'picnic' | 'tea'; x; z }`: the middle of three by three tiles of open ground (the festival site's open-ground rule, `systems/festivals/site.ts`). Hosted before its hour it is for today, after it for tomorrow. Refused: not open ground; one of that kind already set or under way; that kind already held today; winter; the stores cannot spare it (food never drops below the festival's floor of one a resident; use `takeFromTown` and friends in `systems/festivals/api.ts`). Each refusal has its own words in `ui/messages.ts`. Either seat may host; allowed when apart.
2. **The food** is taken when the gathering is set, most plentiful good first, and recorded on the gathering so it can go back if it is called off.
3. **At its hour** the guests are chosen: residents of the right stages whose home is within 16 tiles, nearest households first, by a hash roll (no RNG draw), up to the cap. Fewer than two, or rain, a storm or snow at that hour: it is called off, the food goes back, and the news says so drily.
4. **While it runs** a schedule override (`systems/residents/overrides.ts`; the festival's `festivalGuest` in `festivals/override.ts` is the pattern) sends each guest to a seat tile on the site as `leisure`. A festival evening and a project's work day win over a gathering. Guests standing together earn friendship by the rules that exist (`residents/friends.ts`); add nothing there.
5. **When it ends** each guest who came gets the mood modifier `gathering` (+6 for a day), what was eaten is added to the day's consumption, the site clears an hour later. No bond, no renown, no coins: the Ledger feels a picnic only in the larder.
6. **Told**: an event `gathering.updated`; a view (`id`, `kind`, `x`, `z`, `day`, `from`, `to`, `state` set, on or over, `guests`); the resident's doing reads "At the picnic" or "Taking tea" while seated; a line in the Hearth's news when it starts and a short dry one when it ends; the first picnic and the first tea party ever get a chronicle line each.
7. **Saves**: `state.gatherings` (the set and running ones) and a small log (the last day of each kind, the firsts). `SAVE_VERSION` 12 with `migrate11to12` (an older valley gets an empty slice), the slice in the hash, and a migration test on a real version 11 valley made from the commit before the bump (`packages/sim/test/p8/saves.test.ts` says how the version 10 one was made).
8. **Checks**: the command has a sender (`test/every-command-has-a-sender.test.ts`); a hosted gathering with guests changes their mood (the dead-end rule "plans that change nothing"); determinism (same seed and commands, same hash through a gathering); the audit raises no new flag.

**Client.**

9. A Hearth tool **Gather** with two modes (Picnic, Tea party): a three by three ghost, the reason at the cursor when it will not go there, the hint says when and what it costs ("A picnic at noon. Six portions from the larder."). Give it a place in the Hearth's toolbar that fits P8C's menus.
10. The site is dressed from the moment it is set (so the players see what they did), from `packages/art/src/kits/gatherings.ts` (reuse `picnic-blanket` from `kits/cozy.ts` and the festival's bunting; new: the tea table's cloth, teapot, cups, cake stand and stools).
11. A pose provider (priority between the moments, 10, and the doings, 20): guests on the site sit on the blankets or the stools (`MOTION.sit`, with knees from P9E0), eat, hold a cup, talk and laugh, a child or two plays tag round a picnic. The sim really walks them there; the provider only seats them.
12. Sound spots from P9M (`picnic-chatter`, `tea-clink`; the audio side skips a missing file).

**See it**: host each kind in a fresh village; shots of the tool's ghost and a refusal, the site set and waiting, the gathering under way, a rained-off one, the news lines. `p9i-*` shots.

**Acceptance**: a player can host a picnic in under a minute and watch neighbors come, sit and leave happier; the larder shows the cost; a called-off gathering gives the food back; two seats see the same guests in the same seats; a version 11 valley loads; typecheck, lint, the sim tests and the new e2e spec pass.

### P9J: things people do (wave three, after P9D and P9E)

**Owns**: `apps/client/src/render/doingPoses.ts` and new files beside it, the motion kinds it adds to `MOTION` and `qRigSetup` (additive, after P9D), new held props (a new file `packages/art/src/kits/handProps.ts` if `propGeometry` allows one, else the smallest addition), the sim's `AgentAnim.sit` mapping in `packages/sim/src/view/agents.ts` (view only), tests.

Today a villager out of doors is walking or standing unless a doing stages them (sweeping, laundry, tending, a pipe, a chat, the children's games). The sim's shop, visit, stroll and leisure all look like the same walk.

New doings, staged the way `doingPoses.ts` stages the existing ones (a pure plan from the Mirror and the tick, the same on both seats, a resident chosen by hash, never one a moment or the festival has), each with a prop, a motion that uses the joints, and its sound spot from P9M where named:

1. **Fishing** from a pond's or the river's bank with a rod; a cast now and then (`fishing-cast`); more Riverfolk than others.
2. **Feeding the ducks** at a pond (`duck-feed`), a child beside an elder when both are at leisure.
3. **Watering and snipping** at flower beds and planters (`watering-can` exists, `shears-snip`); a bunch of flowers carried home.
4. **Drawing water** at a well in the morning (`well-draw`), a bucket carried back.
5. **Chopping firewood** by a woodpile in autumn and winter (`axe-chop`); **sawing** at a carpenter's or a site (`saw-wood`).
6. **Browsing the market**: a basket on the arm, stopping at stalls, a word with the keeper (`market-haggle`).
7. **A nap under a tree** on a warm afternoon, hat over the face (`snore-soft`, quietly).
8. **Greeting in passing**: two friends who cross paths slow, nod or lift a hat, and walk on (a wave from the elbow); friends by the sim's friendships.
9. **Sheltering** under eaves, a market awning or a big tree when rain starts, for those without an umbrella; **warming hands** at a brazier or the festival's fire in winter.
10. **Field work by the season**: sowing in spring, hoeing in summer (`hoe-earth`), scything and binding sheaves at harvest (`scythe-swish`), for farm hands at their fields; each a new work motion beside hammer, dig, stir and sweep, chosen by job and season in `workMotion`.
11. **Sitting for real**: the sim's `AgentAnim.sit` (8) draws as `MOTION.sit` on the seat it chose; doorsteps and low walls count as seats for a rest.

Every doing has hours, weather and season it suits, a cap on how many at once, and gives way to work, festivals, moments and gatherings. The resident's card says what anyone can see ("Fishing by the mill pond").

**See it**: a `p9j-*` shot of each doing, close and at game size, and a contact sheet of the three field motions.

**Acceptance**: in a village on a fair afternoon a player who watches for a minute sees at least five different things being done besides walking; nobody does two things at once or sits in a wall; both seats see the same; draw calls and frame time on Medium within noise of before; typecheck, lint and the touched tests pass.

### P9K: portraits and the folk in the interface (wave three, after P9E and P9F)

**Owns**: `apps/client/src/ui/Portrait.tsx` and its styles, `ui/chroniclePictures.ts`, the letters' and the storybook's pictures of residents, the People and resident cards where they draw a face, their tests and the e2e shots that show them.

1. Portraits drawn from the same look as the figure (`personLook` and the folk colors exported by P9E from `@qoti/art`): skin, hair color and style, beard, the hat and the neckerchief, the stage (child, young, adult, elder). A small inked bust in the interface's hand, not a photo and not a toy.
2. Every place the interface drew a species face or a species word beside a face, checked against P9F's words.
3. The chronicle's and letters' pictures of villagers redrawn as people where they show animals.

**Acceptance**: a resident's portrait and their figure in the street are plainly the same person; no animal face is left in the interface; typecheck, lint, the touched tests and the specs that show portraits pass.

## The master's rounds

After each wave: every diff read against its brief and the hard rules, merged in this order (P9E0 first; P9F before P9K; P9I owns the save version), then typecheck, lint, unit tests, build. After wave three: the bench and its budgets, the full e2e, the dead-end hunt (`npm run audit -w @qoti/bench`), and the player's chair: a fresh valley's first hour on both seats, a grown village on a fair afternoon and at night, a festival, winter, a picnic and a tea party, the bandstand, a street dressed for each season, a mistake and its undo, every new line of text read in place. What each round found and fixed is recorded below.

## As built

(Filled in as tracks land.)

### P9A The town hall clock (merged)

The owner's glowing orange square was two bugs in the `hall` kit (`packages/art/src/kits/buildings.ts`): the dial was a zero-height cylinder (a flat disc lying on its back, invisible from the front), and the square plate behind it was tagged as a lantern flame (`glow` 2), so at night the whole plate burned at flame strength and flickered. The tower now carries `clockDial()` on all four sides: a round ivory face with a rim, twelve ticks and the two hands, tagged with a new night glow code, `GLOW_DIAL` (4, `packages/art/src/homeCodes.ts`), that the building shader lights as a steady, soft backlit face (`DIAL` in `apps/client/src/render/material.ts`; no flicker, no era tint, well under a flame's strength). The hands layer (`render/layers/windToys.ts`) was rescaled to fit the round face. The gallery's copy of the shader knows the code too.

The class check: `packages/art/src/flameFaces.test.ts` walks every kit and fails when a face tagged as a flame is bigger than a flame could be (0.02 of a tile in area), with six listed exceptions that really are fires (hearths, the kiln, the forge). Open notes for the master's round: the bakery's bow window (`packages/art/src/kits/workplaces.ts`, a flat panel tagged as a flame) was not checked in the game, and the belfry lantern reads as a pinpoint from the playable camera. Shots: `docs/build/screenshots/p9a-*.jpg`.

### P9F From species to folk (merged)

The seven species keep their ids (`badger`, `fox`, ...) and the `species` field, for saved valleys and the additive contracts, and nothing a player reads uses them. `SpeciesDef.name` and `.plural` are now the folk names, the same word for one or many: Hillfolk (`badger`), Marketfolk (`fox`), Hedgefolk (`hedgehog`), Lanefolk (`mouse`), Riverfolk (`otter`), Meadowfolk (`rabbit`), Woodfolk (`squirrel`). Six given names that only an animal would carry were swapped in place (the lists keep their length and order), and the bios, wish thanks and story letters that mentioned whiskers, beetles, burying acorns or "a passing squirrel" were rewritten for people.

In the interface: the inspector's opener reads "A cheerful, generous soul of the Riverfolk." (`packages/sim/src/view/residentDetail.ts`), the wish placeholder `{species}` gives the folk name capitalized (`view/hamlet.ts`), the People book reads "Riverfolk craftsperson" (`folkAndTier` in `apps/client/src/ui/hamlet.ts`), and the portrait's label for a screen reader is "One of the Riverfolk" (`folkLabel` in `ui/Portrait.tsx`; P9K redraws the portrait itself). The class check: `packages/content/src/folk.test.ts` reads every string in the content and fails on an animal word used of a villager (species names, paws, whiskers, tails, burrows and the like), with the Field Guide's wildlife skipped whole and a short list of honest exceptions (the Burrows and Quill family names, the carved hedgehog, the naturalist judging real hedgehogs, the beekeeper's bees). Spec: `docs/spec/11-residents.md` (Folk), `01-principles.md`, `02-game-overview.md`, `17-presentation.md`.

### P9M More music (merged)

Thirty-two new recordings, all kept, with the full ledger in `docs/build/p9-takes.md`: eight everyday pieces (a second brighter and a second softer one for each time of day), the four missing season pieces (spring evening, summer morning, autumn morning, winter evening), a dance set for each season's festival (`old-festival-blossom-fair`, `-lantern-night`, `-harvest-supper`, `-hearth-feast`), ten half-minute loops (the six bandstand tunes and a fourth tune each for the market, the green, the fields and the windmill) and twelve spot sounds. 24,016 of the owner's 31,500 credits were spent and 7,484 are left; the month's music download allowance (about 30 minutes) is used up, so what is left can only buy loops and spot sounds this month.

The director plays a festival's own set first and then the rank's sets, never the same twice running (`chooseFestivalTrack` in `apps/client/src/audio/director.ts`; the engine passes the festival's season). The manifest refuses a second set for one era and season. The Old Age music budget went from 32 MB to 60 MB (`tools/audio/tracks.manifest.ts`, `docs/spec/22-quality.md`); 58.1 MB is on disk, fetched only as pieces play. Four takes were kept with a key override noted in the manifest; `old-festival-hearth-feast` is the one to check by ear. The bandstand loops are played by P9H; the spot sounds wait for P9I (tea and picnic) and P9J (work and leisure).

### P9B The goods icons (merged)

All 25 goods, and a new mark for the Wares family, redrawn as small painted marks: a filled shape in the good's own color with one darker outline and one lighter tone, drawn for 20 px, with no soft blob behind (`apps/client/src/ui/goodIcons.tsx`; a `--good` color each in `ui/village.css`, with a second color for a leaf or a flame where the good needs one). The big variant is the same mark on a round of light paper. Shapes that would not read at 20 px were changed rather than shrunk: cloth hangs striped from a rod, smoked fish is a fish on a stick, wool is a ball of yarn, cider is a small cask with an apple on it, stone is a faceted rock with a smaller one, toys are a rocking horse. Wares no longer borrows cloth's mark (`ui/topbar/families.ts`); Food, Fuel and Treats still show bread, firewood and honey. A store sitting easy dims its mark to 0.74 (it was 0.62, where timber and stone ghosted).

The class check (`ui/goodIcons.test.ts`): every good in the content has a mark and a color said once, each shape carries exactly one tone class and no color of its own, no line is thinner than 1.2, the outline reads at 4 to 1 or better on the three papers, and the top bar's marks stay at 3 to 1 dimmed. Sheets and the Ledger top bar at three widths: `docs/build/screenshots/p9b-*.jpg`. Left for the master's round: the four Wanted glyphs and the Folk glyph are still thin grey line drawings and look pale beside the new marks.

### P9E0 The rig's joints and the gait channel (merged)

**Rig groups** (`packages/art/src/rig.ts`; ids 1 to 8 are unchanged):

| Id | Name | What it is |
|---|---|---|
| 9, 10 | `forearmL`, `forearmR` | bends about the elbow, then follows its arm |
| 11, 12 | `shinL`, `shinR` | bends about the knee, then follows its leg |
| 13, 14 | `elbowL`, `elbowR` | the ring of vertices at the joint; takes half the bend, so the joint closes instead of cracking open |
| 15, 16 | `kneeL`, `kneeR` | the same at the knee |

- **Pivots**: elbows at `(±0.069, 0.106, 0.004)` (`ELBOW_Y`), knees at `(±0.03, 0.05, 0)` (`KNEE_Y`). The shader's copy is checked against `RIG_PIVOTS` by a test, so move both together.
- **Helpers** in `rig.ts`: `JOINTS` (each joint's height and groups), `jointRing(...joints)` (tags the vertices lying on a joint's height with its ring group), `rigidLimb(rig)` (maps a forearm, shin or ring back to its whole limb), and on `RigBuilder` `rigAt` (a per-vertex group override) and `rigidJoints` (writes rigid limbs, for far folk).
- **Shader angles** (`qRigSetup` in `packages/art/src/materials.ts`; radians, 0 is straight): `qElbowL`, `qElbowR` (positive flexes the forearm forward), `qKneeL`, `qKneeR` (positive flexes the shin backward). Each motion branch sets its side through a local `elbow` or `knee`; per vertex the shader uses `qJoint`, `qJw` (1 below the joint, 0.5 on the ring) and `qBend`.
- **Where the joints bend today**: the walk, the carry and the run fold the knee through the swing (0.95 rad at its peak, straight at heel strike and through stance); free arms bend 0.25 at the elbow walking, with up to 0.3 more on the forward swing; the idle holds elbows at 0.25; seated, thighs at -1.4 and knees about 1.15 so the shins hang. Every other motion leaves the joints at 0, so hands on an umbrella, an instrument, a partner, a bundle or a paper stay where they were. P9D takes the joints through the rest.
- **The gait channel**: a per-instance `iGait` on every mesh of the resident rig: `damp` (0 to 1, stills the walk's swings, the foot lift and the nod), `stride` (the swings are multiplied by `(1 - damp) * (1 + stride)`) and `posture` (pitches the head by `-posture * 0.12` and the free arms by `posture * 0.1`). All zeros is the old look. From `@qoti/art`: `interface Gait { damp; stride; posture }`, `GAIT_NONE`, `GAIT_ATTRIBUTE`, `GAIT_SIZE` (4; w is spare and kept at 0), `writeGait(out, i, gait?)`. In the game, `Pool.push(..., hold, gait)` in `apps/client/src/render/layers/agents.ts` (the resident loop builds one gait a figure and passes it to the body, clothes, staged wear, props and umbrella); in the gallery, `Figure.pose(anim, phase, hold, gait)`. A carrier standing still gets `GAIT_STILL` (damp 1), so both feet sit flat.
- **The attribute limit, a hard rule for P9D and P9E**: adding `iGait` pushed the near level's program (surface patterns and lamplight) past the GPU's vertex attribute limit and near folk stopped drawing. The fix packed the two fur tints into one `vec2 iFur` (each tint its sRGB hex as an exact float, `packFur(color)`, unpacked to linear in the shader; `FUR_ATTRIBUTE`), which removed `iFur2`. A test holds the resident programs at 15 attributes or fewer. There is no slot left: anything new per instance goes in `iGait.w` or is packed into an attribute that exists.
- **Tagging**: on the full and near bodies the forearm carries the hand, the shin carries the shoe, the near cuff sits on the elbow ring, trouser legs bend at the knee, and the staff, lantern, bouquet, broom, can, pipe and hammer ride the forearm. Simple and dot bodies and simple-level clothes stay rigid. No triangles and no draw calls were added.
- **Open, for P9D**: a broom or the Watch's staff carried at a walk now swings further (the walk's elbow flex adds to the arm swing), so a hand that holds something may want the elbow at 0; the seat was not checked against a real bench in the game (the shins may meet the seat's front). The gallery's residents scene takes `extra`, `prop` and `hold` params. Shots: `docs/build/screenshots/p9e0-*.jpg`.

### P9I Gatherings

Built to the brief, with these choices and departures. The rules and their constants are content rows (`packages/content/src/gatherings.ts`: `GATHERING = { reach: 16, minGuests: 2, chanceFloor: 600, mood: 6, moodDays: 1, clearHours: 1, babyDays: 24 }`, and each kind's hours, cap, stages, family, portions, seats, words and news). The command is `gathering.host` (`commands/gathering.ts`, `gatheringBlocked`, exported for the tool's test and the autoplayer), with four new reasons (`ALREADY_SET`, `HELD_TODAY`, `TOO_COLD`, `LARDER_SHORT`). **Departure**: the site refuses roads and decor too (`siteBlocked`), because the first shots had blankets over benches and lamp posts and a tea table on the cobbles; the refusal reads as `OCCUPIED`.

The pass is `systems/gatherings` (order 49, every quarter hour, standard valleys only). Guests are picked by `gatheringRoll` (a hash of the resident, the day and the kind, no RNG draw), nearest homes first. The schedule override sits at **priority 30**: under the project work day (35), the barn dance (38), the Watch (40) and the festival (50), so a festival evening and a work day win as the brief asks; over skating (20) and rain (15), so a guest leaves an ordinary afternoon for it. Who came is counted from residents standing at their seat tile, and only they get the mood. If nobody came, the food goes back as if it were called off.

State slice (`contracts/gatherings.ts`): `GatheringsState { list: Gathering[]; last: [kind, day][]; firsts: string[] }`, with `Gathering { id, kind, x, z, day, by, tick, stage: 'set' | 'on' | 'over', food: [goodIndex, qty][], guests: EntityId[] (sorted), came: EntityId[], off?: 'rain' | 'few' | 'site', clears? }`. The view is `GatheringView { id, kind, x, z, day, from, to, state, guests, by, food: [goodId, qty][], off? }` on `ViewSnapshot.gatherings`, and the event `gathering.updated { g: GatheringView[] }`. `SAVE_VERSION` is 12 (`state/migrate12.ts`). The version 11 fixture `packages/sim/test/golden/v11-hazel-day3.json` was written at e8e94fc2 (the master's branch before the bump) with `TUNE_SAVE=<file> npm run tune -w @qoti/bench 3 hazel`, and wrapped as `{ format, commit, save }`.

Client: the Gather tool joins the Decor shelf (Pieces, Fences, Dress up, Gather), because the Hearth bar keeps to seven buttons (`ui/toolbar.test.ts`); its check is `state/gatherCheck.ts`. The layer `render/layers/gatherings.ts` places `gatheringPieces` from set to cleared and publishes the two sound spots (P9M's `picnic-chatter` as a loop, `tea-clink` every 6 to 14 s). The pose provider `render/gatherings.ts` is at **priority 16** (after the project crew at 15, before the doings at 20) and seats a guest with `MOTION.sit` once they are within a tile of their seat (`STOOL_LIFT` on a stool, `BLANKET_LIFT` -0.04 on the blanket). Not done: eating, holding a cup and tag round the picnic (no cup prop, and `kits/residents.ts` was P9E0's). Debug: `?debug&fixture=grown&gathering=morning|picnic:set|picnic:on|tea:on|picnic:rain|picnic:over`, `__qoti.gatherings()` and `__qoti.gatheringSite(kind)`. Shots: `docs/build/screenshots/p9i-*.jpg`. Tests: `packages/sim/test/p9i/` (gatherings and saves), `apps/client/src/input/tools/gather.test.ts` (the tool agrees with the sim across the map), `apps/client/src/render/gatherings.test.ts`, and `apps/client/e2e/p9i-gatherings.spec.ts`.

### P9G Four more trees

**The table.** `packages/content/src/trees.ts` holds seven rows in species order: oak 1, birch 2, pine 3 (as before), willow 4, maple 5, poplar 6, rowan 7. Each row now says what the code used to hardcode: its kit, its crown kind in the shader (`shade`), its litter (`leaf` or `needle`), its paper-map glyph and ink, its street word, a line for hover and the inspector, and its habitat (`wood`, `waterside`, `broadleaf`, `conifer`, `planted`). The types (`TreeId`, `TreeGlyphShape`, `TreeHabitat`, `PatternPiece.tree`) and the sim's `TreeSpecies` grew additively. The layer stays `species * 8 + stage` in a Uint8, so no save change. The client reads the table through `apps/client/src/render/treeTable.ts` (`treeDefOf`, `treeDefAt`, `isEvergreen`).

**Worldgen** (`packages/sim/src/map/worldgen.ts`): the rng draws are untouched (same draws, same order). After the old oak, birch or pine pick, `wildSpecies` substitutes within the habitat on a tile hash (`tileHash`, salted by `cyrb128(seed + ':trees')`): willows on oak and birch tiles within 9 tiles of water (three in four on the grassy fringe, two in four inside the wood), maples on oak and birch tiles at heights 3 to 8 (one in seven), rowans on pine tiles at height 6 and up (one in seven). Poplars are never wild. `packages/sim/test/p9g-trees.test.ts` pins, for four seeds, a hash of everything but the species (every other layer, tree presence and stage, meta, the worldgen rng's state) at its pre-P9G value, so only species changed. It also checks that every wild species shows up more than 50 times and no poplar does, and that all seven round-trip through a save at every stage. Per seed: 130 to 460 willows. The lodge's `speciesFor` counts every species and falls back on the wild ones (`forestry.ts`). This changes the lodge's choice in towns that replant, not the number of draws.

**Art** (`packages/art/src/kits/trees.ts`, `palette.ts`): one `broadleaf(id, spec)` builder for the new four. Each has a near and a far level at stages 0 to 3, its own outline and bare winter twigs, within the triangle caps of `trees.test.ts`. The willow is a low, flat dome with strands of leaf cards hanging from its rim (`willowStrands`), plus whips inside. The maple is a round, dense head. The poplar is a narrow column on a leader, filled out after the first avenue shot looked gappy. The rowan is a small airy head, at 0.78 of the size. A silhouette test pins each against the oak: the willow wider and lower, the poplar taller than 1.35 times the oak's height and narrower than 0.4 times its width, the rowan shorter, the maple round. The crown shader (`apps/client/src/render/treeMaterial.ts`) keys on `tkind`:
- the willow sways more, keeps its leaves latest and turns a yellow green
- the maple turns red through orange, brighter than the rest
- the poplar turns yellow and flutters
- the rowan blossoms cream in spring and holds red berries from late summer through autumn (`WorldEnv.berry`, set in `seasons.ts`)

**Everywhere else**: the Tree tool's picker (`apps/client/src/ui/TreePicker.tsx`, `input/tools/tree.ts`) has seven cards with a rendered thumbnail each (`thumbnails.ts` gained a `tree` kind with the crown material). The last pick is kept in `localStorage`, the ghost and drag-to-row plant the chosen species, and the eyedropper picks a tree's species. Hover and the inspector name every species and add its line ("Keeps its feet near the water and its leaves till last."). The paper map has a glyph row per species: weeping, round, column, and a small crown with berry dots. Streets can be named for each. The gallery has a grove sheet (`?scene=grove`): seven species by four stages by four seasons.

**Replaced hardcoded sites** (each now a read of the table):
- content: `validate.test.ts`'s id list; `streetNames.ts`'s `treeWords`; the `PatternPiece.tree` union
- sim: `layers.ts` `TREE_SPECIES`; `ids.ts` `TreeSpecies`; worldgen's species choice (the old pick kept, keyed by id, then `wildSpecies` by habitat); `forestry.ts` `speciesFor`'s species list and count size
- art: `trees.test.ts` `SPECIES` and its oak and birch lists; `surface.test.ts`; `dabs.test.ts`
- client render: `layers/trees.ts` `SPECIES_KIT`, `species === 3` and `species === 2 ? 2 : 0` (the crown kind), and the evergreen tint; `kitGeometry.ts` `SPECIES_KIT`; `layers/ghosts.ts` `SPECIES`; `layers/forestFloor.ts` `=== 3`; `layers/nearGround.ts` `=== 3`; the unused `markPine` removed
- client paper map: `endpaperGlyphs.ts` `species === 3`, `=== 2` and the four-row atlas; `endpaperDraw.ts` `Math.min(3, ...)`; `endpaper.worker.ts` `s <= 3`
- client UI and input: `peekWords.ts` `TREE_NAME`; `Inspector.tsx` `SPECIES`; `undo.ts`'s cast; the Tree tool's fixed `'oak'`
- gallery: `seasons.ts` and `main.ts`'s species lists
- left on purpose: test fixtures that plant `TREE_SPECIES.oak` and similar, `packages/sim/scripts/make-golden.ts` (changing its pick would change the golden), and the e2e soak's `'oak'`

**The class check**: `apps/client/src/render/treeTable.test.ts` walks every row of `content.trees` and fails if a species lacks any of these:
- a kit with geometry at every stage and both levels
- a ghost
- a crown kind in range
- a paper-map glyph shape with both inks, and an atlas row
- a name, a line and a street word

It also fails if two species share a crown kind or a glyph. `packages/content/src/trees.test.ts` checks the table itself: numbers 1 to n with no gaps, the old three keep theirs, only the poplar is planted.

**Shots** (`apps/client/e2e/p9g-shots.mjs`, seed `p9g-trees`, High):
- `p9g-valley.jpg` and `p9g-willows.jpg`: a new valley from above, then close on the willows along the river
- `p9g-poplars.jpg`: an avenue of twelve poplars along the start road, planted with real commands, then grown to full size in that client's mirror only (saplings take days)
- `p9g-maples.jpg`: autumn in the wood with the most maples (16 of 81 tiles; maples come one in seven, so the wood is mixed)
- `p9g-picker.jpg`: the picker
- `p9g-map.jpg`: the paper map
- `p9g-grove.jpg` and `p9g-grove-low.jpg`: the gallery sheet

**Cost**: draws 119 to 163 on High in these scenes (budget 450). Triangles 3.7 M to 5.0 M with shadows, the most in the close shot of a wood's edge (budget 6 M). There is no measurement from before P9G to compare. The ScatterField has up to six kinds per species, so a valley with all six wild species can draw more kinds than before. Worth a look on Low and Medium in the master's perf pass.

### P9H House dressing and the bandstand's program

**House dressing.** `BuildingCustom.dressing` (homes only) and `BuildingCustom.tune` (the bandstand only) are new optional keys, validated in `packages/sim/src/commands/customize.ts` (an unknown value, a dressing off a home or a tune off the bandstand is `INVALID`). Both are free and neither marks the building handmade: they choose a look, so the P1 ladder, charm and the balance are untouched, and no save version moves (an absent key reads as today). The rules table marks the doorstep set (`set: 'door'`: pots, pumpkins, sheaf, wreath, door lantern) and adds the front set (`set: 'front'`, six rules, seeds 612 to 617): an eaves garland of blossom, bunting, autumn leaves or an evergreen swag with red bows and a string of small lanterns, a corn stook at the door in autumn, and a candle in every front window in winter (`count.perPoint`). Absent or `null` is the household's whim exactly as before (the chance roll is still drawn, so no home changes its look); `plain` wears no seasonal rule, `door` the doorstep set every time, `front` both. The garland hangs on the eaves measured from the kit's own geometry (`eavesLineOf` in `packages/art/src/dressing.ts`), fitted by the dressing layer to the widest run at the most common eave height, to an eighth of a tile; new kits `yard-eaves-garland`, `yard-corn` and `yard-window-candle` (`packages/art/src/kits/homes.ts`) reuse the festival's garland and bunting runs (`garlandRun` takes a style now, defaults unchanged). Everything draws in the dressing's one draw; the winter lanterns and candles join the yards' light map (17:00 to 23:00, small radius) and their flames pass the flame class check with no exception.

**Customize.** A home shows a Seasonal dressing row (Their whim, Plain, Doorstep, Door and eaves) with a line for this season's set and a small picture over the house sketch, and **Dress the whole street**: the homes whose doors open on the same straight run of road (the street's name when it has one), or off the roads the homes in a row facing the same way with gaps of three tiles or less, at most 40 (`apps/client/src/ui/panels/dressStreet.ts`). The whole street is one undo (`UndoStack.groupNext` in `state/undo.ts` merges the next N submitted commands into one entry). A bandstand shows a Program row (Afternoon airs, Dance tunes, Evening waltzes, Rest the band), each with a line of its own.

**The band.** `apps/client/src/render/bandstand.ts` plans the band from the Mirror and the tick, like the musicians: dry days outside winter, never a festival's day, 15:00 to 18:00, three grown villagers (Juniper Reed first when she lives here and is not busking; never one of the day's buskers) with fiddle, accordion and drum on the deck, and four to six listeners in arcs before the steps on open ground, staggered so two or three listen through most of the afternoon, clapping at each tune's end. `render/bandstandPoses.ts` is the pose provider (priority 16, after the moments and the musicians, before the doings, with indoor residents as extras); `render/layers/bandstand.ts` draws the instruments and publishes the live music spot (`bandstand:<id>`, range 22, `music: true`), looping the program's recorded tunes in number order, one a day (`bandSound`; two each from P9M, five each after P9M2), and none when a recording is missing. The band's cards read "Playing on the bandstand" and "Listening to the band" (`ResidentInspector.tsx`, one line outside the track's paths). Debug: `__qoti.band()` (one line in `app/debug.ts`), and the debug season plans the band for the season shown.

**Checks.** `packages/sim/test/hearth/customize.test.ts` (validation, handmade stays false), `packages/art/src/houseDressing.test.ts` (the sets' semantics, the whim unchanged under any choice, one candle per sill, pieces above ground, small flames, the winter lights, the eaves line on every home kit), `apps/client/src/render/layers/dressing.test.ts` (the layer under each choice and season), `ui/panels/dressStreet.test.ts`, `state/undo.dress.test.ts`, `ui/books.test.ts` (the Customize rows) and `render/bandstand.test.ts` (the plan in every season and weather, determinism, players on the deck and listeners on open ground for every rotation, the loops present in the library, no spot for a missing one, poses and clapping, the cards' words, the provider's order). Shots: `docs/build/screenshots/p9h-*.jpg` (a street in each season at Doorstep and at Door and eaves, a winter night, Customize on a home and on the bandstand, the band at four o'clock), taken with `apps/client/e2e/p9h-shots.mjs` on the grown valley with the Village projects finished (`project=all`); the band shots clear the fixture's trees before the stand in that page's Mirror only.

**Open notes for the master's round.** The Customize line names the clock's season while the street wears the season shown; they differ only under `?debug&season=` (the Customize shot says "This spring" over an autumn street) and while the almanac turns the season. The garlands read at street distance but stay modest from the playable camera's height; the window candles mostly hide in the lit window glow. Juniper Reed busks on the green 10:00 to 17:00 by the musicians' plan, so she joins the band only on days she is not busking; whether the band should take her first is a call for `render/musicians.ts`.

### P9M2 The rest of the credits

Forty-one new recordings from the rest of the month's credits (7,484 at the start, 521 left unspent for the master), with the ledger in `docs/build/p9-takes.md` (P9M2).

**Spot sounds (22).** New spots for P9J to wire: `watering-pour`, `seed-scatter`, `brazier-crackle` (a loop), `awning-rain` (a loop) and `bucket-splash`. `sheaf-rustle` was dropped: dry straw read too bright on both takes (about 10 kHz, outside its band), so a sheaf has no sound of its own yet. Second and third takes: `axe-chop-2/-3`, `well-draw-2/-3`, `fishing-cast-3` (no `-2`), `hoe-earth-2/-3`, `saw-wood-2/-3`, `duck-feed-2/-3`, `shears-snip-2/-3`, `tea-clink-2/-3`, and one alternate each of `market-haggle-2` and `picnic-chatter-2`. Dropped after one retake: `fishing-cast-2`, `scythe-swish-2`, `scythe-swish-3` and `snore-soft-2`.

**How takes are chosen.** A sound spot always names the plain id (`axe-chop`), never a numbered take. `SpotPlayer` (`apps/client/src/audio/spots.ts`) finds the takes as `<id>`, `<id>-2` up to `<id>-9` among the recorded spots (`spotTakes`; a gap is fine), fetches them all, and on each play or loop start draws one with the player's own seeded generator (`pickTake`), never the take it played last for that id. A spot with one take plays as before. Checks: `spots.test.ts` (never the same take twice running over 400 plays, all takes heard, gaps, loops and unknown ids untouched, and every numbered take in the library reachable from its plain id).

**Everyday pieces (3).** `old-morning-bright-3`, `old-afternoon-bright-3` and `old-afternoon-gentle-3`, played by the director like the `-2` pieces (by phase and energy). `old-morning-bright-3` keeps a key override (A major over a measured major and mixolydian tie), the one to check by ear. Check: `director.test.ts` hears every everyday Old Age piece in its phase's rotation.

**Live tunes (16).** The bandstand: `bandstand-airs-3/-4/-5`, `bandstand-reels-3/-4/-5`, `bandstand-waltzes-3/-4/-5`; `bandSound` (`apps/client/src/render/bandstand.ts`) now plays a program's recorded tunes in number order, one a day (day modulo the number of tunes), instead of `-1` and `-2` by the day's parity. The town musicians: `old-loop-market-5`, `old-loop-market-6`, `old-loop-green-5`, `old-loop-fields-5` and `old-loop-windmill-5`, picked by the existing tune book by place and day (the market busker holds a lute while `-4` to `-6` are a mandolin, a dulcimer and a cittern).

**For the master: the picnic tunes.** `picnic-tune-1` (a fiddle) and `picnic-tune-2` (a concertina) are registered loops with no place, like the bandstand's, and nothing plays them yet. Wiring them is a line in the gatherings' spot code: a music spot (`play: 'loop'`, `music: true`) at the picnic naming one of them, say by the day's parity.

**Budget.** The Old Age music budget went from 60 MB to 64 MB (`OLD_AGE_BUDGET` in `tools/audio/tracks.manifest.ts`, `docs/spec/22-quality.md`); 62.0 MB is on disk, fetched only as it plays.

### P9C Builders start by day

The owner's playtest of 2026-12-09 asked why zoned lots only start building at 01:00; they approved retuning. Track P9C built day passes on each hour from 09:00 to 16:00 that only start sites and borrow from the coming night's allowance (`allowanceNight`), measured three forms that moved the tuned 70-day years too far, and shipped them off. The master added three guards and measured again; P9C2 switches on that form (`GROWTH_BY_DAY = true` in `packages/sim/src/constants.ts`):

- From Village rank only (`GROWTH_DAY_FROM_RANK`): a hamlet's builders plan by night, so the first days play as before.
- Only while a builder has no site (`GROWTH_DAY_IDLE_BUILDER`).
- Only on lots cut since the last night's pass (`GROWTH_DAY_FRESH_LOTS`): "I zoned it today, the builders came today". Land the night has looked at waits for the night.
- Only on materials the stores can spare (`GROWTH_DAY_OWN_MATERIALS`): a day's start never sends the carrier shopping.

Charter days hold on all six bench seeds, no seed has a lean day, the mean town at day 70 is 136 folk against 132, and the lanes test and the audit pass; days in the red go from 59 to 81 across the six seeds. The tables, and the forms that did not hold, are in `docs/build/cycle-p2-playtest.md`, P9C; the rule in plain words is in `docs/spec/13-ledger.md`, Starting sites.

The players are told: the Village Charter's unlock list carries `builders-by-day`, which the Charter panel and the rank-up card show as "Builders start a fresh lot the same day". The id is a word only. It goes into `hearth.unlocked` with the rest of the list, where nothing reads it; growth asks the rank (`rankAtLeast`), so a Village claimed before P9C builds by day too.

The bars stay truthful: each bar names its own kind's next hour (`nextGrowthHour(state, fresh)` with `dayFresh` per kind), so a kind whose only waiting land the night has seen says 1:00 while a lot of another kind cut that morning says the next hour. A day's pass that finds no fresh lot of a kind leaves the kind's bar as it was found (quiet, waiting for the night) instead of lighting it with "too far from any storehouse". A fresh lot the day turns down for materials says so until a pass finds otherwise. No saved state changed shape and `SAVE_VERSION` is unchanged.

Tests: `packages/sim/test/p2/growth-day.test.ts` drops its `GROWTH_BY_DAY` mock and keeps the hours, the borrowing, never more than the night alone, the cheap early return, the idle builder wait, retooling left to the night, determinism and every reason code, with one test per guard (a hamlet starts nothing by day and a Village does; a lot cut before the night's pass waits while one cut since starts; a site the stores cannot spare waits for the night, its bar saying `materials` every hour, though the night would send the carrier) and one for each kind's own hour. `growth-nightly.test.ts` now tells the hamlet's story. `packages/sim/test/golden/r1-year.json` was regenerated with `npm run golden:year -w @qoti/bench` (the autoplayer's hazel year starts by day once a Village, so its turns part from its charter, on day 13); `i0-basic.json` is unchanged.

### P9K Portraits and the folk in the interface

**The helper.** `apps/client/src/render/lookInput.ts` exports `lookInput(src, resident)`, one pure function that builds the `ResidentLookInput` for `residentLook` from the Mirror (anything with `buildings` and `stories`; the Mirror itself fits): the resident's id, species, look seed, stage, tier, the workplace's building def, the story arc (or `true` when the story is not in view), the given name, and the family name the looks run in. That family name is the resident's own `family` (the views carry `given` and `family` on `ResidentView`), not the household's: a couple's new house is called "Burrows-Quill", and a face should not change at a wedding. A child of such a house carries the double name and takes after its first half (`lookFamily`), so it looks like one parent rather than a stranger. The portrait calls it; the agents layer's `lookOf` should call the same function at merge (`residentLook(r && ctx ? lookInput(ctx.mirror, r) : {...today's fallback})`), and then the two can never disagree.

**The portrait.** `apps/client/src/ui/Portrait.tsx` is redrawn as a small inked bust of a person (warm ink `#4a3626`, flat fills, a round ground tinted a little toward the folk's color). Props are now `{ who: ResidentLookInput, size, mood }`; every call site passes `lookInput(mirror, r)` (People 34 px, the home card's badges 26 px, Wishes and the peek 40, Letters 46, the story letter's stamp 50, the resident card 60, the printed storybook 64 via a `who` field on `StoryHousehold`). From `residentLook`: skin, hair color, the six hair styles (a crop, a side part with its line, a bob that frames the jaw and hides the ears, a bun on the crown, a braid over the right shoulder, curls as a cloud), a thinning crown, a beard or a mustache, grey or white hair for elders, the build in the shoulders, neck and jaw, a child's rounder face and narrower shoulders, the shirt, a waistcoat, an apron or overalls' bib, a satchel strap, goggles, a hair bow lying flat above the temple, the neckerchief, scarf or shawl in the folk's color, and the everyday hat: all eleven kinds (baker, beret, bowler, cap, captain, felt, knit, souwester, straw, top, wide), hair clipped under the brim and a bun pinned out of sight under a hat. Small dark eyes, brows a shade darker than the hair, a short nose stroke, a quiet mouth that follows the mood band; no blush, no catchlights, no spectacles (the figure has none). At 32 px and under the bust is drawn larger and bolder and drops the ears, feathers, part line, strap and goggles. The species `LOOKS` table is gone; `folkLabel` and "One of the Riverfolk" stay.

**The Folk mark.** The top bar's Folk chip wears `FolkMark` (`apps/client/src/ui/folkMark.tsx`): two people's heads and shoulders in the goods' two-tone hand (it reuses `.good-icon` and the tone classes; its colors ride on the mark, since `village.css` is the goods' palette and its test lists the goods). The Wanted glyphs are the zone icons from `icons.tsx` (line art); they were left alone, and still read a little pale beside the goods: a call for the master.

**Every other animal.** A search of `apps/client/src/ui`, `index.html`, the title and app code and the emote list for ears, muzzles, snouts, whiskers, tails, paws, fur and the species names found nothing drawn or said of a villager outside the portrait. The mocks keep species ids as data. The Field Guide's `CreatureArt` (birds, insects, amphibians, fish, mammals) is wildlife and stays. The chronicle's and storybook's pictures are renders of the valley, so they show whatever figure P9E draws; `chroniclePictures.ts` holds only the repeat rule and needed nothing.

**Checks.** `apps/client/src/ui/Portrait.test.ts`: skin, shirt, hair and neckerchief fills are `residentLook`'s and `folkColor(species)` for forty residents across stages and folk; each of the six hair styles draws a different shape and a thinning crown its own; beard and mustache have their own shapes; every hat kind draws a distinct hat and a baker and a patron wear theirs; a child's face and shoulders differ from the adult they grow into; elders' hair is grey or white; three mouths at each size, no white or blush fills; every folk's label; no species table or animal word left in the source. `apps/client/src/render/lookInput.test.ts`: the input's fields, the trade's hat, the story arc, the wedding rule, and kin within a step of the family's skin tone across eight family names. The inspectors, books and storybook tests pass unchanged. Shots: `docs/build/screenshots/p9k-portrait-sheet.jpg` (28 people at 64 and 26 px, at 2x) and `-1x.jpg`, `p9k-people-panel`, `p9k-resident-card`, `p9k-letters`, `p9k-letter`, `p9k-storybook` (the printed book's folk by household, families plainly alike), `p9k-topbar`, `p9k-same-person`, all taken by `apps/client/e2e/p9k-shots.mjs` on the grown fixture.

**Open notes for the master.** The agents layer still calls `residentLook` without `id`, `family` and `given` (at P9E's 955795f5). For `p9k-same-person.jpg` the shots script rewrites the served module in the browser to call `lookInput` (the file on disk is untouched): with that, three of four match plainly (ginger hair and a teal kerchief; blond with a teal kerchief and skirt; a pale green cap, purple scarf and overalls). The fourth, Poplar Hedgerow (bald in the portrait), sat on a bench and his crown read dark at that distance; it is worth a close look in P9E's gallery once the figure is final. The camera's nearest stop leaves figures small, so the same-person crops are 2x upscales. `hatOf` and `frameOf` are exported from `Portrait.tsx` for the test only.

### P9E The human figure

**The figure.** `packages/art/src/kits/residents.ts` is rebuilt as a person: a torso with shoulders, a waist and hips, a neck, arms with elbows and hands with a thumb, legs with knees, shoes with a welt and a sole. A grown-up is about five heads tall and keeps the old standing height (the crown at 0.2685 figure units, `FIGURE_HEAD_TOP` 0.27), so doors, seats, hats and the camera's framing hold. Builds are scales across and through (slight 0.92 by 0.93, middling, stout 1.12 by 1.17); a child is the body at 0.7 with its head 1.234 times bigger on the neck (about four heads); an elder stands at 0.96 with grey or white hair; a baby is still the bundle in the sling. The face is small dark eyes with brows, a short nose, a quiet mouth and ears; a beard or a mustache is hair switched on per person. Six heads of hair (`HAIR_STYLES`: crop, part, bob, bun, braid, curls), with a crown that can thin on the short cuts. Ears, tails, muzzles, spines, stripes and the species tables are gone; `SPECIES_IDS`, `isSpecies` and `residentGeometry(species, detail)` keep their names (the last draws a whole figure by id for stills and old callers).

**Who they are.** `personLook(id, family, stage, given)` (`kits/people.ts`, exported from `@qoti/art`): skin (six tones) and hair (eight colors) from a hash of the family name (kin within a step of the family's skin and two of its hair), a woman or a man by the given name, a build, a hair style, a beard for some men, a thinning crown for some older ones. `residentLook`'s input gained `id`, `family` and `given` (additive); its result gained what the layer draws from (`skin`, `hair`, `hairStyle`, `beard`, `bald`, `build`, `woman`, `child`, `legs`, `sleeves`, `vest`, `headScale`, `hatScale`, `folk`), and the old `fur` and `furLight` fields now hold the skin and the hair. The folk shows only at the neck: `FOLK_COLORS` and `folkColor(species)`, worn as a neckerchief or a scarf by everyone.

**Paint and tints, with no new attribute.** The resident programs were at the attribute limit, so nothing was added per instance or per vertex, and `iGait.w` was not needed. The two tints the fur used (`iFur`, a vec2) carry skin and a second color: hair on a head, the legs' cloth on a body. Each is a packed color whose sign is a switch (`packFur(color, flag)`): on a body the skin's flag is long sleeves and the legs' flag a waistcoat cut from the trousers' cloth. A head's instance color is three switches (`headSwitches`: beard, mustache, hair on the crown). New paint channels in `rig.ts` (`PAINT.beard`, `mustache`, `crown`, `sleeve`, `vest`, `hairFar`, `legsFar`) are read in the paint code of `materials.ts`; the far figure's second tint holds hair and legs together, twelve bits each (`packFurPair`).

**Levels and draws.** Full and near: one body pool and six head pools (a head by its hair), the head's matrix the body's times `headMatrix(look)` (the look's head scale about the neck's rest pivot), head-borne things (`ridesHead`: hats, a bow, goggles, a hood, a crown of flowers) on `hatMatrix(look)` (that times the hair's room about `HAT_SEAT`). Simple: one mesh, in four shapes (short or long hair, grown or child); head-borne things ride `headMatrix`. Dot: 16 triangles, a face of skin square to the front and hair on the head's other three faces. A bald head is bald at every level: the far hair tint is the skin (`farHair`). Triangles: body 558 and a head 310 to 330 (868 to 888 together) full; 3,176 and 1,544 to 1,672 (4,720 to 4,848) near; 130 or 134 simple; 16 a dot. Instanced meshes: the old layer drew up to seven pools a level (one a species); the new one draws a body pool and up to six head pools at the full and the near level (seven, as before) and four at the simple level. Extras and props are pooled by kind as before; the one new kind is the coat (one more pool where a coat is in view at the close levels; far away the body takes the coat's color and no coat is drawn).

**The pivots that moved** (`RIG_PIVOTS`, ids unchanged, angles mean what they did): shoulders (1, 2) from (±0.068, 0.148, 0) to (±0.048, 0.196, 0); hips (3, 4) from (±0.03, 0.072, 0) to (±0.021, 0.118, 0); the ears group (5, now a braid at the back of the head) from (0, 0.255, 0.01) to (0, 0.236, -0.024); the tail group (6, now hems, coat tails and scarf ends, swaying about the small of the back) from (0, 0.07, -0.06) to (0, 0.15, 0); the head and the lid (7, 8) from (0, 0.165, 0.004) to (0, 0.207, 0.002); forearms and elbows (9, 10, 13, 14) from (±0.069, 0.106, 0.004) to (±0.048, 0.15, 0); shins and knees (11, 12, 15, 16) from (±0.03, 0.05, 0) to (±0.021, 0.064, 0). `ELBOW_Y` 0.106 to 0.15, `KNEE_Y` 0.05 to 0.064. One additive option beyond the pivots: `LatheOptions.slant`, which cuts a face corner to corner so a hairline slants from one slice of the head to the next.

**What rode the old body.** Hands: `HAND_R` (a hand at rest, x 0.048, y 0.099), `HAND_UP` (a raised hand, for umbrellas and lanterns), `POLE_GRIP` (the lamplighter's pole); props and instruments are refit to them. `CARRY_AT` and `CARRY_SCALE` place a carried bundle on the forearms of the carry pose. Couples walk `COUPLE_GAP` 0.146 apart, the new hand's reach. Clothes: overalls (a bib, a band over the belt, straps up the chest, flat over the shoulder's slope and crossed down the back), aprons (their straps on the chest to under the neckerchief), skirts and a coat's skirts with their hems on the tail group, the trades' hats, story outfits (Ansel's bow tie went with the old body), the Watch, raiders. `dressFor` in the agents layer dresses for the day: in winter or the cold a coat (`wearCoat`, the body takes the coat's color and long sleeves), something on a bare head, the neckerchief changed for a scarf in the folk's color; one thing at most on a head, and a hair bow comes off under it; a rain hood only on a bare head. The game's look input is P9K's `lookInput` (through `figureLookInput`, which keeps the fallback for an agent with no resident), so a figure and a portrait are one person. Breath comes from the head's matrix; the contact shadow is a little smaller. Seats were left to P9D (`SEAT_DROP` in `render/gait.ts`), as was every motion.

**Three notes from a close look, fixed.** The band under the shoes was an open sole ring wider than the shoe: the sole is a welt joined to the upper and closed underneath. White spikes at the baker's collar were the apron's neck loop, a straight tube through the chest: the straps are ribbons on the chest. Ragged hair under hats was a hairline stepping a whole ring between slices: the lowest hair face is cut on the slant toward the longer neighbor.

**Checks.** `packages/art/src/people.test.ts` (25 tests): a look is the same every time; kin are within a step of the family's skin and two of its hair; no beard on a woman or a child; each folk a color of its own, worn at the neck and nowhere else; children small with a child's head, elders a little shorter, builds apart; the caps at every level and style; the groups and paints of a head and a body; the far child's head; `headMatrix` and `hatMatrix`; packed tints exact as 32-bit floats; every extra and hat on every look sits on the body (hats on heads, hems on the tail group, nothing through the crown); hands meet their props; the sole, the straps and the slant; a bald look's far hair is its skin and the dot's top is hair. `apps/client/src/render/layers/agentsLook.test.ts`: `dressFor` over every folk, stage, tier, trade, flag, winter and rain (one thing on a head, no bow under it, a coat, a head cover and a folk scarf in winter, a fair day untouched); packed tints survive a pool's regrow; a resident's figure input equals `lookInput`'s. The art caps in `hamlet`, `village`, `figuresNear` and `joints` tests were kept or tightened to the new figure.

**See it.** The gallery page `?scene=people` (`apps/gallery/src/people.ts`): twelve people (the three stages, the builds, the skin and hair range, the seven neckerchiefs), `&cast=families` for four families side by side, at any level, turn, pitch and distance, by day or `&lamp=1&night=1`, with `&winter=1`, `&wear=`, `&each=`, `&prop=`, `&bundle=` and `&anim=`. Shots: `docs/build/screenshots/p9e-gallery-*.jpg`, and the game's `p9e-before-*` and `p9e-after-*` pairs from the same cameras (`apps/client/e2e/p9e-shots.mjs`).

### P9D How people move

**Where it lives.** `packages/art/src/walk.ts` is the walk's shape, one set of sums that is written into the resident shader (`walkGlsl`, `walkGlslConsts`, `workGlsl`) and read by the client (`walkLeg`, `walkBody`, `walkCycle`, `workLean`), and the arm as plain sums (`armPoint`, with the two poses a kit's grip is built to, `ARM_UP` and `ARM_FULL`, written into the shader by `armGlsl`). `packages/art/src/materials.ts` (`qRigSetup`) is the rig: what each motion does with the head, arms, legs, the braid and the waist cloth. `apps/client/src/render/gait.ts` is the client's side, pure and tested (`gait.test.ts`): the follow, the walk's share and phase, the turn, a gait each, standing about, and the body's part in every motion (`poseBody`). The agents layer only asks it. The gallery's motion page (`apps/gallery/src/figures.ts`, `?scene=motion&sheet=walk|stops|turn|stand|motions`) makes the same calls, so a sheet shows what the game draws.

**The gait model, and where each number comes from.**

| Number | Value | From |
|---|---|---|
| A walk cycle at stride 0 | 0.212 figure units, 0.36 tiles at the folk's scale | `WALK.cycle`: the stride every staged walk already counted by, and 0.8 of a body height, a person's two steps |
| The legs' swing at stride 0 | 0.466 rad either way | worked out from the rig's own hip height (`walkLegs`), so that a stance covers half a cycle; a longer leg swings less |
| Cycle length | `2 * hip * sin(swing) / duty` | `walkCycle`; the client turns ground covered into phase by it, times the figure's own z scale, which is what plants the foot |
| Duty (share of a cycle a foot is down) | 0.5 at a walk, 0.36 at a full run | `WALK.duty`, `WALK.dutyRun`: below a half there is a flight between steps |
| Walk becomes run | stride offset 0.2 to 0.7 | `WALK.runFrom`, `WALK.runFull`; the sim's own run asks for at least 0.75 (`RUN_STRIDE`) |
| The gear | up to +0.55 stride as speed goes from 1 to 2.7 times the figure's easy pace (2.3 cycles a second) | `gearStride`: on grass (1 tile a second) an adult walks briskly at about 4.9 steps a second, on a road (2 tiles a second) the stride is 0.64 and the figure trots with a flight, 5.3 steps a second. The sim's speeds are high for a body this size; a longer stride at a steady cadence reads better than a faster shuffle |
| The follow | at most 0.1 tile behind, rate 12 a second, four times that in the last half of the leash | `followStep`: critically damped, the rate raised so it never passes its goal, snapped on a jump |
| Walk in, walk out | 0.25 s, 0.35 s | `WALK_IN`, `WALK_OUT` (the brief's numbers); the phase runs on to `landPhase`, the next moment the feet pass |
| Facing | 0.85 the way it travels, 0.15 the sim's heading | `TRAVEL_FACE`: the sim's heading snaps to eight ways and looks ahead, the drawn path does not |
| Head lead | 0.85 of the turn to come, at most 0.62 rad | `HEAD_LEAD`, `HEAD_MAX` |
| Roll into a turn | 0.035 rad for each rad a second, at most 0.11 | `TURN_ROLL`, `TURN_ROLL_MAX` |
| Arm swing | 0.36 rad forward at stride 0, 0.78 of that back, times the figure's own arms and the stride up to 1.2 | the shader's walk branch; a run adds 0.5 rad and bends the elbow 1.05 |
| A gait each | stride -0.12 to 0.15, arms in eighths from -0.25 to 0.25, posture -0.3 to 0.45, bounce 0.2 to 0.6 | `gaitTraits(id, stage)`; children +0.04 stride, more arms and bounce, a skip now and then; the young +0.06 and upright; elders -0.14, stooped (posture at most -0.35), bounce times 0.4 |
| Mood and load | unhappy -0.45 posture, sleepy -0.5, a load -0.15 and a shorter stride with a lean | `gaitStep` |

**What `iGait` holds.** `x` the walk's damp (0 the full walk, 1 none), or, standing at ease, how far through a small act (0 to 1). `y` the stride offset. `z` posture (-1 stooped to 1 upright). `w`, the spare channel P9E0 left: the head's turn on the neck (radians, held to plus or minus 1.9) plus four times the arm swing's offset in eighths: `packGaitAux(head, arms) = round(arms * 8) * 4 + head`; the shader takes it apart with `floor((w + 2) / 4)`. It is full: a new per-figure number has to ride in `iMotion` (the phase or the kind).

**Motion ids** (`MOTION` in `@qoti/art`). Added: `stand` 29 (standing at ease: the phase is the weight on the legs, -1 the right to 1 the left; the kind is a `STAND` act: 0 still, 1 look, 2 hips, 3 stretch, 4 sky, 5 hat, 6 wave; `iGait.x` is the act's progress). Changed in meaning: `talk` 16 and `waveStill` 18 now read the weight from the phase too (the layer sends 0 for a staged one); walking (`AgentAnim.walk` 1, `carry` 2, `MOTION.wave` 17) the kind is `WALK_HELD` (1 the left hand full, 2 the right, 3 both: that arm keeps still); `sit` 19 takes `SIT_GROUND` (4) on top of its kind for a seat on the ground; `hold` 28 takes the kind `HOLD_PAPER` (1) when the thing held is a paper (the crier, the storyteller: both hands on it at reading height; kind 0 is the plank, the post and the catch, as before). Nothing renamed or removed. **The last id in use is 29; the next free id is 30.**

**Which motions use which joints.**

| Motion | Elbows | Knees | Body |
|---|---|---|---|
| walk, run, carry, walking wave | a light bend, more on the forward swing; a run pumps them; the carry holds both in | the swing knee folds and leads, the stance knee gives | rides the standing leg, rolls over it, shoulders against hips |
| stand (and its acts), talk, standing wave | hands on hips, the brow, the hat, the wave and the talking hand are all from the elbow | the free knee eases | settles over the standing foot |
| hop | a small bend, waving | crouch on the ground, tucked at the top | the client's hop |
| work: hammer, dig, stir, sweep | the hammer falls from the elbow and stops short of the hat, the dig draws back, forearms level over the bowl, both hands on the broom (the right low on the handle, the left above it) | a little give with the stroke | bows at the hips (`WORK_LEAN`), legs upright; a hem hangs plumb under the bow |
| dance, clap | soft elbows; the hands meet before the chest | the kicking knee bends | as before |
| play (six kinds) | the fiddle's left hand under its neck and the bow across it, the accordion's hands on its ends, the drum's sticks over its head (the stage's props, see below); the lute's left hand at the nut and the right over the bowl; both hands on the recorder | none | as before |
| sit, paper, pipe, puff | forearms along the thighs; both hands on the paper's edges; the pipe's fist comes to the mouth with the elbow down | shins hang; knees up on the ground | rests on `SEAT_DROP`; the hem lies over the lap |
| reach, throw, skip, turn, hold | a soft bend; the throw cocks and lets go; the rope's forearms; the plank and the post on bent arms, a paper held up to read (`HOLD_PAPER`) | the skip tucks; the throw's stance | as before |
| hand in hand | a slight bend (`qAz` 0.42, unchanged: the hand is 0.086 from the figure's middle) | the walk's | the couple's |
| umbrella, a lantern on its pole (hold 3) | the right arm bent, the fist before the shoulder (`ARM_UP`); the kit's `HAND_UP` is that fist | the walk's | the walk's |
| a full hand on a walk (`WALK_HELD`: the lamplighter's pole in the left, a staff or a broom in the right) | nearly straight, still, a slight give with the step (`ARM_FULL`); the kit's `POLE_GRIP` is the left palm in that pose | the walk's | the walk's |

**Idles, and how they are chosen.** `weightAt(id, seconds stood)`: the weight settles on one leg over half a second and shifts every 6 to 14 s. `actAt(id, seconds stood, options)`: nothing for 2 s (`ACT_AFTER`), then time is cut into slots of 7 to 12 s by the id; a hash of the id and the slot picks a look round (34%), hands on hips (18%), a stretch (12%), a hand to the hat (14%, only with a hat) or nothing, and a second hash when in the slot it begins. Busy hands fall back to a look; the unhappy and the sleepy only look. A glance at the sky is set off by the weather turning (each figure 0.5 to 4 s later, by its id). An act begun within a second (`ACT_APART`) of a neighbor's within 1.5 tiles is let go, so two neighbors never move together. All of it is a pure sum of the id and the time, so nothing is kept and nothing touches the sim.

**What P9J needs to add a motion.**
1. Take the next id (30) in `MOTION`, add its `bool` at the top of `qRigSetup` and a branch in the head, the arm and the leg blocks (and in groups 5 and 6 if a braid or a coat's tails should stir).
2. Joints: in the arm block set `elbow` (radians, positive bends the forearm forward), in the leg block `knee` (positive bends the shin back). To keep a foot under the hip when the knee bends, turn the thigh forward by `knee * Q_SHIN_SHARE`. An arm is bent at the elbow first, then turned about x (`qAx`, negative forward), z (`qAz`, `side` times positive is out) and y (`qAy`, minus `side` is inward).
3. A thing rigged to the hand (the broom, the can, the pipe, the hammer, a snowball: `forearmR`) rides the forearm. To put an elbow into a pose without moving the hand, take about half the bend off the shoulder (`qAx` nearer 0 by 0.52 of the elbow). A thing fixed in the figure's frame (a paper, a plank, the lute, the recorder, the laundry, an umbrella, a lantern) does not move with the arm: bring the hands to it. `armPoint(side, pose, rest)` in `walk.ts` is the rig's arm as plain sums, so a pose can be solved for a grip and a test can hold the two together (see "puts the hand where a thing fixed in the figure is held" in `walk.test.ts`).
4. The body's part (height, squash, lean, roll, turn) goes in `poseBody` in `gait.ts`; the layer and the gallery both read it. A lean over about 0.15 looks like a falling plank: bow at the hips instead, the way `WORK_LEAN` does (the client leans the body, the rig shifts it by `qBody` and turns the legs back by the same lean).
5. `iMotion` is anim, phase, seed, and hold plus four times the kind. A staged pose gives `motion`, `phase`, `kind` and `lift`; a staged walk is stepped by the gait from the provider's phase (counted at 0.36 tiles a cycle), and its prop says which hand is full (`heldHand`). A seated pose's lift is the seat's top less `SEAT_DROP * 1.7`.
6. Add a line to `STAGED` in `apps/gallery/src/figures.ts` and look at it: `?scene=motion&sheet=motions&list=<name>`.

**Hands on what they hold** (after P9E's wardrobe refit, 955795f5, was merged in; the poses were solved with the rig's own arm sums and then looked at on dressed figures).

| Thing | Where the hands go | Pose (right arm; the left mirrors unless said) |
|---|---|---|
| A paper, seated or standing (`HOLD_PAPER`) | both hands on its edges, the fold at z 0.083, y 0.158 to 0.214 | `qAx` -0.71, `qAy` 0.12 inward, elbow 0.96; a page is turned now and then |
| A plank, a post, a catch (`hold`) | palms under it, y 0.1425 to 0.1645, z 0.052 to 0.09 | `qAx` -0.49, elbow 0.71 |
| The pipe (`sit` kind 2, `puff`) | the fist comes to the mouth, the elbow down | `qAx` -0.5 to -1.0, `qAy` 0.35 to 0.57, elbow 0.5 to 1.69 with the draw |
| The lute | the left hand at the nut (0.052, 0.176, 0.055), the right over the bowl (-0.004, 0.139, 0.055) | left: `qAx` -0.22, `qAz` 0.25, elbow 1.8; right: `qAx` -0.5, `qAy` 0.68, elbow 0.7, strumming |
| The recorder | both hands on it, from the mouth down and forward | left: `qAx` -0.76, `qAy` 0.76 inward, elbow 1.65; right: `qAx` -0.69, `qAy` 0.63, elbow 1.29 |
| The band's fiddle, accordion and drum | the instruments on the stage (`bandProps`, drawn 0.1 tiles before the player) | fiddle: the left hand under the neck, the right bows across; accordion: both hands on its ends, in and out; drum: the sticks over its head |
| The broom at work | the right hand low on the handle (the broom rides that forearm), the left above it | right: `qAx` -0.62, `qAy` 0.5, elbow 0.38; left: `qAx` -0.8, `qAy` 0.95 inward, elbow 0.5, both with the stroke |
| An umbrella, a lantern on its pole (hold 3) | the fist before the right shoulder | `ARM_UP`: `qAx` -0.45, `qAy` 0.29, elbow 1.38 |
| The lamplighter's pole, a staff (a full hand on a walk) | the palm by the hip | `ARM_FULL`: `qAx` 0.09, `qAz` 0.05, elbow 0.26 |

The umbrella and the lantern were built at the reach of a straight raised arm, which read as a salute. The arm is bent now, and the kit's grip moved to that fist: `HAND_UP` in `packages/art/src/kits/instruments.ts` went from (-0.016, 0.186, 0.091) to (-0.028, 0.17, 0.066). The umbrella, the lantern and `LANTERN_LIGHT` are built from it and follow. `walk.test.ts` holds `armPoint(ARM_UP)` to `HAND_UP` and `armPoint(ARM_FULL)` to `POLE_GRIP` within 0.003 figure units (half a hundredth of a tile), so neither side can move alone.

**The seated hem.** Skirts, aprons, coat skirts and cloaks hang from the waist cloth's group (6) below `HEM_Y`. Seated, those vertices (the rig takes `position.y < 0.1355`) pitch forward with the thighs, 0.75 rad on a bench and 1.6 on the ground, and then fold down at the knees (0.4 and 1.3 rad about a line at y 0.085 and 0.11), so cloth lies over the lap and hangs past the knees instead of passing through the seat. Bowed over work the hem turns back by the bow, so it hangs plumb. The scarf's ends, in the same group above the line, keep their sway.

**A slow frame.** The lean's spring is stepped in sixtieths of a second whatever the frame took. Before that, on a machine drawing ten frames a second or fewer, the spring grew instead of settling and folk ended up flat on the ground (seen in the grown fixture under the software renderer; `gait.test.ts` now steps it at a tenth of a second and checks it settles).

**Cost.** No attribute, no mesh and no draw call is added (`joints.test.ts` holds the resident programs to 15 attributes). Measured in the grown fixture on Medium with the perf panel (`__qoti.perf`, twice each) at 900 by 560, on the software renderer this machine has (SwiftShader, no GPU: one to two frames a second, so the numbers only say "within noise", not what a player's machine gives). Before is a3d22b64, the cycle branch as P9D found it; after is this branch, which also carries P9E's wardrobe refit.

| | Before | After |
|---|---|---|
| Draw calls, the whole frame | 244 | 244 |
| Draw calls, the agents layer | 37 | 37 |
| Triangles | 1,520,587 | 1,520,424 |
| The agents layer's own work, ms a frame (`layerCpu('agents', 100)`) | 1.17 | 1.18 |
| Moving frame, average ms (two runs) | 711.4, 713.5 | 687.2, 621.0 |
| Moving frame, 95th percentile ms | 916.7, 1100.0 | 900.0, 950.1 |
| Still frame, average ms | 827.7, 827.7 | 861.1, 916.6 |

**Review shots** (`docs/build/screenshots/`). The stride, eight frames, side and three-quarter: `p9d-walk-child.jpg`, `p9d-walk-adult.jpg`, `p9d-walk-elder.jpg`, `p9d-walk-road.jpg` (2 tiles a second), `p9d-run.jpg`, `p9d-walk-unhappy.jpg`, `p9d-walk-carry.jpg`, `p9d-walk-umbrella.jpg`, `p9d-walk-lantern.jpg`, `p9d-walk-hand-in-hand.jpg`. Planted feet from a camera that stays put: `p9d-feet-planted.jpg`, `p9d-feet-planted-road.jpg`. `p9d-stops.jpg`, `p9d-turn.jpg`, `p9d-stand.jpg`. The motions, four frames each, three-quarter and side: `p9d-motions-work.jpg`, `p9d-motions-seats.jpg`, `p9d-motions-hands.jpg`, `p9d-motions-doings.jpg`, `p9d-motions-play.jpg`, `p9d-motions-band.jpg`. Six motions before and after: `p9d-before-after.jpg`. In the game: `p9d-game-walkers.jpg` (residents at 1x and at 3x), `p9d-game-bench.jpg`, `p9d-game-folk.jpg`. All but the before row are from the gallery's motion page (`?scene=motion&sheet=...&bare=0`, the parameters are listed at the top of the page's code in `apps/gallery/src/figures.ts`) or the game on this branch.

**P9E's notes, and what was done with each.** Taken as given: the lute's two hands, the recorder, the reading paper, the plank, the pole in the left hand (`POLE_GRIP`), the hem pitched forward when seated (with a fold at the knees added, since a pitch alone left the hem sticking out past them). Taken another way: the pipe (the prop lies along the forearm, so no natural arm stands its bowl upright at the given point; the fist comes to the mouth instead and the bowl sits by it), and held up (`HAND_UP` was moved to the bent arm's fist instead of the arm reaching the old point). Unchanged: the couples' `qAz` 0.42. Left to P9E: `SIT_DROP`, `SIT_LIFT`, `COUPLE_GAP`, the head's top, the bundle, the breath and the shadow.

**Edits outside the owned paths.** `apps/client/src/render/momentPoses.ts` and `gatherings.ts`: the seat lifts read `SEAT_DROP` instead of the old body's 0.03 (the human's hips are higher, so a seated figure floated a fifth of a tile over its bench); P9E takes these constants over, so the final merge will touch the same lines. `apps/gallery/src/main.ts`: the `motion` route. `packages/art/src/kits/instruments.ts`: the one constant `HAND_UP`. `packages/art/src/index.ts`: exports.

**Still open.**
- The game was watched in stills only. The software renderer draws one to two frames a second and the sim itself runs slow under it (walkers covered 0.14 to 0.38 tiles a second of the wall clock at 1x and 0.45 to 0.97 at 3x), so motion at its true speed was judged on the contact sheets, which make the same calls as the game. The first look on a real GPU is the master's playthrough: the stop, the turn and the idles are the things to watch.
- The band's hands were placed by the arm sums for the stage's props and never seen with them (the gallery draws no stage). The festival kit's instruments also stand at heights set for the old body. Both want a look at a festival.
- A broom carried on a hanging arm reaches below the ground (the prop is built down the line of the arm).
- Legs come through a skirt on a hop, a dance kick and a run, in the skirt's color, as P9E designed it.
- The pipe's bowl lies by the fist, not upright before the mouth.
- The left elbow crosses the chest in the sweep.
- The thigh's top shows as a notch at the waist on a long stride; that is the body's geometry.
- Folk still slide up to a tile onto a bench seat, as before.
- Until P9E's agents layer lands the game draws whole figures by species id with the refit extras; the seated hem was seen in the game on one skirt on a bench (`p9d-game-bench.jpg`) and otherwise in the gallery.

