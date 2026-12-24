# I4 wave two: The wider valley (plan and proposed rulings)

Written by I4X (the I4 master) on 2026-12-21, against the hub at wave one's merge, from two read-only surveys of the code (parcels, the rim, water, deposits and carriers; threats, landmarks and time-lapse). Wave two waits for wave one to reach `main`. Its contracts cycle, I4.5, is planned first: its master reads this file against the code of that day, confirms or replaces each proposed ruling below with a reason, and makes this file the wave's notes as `i4-wave-notes.md` was for wave one. Nothing here is built.

**Since then (2026-12-23)**: E1 Two at the table (`docs/spec/23-two-at-the-table.md`) went in between the two waves and took **save version 15** (`migrate14to15`, eight table slices). Wherever this file or `cycle-i4-5-contracts.md` says version 15, read 16, and take the fixture from version 15. E1H also lets the map change by itself at midwinter (`systems/wilds/`): parcels, canals and levees should say what a turn may not touch (`rules` of the turns).

## Scope

The roadmap's I4 Town items that wave one left (`30-roadmap.md`, I4 Town; the owner split the iteration on 2026-12-20):

- **Parcels and expansion** (`10-world-and-building.md`, Parcels; `15-progression.md`, Expansion): sixteen parcels, each opened by its rule (rank reached, a coin price, a bridge built to it, or a feature cleared), locked ones drawn desaturated with a soft fog edge; new parcels reveal resources.
- **The worldgen rim** (the owner, 2026-11-17): a valley that slopes out into the hills instead of a cliff ring, new valleys only, beside parcels.
- **Canals, locks and barges** (`18-eras.md`, Age of Steam: "canals, barges and the River Dock as the freight network"; coal "from a pit on a deposit or by barge").
- **Levees and irrigation ditches**, and the ditch and moat of `14-challenge.md` (slows; blocks wolves). "Raised foundations wait for I4's levees" (`14-challenge.md`, floods).
- **The great owl, river raiders and the bandit chief** (`14-challenge.md`, the threat table), with the Watch's patrol routes (`14-challenge.md`, The Watch: "from I4, patrol routes") and camps and dens cleared by Watch expeditions.
- **The block builder for landmarks** (`10-world-and-building.md`, Customization, Phase 3; P21).
- **Time-lapse** (`12-hearth.md`: "rendered from stored periodic snapshots"; P25).
- **The look of all of it** (V5D).

Not in wave two: the Age of Steam's smugglers on the canal and the factory fire (`18-eras.md`; neither is on the roadmap's I4 line), the horse tram, sand's use, Market Town's trial (I5 decides whether the bandit chief is it).

## Proposed cycles

