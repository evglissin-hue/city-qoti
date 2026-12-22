# 15. Progression

Every unlock changes how you play (P6). Progress comes from Charters and trials (P40), innovations (P41), achievements (P42) and new land (P43).

**The redesign (owner, 2026-11-10)**: ranks ask for amount, variety and good evenings instead of named goods; a rank adds decisions and never a chain (`13-ledger.md`, The five rules); masters and the Town Book are two new, slow kinds of progress that need both lanes (`19-evenings.md`); callings are earned. The tables below carry [R1] to [R3] notes where a goal or unlock changes.

## Ranks and Charters

The Charter board at the Town Hall lists the goals for the next rank, each tagged with a lane icon, with progress visible to both seats.

| Next rank | From | Charter goals | Trial | Unlocks on reaching it |
|---|---|---|---|---|
| Village | I2 | 30 residents; 3 patterns discovered; 5 wishes granted; 5 days of food in stock; a season ended in surplus | from I3: the first winter (everyone warm) | zoning, market prices, Craftsfolk, school, tavern, herbalist, carts, streets, Trading Post, loans, 6 new patterns |
| Town | I4 | 120 residents including 12 Craftsfolk; 8 patterns; a 3-star festival; Food of 5 flavors and Wares of 2 at the market; a Watch of 6; a master; 2 Town Book pages | a bandit gang raid (Medium) | Merchants, districts and styles, contracts, River Dock, canals, clinic, stone walls, watchtowers |
| Market Town | I5 | 400 residents including 80 Merchants; 15 patterns; a 4-star festival; 20 Field Guide species; a weekly market with 10 goods; 2 seasons in surplus | a great flood or the Bandit Chief | Patrons, library, theater, tram, gas lamps, glassworks |
| City | I5 | 900 residents including 100 Patrons; 25 patterns; a 5-star festival; 3 contracts kept; renown 4 | the Long Winter (two cold snaps) | city hall, railway, grand landmarks, new valleys |

**From the redesign** (each row replaces the matching words above when its iteration lands):

| Next rank | Goals that change | Unlocks that change |
|---|---|---|
| Village | [R1] "5 days of food" reads 5 days of Food with 3 flavors; the trial is unchanged, and the season plan's reserve bar is how to prepare for it. [R2] Add: half the grown-ups out on three fair evenings (as built by R2X: counted whole, not running) | [R1] Homes, Workshops and Farmland zones are open from founding, so the Village opens the Shops and Townhouses zones, Craftsfolk, prices and wages, the Sawmill, the Brickworks, the Market Square, the Trading Post and the carrier's Wares and Treats (its default rule turns to Always), the school, tavern and herbalist, carts, streets, loans and the 6 patterns |
| Town | [R1] "6 goods at the market" reads Food of 5 flavors and Wares of 2 on the shelves. [R3] Add: a master in the town and 2 pages in the Town Book | Merchants, districts and their policies, contracts, canals, the clinic, stone walls. No new goods to wire: tea and the like come by trade |
| Market Town | [R1] "a weekly market with 10 goods" reads a market day with every base flavor on the stalls. [R3] Add: 4 masters and 6 pages | Patrons, the library and theater, the tram, gas lamps, the glassworks as a specialized building |
| City | [R3] Add: a calling earned | as planned |

**Eras** [I4]: sealing the Town Charter opens the Age of Steam and sealing the City Charter the Bright Age (`18-eras.md`), each with its own moment, look and systems in both lanes.

**The rank-up moment (I2, C4D)**: when the last goal is met, the County Clerk writes to both seats that the claim is open. Claiming at the Town Hall (`charter.claim`) puts the proclamation in the Chronicle, credited to the seats present, gives every resident a mood lift for two days and a hop for an hour, and sends `rank.up` with the proclamation for the UI's celebration (C4F). No trial in I2.

