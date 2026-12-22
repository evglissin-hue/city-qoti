# 13. Ledger

The Ledger lane is a complete game (P1): land, streets, trade and budgets, with levers instead of busywork (P32). Money is stored as integer pennies (100 pennies = 1 coin); the UI shows coins.

**Status**: the zones-first Ledger, accepted by the owner on 2026-11-10 and built in R1 (`30-roadmap.md`). It replaces the chain economy of I1 to I3, whose spec is kept in `archive/13-ledger-chains.md`. Until R1X merges, the code on `main` still runs the archived rules, so read the archive for what exists and this doc for what to build. Sections marked *kept* carry over as built; their fine print is in the archive, under the heading each one names.

**Why it changed** (the owner, 2026-11-10: "not 30 different production chains"; measured the same day with the autoplayer on seed willow, 70 days): the chain economy had 25 goods and 27 kinds of hand-placed production building, with nine more goods planned for I4. In 70 days one sensible player placed 154 buildings by hand (69 production buildings of 16 kinds), paused or reopened a workplace 261 times, changed a trade order 321 times and painted a zone 5 times. No household reached Craftsfolk in 52 days at Village rank, on either seed tried. That is micromanagement, which P32 rules out.

## The five rules [R1]

1. **Zones are the economy.** The Ledger zones land and the town builds, staffs and runs the businesses on it. Hand placement is for specialized buildings, services and special homes.
2. **Two steps at most.** Land gives raw goods; a workshop turns raw goods into a made good. A made good is never an input to making something, so no workshop ever waits on another workshop. A service may use a made good up (the tavern pours cider): it makes nothing, so nothing waits on it (R1.0's content test checks every trade and every method that makes something).
3. **Nothing stalls.** The carrier imports any shortfall and sells any surplus by itself, within rules and a budget the Ledger sets and within what it can carry. Making things in the valley is cheaper, gives work and keeps the town safe when the pass is closed, but it is never a precondition.
4. **Five balances.** The Ledger reads Food, Fuel, Materials, Wares and Treats, each as an amount (days of cover) and a variety (flavors on offer), never a list of every good.
5. **Ranks add decisions, never chains.** A new rank or era may add a district policy, a kind of street, a trade route or a specialized building. It never adds a link the Ledger must place for something else to work. The raw goods below are the whole list for the life of the game, but for coal in the Age of Steam.

## Goods: families and flavors [R1]

Every good belongs to one family and is raw or made. A flavor is a good seen from the household's side: bread, fish and cheese are flavors of Food.

| Family | Raw goods (from land) | Made goods (from raw goods only) | Used for |
|---|---|---|---|
| Food | grain, vegetables, fruit, fish, cheese | bread (grain) | eaten daily; grain is eaten as porridge, the plainest flavor |
| Fuel | firewood | none | warmth in winter, brick firing, fires at places [R3] |
| Materials | timber, stone | brick (clay at the brickworks, fired with firewood) | construction, roads, walls |
| Wares | none (wool is raw, and only an input) | cloth (wool), furniture (timber), candles (honey) | household goods; candles light windows and lanterns [R3] |
| Treats | honey | cider (fruit) | bought of an evening (`19-evenings.md`), festival menus |

- **16 goods** in R1: grain, vegetables, fruit, fish, cheese, bread, firewood, timber, stone, brick, wool, cloth, furniture, candles, honey, cider. Base prices carry over from the archive where the good existed (grain takes wheat's, timber planks', brick bricks'); all *(tune)*.
- **Raw goods are useful as they are.** Raw food is eaten; timber and stone build. A workshop adds value and variety and is never a gate: without a baker the town eats porridge, fed and a little bored.
- **A made good takes one or two raw goods**, listed above. Bread feeds more than the grain it uses (2 grain to 3 bread); 1 fruit presses 2 cider and 1 honey makes 3 candles *(all tune)*, so comforts never take many hands.
- **Spoiling** as built (archive, Goods): fish 2 days, bread 3, fruit 4 *(tune)*; cheese, grain and vegetables keep. A granary halves it.
- **Seasons** as built: vegetables and fruit by season, no fishing on a frozen river, honey rests in winter, grain sown from Spring day 1 to Summer day 3 and cut when golden.
- **Later flavors** never add work for the Ledger. They arrive through people and places (`19-evenings.md`): a master's good [R3] (nine, such as pies, smoked fish, jam and coats, each made from the same raw good by the master's own business), a named specialty [R3], or a trade deal (tea from Port Amberly [I4]). Coal joins Fuel in the Age of Steam (`18-eras.md`).
- Gone with the chains: logs, planks (now timber), flour, clay, yarn, milk, herbs, tools, coats, furniture's plank step, pies as a base good (they return as the master baker's). Per-good quantities stay arrays indexed by good index.

## Land and specialized buildings [R1]

About a dozen hand-placed buildings, each one decision about the valley's ground. A specialized building has a **site rule**, and most have a **reach** (walking distance along roads, 24 tiles unless noted *(tune)*) and a **capacity** (how many businesses or homes it serves). Placing one shows its reach on the ground. None is a bonus on someone else's work: each makes something, stores something or lets a trade exist.

| Building | Rank | Site rule | What it does | Crew |
|---|---|---|---|---|
| Forester's Lodge | Hamlet | 12+ mature trees within 8 tiles | fells and replants its wood, and while the ground its level reaches holds fewer trees of any age than its rule (the town grew into it) plants rather than fells; with nowhere left to plant it rests and says so, and keeps the trees its wood can come back from (R1X; I4X, which counted eight tiles at every level); makes timber, and firewood toward the season plan's Fuel reserve | 3 |
| Quarry | Hamlet | 4+ stone deposit tiles in the footprint | stone | 3 |
| Fishery | Hamlet | door on the water's edge | fish; rests while the river is frozen | 3 |
| Windmill | Hamlet | open ground, no building within 2 tiles | lets bakers set up in its reach: 2 bakers, or 4 when it stands 4+ levels above the ground around it | 1 |
| Granary | Hamlet | road at the door | keeps 1,200 Food *(tune)*, which spoils half as fast in store, as it does in today's storehouses; homes and shops in reach draw on it | 2 porters |
| Storehouse | Hamlet | road at the door | keeps 800 units of Fuel, Materials, Wares and Treats *(tune)*; the porters' hub | 4 porters |
| Market Stall | Hamlet | road at the door | an outlet for Food and Treats for homes within 14 tiles; either lens may place it | 1 |
| Sawmill | Village (Water Wheel) | door on the river's edge | lets carpenters set up in its reach (3 carpenters); saws by hand, for one carpenter fewer, while the river is frozen | 2 |
| Brickworks | Village (Brick Kiln) | 2+ clay deposit tiles in the footprint | brick, burning 1 firewood for 6 bricks | 3 |
| Market Square | Village | 3x3 of open ground on a street or lane | six stalls in one place selling every family: the town's main outlet, where the carrier sets out what it brought, and the site of market day | 3 |
| Trading Post | Village | within 6 tiles of the valley road | the carrier's depot: more carried each day and better terms (see The carrier) | 2 |
| River Dock | Village, renown 1 | door on the river's edge | a boat to Millhaven every 3 days | 1 |
| Cart Shed | Village (Carts) | door on a lane or street | one cart for long hauls | 1 |