| Id | Cycle | Kind | Owns (in short) |
|---|---|---|---|
| I4.5 | The wider valley's contracts | serial, the wave two master with executors | contracts, content types and stand-ins, save version 15, the new-valley setting, stubs wired, these notes and the briefs |
| I4J | Parcels and the rim | parallel (Opus) | worldgen's wide land (the rim, the parcels' rules, founding's open parcels, seams, camps' and dens' places), `parcel.buy`, the open state and its readers |
| I4K | Canals, locks, barges and coal | parallel (Opus) | `terrain.canal`, canal water and locks, towpaths and bridges over canals, the wharf and the barge, the coal pit |
| I4L | Levees, ditches and the moat | parallel (Fable) | the levee and the ditch as pieces, the flood's and the drought's new exemptions, the moat's rules |
| I4M | The owl, river raiders and patrol routes | parallel (Opus) | threat kinds, the owl's nights, the river raid, the boom, covered storage, lantern bearers, `watch.setRoute` |
| I4N | Camps, dens, expeditions and the chief | parallel (Fable) | features, `watch.expedition`, the chief's band, the wolves from a den |
| I4O | The block builder | parallel (Opus) | landmark blocks in the sim, the block tool in the client, the Lighthouse converted |
| I4P | Time-lapse | parallel (Fable) | the frame store (protocol, server, the client's IndexedDB), the player |
| I4Q | The wider valley's interface | parallel (Fable) | the parcel map and buying, the canal, levee and ditch tools, routes and expeditions on screen, the threats' letters and panels |
| I4R | The bench | parallel (Opus) | the wide land's profiles, the advisor's land, canals and expeditions, the audit's new dead ends |
| V5D | The wider valley's look | parallel (Fable), beside the wave | the rim's slopes and horizon, the fog edge, canals and locks, barges, levees and ditches, the owl and the raiders' boats, camps and dens, the block pieces, the time-lapse's frames |
| I4Y | Integration and tuning | the wave two master | as I4X |

The I4.5 master may merge or split these; the ids after I4J follow the alphabet and skip I4I.

## Proposed rulings

Each is the I4 master's proposal of 2026-12-21. I4.5 confirms it or rules otherwise, in this file, with the reason.

**W1. The new land is for new valleys, behind one setting.** `ValleySettings.land?: 'wide'` (absent: the land as before). The title's New Valley card sets it on every new valley once wave two ships. With it, worldgen makes the rim, locks the parcels with their rules, and places camps, dens and coal seams; without it nothing changes. *Why*: a saved valley keeps its map, so worldgen reaches only valleys made from a seed; P12H's lean set the pattern (an optional setting through `normalizeSettings`, `packages/protocol/src/valley.ts`, set in `app/title/actions.ts`, passed to the New Valley card's painter); one setting means one set of new pins, and every existing pin (the twelve pinned seeds, the no-lean snapshot, the golden year, the inert snapshot, the bench seeds, the client's rim test) holds. The bench adds wide profiles of its own.

**W2. Version 15 takes nothing away.** A version 14 valley migrates with every parcel open, no camps, dens or seams, and its floodplain as founded; a version 14 Lighthouse gets W14's default blocks. Nothing a player built becomes locked, moves or changes look.

**W3. A parcel's state is saved by parcel.** `WorldState.parcels: ParcelRow[]` (16 rows by id: `rule`, its numbers, `open`), written by worldgen and the commands that open one. `parcelUnlocked` (the sim's `map/reader.ts` and the Mirror's) reads the layer and the row. Locked land refuses what `LOCKED_PARCEL` refuses today and is skipped by zone and district painting; it never stops walking, reach, raids, wolves, the carrier or a road already there.

**W4. Founding opens enough land to found a Hamlet.** The parcels holding the start window, the valley road and the gate, the guaranteed stone and clay and the river bank the start uses open at founding (rule `start`). Measure on the pinned seeds and the bench seeds first: if founding opens more than four parcels on any of them, reshape the parcels around the start (its cell seeded on the start window's center and grown to cover it) rather than open half the map.

**W5. Each parcel's rule comes from its ground.** At worldgen, in this order: a camp or den inside: `feature`; across the river from the start: `bridge` (a road over the river ending inside it; the spec's bridge cost, three times a road's, becomes real with it); mostly hills (the rim's slopes): `rank` (Town); otherwise `coins` (a price by its ring from the start; `parcel.buy` from coins in hand, never the tab, only next to an open parcel). Each rule's numbers are content (*tune*).

**W6. One raid a season, now with a kind.** `kind?: 'river'` on `ScheduledRaid`, `LiveRaid`, `RaidRecord` and their views (absent: bandits). The season keeps one raid slot (Ruling 10's trial takes it as before); a river valley's raid comes by boat when its richest valuables stand within reach of the river, never as a second raid. River raiders row a boat grid over river (and canal) tiles, land at the bank nearest their target, never come while the river is frozen, and go for docks, wharves and stores within reach of the water; the boom (a defense on river tiles) and towers within range counter them. The great owl is not a raid: like the wolves, its nights are saved as day indexes, its flight is derived, and it shows as view rows (a new `AgentFlags` bit, 32768).

**W7. Wave two's threats wait for Town rank**, and on each dial they act as the bandits and wolves do today (Peaceful: the owl is seen and heard and takes nothing). *Why*: every pre-Town pin and the golden year (a Village year) hold, and a Hamlet's first year stays gentle. The eras spec lists the owl among the Old Age's challenges; a Town is still in the Old Age until its Charter is sealed, so nothing contradicts it.

**W8. The bandit chief leads the Large band**: a raider flagged `chief` in a Large band, from Town rank, at most one a year, coming from a camp when one stands. Capturing the chief is a Chronicle moment and a Reformed resident like any bandit. Whether the chief is Market Town's trial is I5's (wave one's Ruling 2).

**W9. An expedition is a raid in reverse, with no new stream.** `watch.expedition { feature }` sends the Watch for a day (an override like duty); the result compares strength with the feature's (*tune*), the margin from a hash of the seed, the day and the feature. A failure sends the members home shaken (`shakenUntil`) to try again; a success clears the feature, opens its parcel, and gives renown, a Chronicle line and a mark. Camps and dens are founding features of the wide land (a small saved list), inside `feature` parcels; the winter wolves come from the nearest den while one stands, else from the forest as today.

**W10. Patrol routes are the Watch's posture, walked.** `WatchState.routes?` (at most two routes of two to eight waypoints on roads), set by `watch.setRoute` (a new command); the members on duty walk them in the evening (view rows); a patrolled tile counts as watched (`systems/threats/watched.ts`) and as held ground in a raid. The hidden guard tool comes back with routes.

**W11. Canals carry water at their own level, and locks join the levels.** Canals are `Water.canal` (4), dug by `terrain.canal { tiles }` joined to the river or another canal, on ground up to height 4 (*tune*); a canal tile's water stands at its tile's level, its land neighbors at that level or higher (a cutting, never an embankment), its canal neighbors at the same level or one apart across a lock (a piece on the canal). Rivers and ponds stay at 0; floods ignore canals above 0; ice is the valley's. *Why*: a lock that joins nothing is a decoration, and the picture-book canal town climbs; the alternative (every canal at 0, so canals stay on the low bank by the river under the pond rules and locks are pieces with no rule) is cheaper and I4.5 should take it if raised water costs the renderer or the walk grid more than a cycle. Measure first how much of each pinned seed's start ring lies at heights 0 to 4.

**W12. Barges are the carrier's third vehicle.** A wharf (on a canal or the river bank, `waterEdge`) lets a barge call (every few days, its units and carry cost content, stopped by ice) for heavy goods and coal from a neighbor reached by water; its walk along the water is view rows. Not a logistics vehicle: porters and carts stay local. *Why*: the carrier already prices, books and logs every unit that crosses the valley's edge; the inert snapshot and the carrier's budget hold with no wharf (measured through `held()`; the carrier's day has no headroom).

**W13. Levees and ditches are pieces; the moat is canal.** A levee (an earth bank, a run on floodplain tiles) spares what it shelters: `SparedBy` gains `'levee'` (a building on the floodplain with a levee between it and the river within a few tiles). An irrigation ditch (a run joined to water at one end) spares farms within three tiles from a drought (a second exemption beside water coverage), slows raiders (`DecorDef.slows`) and turns wolves (a new `DecorDef` member). A moat is canal tiles beside a wall: water already stops raiders and wolves; gates and bridges cross it; `WOULD_ENCLOSE` and `CUT_OFF` apply as to walls.

**W14. A landmark's blocks are saved on it.** `Building.blocks?` (packed position, kind and turn within the def's plot, at most 256, at most eight high), placed and lifted by `landmark.setBlocks { id; add; remove }` (one undo a stroke), each block's goods delivered as a module's are; pieces adapt in the art (roofs join, stairs where levels differ, arches over a passage), derived as wall joins are today; charm stays the def's (blocks change the look, not the numbers); the far level holds 600 triangles. The Lighthouse converts first (a version 14 one gets a default set); the Town Hall and the Stone Bridge keep their kits in wave two.

**W15. Time-lapse lives outside the sim.** The room keeps a thin frame once a day at noon (the height, terrain, water, tree, road and field layers and the buildings' footprints and kinds, about 13 KB gzip; about 0.35 MB a year), first write wins, kept for the valley's life, listed and fetched through `RoomStorage` and the client's IndexedDB; the player paints them in the endpaper worker as the map in ink and wash, frame to frame. A `.qoti` export may carry them. A valley starts its time-lapse when it first opens on wave two (its seasonal backups may seed a few earlier frames). No saved sim state and no hash.

**W16. Coal seams in the hills, the pit from the Age of Steam.** In the wide land, seams (`Deposit.coal`) lie in the rim's parcels; the coal pit (a building on a coal deposit, an innovation of the Age of Steam) digs coal, so the cart's coal from Port Amberly gets a rival. Sand stays unused (I5).

**W17. Words.** "Den" is the spec's word: the folk test (`packages/content/src/folk.test.ts`) gets an allowed entry for "wolf den" rather than another word.

**W18. Budgets.** Worldgen with the rim under 300 ms; the carrier's day with a barge within its line; a river raid inside the raid run's 0.18 ms a tick; the owl's night and routes measured at City scale; every new bench line through `held()`. Free system orders (roughly 1 to 9, 11, 13, 16 to 19, 21 to 23, 27 to 29, 32 to 39, 42 to 46, 51, 53, 55, 102 and on); free `Flags` bits 32, 64, 128; free `Water` and `Deposit` values from 5; road values 5 to 7 (4 is I5's avenue). A new RNG stream only if a draw needs one, appended in its own commit.

## What exists (read 2026-12-21; I4.5 reads it again)

- **Parcels**: the `parcel` layer (0 to 15, saved, hashed, never written after worldgen) from `assignParcels` (`map/worldgen.ts`: a Voronoi over a jittered four by four grid, 32 draws from `worldgen` after the deposits; the cell holding the start's center is 0). `parcelUnlocked` is `inBounds` in the sim and the Mirror. `LOCKED_PARCEL` is checked by placement (buildings, roads, trees, decor, walls), terraforming, ponds, gathering and fields; zoning and the health view filter silently; painting, road removal, walking, reach, raids and wolves never look. The client draws nothing and has the words.
- **The rim**: worldgen's outer ring is high mountain (walkable at cost 4) with the river notching it; the client fakes a slope (`render/surface.ts` `rimLevel`, `render/ground.ts`, `render/layers/horizon.ts`; `surface.test.ts` pins the sim's outer six tiles as mountain). Any height change before the forest step moves every draw after it.
- **Water**: none 0, river 1, deep river 2, pond 3, canal 4 (never written; already read by shelter, habitat, desirability, charm, the `waterEdge` site rule, street names; the client draws it). All water stands at 0 (asserted). Only `terrain.pond` digs to 0, on ground at height 1 or less. Bridges are any road over at most six water tiles at a road's price. The River Dock and the boat are Millhaven's; Port Amberly is the cart's.
- **Floods and drought**: the floodplain flagged once at founding; `sparedBy` (`systems/weather/spared.ts`) knows sandbags and shelter; drought exempts grain farms near water coverage (`systems/weather/effects.ts`).
- **Threats**: one raider kind; one raid slot a season (`threats.scheduled`), which the Town's trial takes; pressure, deterrence, the scout, watched ground, the raid run (0.18 ms a tick), the raider grid, held spots, defenses, the Watch with up to three guard tiles (the guard tool hidden), wolves (nights as day indexes, the pack derived), captives and `bandit.decide`. Reserved and unread: `ThreatDef` rows for bandits and wolves.
- **Deposits**: stone, clay, sand 3, coal 4; written only by worldgen and the Works lean; read only by placement.
- **Landmarks**: fixed defs with their own kits (the Stone Bridge, the Town Hall with module slots, the Village projects); the Lighthouse (wave one) borrows a shed. Every ghost kind is one piece.
- **Snapshots**: the room asks for one every 300 turns and on pause; it keeps the latest 20 and the newest of each season label forever; `RoomStorage` has `latestSnapshot()` only; Chronicle pictures are 320 by 200 and stay out of `.qoti`. The endpaper map paints in a worker from `EndpaperInput`; the title backdrop renders a stored snapshot through the sim host and the Mirror.

## Open questions for I4.5

- W11's water levels against the renderer's water and the walk grid; W4's reshaping against the pinned seeds.
- Whether a Village can buy land (a `coins` parcel's rank), or only a Town.
- Whether a camp grows from pressure or only from founding (W9 proposes founding only).
- Where the barge reaches (Millhaven downriver, Port Amberly by the coast, or both).
- Whether the golden year moves (it does only if a wave two rule acts before Town rank or on a valley without the setting).
- Whether the cart should give each good a site waits on a turn. It loads Materials in the goods' order, so on a full cart a tavern waits on six bricks behind the new homes' timber (hazel, four days); a turn for each moves every valley's cart and its pins.
- Whether a Town's growth should wait for hands. Farms, shops and workshops go on being built while half the jobs stand open, so most run on one hand of three. It is the game's old shape (a Village's too) and wave one left it; more land will show it more.
- Whether five Town pages take a Treat in the Town Book: Quiet Lane with tea, Bandstand on the Green with cordial, Festival Ground with pies, Allotments with jam, Riverside Steps with cider (content lines; wave one's Ruling 58 says why they waited).

## Lessons from wave one to keep

- Content-wide figures move every valley: a new charm radius past five raises `CHARM_REACH` and changes every valley's charm from day one (the Lighthouse's radius was held at 5 for it).
- The Mirror's numbers are up to an in-game hour old; e2e specs read the sim or stop the clock.
- One host calibration (`tools/measure/hostSpeed.ts`, `held()`) for every wall-clock bound; a cycle never loosens one.
- Every stand-in a contracts cycle lays carries a marker naming the cycle that replaces it. Wave one's are gone and `test/stand-ins.test.ts` now holds that none comes back, so wave two's take a marker of their own (`// I4W2 stand-in (<cycle>): ...`) and I4.5 widens the test to count them down.
- **Tune at the dial players start on.** The sim founds valleys Peaceful; the New Valley card, the lanes test and the Town fixture play at Standard. Wave one's first claim table was read at Peaceful without anyone noticing. `npm run road` takes `ROAD_THREAT` (Standard unless told); read both.
- **A Town has more jobs than hands, always** (half to two thirds of them filled, on every seed). A building that must run (a wharf, a lock, a coal pit) needs two things decided when it is designed: where its hands rank in `slotPriority` (`systems/residents/jobs.ts`) and where its goods rank among the hauls (`JobClass`, `systems/logistics/index.ts`). Left to the defaults it stands empty or unsupplied, now and then, and no check says so for days (Ruling 60).
- **What a pattern takes in, it silences.** A building that is a member of a pattern's site is no place of its own. A page about a stretch of town goes in `PLACES.streetPatterns`; one about a building keeps what the building brings through `Place.hosts` (Ruling 59).
- **A number the player reads comes from the rule that acts on it.** The page said a town held forty cloth to spare, the offers believed it, and the cart, counting for itself, loaded none (Ruling 61). R3X had found the same trap in the lanterns' candles. Barges, wharves and coal pits will show counts of their own: one function each, read by the view and the rule alike.
- **The bench's Hearth cannot make three of the pages it is hinted** (Kitchen Garden, Hedgerow Lane, Sitting Wall), and since a hint stays up until its page is found, every bench valley ends with those three up. Where a bench Town waits long on its eighth page this is why; a person makes each in a minute. I4R teaches it before it reads claim days again (it moves the golden year, so it is a round of its own). Its Ledger has a gap of the same kind: with every wood it has gone it looks for a new Lodge within its porters' reach alone (`lodges` in `advisors/land.ts` asks `want`, not `withOutpost`), so hazel burned its last log two days before the thaw with nearly seven thousand trees standing further out.
- **Read a Town's breakfasts, not only its claims.** Claims, trials and coins all read well while three hundred folk went hungry at the end of every winter (Ruling 64). `npm run road` and the outcomes read breakfasts now: a cycle that adds land, hands, a haul or a season's rule reads them on every seed, through at least two winters of a grown Town. The causes were found by following one hungry morning's food (golden in a field, behind a full door, in a granary a town away, in nobody's arms) and never from an average.
- **What a pair does to prepare has to add up.** The posts, a tower, the bell, the lanterns and the turn-out each helped on a test Village and undid one another in a grown Town (Ruling 62). The owl, the river raid, the boom, the routes and the chief each bring one more: try them together, on a grown save, before any number is tuned.
- **Two calendars.** `calendar(tick).year` counts years from 1; `seasonAt`, `seasonNow` and every saved row count from 0. The bench compared one with the other, so its play for the trial's day had never run, and the tables blamed the trial. Ask the sim's own reader (`raidTrialNow`) instead of comparing years.
- **Let someone who did not write a rule try to break it on saved Towns.** One reader with scripts of their own found eight faults in rules that had passed every test and every table, two of which could have stopped a town for good (I4X's As built). Keep a dozen grown saves by day for it.
- A detector reads the pass's shared walk of the map (`patterns/shared.ts`: roads, bridge decks, ponds, trees) and never walks it alone: three that did took more than all the others together.
- Two seats in software on a two-core CI host take minutes to come up: a two-seat spec waits for its joiner with a limit of its own (`era-moment.spec.ts`), not `waitLive`'s two minutes.