As built (P7B): the claim's day happens in the town. From the `rank-up` Chronicle entry (its tick and id) both seats plan the same gathering (`render/proclamation.ts`): up to 28 residents from homes within 24 tiles of the town hall walk there from their doors, each in at most 16 s at 1x, and stand in rows in sight of a crier (the eldest who came) who reads the paper on the step; 2.5 game hours, never past 21:00, and a claim between 21:00 and 06:00 is read out at 08:00 the next morning. Bunting on poles zigzags across the streets that meet the hall (up to 28 spans) from the claim to the end of the next day. The hall's bell rings and the `charter` stinger plays; the card opens as its final chord lands (two seconds before its end, at most 10 s after the claim), or at once on a click, and offers "Go and look". The evening-after fireworks are unchanged.

**The end of the Village chapter** [P1, the owner's playtest: "the end of the game needs work"]: there is no Town Charter yet, so the Village chapter ends when the First Winter is weathered. Each seat then sees, once, "The Village chapter" card: the story so far (founding, residents and households, homes, festivals held and the best stars, species, patterns, plaques, wishes, renown, a Chronicle headline), what is still open (renown to the next level, plaques, the Field Guide, commissions) with one honest line that the Town Charter comes in a later update, and an invitation to found a new valley, whose land will be new. It can be read again from the Charter board and the goal pill ("Village chapter complete"). The First Winter has a plaque of its own, as the County letter promised (`the-first-winter`), and the Build picker no longer teases buildings for a rank no Charter leads to yet.

*As built (C5A), trials*: the claim grants the rank as in I2; the trials system (00:08) then opens the Charter's trial for the next time its season comes round (a letter), runs it through that season measuring each day, and judges it the morning after. The Village's first winter is weathered when no household went a whole day without firewood and the larder (food, wheat and flour; from R1, Food) never ran dry; weathered seals the Charter (a County letter, a Chronicle page, 3 renown), failed returns next winter and takes nothing. Kinds are rows in `TRIAL_KINDS` (winter now; raid and flood later). The Barometer needs a Watch House and a bell tower, the Seed Drill three farms and a smithy (both from Village rank).

*As built (I4A), the Town Charter and its trial* (`docs/build/i4-wave-notes.md`, Rulings 8 to 12):

- **The next Charter waits for the seal.** A claimed Charter with a trial leaves the board bare until the trial is weathered (`CharterView.waiting` is `seal`); the judge then writes the Charter into `charter.sealed` and pins the next one up, with a County letter (`openSealedCharter`). The hourly Charter pass does the same for a valley that was sealed before the Town existed, on its first pass. After the Town's seal content holds no Charter (`waiting` is `top`).
- **The Town's goals** are content (`charters.ts`): 120 residents, 12 Craftsfolk residents (40 as first written; I4X tuned it), 8 patterns, a 3-star festival, Food of 5 flavors and Wares of 2 on the shelves, a Watch of 6, a master and 2 Town Book pages. The claim grants the rank, opens Merchants and sets the trial at once, so "next season" is counted from the day of the claim. A goal once met stays met (`CharterDef.keeps`): the Clerk ticks each off as its count first reaches the target, and the last one opens the claim. The Village's must all hold in the same hour, as ever. *What holds (I4X, `npm run road -w @qoti/bench`, founding to day 144 on the Standard dial)*: the autoplayer claims the Town on every bench seed with both pairs, the tuned one on days 42 to 108 and the newcomer one on days 63 to 139; what each waited for is in the tables of `docs/build/i4-wave-notes.md` (Tuning the Town).
- **The trial is a raid** (`TRIAL_KINDS`, `raid`; `systems/threats/trial.ts`): on day 1 of the season after the claim the threat pass books a Medium band of 7 (x1.5 on Fierce, so 10 and Large) for dusk on day 5, its side from the `threats` stream, as the season's one raid; it is telegraphed, scouted and met like any raid. The trial is judged from that raid's record within the hour the raid is over (the trials pass looks hourly at eight past; a gang that finds every door held is gone before midnight, and one that robs and runs takes until the small hours of day 6). Repelled, in the raids' own meaning, seals the Charter: a Chronicle page in the raid's own words, 3 renown on top of the raid's. Not repelled, it returns the very next season and takes nothing beyond what the gang carried off.
- **On the Peaceful dial** there is no raid: the dial is read once, at 00:08 on day 5, and written into what the trial measured, so both seats and a seat that joins later read the same day. The Watch turns out in a row in front of the Town Hall from 17:00 to 20:00 (a schedule override, priority 45), and the muster always holds, with no Watch at all too; a raid already booked for that dusk is called off. A season that passes with neither a raid nor a muster (the dial left Peaceful too late for a raid to be telegraphed) judges nothing, and the trial is set again for the season after with a letter.
- **Found in play, and ruled** (Ruling 49): as raids stood, a Watch that stood at a door walked out to meet the gang and was run past, so seven raiders were not repelled by any number at the doors (a Watch of 18 lost 56 units on the test Village). A posted member now holds its door (`14-challenge.md`, As built): a Watch of 6, the goal's size, posted on the three richest doors with the lanterns lit repels the seven with nothing lost, and the trial's letter and blurb say what holds a door (two of the Watch posted at it, so six keep three; lanterns and a turn-out help). In a grown Town that was not enough until I4X (Ruling 62): the watchtowers the letter asked for took their crews from the doors, the bell shut the gates on members still crossing town, the turn-out stood at a door the Watch already had, nothing said which three of a dozen stores the gang wanted, and a guard who stepped two tiles off a door to meet a raider was walked past. *What holds (I4X)*: every tuned pair sees the gang off the first time, five of the six with nothing lost, and four of the five newcomer pairs tried by day 144. The band's size is `TRIAL_RAIDERS`.

**Trials**: completing a Charter's goals announces the trial for day 5 of the next season, so there is an evening to prepare and one tense dusk to see it through. The rank is granted when the trial is weathered: the town keeps at least half of its food stock, or the raid is repelled, or everyone stays warm. A failed trial returns the next season; nothing else is lost beyond the trial's own damage.

## Renown [I3]

Points from festivals, repelled raids, discovered patterns, kept contracts, royal visits and story finales. Levels 0 to 5. Effects: more and better arrivals, better trade terms (+2% per level), visitors and tourism coins [I4], notable visitors (commissions).

*As built (C5B)*: levels at 0, 8, 25, 50, 90 and 150 points (Unknown, Spoken Of, Well Regarded, Admired, Celebrated, Storied). Sources: a festival 1 to 9 by stars, a newly discovered pattern 2, a story finale 5 (the three I2 finales carry `renown`), a commission 2 to 5, the sealed Charter's trial (C5A), repelled raids and send-offs (C5D's calls). Each change sends `renown.updated`; a new level writes a `renown-level` Chronicle line and a letter. Effects by level (`RenownDef.effects`): `trade` 2% a level better on the Trading Post's and the River Dock's prices (sell higher, buy lower), `arrivals` +5% a level on the town's pull, `visitors` notable visitors' commissions open at once (one from level 2, two from level 4). The River Dock needs renown 1 (`BuildingDef.requires.renown`).