- **Stores are sized for about one granary and one storehouse to every 150 residents** *(tune)*. The winter reserve counts Food and Fuel wherever they lie (granaries, storehouses, shelves, pantries, a farmstead's own buffer and sheaves still standing), so a reserve is never only a matter of building granaries. *As built (I4X)*: where a granary stands matters as much as how many there are. Food goes to a Granary, the Great Barn and the shops, never to a Storehouse, so food made where no granary is in the porters' reach stays at its door (Labor, below).
- Services and civic buildings stay hand-placed as built: Town Hall, Builder's Yard, Well, School, Herbalist, Tavern (also a place on the evening round from R2), Bath House, Watch House and the defenses (`14-challenge.md`).
- The Forester's Lodge is the old woodcutter, forester and chopping shed in one; the Brickworks is the clay pit and kiln; the Market Square is what Odette Fenwick's story builds toward, and her finale roofs it into the Market Hall.
- Costs are in coins, timber, stone and brick; the archive's numbers convert planks to timber and bricks to brick one for one, and C4X's tuning is redone in R1X.
- **Innovations** keep their conditions (`15-progression.md`) and now open specialized buildings and capabilities: the Water Wheel opens the Sawmill, the Brick Kiln opens the Brickworks, Carts open the Cart Shed, Cobbles let streets be laid, and Wheelbarrows raise a porter's load to 8. No innovation that opens a specialized building waits on a story step: a story character's letter may bring it early, and a plain condition always brings it in the end.

## Zoning and growth [R1]

**Zones** (painted per tile, layer values as shipped). There are four kinds, one for each demand bar: Homes (`homes-low`, with a second density, Townhouses, `homes-medium`, from Village rank), Shops (`shops`, from Village rank), Workshops (`crafts`) and Farmland (`farms`). Homes, Workshops and Farmland are open from founding; the first evening still starts with a lane and a few buildings placed by hand (`02-game-overview.md`, New valley).

**Lots** *kept*: the sim cuts zoned frontage along roads into lots facing the road, as built in C4B (archive, Zoning and growth: frontage runs, shapes by weight, streets before lanes before paths, the hourly idempotent pass). R2 adds rows without gaps, garden lots and corner lots to the cutter, for V3 to draw (`17-presentation.md`, Visual direction, second pass, item 4; `30-roadmap.md`, R2).

*As built (R2F, 2026-11-16)*, in `systems/zoning/lots.ts` and `storeys.ts`:

- **Rows**: a zone's content says how each class of road cuts it (`ZoneDef.roads`, additive: shapes with widths 1 to 3 and depths 2 to 4, and `row`). Townhouses and Shops fill a street's frontage (a street or an avenue) with lots that touch, each run filled with the zone's commonest width (the townhouse's and the shop's own two tiles), another width only where the run would not come out even, once at its end, so the houses stand wall to wall; the only gap is a tile nothing fits on. The touching lots of one run along one street line share `row`, numbered after the cut (a chain keeps the id its built members carry, else takes a fresh one). Lanes, paths, Homes, Workshops and Farmland keep C4B's cut and its gaps, so a town with no streets is cut as before. Runs no longer straddle a street and a lane.
- **Any order of painting**: the empty lots a street manages (row lots, gardens, and empty Townhouses or Shops lots within a street lot's depth of a street, cut by a lane before the street came) are lifted at the start of every zoning pass and cut again with the rest (a pass that follows only buildings grown on lots leaves them standing: nothing they depend on moved); one cut again exactly in place keeps its id and score. So what stands is a function of the roads, zones, buildings and decor, whatever order they came in. A lot with a building is never lifted, moved or cut away; erasing a road releases only empty lots and the gardens it opened.
- **Corners**: a row's end lot whose side meets a cross road (a lane or better) is a corner lot (`corner`, `frontage2`: the road tile beside the middle of that side, else beside its front tile, within a level). Its entrance stays on the road that cut it, the busier one (higher class, then the longer straight run); a busier cross road too short to cut a lot of its own (a stub) makes no corner; growth picks its def as for any lot on that road. A building narrower than its row lot stands against its row neighbor, so the terrace stays unbroken and the spare tile is a side garden at the row's end (on a corner, a garden on the corner); a corner lot alone in its row stands on its corner. Row lots that are built recompute their corner when roads change.
- **Gardens**: ground that rows close in (every edge a lot or a building, one of them a row lot, at most 400 tiles, no Farmland) becomes garden lots, rectangles of at most 4 tiles a side, each owned by a row lot it backs onto (`row`, `rot` and `frontage` copied from it). A garden is in no zone (`zone` 0), never grows and is never a free lot to growth or the bars; a block open anywhere (a road, water, a field, Farmland, plain ground or the map's edge) stays open.
- **Growth fills a row from one end**: in a row with nothing built, its corner lot (else its first along the road) is offered first; once one is built, the lots touching a built one. The rest of the row waits behind every other free lot rather than being refused, so a row whose next lot cannot take a site never stops the street.
- **Storeys** (`Building.storeys`, half steps): a home by the tier its def houses (Settler 1.5, Craftsfolk 2, Merchant and Patron 3), a business by level (1, 1.5, 2); along a row each chain of touching built lots takes the upper envelope (a building is never shorter than its own tier says, neighbors differ by at most one storey, nothing rises above the chain's tallest, four at most). Set when a lot grows (its row refit at once) and kept right hourly by the zoning system as homes move up a tier and businesses a level, with `building.updated` and `lot.updated`. An hour in which only tiers and levels moved refits just the rows of the buildings that changed; after lots, roads or buildings move (or on a client that just loaded) every row is refit, which finds the same.

**A business** is what grows on a Workshops, Farmland or Shops lot: one building with a trade, a keeper (the first hand hired, or the resident whose trait or apprenticeship tipped the choice; the family name goes on the sign, as on C5B's named shops), a crew, a small input and output buffer and a level. Businesses belong to the town as every building does: wages come from the treasury and sales return to it.

**Trades** are content (`TradeDef`: what it makes and from what, the zone, the site it wants, the specialized building whose reach it needs, its crew by level, its look).

| Zone | Trade | Makes | Wants |
|---|---|---|---|
| Farmland | grain farm | grain | fertility 15+; fields of up to 12 tiles a hand, sown and cut by the season |
| Farmland | market garden | vegetables | any soil, by its fertility |
| Farmland | orchard | fruit | fertility 40+; three days to bear *(tune)* |
| Farmland | dairy | cheese | fertility 30+ |
| Farmland | sheep run | wool | fertility 30+ |
| Farmland | hives | honey | a pollinator score of 100+ in its chunk (`12-hearth.md`, Nature) |
| Workshops | baker | bread from grain | a windmill's reach with room |
| Workshops | weaver | cloth from wool | none |
| Workshops | carpenter | furniture from timber | a sawmill's reach with room |
| Workshops | chandler | candles from honey | none |
| Workshops | cider maker | cider from fruit | none |
| Shops | shop | sells Food and Wares; Treats too from level 2, when it may put tables out (`19-evenings.md`); a longer shelf at level 3 | households or footfall in reach |

**Demand** *kept, and now shown*: the sim already works out each night what the town wants grown (`growthDemand`: homes, shops, crafts, farms). R1 turns it into four **demand bars**, 0 to 100, in the Ledger's top bar: Homes, Shops, Workshops, Farmland.

- Homes: households that would come now (the town's pull is 25+ and jobs are open), as built.
- Shops: households no outlet reaches, or more than eight households an outlet, as built; by footfall from R2 (`19-evenings.md`).
- Workshops: the sum of the best trade scores (below) among needs no business meets.
- Farmland: Food under four days of cover while its makers make less than the town eats and must put by (*as built, I4X*: a third more than a day's eating from spring to autumn, since nothing grows for a quarter of the year; in winter the day's eating), or more than a third of a farm good's use (grain, vegetables, fruit, cheese, wool, honey) coming by carrier.
- Hovering a bar says why in words ("Cloth is short and wool is plentiful"). A bar is quiet while a free, suitable lot exists (growth is on its way) and lit when the town needs more zoned land, so it asks only when it needs the player.
- *As built (P2, the R1 playtest, 2026-11-15)*: a wanted bar's last reason says where it truly stands, and the Ledger's feed says it in a line of its own. Lit, and the land is the trouble: nothing zoned for it is free (`needsLand`); land is zoned, but no street has cut it into lots (`noRoad`); free lots lie beyond every storehouse's porters (`outOfReach`: "Zone nearer, or build a storehouse by them"); free lots suit nothing the town wants, with the site want they fail (`unsuitable`: a grain farm's open Farmland behind its lot, soil too thin, a Windmill's reach, the homes that lack a shop). Quiet, and it passes: a lot waits and the next pass may start it, with the hour (`lotWaiting`: "Building starts at 1:00"); the stores are too short of a material to start on it (`materials`); it waits its turn behind the sites going up: the most at once, the day's starts spent on other land, or one business of its kind at a time (`sitesBusy`); businesses stand empty (`hands`, R1X). The playtest's town asked for land with dots nobody could read, and a lot zoned out of the porters' reach said "the town needs more zoned land" forever. The health watch flags a bar that promises a start three days running with nothing started (`growth-wait-broken`, `22-quality.md`).

**Choosing a trade** (the 01:00 growth pass, replacing `chooseMethod`'s shortage rule): for a lot about to grow, each trade the valley's rank and innovations allow scores `need x supply x site x keeper`:

- need: how short its good is. It counts days of cover under the family's reserve, whether a tier still lacks the flavor, and what the carrier had to bring in the last three days (a good the town keeps importing is short, however full the shelf). Wants are read for every tier the valley has unlocked, not only the tiers living in town: until the first household of a newly opened tier arrives, one household in ten counts as if it had *(tune)*, so Wares and Treats reach the shelves before anyone needs them to qualify. A made good no business in the valley makes yet, while its raw good is made here, counts as a little short (need 0.25 *(tune)*), so a windmill in a grain town gets its first baker even when the town is well fed, and the first days guide's "first workshop" step can always be met;
- supply: 1 when the raw good is made in the valley or two days of it are in store, 0.5 when it would come by carrier, 0 when none is here and the carrier may not bring it (the rule that counts is the one for the family of the good the trade makes);
- site: 1 when the lot meets the trade's wants (soil, pollinators, a reach with room), else 0;
- keeper: 1, or a little more when a resident wants the trade (a finished apprentice of it, or a fitting trait: Sweet Tooth bakes, Green-Fingered gardens). It multiplies, so a keen baker never opens a bakery outside a windmill's reach.

The best positive score grows; none positive, nothing grows and the bar stays low. A business retools to another trade only when its own good has been in surplus for six days and another is short (one a night across the town), keeping its keeper; a trade the Ledger pinned (`build.pinRecipe`, kept) never changes. A business whose site wants stop being met (its windmill was moved) retools after three days, pinned or not.

**Starting sites** *kept*: a couple a night, at most three grown sites at once, on the best lots porters can reach, free to the treasury, built from stock by the town's builders. From the Village charter the builders also start by day: land zoned in the morning gets its site the same day, on any hour from 09:00 to 16:00, when a builder has no site to go to and the stores hold the materials. A day's start is one of the coming night's couple, started early, never one more. Land the night has already looked at, and a site that would wait on timber the carrier buys, wait for the night as before. A hamlet's builders plan by night only. *As built (P2)*: still once a day, at 01:00, and the screen now says so ("Building starts at 1:00"). A second pass at 13:00 that only starts sites, on what the day's allowance has left (`state.demand.starts`, save version 7) and only while nothing is under construction, is built and tested and ships switched off (`GROWTH_MIDDAY` in `packages/sim/src/constants.ts`). Measured on the six bench seeds over 70 days, a midday start moved R1X's tuned years past their targets in each form tried: every day it left hazel's one builder with seven sites and five stalled two days; only in an idle town it put the Village charter a season late on willow (day 29 to 36), birch (31 to 36) and oak (34 to 40, with four lean days and 119 residents on day 70 against 171); with homes only, hazel stopped at 52 residents. Sites started half a day sooner cost upkeep sooner, and the Charter's season in surplus slips a season. With the pass off the autoplayer's year is the same command for command. A tuning round can switch it on (`docs/build/cycle-p2-playtest.md`, As built). *As built (P9C, the owner's playtest of 2026-12-09)*: the 13:00 pass gave way to day passes on each hour from 09:00 to 16:00 (`GROWTH_DAY_HOURS`) that only start sites and borrow from the coming night: the allowance (`GROWTH_PER_DAY`, `state.demand.starts`, its shape unchanged) belongs to a night and the day before it, so a day and the night after it never start more than the night alone. A day pass returns before it reads the town when the allowance is spent, `GROWTH_MAX_SITES` are going up, every builder has a site (`buildersIdle`) or no lot is free, and the bars name the hour of the next pass that may start a waiting lot. The first three forms measured on the six bench seeds moved the tuned years, so the master's round added three guards, each a constant in `packages/sim/src/constants.ts`: the day passes run from Village rank (`GROWTH_DAY_FROM_RANK`), take only lots cut since the night's pass (`GROWTH_DAY_FRESH_LOTS`, `lastNightPass`), and start only on materials the stores can spare (`GROWTH_DAY_OWN_MATERIALS`: by day the carrier is never sent shopping), besides waiting for a builder with no site (`GROWTH_DAY_IDLE_BUILDER`). In that form the day passes ship switched on (`GROWTH_BY_DAY`): the charter days hold on all six seeds, no seed has a lean day, and the mean town at day 70 is 136 folk against 132 (the tables are in `docs/build/cycle-p2-playtest.md`, P9C). The Village Charter lists it for the players (`builders-by-day`, "Builders start a fresh lot the same day"), but growth asks the rank, so a Village claimed before P9C builds by day too. *As built (P9C2)*: each bar names its own kind's next hour, so a kind whose waiting land the night has seen says "Building starts at 1:00" while a fresh lot of another kind says the next hour, and a day's pass that finds no fresh lot of a kind leaves its bar quiet instead of lighting it with "too far from any storehouse". A fresh lot a day's pass turns down for materials says so ("the stores are too short of timber") until a pass finds otherwise.

**Levels** (businesses and shops; homes use tiers): 1, 2 and 3, each a bigger building with a larger crew (workshops 1, 2 and 4 hands; farmsteads 2, 3 and 4; shops 1, 2 and 3 *(tune)*), never a multiplier. A business moves up after three days running of:

- steady custom (it sold at least four fifths of what it made; a shop served 6 customers a day for level 2 and 15 for level 3 *(tune)*, and from R2 every ten evening steps past its door count as one more);
- reliable inputs (no day without its raw good, the carrier's counting);
- room to grow: for a workshop or shop a good street at the door (a lane or better for level 2, a street for level 3); for a farmstead enough free farm-zoned ground in reach for the larger crew;
- for level 3, a master on the crew [R3]; until R3 the keeper's 20 working days there stand in *(tune)*. When R3 lands, a business that reached level 3 that way keeps it, and its keeper is counted a master once they have four hearts.
  *As built (R3B)*: a master of the trade on the crew climbs it to 3; with none on the crew a level 3 business keeps its level six days (`MASTERY.graceDays`) and then slides one level; a migrated level 3 keeps it (`levelKept`) until a master works there (`19-evenings.md`, Masters, As built).

It slides back one level after four failing days, keeping its walls, as homes do. *As built (P3A)*: a business climbs after two good days running (was three), and the first time it reaches a level the Chronicle says so (`business-grew`, read by the Ledger's feed as news); its inspector says what the next level asks and how many good days it has, and a home's says its days toward the next tier and what it still wants. Specialized buildings keep one level (a proposal for theirs went to the master: a bigger crew, reach or store a level, on the same good days, needing an optional `BuildingDef.levels` in content and readers in state). A business resting because its raw good is out of season (a cider maker in winter) neither fails nor counts those days: its level and its hands' working days wait for spring. Levels are drawn (`17-presentation.md`): a bigger yard, a painted sign, goods out front.

**Specialized buildings grow** [R3H] (the owner's playtest of 2026-11-17, the master's ruling): the buildings a player sites climb levels 1 to 3 with success, as businesses do, on the businesses' own count of good days running and four failing days to slide back (failing days count at level 2 and up; a building resting for the season neither fails nor counts). Each level is a bigger building with a bigger crew, reach, store or room, never a multiplier, read wherever today's number is read (`BuildingDef.levels`). What a good day is depends on the building:

- **Goods carried off** (the Forester's Lodge, the Quarry, the Fishery, the Brickworks): four fifths of what it made today was carried off, and it never ran short of its raw good, while the town wants more of it (a day when the town holds more of everything it makes than six days of its want, the mark at which a business retools, is quiet: no climb on timber nobody needs); a Lodge only while its woods stand above its site rule. A Fishery on a frozen river rests.
- **Customers** (the Market Stall): 8 households served for level 2, 12 for level 3 *(tune)*.
- **A full house** (the Windmill, the Sawmill; the master's ruling of 2026-11-22): every place at its level's capacity taken (a master's or a calling's room counted) and every business it serves kept in its raw good all day. Holding asks only for what it has: a served business gone short fails the day, an empty place never does. So a Windmill with two bakers climbs to room for three, and to four only once a third has moved in and is served. The Sawmill rests while its wheel is frozen.
- **A full store** (the Granary, the Storehouse, the Trading Post; the same ruling): a third of its level's storage in store toward level 2 and half toward level 3 (`fullShare`, *tune*), with every porter it wants. **Stores never slide**: a granary fills at harvest and empties over winter by design, so a store keeps the room it has earned, and its inspector line says so.

A failing day falls short of the level it stands on (goods left in the yard, too few customers, a business it serves gone short); a store has none. The table *(tune)*: the Lodge 3, 4 and 5 hands, its woods 8, 10 and 12 tiles; the Quarry, Fishery and Brickworks 3, 4 and 5 hands; the Stall 1, 2 and 2 vendors and food reach 14, 18 and 22 tiles; the Granary 2, 3 and 4 porters and 1,200, 1,680 and 2,160 units; the Storehouse 4, 5 and 6 porters and 800, 1,120 and 1,440; the Trading Post 2, 3 and 4 porters and 200, 280 and 360; the Windmill room for 2, 3 and 4 bakers (one more a level on top of a raised mill's 4); the Sawmill 3, 4 and 5 carpenters. The hands a level adds come last in the job ranks (behind food work, the builders and the porters; a Fishery's added hands are food work), so a bigger crew never takes a hand a farm or a site wants. A climb or a slide is drawn (`17-presentation.md`), written in the Chronicle and said in the Ledger's feed; the inspector says what the next level needs and how far along it is.

**Homes improve on their own** *kept* (P1's dressing ladder, archive): window boxes, a porch, ivy.

**Labor** needs no lever: residents take the job that matters most (`11-residents.md`, Jobs, kept). A business with nothing to do rests by itself and its hands go where work is (a farmstead's to the forester and the builders in winter). Pausing a building stays as a command for emergencies and is never needed to balance labor.

*As built (R1B, 2026-11-12)*, where the rules above needed a number or a call. Every number is *(tune)*.

- **The trade score** is whole numbers: need and supply in permille, site 0 or 1, keeper 100 or 125 percent, so a score runs 0 to 1,250 (`systems/growth/trades.ts`). Need is the strongest of: the good's own shortage against three days of what the town wants (while its makers made less than that yesterday); for a flavor households buy, the family's days of cover under the carrier's reserve (Food reads at least the Farmland bar's four days, so the bar never asks for land nothing would take), while the family's makers fall behind its use (Food's behind that and the winter's share of it, as the Farmland bar counts); 0.5 for a flavor an unlocked tier still lacks; and what the carrier brought over three days, where a third of the use a day is full need. Supply's "two days in store" is two days of the town's want of the raw good, or of a level 1 workshop's use over an 8-hour day if that is more. A keen resident is one of working age who keeps no business yet; growth names them keeper and the jobs pass seats them when the business opens.
- **Ties** go to the trade the town has fewest of, then content order, so a tie between Food trades spreads the flavors. One business of a trade goes up at a time.
- **A grain farm's site** also wants twelve tiles (a first hand's fields) of free farm-zoned good soil within eight tiles of its lot, so a grain farm never grows where every zoned tile was cut into lots and it could only rest. Zone Farmland deeper than a lot to leave room for fields.
- **Retooling** keeps the business's level and keeper and resets its level days; surplus means nobody needs the good and its output is full or more than six days of the town's want lies in store; "another is short" is a trade of its zone needing at least 0.5 on its lot. A grain farm that retools lets its fields go. While the river is frozen, a carpenter the Sawmill cannot saw for waits for the thaw (out of season), and its site days hold.
- **Starting sites on bought timber**: a grown site still starts when half its materials lie free in store, and also, while the Materials rule lets the carrier bring them, when no other site of its kind (homes, shops, workshops, farmland) is still waiting for its own. Without this a timber-poor town on Essentials never grew, since the carrier buys only for open sites.
- **Demand bars**: Homes is 34 a home wanted; Shops is the share of households no outlet reaches plus 20, or the households past eight an outlet; Workshops is the sum of the craft trades' need x supply x keeper (where some specialized building has room for those that want a reach), over ten; Farmland is the stronger of how far Food falls under four days (P7: only while the Food makers made less yesterday than the town uses, as the trade score's cover need reads it, so a quiet bar never promises a farm the pass would not start) and, for a farm good the carrier brought more of over three days than a day's use, half its share. Before Village rank the Shops bar's reason is `marketStall` (a Market Stall answers it). Bars are written after the 01:00 pass and again whenever the zoning pass cuts or drops lots, or `zone.clear` drops them.
- **Levels**: a day neither good nor failing resets the run; failing days count at level 2 and up; a business resting for the season (its own good not growing, or its raw good out of season with none left in town) neither fails nor counts, and its keeper's days wait too. Room to grow for a farmstead is free farm-zoned ground within eight tiles: twelve tiles a new hand for a grain farm, six for the other farms.
- **A windmill keeps its open ground** (the master's decision, 2026-11-12): nothing is placed by hand, grown or cut as a lot within two tiles of a windmill's footprint, the distance its own site rule checks; whatever tries is refused with `NEEDS_OPEN_GROUND` (`rules/clearance.ts`, on the sim and the ghost alike), and empty lots inside a new windmill's clearance go at the next zoning pass. Bakers still set up anywhere in its reach, just not on its doorstep.
- **The Apiary** stays the Hearth's hand-placed hives with its own method and no trade: a hand-placed building has no farm zone for a farmstead's levels, and retooling must never touch a Hearth piece. It answers to the `hives` tag, so detectors, wishes and the trade score's "made in the valley" find it.

*As built (R1X, 2026-11-12)*, from the 70-day runs on every bench seed:

- **Workshops land is cut only into 3x3 lots**, the workshop's footprint. It was cut into 2x3 lots too, which no workshop ever fit: on hazel no trade grew on Workshops land for 45 days. A content check now asks that every zone's lot shapes fit some building that grows there.
- **Hands before businesses**: no new business starts while two (`HANDS_WAITING`) stand built with nobody at work (not resting), and the Workshops, Farmland and Shops bars go quiet with the reason `hands` ("Businesses already stand empty for want of hands. Newcomers first, then more of them."). On oak a hamlet of 19 had grown 22 businesses, most of them empty, each a coin a day of upkeep, while the homes that would bring hands waited. The Homes bar asks for the newcomers instead.
- **Porters before goods**: the extra porters of each storehouse are hired (the haul shortage) while a site waits on materials the stores already hold, or a maker at work waits on an input they hold. Willow's cottages waited days for stone with forty in store while each storehouse kept two of its four porters.

*As built (P3A, 2026-11-17)*, from the owner's playtest of R2 ("I almost always struggle with lack of workers, lack of food as a result"). The tuned autoplayer never met the spiral; a newcomer profile in the bench (`22-quality.md`, Playability) did, on every seed. What it found and what changed:

- **Job ranks** (`systems/residents/jobs.ts`, `slotPriority`): with timber or stone short for sites and food short together, every hand of a lodge and a quarry ranked 0 beside the first porter, the first builder and every fisher, and ties went to the nearest. Birch's hamlet of 13 had its lodge and quarry full and no porter: nothing reached a site or a shelf, and food sat in the fishery's baskets for three weeks. Now the circulation (the first builder, each storehouse's first porter) is 0 and never tied; 0.5 is a food workplace's first hand always, every food hand while food is short, and the first hand of a workplace making another short good; 0.75 that workplace's later hands; then the second builder and porter, the vendors (1). While food is short the jobs pass moves up to four hands an hour to more important work (one otherwise), so a spring's fields are worked the day they open.
- **Homes before farms** (`systems/growth`): while a farm's worth of food jobs (a farmstead's level 1 crew) stands open, the night's pass starts homes before farms: the newcomer's Farmland took the day's starts while the farms it grew stood empty. The pace is `main`'s: two empty homes waiting plus one per thirty folk, two starts a day and three sites at once. A trial with three homes waiting and one more start and site for homes grew the tuned towns faster than their credit line, with lean days on willow (10) and oak (5) and hazel's decisions at 169; back at this pace the newcomer still reaches Village on every seed with no hungry Hamlet days, so the order and the cheaper buildings do the work.
- **Newcomers wait for food to share**: in any season, no family moves in while the town's food in hand would not feed it and them for two days (`ARRIVAL_FOOD_DAYS`; autumn's larder rule is kept). Spring had brought seventeen newcomers in a day to a town that ate its larder bare in winter.
- **Food reaches every home**: a home beyond every stall's reach shops at the nearest stall when no store has food (porters stock the stall first, so a lean week left the granary bare), and an empty larder is fetched for before bed and at dawn whatever the evening round planned (a worker on their own with an Early Bird's bedtime went six days without, beside a full granary).
- **The screen names the lever**: under three days of food with food jobs open, the Ledger's feed says how many and what brings the hands (more Homes; while homes wait on good evenings, the Hearth's places); under two days it says newcomers wait and names a fishery or Farmland.
- **Not the cause**: the evenings gate (`growthFreeHouseholds` 16, `growthFullOutPercent` 40). `quietEvenings` was the Homes bar's reason on 2 of 280 newcomer days on `main`: a struggling town stays under or near sixteen households.

*As built (I4X, 2026-12-22)*, from the dead-end hunt on a grown Town. A pair that went on for the Town grew from a hundred folk to three hundred and starved at the end of every winter: 71 of oak's 80 homes had no breakfast on day 96. P3A's line stopped at day 70 and no measure read a Town's breakfast, so no table said so. The fields had done their part. The food stood at makers' doors and golden in the fields, and one rule after another kept it there:

- **A full door says what would empty it.** A fishery beside a storehouse with idle porters stood full for days and said "waiting for a porter"; its sign asked for a staffed storehouse, and the feed for another fishery (the autoplayer went from four to fourteen). Its card, its sign and the feed now say that no granary is in reach and that a storehouse keeps no food, or that every granary in reach is full (`view/fullDoors.ts`, `StocksView.foodAtDoors`, `storeInRange`), and the build picker tells a Granary from a Storehouse.
- **Porters before fishers in a hungry town**: with goods piling up for want of porters, a storehouse's first two porters rank 0 and the rest with food work whenever the larder is short, not in a short autumn alone; and the later hands of a food workplace that stands full rank with plain work (3), so they are the ones who carry. On rowan 45 hands sat in thirteen fisheries, eleven of them full, with 19 of 47 porters' places filled.
- **A farm's first hand keeps its place in autumn** (0.5, as all year; it fell to 1 with a short larder, behind the second porters and the vendors, just as the harvest stood ready).
- **Sheaves come in through winter**: a grain farm with golden tiles standing is not out of season, so its hands go on cutting (`sheavesStand`); before, every farm rested from the first frost and spring ploughed under what it had left, about 1,200 grain on oak.
- **Farmland asks after its own hands.** No business starts while two stand empty for want of hands, and a Town always has a weaver or a chandler with nobody in: thirteen farm lots stood free for forty days with the bar at ninety and quiet. Under four days of food only empty food places hold a farm back (`farmsWait`); a hungry town's hands go to food work first, so a new farm finds them.
- **The fields count the winter in** (the Farmland bar's third more, above).
- **Four hands an hour move to a short autumn's harvest**, as they do in a hungry town (`FOOD_MOVES`). One an hour emptied no workshop in time: a Town of 270 was a week getting its hands to fields that stood golden for six days.
- **The long walk for bread** (Logistics, below): a shelf no granary in reach can fill is filled from the nearest food in town.
- **Tried and left out**: R1's harvest buffer of 30 (`11-residents.md`, Jobs). It fed the towns, and brought rowan's Town forward from day 54 to 38: every pace in this document was tuned on the 10 a farmstead has kept.

## Production *kept*

Work is counted per tick as built (archive, How production runs): each worker inside adds their mood productivity, scaled by condition; a cycle needs its hours of the full crew, its raw good in the buffer and room for the output. Grain fields, sowing windows and harvests are as built in C5A and P1. What changes: methods are trades, and a business short of its raw good asks the carrier before it rests.

## Construction *kept*

As built (archive, Construction): a placed or grown building is a site; coins are paid at placement (grown sites are free), porters bring timber, stone and brick, builders add the work, sites explain what they wait for. Two changes:

- Townhouses and everything of the Age of Steam need brick as well as timber and stone.
- A site short of a material asks the carrier when the Materials rule allows, so building is dearer on bought timber and never stuck for want of it. *As built (R1B)*: its waiting line ends "; the carrier brings some at ten" while the rule allows; builders and porters take the season plan's `buildFirst` zone's sites first, after the Ledger's own priority.
- *As built (P3A)*: the basic buildings cost about a third less timber and stone and take about a third less work, and the hand-placed ones fewer coins: cottage 15 coins, 10 timber, 3 stone, 5 hours (was 20, 16, 6, 8); farmstead 20, 8, 2, 6 (25, 14, 4, 10); workshop 10 timber, 4 stone, 8 hours (16, 8, 12); fishery 15 coins, 9 timber, 8 hours (20, 14, 12); Forester's Lodge 15, 8 timber, 3 stone, 8 hours (20, 12, 6, 12); quarry 25 coins, 8 timber, 8 hours (40, 12, 12); market stall 6 timber, 4 hours (8, 6); well 4 stone, 3 hours (6, 4); windmill 16 timber, 6 stone, 14 hours (24, 8, 20); storehouse and granary 30 coins, 20 timber, 6 stone, 12 hours (40, 30, 10, 16); builder's yard 14 timber, 6 stone, 8 hours (20, 10, 12). Fewer units is fewer porter trips, which was most of a first home's wait.

## Logistics *kept*

As built (archive, Logistics): buffers, needs and offers, porters taking the best job every 20 ticks, carts for long hauls, wheelbarrows, relays, ranges. Food is stored in granaries and everything else in storehouses; shops and stalls restock from both, and one set of porters has to reach both the maker's door and the store. The player's levers are where stores, markets and streets go (see Streets), never routes or orders.

*As built (P7, the merge's dead-end hunt)*: a relay goes on past one hop. A need beyond every storehouse in a porter's range, whose own storehouses hold none of the good and reach no source of it, gets the goods carried to the storehouse in range that is fewest hops from one that reaches it (staffed storehouses that take the good, each in the last one's range; ties in id order), and that one's porters carry them on. A source is never a storehouse as few hops from the need as the destination, so goods only move nearer. Oak's Village had four sites at its north end wait up to 28 days for timber while the town's store of it climbed from 139 to 695, all of it two storehouses away, and its growth stopped behind them.

*As built (I4X), the long walk for bread*: a shelf's food was the one need no relay took on, and a granary passes food to another only when some storehouse's porters reach both. At the end of a winter oak's middle granaries and its Market Square stood empty and one home in seven went without breakfast, with 807 of the town's 870 units of food in the granary at its north edge and its porters idle. Now a shelf with room for 8 or more (`LONG_WALK_ROOM`) that no working storehouse can fill from its own range is filled by porters at either end from the nearest food they can walk to, a load at a time, ahead of inputs and sites as shelves always are (`walkForFood`). The walk is long and the load is small, so where the granaries stand still decides how well a long town eats, and a Cart Shed's cart does in one trip what takes a porter four.

## Households: amount and variety [R1]

Baskets are per tier and per family (`content.baskets`), bought as built: Food on the residents' shopping outings, Fuel at the 07:30 warmth pass (and there alone, I4X: the 18:00 pass bought a second firewood and threw it away, so a Village's homes burned two a winter day where this table, the reserve and the season card all say one, and oak's woodpile, enough by every count, was gone a day before the thaw), Wares on the same shopping trip as food (no extra walk), Treats at the 18:00 household pass until R2 moves them to the evening round.

| Tier | Food (a resident a day) | Fuel (a household a winter day) | Wares (a household a day) | Treats (a resident a day) |
|---|---|---|---|---|
| Settlers | 1 | 1 | 0 | 0.1 |
| Craftsfolk | 1 | 1 | 0.2 | 0.2 |
| Merchants [I4] | 1 | 1 | 0.4 | 0.3 |
| Patrons [I5] | 1 | 1 | 0.6 | 0.4 |

Every number in this table is *(tune)*. A day of Fuel is one firewood a household at any time of year, so the Fuel balance reads the same in June as in January. A day of Wares or Treats counts the households that buy them and, while a newly opened tier has no household yet, one household in ten as if it had, so the carrier's one-day reserve is never a reserve of nothing.

- **Amount**: a family's share of what the household wanted, as built (unmet units are let go; satisfaction moves halfway to the share it got).
- **Variety**: the number of a family's flavors the household could buy in the last three days (on a shelf in reach, or in its pantry); from R3 a named specialty on its evening round counts as one more.
- Within a family households choose by price and liking as built (Thrifty households weigh price more; species and traits have favorites), so substitution is the rule: dear bread means more porridge.
- The `goods` need is the basket's average of amount and variety against the tier's wants below, and weighs 10 in mood.
- *As built (R1A)*: a household sees a flavor on a day (`Household.seen`, the 18:00 pass) when it is in its pantry, on any store's shelf (stores are open to all), or on a stall, square or shop whose food coverage reaches the door; its variety is what it saw in the last three days. Favorites are content (`flavorLikes`: an otter likes fish, a Sweet Tooth honey and cider, weight 2). Wares are bought at the 18:00 pass after the day's outings, so nobody walks for them.
- *As built (R2B)*: Treats left the 18:00 pass for the evening round (`19-evenings.md`, Evening trade, As built): they accrue at 17:00, sell at stops, to passing trade and by the 21:30 doorstep errand, and settle at 21:30; the 18:00 pass still records their demand for prices. Craftsfolk ask for evenings of 50 in place of the tavern and charm 25.

*As built (P3A, meals)*: a household fills the belly, then pleases it. While its pantry does not cover tomorrow's breakfast it buys for every mouth: the food it likes best for the price when the shelf and its purse cover them all, else the plainest food on the shelf (plain food every time left 41 of willow's 60 households with a single kind, and Craftsfolk ask for three). It walks past its nearest shelf, up to a stall's reach (14 tiles), to the one that gives it the most units when the nearest cannot feed every mouth. A food reserve (tomorrow's breakfast for the mouths the pantry does not cover, at the cheapest food on a shelf) is spent on nothing but food. A working household whose purse is short of the plainest food eats on the slate, as newcomers and households with nobody in work already did; the Ledger says so (`meals-unpaid`: "N working households can't pay for tomorrow's breakfast. Wages buy too little."). The larder errand leaves at the morning's first look, not at the resident's hour turn, and whenever the pantry is short of a unit a mouth (a shelf an hour off, left for at 06:40, put the food on the table after the 08:00 breakfast). What still goes hungry is a wage under a scarce food's price and a real shortage, which is the game.

## Market and prices *kept*

Per good, daily, from cover against a three-day target, as built (archive, Market and prices), with one addition: while the carrier runs for a family, a good's price cannot pass the carrier's price by more than a tenth. The Balances book shows a family's price as the average of its flavors, weighted by what was bought.

## The carrier and trade [R1]

The carrier is the peddler grown up: a cart at the valley gate at 10:00 every day the pass is open, and the boat once there is a dock.

- **What it does without being asked**: for each family, buys what is short of the **reserve** (days of cover), while the day's budget and its load last, in two passes. First the essentials, in the family order: Food and Fuel a household would otherwise go without today, Materials an open site waits for, raw goods a business is resting for. Then the reserves, in the same family order: Food, Fuel, Materials, Wares, Treats. (The master's call from R1.0: with the peddler's 20 units a single fixed order let the Food reserve take the whole load, and a lodge site never got its timber.) Within the reserves, a share of each flavor some tier still lacks comes first in every family, then the bulk (As built, below).
- **Selling** is a switch per family (`carrier.setRule`), off for Materials and Fuel by default, so the carrier never sells the town's timber, stone or woodpile unasked. Where it is on, it sells what is over twice the reserve, never what a festival has put by, and nothing under a winter mark from Summer day 4 to the thaw.
- **Which goods**: raw and made alike, from what the neighbors sell (their lists, archive, Trade). Within a family it buys first a flavor some tier in town still lacks, then whatever is cheapest; it sells the flavor the town holds most of. What no neighbor sells it cannot bring, which is why no tier names a single good.
- **Rules** per family (`carrier.setRule`): Always (it buys up to the reserve), Essentials only (Food and Fuel a household would otherwise go without today, Materials an open site is waiting for, raw goods a business is resting for want of; never Wares or Treats themselves) or Never. Defaults: Food and Fuel Always; Materials Essentials only; Wares and Treats Essentials in a Hamlet (R1X: so its first workshop's surplus sells) and Always from Village rank.
- **Reserves** per family (`carrier.setReserve`): Food 3 days, Fuel 3 days, Wares and Treats 1 day, Materials what open sites need plus 20 *(tune)*. From Summer day 4 to the thaw the season plan's winter marks stand in for the Food and Fuel reserves.
- **Budget** (`carrier.setBudget`): most coins a day on imports, 40 by default *(tune)*. **Essentials are always carried**: when the treasury cannot pay, Food and Fuel for households that would otherwise go without still come, booked to a County tab that works as the bank's loans do (5% a season) and is capped at 20 coins a resident *(tune)*. Past the cap nothing comes and the town goes short, so a town in debt eats plainly, never for nothing and never forever.
- **Terms** by what stands in the valley, on the neighbor's regional price (archive, Trade: seasons, drift and impact as built):

| | Carried a day | Buys at | Sells at |
|---|---|---|---|
| The peddler (Hamlet, nothing built) | 20 units | 140% | 60% |
| With a Trading Post | 40 at Village rank, 120 at Town, 240 at Market Town, 400 at City, and 16 more for each cart (up to three) *(tune)* | 120% | 85% |
| The boat (River Dock) | 120 units every 3 days | 110% | 92% |

- **The pass**: heavy snow closes the valley road on some winter days, forecast on the season card (`14-challenge.md`). The carrier does not come and the boat does not sail on a frozen river, so a town that lives on imports must put by before winter.
- **Deals** (P1's Deals tab, kept and renamed terms): each season a neighbor offers terms for one family (Millhaven grain and wool, Stonecross stone and firewood), such as buying at 110% for the season or taking the town's cloth at 95%. One switch a deal; the carrier does the rest.
- **Why make it here**: no markup, work for the households, something to sell, and stores that hold when the pass is closed. A Winter Without Imports stays an achievement.
- **Commissions** *kept* (archive): asks name goods from the list above.
- **Contracts** [I4] and **Port Amberly** [I4]: As built (I4D), below.
- Gone: standing orders with their floors and ceilings (the carrier's reserves replace them), goods marked for sale, export bans per good (now a family's rule).

### As built (R1A)

- **The visit** (10:00, `systems/carrier`): essentials first in the fixed order, for every family not on Never: Food the town would go without today (under a day's eating, pantries counted), Fuel likewise on a winter day, Materials an open site waits for beyond stock, and the raw good a maker with hands is resting for (four cycles' worth, under the rule for the family of what it makes: a baker's grain is Food's, a weaver's wool Wares', the Brickworks' firewood Materials'). **Essentials are outside the day's budget.** Then the tab is paid down from what is left of the budget. Then, for families on Always and within the budget, a share of each flavor some tier in town lacks (the cheapest not on offer, a day of the family's use split among the flavors wanted, 2 units at least and a quarter of the day's load at most) in every family before any bulk, and only then each reserve in the fixed order, the cheapest unit by unit. The 70-day runs showed why: with the peddler's 20 units, refilling the Fuel reserve after winter took every load for days and no Treats or Wares reached a shelf, so Craftsfolk slid back. Selling comes last, with the load that is left.
- **The County tab**: when the treasury cannot pay (past the County Bank's credit line, or below zero in a Hamlet), a household's Food and Fuel **and a maker's raw good** come on the tab, up to `TAB_PER_RESIDENT` coins a resident; a site's Materials never do (lean times stop building anyway). Nothing moves money when goods come on the tab; it is paid down from the day's spare budget (booked as `repayments`) and charged 5% at each season's turn like a loan (`interest` while the treasury can, else added to the tab).
- **Variety and the Charter**: a tier's wanted flavors count while it is open, even before a household reaches it, and the Charter being worked toward counts too (the Village's "5 days of Food with 3 flavors"), so a Hamlet's carrier brings a second and third Food flavor when the valley makes only one.
- **Terms**: the boat calls with the cart every third day while the river runs (`carrier.boatDay`), Millhaven only, each unit going by whichever is cheaper; it shows at the dock for four hours. A deal the plan took sets the cart's percent for its neighbor, family and side; each neighbor offers one of its `deals` a season, in turn. The price cap reads the cheapest cart price today, and lifts while the pass is closed.
- **Use** (`market/balances.ts`): Food, Wares and Treats are what every household's basket wants (a newly opened tier counted at one household in ten); Fuel is a firewood a household or yesterday's burn if more; Materials what open sites need or yesterday's use if more. Wool is no flavor and no Wares in hand. Winter marks stand for Food, Fuel, Wares and Treats, not Materials (counted in units).

### As built (R1X)

The carrier as tuned on every bench seed (a Village's household loop of wages, taxes and sales nets the treasury nothing, so what pays for growth comes over the valley's edge):

- **A load each way.** The cart (and the boat) comes in full and goes out full: selling no longer waits for what buying left. A Village that bought its twenty units every morning had sold nothing for weeks while its workshops' Wares piled up.
- **Selling at the door first.** Surplus is collected from makers' output buffers first, then from the storehouses, never from a stall's or shop's shelf, so what the town keeps stays where households see it (candles sold off the storehouse shelf while the two kept sat at the chandler's left the Craftsfolk without Wares).
- **Coins in hand.** The day's budget and a site's Materials are paid from coins in hand only; the County Bank's credit and the tab are kept for households' Food and Fuel and a maker's raw good. A young Village had borrowed forty coins a day for Treats and ninety for its grown sites' timber while its tax take was fifteen. A broke town's sites wait for its own Lodge and Quarry.
- **Home upgrades are sites.** A home upgrading for its household's next tier (10 brick and 6 timber) waits on its materials as a site does, and the carrier brings them: the first Craftsfolk homes had waited on brick before any Brickworks, and the porters handed the tavern's brick to the upgrades.
- **A Hamlet's Wares and Treats are on Essentials** with selling on (they were on Never): no Wares or Treats are bought for households, only a maker's raw good, and the first workshop's surplus sells. Oak's hamlet had piled up 63 days of cider while it went broke.

### As built (P12I): the trade page

The Balances book opens on a Trade tab, before Families and Neighbors (`view/tradePage.ts`, `ui/panels/balancesTrade.tsx`, `ui/panels/tradeWords.ts`).

- **The page.** A head: the figures (the cart out of its room at the last visit, the boat's and the buyer's room included; the buyer's cart a day; what goes first), then the steward's note, a few lines in the steward's own voice on how the cart did and what would help (the good that stayed behind, only when the cart went out full; what another cart would add, `POST_CART_UNITS` 16; the buyer's cart and the lively place it wants; the lean and the master it wants; put first while nothing is). Then We sell and We buy, a table each, one good a row with what moved at the last visit and what it fetched or cost, grouped by family with the family's rule said once above its goods ("keeps six days, sells the rest", "buys up to three days"); a row's note says what waits for room, how far the good is from being asked for or known for by name, or, for a bought good, who would make it here and what that would save. We keep is one line a reason with its goods. Then the orders (the commissions and the season's deal, the existing components). A good is kept for a reason: its family's selling is off, its rule is Never, no neighbor buys it, or it is wool for the town's own makers. *As built (P13)*: the page was one steward sentence a row and a second for its standing, the rule repeated on every row and "Nothing over yet." on eight of them; the numbers went into the rows and the rest into the note.
- **Put first** (`carrier.setFirst`, either seat): two goods at Village rank, three at Town and above, none in a Hamlet (`FIRST_BY_RANK`). Refused (TOO_MANY) on a full list, and (NOT_ALLOWED) in a Hamlet or for a good the carrier does not sell. A good put first sells before the families, by the rule it would sell by later, so only the order changes when the room out runs short.
- **Standing** (`systems/carrier/standing.ts`): the units of a good that ever left the valley (`carrier.shipped`, never fading), times `LEAN_FACTOR` 2 for a good of the valley's lean and `MASTER_FACTOR` 2 again for a master's good, applied when read. At `ASKED_FOR` 150 a good is asked for by name: it sells at the neighbor's full price (as a specialty does) and the 14 `askedFor` commissions that name it may be offered. A named ask comes on top of the ordinary asks, never in their place: on an offer day with none open, one draw in `ASKED_PICK_IN` 2 (a hash of its own) offers one, so a valley's ordinary commissions draw exactly as they did before, and a named ask left to lapse costs nothing. At `KNOWN_FOR` 600 the top two goods are known for.
- **The buyer's cart** (`systems/carrier/buyer.ts`): with a Trading Post and a known-for good, `BUYER_UNITS` 8 a day of the known-for goods, outside the cart's room and over the same keep, or `BUYER_LIVELY_UNITS` 16 when the last evening drew `BUYER_LIVELY_FOLK` 20 to a place within `BUYER_LIVELY_REACH` 6 tiles of the post. It does not come while snow shuts the pass.
- **Edition news**: a line the day a good is first asked for by name, and the first day the town is known for something.
- **Inert on empty**: with nothing put first and every standing under 150, the carrier's day is the old one (`test/carrier/inert.long.test.ts` holds willow's day 70 to a snapshot taken before P12I).
- **Tuned** (70 days, `npm run tune -w @qoti/bench`, read against the build just before the trade page): rank days are unchanged on every seed, and a table changes only from the day after a good is first asked for. Willow with no lean ends day 70 at 132 folk (125 before), willow works at 199 (202), willow river at 83 (91), each having taken the same commissions as before. The one retune was the named asks' draw: drawn in place of an ordinary ask (the first build) they cost the river valley five commissions the autoplayer would have taken, and it ended at 73 folk; drawn on top they cost nothing. No bench town has a Trading Post by day 70, so the buyer's cart is tuned by tests alone.

### As built (I4D): trade contracts and Port Amberly

Trade contracts are "agreements" in code (`systems/agreements`, numbers in content `agreements.ts`, all *tune*); players read "contract". A commission is "have this in stock, win a reward"; a contract is a sale at an agreed price over time, with a fee if short.

- **Offers** (09:54, before the cart): from Town rank with a post office standing (`postOfficeStands`), on days 1 and 4 of a season, `openMax` 2 open at once. Each neighbor that trades with the town and has no contract open with it may write; it asks for one good it buys that the town made last season (`economy.lastSeason.produced`), that the carrier sells (`keptReason` null: never wool or coal, never a family whose selling is off or on Never), that the valley has reached (`goodOpen`) and that is not already under contract. Who writes, in what order, and for which good is a hash of the seed, the day and the neighbor (`cyrb128(seed:agreement:day:neighbor)`); no RNG stream. The amount is `amountPermille` 400 of last season's making, **capped by half of what the town holds to spare now** (`sparePermille` 500, I4X) (`sendable`: what the cart could load of the good (`loadable`, Loads below) within the family's stock above the reserve and the season plan's winter mark, the mark counted even before it stands, since most of a contract's days fall from Summer day 4 to the thaw, less what is promised already on contracts under way and on offers still open, the same morning's among them), and at least `amountMin` 10. The price a unit is `pricePermille` 1250 of the neighbor's regional price and at least a penny above what the cart would get; the fee a unit short is `feePermille` 500 of the price; the deadline is `deadlineDays` 8 on, in the next season. An offer comes as a letter (saying so when its deadline falls in winter, when snow may shut the pass) and lapses after `waitDays` 3. Sized by making alone, a scripted Town (willow and ember raised to Town rank) was offered the fish and cheese it eats and kept none; projected from the cart's recent sales, a stocked one was offered candles it had already sold off.
- **Taking one on** (`agreement.accept`, either seat, `acceptedMax` 2 under way) or turning it down (`agreement.decline`).
- **Taking an answer back** (`agreement.reopen`, either seat; the client's undo is its only sender): a contract turned down, or taken on with nothing sent yet, goes back to offered while its wait runs (`day < offeredDay + waitDays`), and an accepted one frees its place. Once the cart has loaded for it or the wait has run out the answer stands (`NOT_FOUND`).
- **Loads** (10:00, the carrier): before goods put first and ordinary sales, each contract under way, oldest first, loads its good on the cart's room out: no more than owed, from stock above the family's reserve and (from Summer day 4 to the thaw) winter mark and what places want tonight, never twice the reserve (the town promised them). It takes them from the makers' doors and the storehouses first and the shops' and stalls' shelves last, the fullest first (I4X, `systems/carrier/loads.ts`: a town that uses a good keeps it on the shelves, and one missed a contract for fifteen cloth with forty to spare in its shops); never from the homes' pantries. A master's good counts at its maker's door like any other. The offers, the page's `holds` and the cart all read that one count. Each unit is paid at the contract's price (`exports`), logged with its neighbor, nudges the neighbor's price and counts in `carrier.shipped` (standing). Only the cart carries them: the closed pass stops them; the boat does not take them. The carrier's notice says what went on contract.
- **Judging** (23:54): a contract sent in full is kept that night, else it is judged on its deadline. Kept: renown +`renownKept` 2, the count (`agreements.kept`, read by `agreementsKept` and the Contract Kept feat) and a letter. Short: the fee for each unit missing, from coins in hand only (`forfeits`, an expense; what the treasury cannot pay is waived, and nothing is borrowed for it), renown -`renownShort` 1, a letter, and nothing else. Closed contracts stay on the list for a season (`CLOSED_KEEP_DAYS`), then go.
- **Views** (fresh at every answer and after every morning's visit): `AgreementView.holds` (what the cart could load of the good now, after the contracts it loads first: the older ones, and for an offer every one taken on), `keeps` (what more it could load that the town keeps back: its reserve, the winter's, what places want tonight) and `winter` (the deadline falls in winter); the trade page's `contracts` (`TradeContractView`: what went, what is left, what the town holds of it, the fee and deadline) and a good row's `contract` (units still owed; such a good is on the sell list). Both are absent with no contract under way.
- **Port Amberly** is content only (`neighbors.ts`, appended last so the others' drift is unchanged; `rank: 'town'`): the cart reaches it from Town rank (`neighborTrades`), never the boat (Millhaven's). It sells coal, tea and glass, and every specialty's good and master's good is on its buy list at a better factor than the valley's other neighbors, so `bestNeighbor` and the price cap pick it from Town rank. Its season's deal, drift and impact are the others'.
- **Tea** (`goods.ts`, base price 5 coins, carry 6) is a Treat raw good sold only by Port Amberly: no Treats line shows it and no basket asks for it before Town rank (`GoodDef.rank`), and from then the carrier's variety step brings it for a tier that lacks a flavor (a Merchants household wants three Treats).

## Budget *kept*

As built (archive, Budget): a flat tax in a Hamlet, wages and income tax from Village rank, upkeep (paid to the households in even shares, less the income tax, from Village rank), a finished building's coins paid to them the same way once the Village is sealed (I4X), loans and the credit line, lean times with no game over, the money invariant (`treasury + sum(household savings)` changes only by external flows). The carrier's buying and selling book as imports and exports.

## Streets and traffic *kept*

As built (archive, Streets and traffic): paths, cart lanes and streets, cart passes counted per tile and hour, slowing above capacity, traffic noise into charm. Streets are the Ledger's logistics game: where the cart lanes, bridges, stores and market go decides how far goods travel. R2 adds **evening streets** (`19-evenings.md`): a stretch closed to carts from 17:00 to 21:00.

## Services *kept*

As built (archive, Services): wells, school, herbalist, tavern, Watch House, Bath House, their reach and capacity. Two inputs change with the goods: the herbalist grows what she brews in her own garden and needs no supply (herbs are no longer a good), and the tavern pours cider or any other Treat on its shelf. The Bath House burns firewood as built. From R2 the tavern is a place on the evening round and the `social` need folds into evenings.

## Population tiers [R1]

Homes upgrade in place when a household meets the next tier's wants for three days running and has the savings; they slide back after four failing days (P34, as built in C4C).

| Tier | From | Amount | Variety (flavors) | Also |
|---|---|---|---|---|
| Settlers | I1 | Food | Food 1 | water, a home, warmth in winter |
| Craftsfolk | I2 | Food, Wares, Treats | Food 3, Wares 1, Treats 1 | the herbalist in reach and 12 coins put by (R1X: 20 kept nearly every household back at day 70); until R2 also a tavern in reach and charm 25 at the door, from R2 evenings of 50 in their place |
| Merchants | I4 | as above | Food 5, Wares 2 (3 until I4X), Treats 3 | school and clinic, Watch cover, evenings of 65 |
| Patrons | I5 | as above | Food 7, Wares 5, Treats 5 | library or theater, a festival attended this season, evenings of 80 |

Every number in this table is *(tune)*. No tier names a single good: any flavors of the family count, so a town with no windmill can reach Craftsfolk on porridge, fish and cheese, and bread only makes it easier.

- The base goods carry a town to Craftsfolk and most of the way to Merchants, whose third Treat is a master's good or comes by trade (tea). Patrons need several flavors that only masters, specialties or far trade bring. So variety beyond the first rungs is the Hearth's to grow (`19-evenings.md`), and never something the Ledger wires.
- In a Hamlet households have no purse (the flat tax, free food and free treats of I1, kept); baskets, prices and wages begin with the Village Charter as built.
- A townhouse upgrade takes 10 brick and 6 timber, brought by porters as built.
- Jobs keep their tiers for wages as built (residents take a job at their tier or one below). In R1 every hand in a business or a specialized building is a basic job and the school's teachers are skilled, so no business ever waits for a tier that does not exist yet; R1X tunes whether keepers and level 3 crews become skilled jobs.

### As built (I4A)

- A townhouse upgrades into a Merchants' house (12 brick, 6 timber and 4 glass, by porter). A cottage does not skip a step: `homeRoute(cottage, merchant)` is null, so a household in a cottage names "a townhouse to grow into a Merchants' house" until it has one. A household that slides back from Merchants keeps the house and moves up again at once, without new materials.
- The Merchants' basket's `near` asks for a built clinic and a built school with a door within 16 tiles of the home's door (a straight line, squared integers). Staffing and capacity are not asked, and a childless household is not failed by a school that stands. `watched` asks for the home's door within 6 tiles of ground watched tonight (`watchedDistance` with `WATCHED_TONIGHT`). Both are checked when aspiring and when staying, so a street that goes dark or a clinic that is pulled down starts the four days toward Craftsfolk.
- Merchants and above take a job of any tier, so no Merchants resident is jobless for want of a fitting job. Settlers and Craftsfolk keep the old rule.
- The hiring pass's shortages read the largest ask of every tier the valley has opened, not only Craftsfolk's. The clinic is health cover like the herbalist's (120 residents within 16 tiles).

## The season plan [R1]

The season card (`17-presentation.md`) puts two or three questions to the Ledger. Answers are optional, keep until changed and go through `season.setPlan`.

1. **The winter reserve**: days of every family the town uses to hold by the first day of winter, 8 by default *(tune)*, with Food and Fuel settable apart. Winter stops fruit, honey and fishing, so Treats and variety need putting by as much as bread does. From Summer day 4 a reserve bar sits by the balances and nothing under a mark is sold; the foresters cut toward the Fuel mark; the town's own makers get until Autumn day 4, and only then does the carrier buy toward the marks, when the rules allow. Meeting it is what "prepared" means for the First Winter (`15-progression.md`).
2. **This season's deal**: one of the neighbors' offers, or none.
3. **Where to build first**: one zone or district whose sites the builders take first.

## Districts [I4]

Drawn by the Ledger and styled by the Hearth (P22), with policies in place of new chains: a market quarter (shops favored, evening streets), a mill quarter (workshops may work late, carts first), a garden quarter (no workshops), an old town (`18-eras.md`).

*As built (I4C)*: a district is tiles painted into the `district` layer and a row (name, policy, style, the restyle under way); up to 15, from Town rank, either seat. Everything a policy does is read from the layer and the rows when asked (`systems/districts/api.ts`), never cached in saved state. A lot is in the district its middle tile is painted into, a building in the one under the middle of its footprint, a road tile in its own.

- **Names**: a district is named from what stands in it, in the street names' own order (the first notable building or trade, else the family with two or more homes there, else a plain word), with "Quarter" after it ("Mill Quarter", "Upper Well Quarter" when the name is taken). It is named again each time it is drawn further, until a seat renames it; a seat's name holds.
- **Market quarter**: every road tile in it is an evening street by itself, whatever its flag (`eveningTile` in `systems/traffic/evening.ts` is the flag or the quarter): carts and barrows keep off from 17:00 to 21:00, no delivery runs to a door on it then, no cart noise falls on it at any hour, and the 17:00 route grid classes it a street to stroll. Its Shops lots gain 20 desirability *(tune)* and are tried first by growth among the Shops lots that reach enough households.
- **Mill quarter**: the hands of the works in it (any building the content tags `workshop`: a Workshops business, the Sawmill, the Brickworks, the Quarry) keep the builders' long day through `worksLate`: they work on to 19:00 by their own clock and plan their evening at 19:00. The porters take a need of such a works before a nearer one of the same class (`deliveryFirst`).
- **Garden quarter**: no trade of the Workshops zone grows on its lots (`policyAllows`), and a Workshops lot in one is no lot at all to growth, the Workshops bar, the trade calls and the unanswered-demand health check (`lotGrows`), so the bar asks for land elsewhere instead of promising a workshop. A workshop already standing there stays, and may retool. Its homes lots gain 10 desirability *(tune)*.
- **Old town**: a building grown in it is raised in the Old Age whatever the valley's era, in an Old Age style, and the district is never restyled (a restyle set on one is dropped at the next morning's pass).
- **The season plan** may name a district to build first (`district:<id>`): the builders and the porters take the sites standing in it, grown and hand-placed alike, before older sites elsewhere.
- A policy with nothing to act on changes nothing, and a valley with no district of a policy pays nothing for it: each hook returns at once (`hasPolicy`).

## Levers

| Lever | From |
|---|---|
| Building priority, pause a building (emergencies), pin a trade | I1, R1 |
| Income tax 0% to 30%, wage level, price cap or subsidy on Food and Fuel, loans | I2 |
| The carrier's rules, reserves and budget; the season's deal | R1 |
| The season plan | R1 |
| Market day, quiet hours | I3 |
| Evening streets | R2 |
| Watch size and budget, gate rules | I3 |
| District policies | I4 |

## Reports and overlays

- **Balances** (one book, replacing Market, the stocks report, the Stores panel's lists and the Trade book's orders): one row for each family with its amount, variety (flavor icons, grayed when missing), price, what the carrier brought and took, and a year's history; a click opens the family's flavors and who makes them.
- **Purse**: budget by category, taxes and wages, loans.
- **Businesses**: every business and specialized building by trade, level and status in words.
- Overlays as built (flows, coverage, status, soil and stone, floodplain, traffic, zones), plus the reach of specialized buildings (washed along the roads they serve, R1X) and, from R2, the two inks (`17-presentation.md`).
- Deep for whoever wants it, invisible for whoever does not (P32).

## What R1 removes

- The 27 hand-placed production buildings and their chain rows in the Build picker (the Hearth's Apiary stays, as the way to place a hives business by hand); the generic `workshop` and `farmstead` become businesses with trades, and their art kits become the looks of those trades.
- Intermediate goods and the goods listed as gone above.
- The vegetable plot and herb garden as workplaces: they return as the Hearth's garden bed (`12-hearth.md`, the Pattern Book), and the town's vegetables come from market gardens on Farmland.
- Standing orders, goods for sale and the peddler's own rules.
- The yield registry's `decor` line (P1's five pieces that help the work stay as decor) and `calling` line (callings return in R3, earned: `15-progression.md`). P6 already says an unlock is never "+5%".

## Tuning targets and acceptance [R1]

Starting values for R1X's tuning; R1X recorded what holds below.

- **Hands**: about a third of working residents in food (it was 40 to 55%), a sixth hauling and building, the rest in materials, workshops, shops and services. One field hand feeds about eight through the growing seasons, which is what a third of the hands needs to carry the town through a winter in which almost nothing grows *(tune)*. The carrier's load is small beside a big town's appetite (a City eats 2,000 Food a day and the road carries about 450), so a Town or City lives on what it makes and imports only fill gaps.
- **Decisions, not chores**: over 70 autoplayed days the Ledger takes under 150 actions, none of them a pause or an order.
- **Tiers move**: on every bench seed the first Craftsfolk household by day 40 and a third of households by day 70. *Moved to R2 by the owner's ruling (2026-11-15)*: at R1's end the first comes by day 40 on willow only, and a third holds on willow's best day (36%) but at day 70 on no seed (What holds, below); R2's evenings replace the tavern and charm gates that hold households back.
- **Nothing stalls**: the playability audit finds no business without its raw good for a whole day while its family's rule lets the carrier buy.
- **Winter has teeth**: a town with reserves under half the plan and the pass closed for two days has hungry or cold households and loses none of its buildings.
- **The lanes need each other** (`22-quality.md`, The lanes test).

### What holds (R1X, 2026-11-15)

Seventy autoplayed days on each bench seed with every system on (`npm run targets -w @qoti/bench`; the hands are the mean over the growing days from day 20, since farms rest in winter; Craftsfolk are the share of households at day 70 and on the best day before it, as a winter slides them back):

| Seed | Village charter | Residents at 40 and 70 | Hands in food | Ledger decisions | First Craftsfolk | Craftsfolk at 70 (best) | Stalls | Lowest treasury, owed at 70 | Firewood made, bought | Lean days |
|---|---|---|---|---|---|---|---|---|---|---|
| willow | day 29 | 79, 115 | 34% | 97 | day 33 | 21% (36%) | 0 | 0, 1,577 | 1,026, 134 | 0 |
| hazel | day 17 | 80, 132 | 30% | 131 | day 42 | 9% (9%) | 0 | -222, 2,286 | 1,092, 23 | 1 |
| oak | day 34 | 84, 171 | 36% | 128 | none | 0% | 0 | -117, 3,080 | 1,278, 16 | 0 |
| birch | day 31 | 53, 87 | 37% | 77 | none | 0% | 0 | 0, 616 | 732, 66 | 0 |

With the founders' larder at 44 Food (R1X's earlier runs, before the dead-end fixes that followed) the same seeds ended smaller and leaner: 61 to 125 residents at day 70, Craftsfolk up to 26% (32% on hazel's best day), the first by day 35 on willow, but 14 lean days on oak and 2 on birch and the treasury down to -261. 56 Food buys a hungry-free start and bigger towns; the Craftsfolk share is what it costs, and R2's tuning takes it up.

- **Hands**: about a third in food on every seed (30 to 37%). Holds.
- **Decisions, not chores**: 77 to 131 accepted Ledger commands in 70 days, no pause and no order (the decisions count's verdict passes). Holds.
- **Tiers move**: the first Craftsfolk by day 40 on willow only (day 33; hazel 42, oak and birch none), and a third of households on willow's best day (36%) but at day 70 on no seed (willow 21%, hazel 9%). Does not hold yet: a town that grows fast fills with Settlers; what holds households back is listed in `docs/build/r1-wave-notes.md` (Found in R1X): charm 25 at the door, a tavern and herbalist in reach, savings and one Wares flavor, with winter sliding them back. R2's evenings replace the tavern and charm gates; tune again there. The owner moved this line to R2 (2026-11-15).
- **Nothing stalls**: no business without its raw good for a whole day while the carrier may buy, on any seed (and none in the audit). Holds.
- **Winter has teeth**: `packages/sim/test/carrier/winter.long.test.ts` (under half the marks with the pass closed two days: households cold or hungry, no building lost, no money leaks). Holds.
- **The lanes need each other**: recorded in `22-quality.md` (The lanes test, R1X's run). Enforced from R2.
- **The town makes its own firewood**: the Lodges cut 732 to 1,278 firewood over the 70 days against 16 to 134 bought.
- **Lean days**: none on three seeds; one on hazel (day 50, the treasury at -222). The autoplayer keeps a tenth of its credit line back since R1X's last round (a town that borrowed to the end of its line and then shrank owed past it), so on that day it could borrow 116 coins where it used to take 298. R2's Village debt work takes it up.

### What holds (R2X, 2026-11-16)

Measured with the autoplayer on the four bench seeds (willow, hazel, oak, birch), 70 days, every system on, after R2X's tuning (`19-evenings.md`, As built (R2X)):

- **Tiers move**: the first Craftsfolk household comes on day 23 / 29 / 27 / 31, inside day 40 on every seed. A third of households at day 70 holds on birch only (13 / 21 / 9 / 38%; the best day of each run 26 to 50%): day 70 falls in the third winter, when Craftsfolk slide back on the basket's staying asks (Treats, Wares, Food variety) and the evenings need. Recorded as missed for R3, whose masters and varieties feed the same baskets.
- **Village money**: what crosses the valley's edge was the drain. After day 50 every loan the autoplayer took paid upkeep (60 to 90 coins a day at 140 residents against about 40 a day from exports, commissions and fees), and the carrier bought a site's Materials on the treasury's last coins. R2X sets standard upkeep at 70% (`economy/dial.ts`). A reserve of coins in hand before the carrier buys a site's Materials was tried and dropped: at 300 it held home upgrades back (birch's first Craftsfolk on day 51), at 100 it left a Village's sites waiting on brick the carrier would not buy and slowed birch below its Hearth-off town. Loans owed at day 70 still track the autoplayer's 90% of the credit line, 18 to 19 coins a resident, because it spends every coin over its cushion on growth: debt per resident, not coins, is the measure to read (`tools/bench/src/debt.ts` decomposes it by ledger category, seed by seed). The household loop still nets the treasury nothing; outside income that grows with the town (visitors, masters' goods sold to neighbors) is R3's.
- **The lanes need each other**: enforced, and passing on every seed (`22-quality.md`, the lanes test, R2X's run).

### What holds (P3A, 2026-11-22)

Measured the same way (`npm run targets -w @qoti/bench`, 70 days, the four bench seeds), after P3A, with `npm run newcomer -w @qoti/bench` for a newcomer pair on six seeds:

- **Hands and food** (the owner's playtest): the newcomer pair reaches Village on every seed (day 19 on five, 31 on birch; `main`: 37, 19, 38 and never on four) with no Hamlet day where a household missed breakfast (`main`: 5, 0, 20 and 22). First homes go up in 9 to 15 hours, the first farmstead in 14 to 37. Holds.
- **Hands in food**: 31, 28, 27 and 39% (willow, hazel, oak, birch). About a third.
- **Decisions**: 153, 141, 110 and 99 accepted Ledger commands in 70 days; the lanes test's both-lanes runs, which enforce the limit, send 149, 131, 114 and 94. Willow's targets run is three over: it raises 21 storehouses for 209 residents against `main`'s 15 for 206, as the rule that adds one whenever three workplaces sit with their output full fires about ten times. A faster growth pace (three homes waiting, an extra start and site for homes) pushed hazel to 169 and was taken out.
- **Lean days**: none on any seed. Holds. The same faster pace ran willow ten days and oak five past their credit line.
- **Tiers move**: the Craftsfolk share averages 15.0% over days 40 to 70 against `main`'s 19.1% (at day 70: 5, 9, 15 and 18%). Does not hold against `main`: households lack Treats, Wares and savings on both trees, and supply is not short. Taken up with the master in P3A's PR.

### What holds (R3X, 2026-11-24)

Measured on R3X's head with R3E's tools (`npm run r3report`, `lanes`, `newcomer`, `outcomes -w @qoti/bench`; 70 days, the four bench seeds, each with the tuned and the newcomer profile):

- **Hands and food** (P3A's line): the newcomer pair reaches Village on day 19 on willow, hazel and oak and 31 on birch; first homes go up in 9 to 15 hours and the first farmstead in 14 to 15. One Hamlet morning had a household without breakfast (willow, day 14): a household that walked in that morning with an empty pantry and no coins, before it could fetch food; it ate the next morning. Days with food jobs open while food was short: 2, 0, 5 and 0 (round 1 of R3X: 5, 0, 9 and 2).
- **Lean days**: none on any seed or profile. Holds.
- **Decisions**: the lanes test's both-lanes runs send 139, 148, 113 and 123 Ledger commands (limit 150); refused commands fell from 54 to 65 a seed to 4 to 9 (the Hearth looks up the spot for the piece it places). Hazel's 148 is builds 33, roads 26, zones 23, commissions 15 and loans 9.
- **Tiers move**: Craftsfolk at day 70 are 13, 23, 5 and 33% of households (tuned) and 20, 13, 5 and 18% (newcomer): 16% on average, a third on birch only. Does not hold. What holds households back (`r3xWhy`, `r3xCrafts`): the six coins put by at the 05:00 read and evenings of 50 more than goods; the money advisor now squeezes purses only when they can spare it and eases for thin ones, which moved the median Settler purse but not the share.
- **Debt**: 17.3 to 18.6 coins owed per resident, near the line's end (90% of it) on every seed; the closed loop (`debt.ts`) is unchanged by R3. The masters' goods are the new outside income: 38 to 206 units exported over 70 days a seed (butter and smoked fish; workshop masters do not come in 70 days).