## Innovations [I2]

Technology arrives through conditions in the town, shown as progress bars in the inventor's notebook (P41). Each innovation adds a production method, building or capability.

| Innovation | From | Condition | Unlocks |
|---|---|---|---|
| Wheelbarrows | I2 | a storehouse whose porters were 80%+ busy for 3 days | porters carry 8 |
| Carts | I2 | Village rank and 20+ planks per day | Cart Shed |
| Cobbles | I2 | quarry output 20+ per day | streets |
| Brick Kiln | I2 | a clay pit worked for 2 days | bricks |
| Water Wheel | I2 | a sawpit within 3 tiles of the river and Pippa Quill's step 2 | water-powered sawmill (+80% output, noise) |

[R1] Innovations keep their conditions in the new names and open specialized buildings and capabilities, never a percentage (`13-ledger.md`, Land and specialized buildings). Wheelbarrows raise a porter's load to 8. Carts open the Cart Shed. Cobbles let streets be laid. The Brick Kiln (a quarry worked for 2 days) opens the Brickworks. The Water Wheel (a Forester's Lodge within 12 tiles of the river that has worked three days; Pippa Quill's step 2 brings it at once) opens the Sawmill, which lets carpenters set up. No innovation that opens a specialized building waits on a story step alone. The Seed Drill (three grain farms and a windmill) lets a cut field be sown again the same day inside the sowing window, in place of "+20% wheat". Later rows open specialized buildings the same way (the Printing Press, the Glassworks on a sand deposit, Gas Lamps as a lamp of the Age of Steam that needs no candles, where the table says "without oil"). Where the rows above name a smithy or a paper mill, I4's planning names what stands in for them.


*As built (C4C)*: hourly at offset 170 each innovation whose rank is reached updates its measure and bar (`innovation.updated` when it moves) and unlocks when its condition holds, with a notice. Brick Kiln counts days a clay pit dug clay (Hamlet rank, so the kiln is ready for the Village); Cobbles and Carts read yesterday's stone and planks; Wheelbarrows samples the busiest storehouse's share of porters out on trips each work hour and needs an average of 80% for three days in a row, from Village rank (a Hamlet's two porters are always busy, and I1 stays as tuned); Water Wheel is half for a sawpit within 3 tiles of water and half for the story step (`storyStep` arc 0, C4D's first arc). It unlocks the Water Sawmill.
| Barometer | I3 | Watch House and Town Hall upgrade | 2-day forecasts |
| Seed Drill | I3 | 3 farms and a smithy | +20% wheat |
| Printing Press | I4 | library and paper mill | newspaper: +bond, +renown |
| Glassworks | I4 | sand deposit and brick kiln | glass, greenhouses, bigger windows (charm) |
| Gas Lamps | I5 | coal and Market Town | lantern lines without oil |
| Tram | I5 | Market Town, 600 residents, 100 street tiles | tram line |
| Railway | I5 | City | station and a line to the neighbors |

## Achievements [I1]

Feats and stories, never "build 100 roads" (P42). Data-driven conditions, checked hourly (C3B: offset 150, after the patterns pass; credit goes to the seats behind the underlying event, such as the seat credited with a discovery or both seats for Built Together, else to the seats connected at the time). Rewards are cosmetics and options (a plaque, a decor piece, a title, a style), never raw power. Shared achievements hang as plaques in the Town Hall; each seat also keeps a personal journal of the feats it was credited with.

| Achievement | From | Condition |
|---|---|---|
| First Footsteps | I1 | the first household arrives |
| Every Door a Name | I1 | 20 residents |
| Hearth and Home | I1 | the first pattern discovered |
| Well Met | I1 | Well Gathering Place discovered |
| Bread on the Table | I1 | the first bread baked |
| Plank by Plank | I1 | the first planks sawn |
| Wishes Granted | I1 | 5 wishes granted |
| Balanced Books | I1 | a season ended with more income than expenses |
| Built Together | I1 | a pattern site containing pieces placed by both seats |
| The Long Walk Home | I1 | Lantern Walk discovered |
| Everyone Has a Friend | I2 | every resident has a friend at level 2+ |
| Market Day | I2 | 6 goods in stock at the market at once |
| A Village Now | I2 | reach Village |
| The Price Is Right | I2 | no food above 1.5x base for a whole season |
| Desire Lines | I2 | turn 3 desire paths into real paths |
| The Gate Held | I3 | a raid repelled with nothing stolen |
| Warm Hearths | I3 | a winter where nobody was cold |
| Five Stars | I3 | a 5-star festival |
| The River Runs Clean | I3 | a kingfisher sighted |
| Field Notes | I3 | 10 Field Guide species |
| A Winter Without Imports | I4 | a winter with no imports and no shortages |
| The 15-Minute Town | I4 | every home within 15 walking minutes of food, work and a green |
| Contract Kept | I4 | 5 contracts fulfilled |
| Reformed | I4 | a former bandit reaches bond 5 |
| Old Friends | I4 | two residents friends at level 5 for 2 years |
| City of Lanterns | I5 | 200 lit lantern tiles and a Lantern Walk in every district |
| Pattern Master | I5 | 40 patterns discovered |

Target: about 60 achievements by I5.

*As built (I4F)*: the Town's feats are earned from Town rank (a Hamlet has every home a few steps from everything, and a Village plays as before). A Town Now is the Town rank; Contract Kept counts contracts kept (`agreementsKept`). The 15-Minute Town (`fifteenMinuteTown`, `tiles` 10): there is a home, and every household's home has within 10 tiles of its door, in a straight line (a rounded reach, as the Pattern Book's), an outlet with Food on its shelf, a workplace other than itself and a green pattern site (a page whose site bonus is nature, or the Pocket Park, the Tree Place, the Festival Ground or the Bandstand on the Green); the three are put in buckets ten tiles square and each door looks only in the nine around it, never a route search, since a feat is checked hourly until earned. Reformed (`reformedAtBond`, `bond` 5): a former bandit at five hearts (their bond starts at nothing; wishes stop at three, evenings and the years bring the rest). Old Friends (`oldFriends`, `level` 5, `days` 48): two residents of different households friends at level 5 (either one's list is enough), both households in town 48 days (two years; the game keeps no friendship's age, Ruling 43). Rewards stay cosmetic.


[R1] Reworded with the goods: Plank by Plank is the first timber cut; Market Day is every base flavor of Food on the stalls at once. A Winter Without Imports moves to R1, when the carrier arrives (a winter in which it brought no Food or Fuel and nobody went short). New feats *(content)*:

*As built (R1D)*: new counts `businesses` (grown on a lot, by trade or building with `ref`), `businessTrades`, `foodFlavors` (`flavorsOnOffer`) and `importFreeWinters` (a winter in which the carrier's newest day never held Food or Fuel, nobody's food need fell under 35 and nobody was cold), and the predicates `marketDay` (every raw Food good on a market's shelf at once) and `porridgeNoMore` (every household with three Food flavors among its recent meals and its garden; R1A's household variety replaces the reading). The Village Charter adds "3 flavors of Food on offer" beside its five days of Food.

| Achievement | From | Condition |
|---|---|---|
| A Town That Builds Itself | R1 | ten businesses standing that nobody placed by hand |
| Porridge No More | R1 | every household has three flavors of Food in reach |
| Out of an Evening | R2 | every grown-up in town went out on one fair evening |
| A Seat for Everyone | R2 | no resident stood for want of a seat for a whole season |
| Mind the Gap | R2 | ten gaps closed, at least three by each seat |
| The Lamplighter's Round | R3 | every lantern lit every night of a season |
| Master of the House | R3 | the first master |
| Made Together | R3 | a Town Book page that needed both seats |

## Callings: what the village is known for [P1 slice, earned from R3]

**From the redesign** (owner, 2026-11-10): a calling is earned, not picked from a card. From R1 a fresh valley no longer offers the Calling card and the Mill Town yield line goes (P6). From R3 each page of the Town Book leans to industry, gardens or pilgrimage, and three pages of one leaning earn the town that calling: its name on the Charter board, the district style lean and the signature piece below. Garden Village's day visitors and Pilgrims' Rest's festival draw stay as built; Mill Town's yield line is replaced by room for one more workshop in the reach of each mill *(tune)*, so no calling is a percentage. A town may earn more than one. The land still shapes it, because what the valley offers decides which trades and places it can pair. The idea from playtest round three that the players choose what the town believes fits here later: from Town rank, a motto chosen among the customs the town has earned (not scheduled). What follows is the P1 slice as built, for the record and for its content.

The owner's playtest (2026-11-08): development paths that follow the map and the place, an industrious village or a pretty one for visitors or pilgrims, with the chosen path shaping how the village looks as it grows.

- **When**: once the Village Charter is claimed, the County writes to ask what the village means to be known for. Until it is chosen the goal pill says so. In a valley for two the choice is made with both seats present; a solo valley chooses alone.
- **What is offered**: the valley offers the two callings its land suits best, scored once from the map at the moment of asking and shown with the reasons, so two valleys rarely offer the same pair.
  - **Mill Town** (industry): stone and clay in open land, a long reach of river.
  - **Garden Village** (visitors): meadow, rich soil, ponds and water's edge.
  - **Pilgrims' Rest** (pilgrimage): high ground and a summit, the quiet far from the valley gate, old woods.
- **What it does** (first slice, kept modest):
  - **Mill Town**: workshops, mills and the quarry work 10% faster (a yield modifier line), and grown districts lean to Market Brick and Hill Stone.
  - **Garden Village**: day visitors spend in the town each afternoon in proportion to its charm and renown (booked as visitors), homes dress themselves up sooner, and districts lean to Garden Plaster.
  - **Pilgrims' Rest**: festivals draw more guests and one more renown, lanterns count for more charm, and districts lean to Hill Stone and Riverside Timber.
  - Each calling unlocks one signature decor piece.
- **Later (I4)**: a second choice at the Town Charter that deepens or changes the calling, district policies by calling, tourism and pilgrim buildings (the inn, the chapel, the guest house), and callings that give each valley's Old Town its character (`18-eras.md`).
- *As built (P1)*: content `callings.ts` (ids `mill-town`, `garden-village`, `pilgrims-rest`). At the Village claim the map is scored once with integer math (deposits and clay; meadow, rich soil and water's edge; high ground, forest and the summit's distance from the gate; the valley's height range and river length turned out the same on every seed, so they do not score) and the best two, ties by id, are stored with a reason each in words (`WorldState.calling`, save version 5; a Village from before P1 is offered its two when it loads). Forty seeds gave three different pairs. `calling.choose` (both seats present in a valley two have played) sets it once, writes a County letter and a Chronicle page and unlocks the signature piece (millstone bench, rose arch, wayside shrine). Mill Town is the `calling` line of the yield registry (+10%); Garden Village's visitors spend at 15:00, about 6 coins a day for a young village, booked as visitors; Pilgrims' Rest raises festival turnout by a fifth, gives a festival of 2 stars or more one more renown, and lit lanterns +1 light; the style weights shift the lots that pick their style from the land (one in five, and lots with no neighbors), so districts turn slowly. The goal pill and the Charter board lead to the Calling card until it is chosen.
- *As built (R3C, 2026-11-18)*: earned at the Town Book's close when three pages of a leaning are found (`19-evenings.md`, The Town Book, As built), in order, more than one in time; no Calling card and no command. Kept from P1: Garden Village's visitors (P1's numbers, `TOWN_BOOK.visitors`), Pilgrims' Rest's fifth more festival guests, its one more renown at 2 stars and +1 light on lit lanterns, and each signature piece. Mill Town makes room for one more workshop in the reach of each windmill and sawmill (`callingRoom`, read by `capacityOf`). No yield line; the style weights wait for I4.
- *As built (I4C)*: the style weights are read: `12-hearth.md`, District styles. A lot in a district with a style takes that; elsewhere the callings earned add their weights where a lot reads the land, at the cut and again when it grows.

## Village kinds: three ways to make a living [P10, design only]

The owner's note (2026-12-08): "separate types of villages, which could be more production and industry focused or more tourism focused. Early on, it could be pilgrimage. It would have a different economy and potentially some different terrain changes." P8 writes the design; nothing below is built. The three callings above are the seed of it: today a calling is a name, a signature piece and one modest effect, earned late. A kind is the same three ideas made into the way the town earns its keep, visible from the first week.

**The rule that makes a kind**: every town imports through the carrier and pays for it with something. A kind is what that something is, who brings it, what they need from the town, and what it does to the land.

| | Pilgrims' Rest | Garden Village | Mill Town |
|---|---|---|---|
| Opens at | Hamlet, the first week | Village | Village |
| Who pays | pilgrims walking from the gate to the valley's Old Shrine and back | day visitors who take the prettiest walk from the gate | the carrier, buying what the works turn out |
| They need | a way to the shrine (steps on the slopes), water, a seat at each rise, a bowl of something; later a guest house and a chapel | things to look at along the walk (patterns, ponds, flower walks), seats, Treats; later an inn | room for workshops, Timber and Stone in reach, hands; later a wharf |
| What it costs | pilgrims eat from the town's stores and wear the paths | visitors crowd the places the residents use of an evening | smoke and noise take charm from the homes near the works |
| Whose work | the Hearth lays the way, the Ledger feeds it | the Hearth makes the walk, the Ledger puts shops on it | the Ledger builds the works, the Hearth screens them with trees and hedges |
| The land | the Old Shrine on high ground (a feature of the map), steps cut in the hill, a spring that fills a pond | terraces on a slope for gardens, an ornamental lake (the pond cap raised), a tree-lined promenade on the bank | a mill race (a canal dug from the river that turns wheels), a weir and its mill pond, quarry terraces |

**How a valley gets its kind.** Kept from the redesign: a kind is earned, not picked from a card, and a town may earn more than one. New: the land says what it is good for from the start. The generator leans each valley toward one kind from its seed (a long river reach with stone and clay; meadow, rich soil and still water; a summit, old woods and the Old Shrine), the New Valley screen shows the lean in one line ("Hazelmere: high ground, old woods, and a shrine the County has lost the paperwork for"), and a fresh seed can be drawn for another. The scoring is P1's three sums over the map (deposits and clay; meadow, rich soil and water's edge; high ground, forest and the summit's distance from the gate), which R3C retired with the Calling card and P9 brings back; the generator's lean is a handful of thresholds read from the seed, so every valley stays the river valley the art is built for.

**A different economy, in the same books.** No new currency and no new zone. Guests are walkers like residents on the evening round: they enter at the gate, follow the footfall map toward what they came for, stop at places and shops, and what they spend is booked as `visitors` (the category P1 added). Their number each day is a count the players can read and move: for pilgrims the state of the way (unbroken, stepped where steep, a seat every so often, water) and the day of the week; for visitors the charm along the walk and the town's renown; for the works the carrier's standing order, which grows with what was delivered last week. Each kind gets a strip on the top bar's Hearth or Ledger side once it opens, and a page in the Charter. *As built (I4E, 2026-12-21)*: the inn's guests are the first of these walkers with rows of their own in the sim (`TourismState`; `19-evenings.md`, The round, guests on the round): they come by renown, the season, an Old Town and a printing press, take rooms, plan on the room the residents leave and pay as `visitors`.

**Early tasks by kind.** Tobias's lists (P8) gain one task each for the valley's lean: "Lay the way to the shrine" (Hearth), "Put a bowl of soup on the way" (Ledger), and so on. The wishes gain a family per kind, voiced by guests as well as residents.

**First slice for the quality round after P9 (P10), in order**: (1) pilgrims, because they need only what a Hamlet has: the Old Shrine feature in the generator, guests as walkers, the way and its count, offerings, four wishes and two guide tasks; (2) the generator's lean and the New Valley line; (3) day visitors as walkers in place of Garden Village's 15:00 sum; (4) the mill race and the carrier's standing order. The terraces and the lake wait for a look wave.

**To settle with the owner before the P10 brief**: whether the players choose the valley's lean on the New Valley screen (three valleys offered side by side) or draw seeds until one suits; whether a second kind earned later is as strong as the first or a lesser one; and whether guests may be turned away at the gate on a festival day.

*Answered in part (the owner, 2026-12-13)*: the start is picked ("starting location would be different, and that could also be picked"), the kinds widen to fishing, farming, making, natural beauty and pilgrimage, and a lean is never a restriction ("it shouldn't be a restriction"). P12 carries this section forward as five leans, the trade page and standing (`docs/build/cycle-p12-one-valley.md`, P12H and P12I), and says there what of the design above stays, changes and waits. Built in P12: see `docs/spec/14-challenge.md`, One valley (a valley with a lean, the trade page). Guests as walkers along a pilgrims' way, terraces and the mill race still wait.

## Expansion [I4]

- 16 parcels (see `10-world-and-building.md`). Each has an unlock rule in content: rank, a coin price (Ledger), a bridge built to it, or a feature to clear.
- Clearing a bandit camp or wolf den: send a Watch expedition once strength meets the requirement. It takes a day and resolves like a raid in reverse; on failure members return shaken and you may try again.
- New parcels reveal new resources and attract new species or story characters.

## New valleys [I5]

- After City, start a new valley (coast, highlands, lakes) with its own resources and styles. The first town becomes a neighbor: its last state sets what it sells and buys.
- Achievements and the personal journals carry over; the Pattern Book gains valley-specific patterns.
