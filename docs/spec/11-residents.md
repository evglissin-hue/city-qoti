# 11. Residents

Residents are individuals (P15), people drawn as storybook figures in seven kinds of folk (P16), written with warmth and wit (P4). All resident logic is deterministic sim code; visuals are in `17-presentation.md`.

**The redesign (owner, 2026-11-10)**: residents become the link between the lanes. Their evenings are the Hearth's economy [R2] and their bonds grow masters, who are where the town's variety comes from [R3] (`19-evenings.md`). Every business has a keeper [R1] (`13-ledger.md`). The notes tagged [R1] to [R3] below say what changes; the rest stands as built.

## Data model [I1]

```ts
interface Resident {
  id: EntityId;
  given: string; family: string;          // unique pair among current residents
  species: SpeciesId;
  stage: 'child' | 'young' | 'adult' | 'elder';
  bornDay: number;                         // absolute day index
  traits: TraitId[];                       // 2 (3 from I2)
  householdId: EntityId;
  jobId: EntityId | 0;                     // workplace building
  tier: TierId;                            // settler | craftsfolk | merchant | patron
  mood: number;                            // 0..100
  needs: Record<NeedId, number>;           // satisfaction 0..100
  bond: number;                            // 0..5 hearts
  friends: { id: EntityId; level: number; points: number }[]; // max 5
  activity: Activity;                      // current schedule block and target
  move: MoveState | null;                  // path progress when walking
  wishId: EntityId | 0;
  history: { day: number; kind: string; ref?: EntityId }[]; // last 20
  flags: number;                           // reformed, story character, watch member, master [R3]...
  craft?: [trade: string, days: number][]; // working days by trade, kept across winters [R3]
  evening?: { score: number };             // last evening's score [R2]; the need is needs.evenings
}

interface Household {
  id: EntityId; family: string; members: EntityId[];
  homeId: EntityId | 0; pantry: Record<GoodId, number>;
  savings: number;                         // pennies [I2]
  tier: TierId; arrivedDay: number;
}
```

## Folk

Every resident is one of seven kinds of folk, each named for what they like near home. Folk shape tastes, never ability: no folk is better or worse at any job. The name is the same for one or many ("one of the Riverfolk", "Riverfolk like the water").

| Folk | Id (kept) | Likes (desirability bonus) | Dislikes |
|---|---|---|---|
| Meadowfolk | `rabbit` | gardens, flowers, quiet | noise |
| Hillfolk | `badger` | stone homes, workshops nearby | dense crowds |
| Riverfolk | `otter` | water within 4 tiles, fish at market | far from water |
| Marketfolk | `fox` | markets, busy streets, trade | quiet backwaters |
| Lanefolk | `mouse` | dense cozy streets, bakeries | wide empty spaces |
| Hedgefolk | `hedgehog` | hedgerows, gardens, night quiet | bright busy streets at night |
| Woodfolk | `squirrel` | trees, orchards, height | treeless streets |

Each like or dislike maps to a charm category or building tag with a weight *(tune: +-10 desirability)*. Arrivals pick homes with the best desirability for their folk.

**The ids are historical (owner, 2026-12-09: the villagers are people).** Until P9 the seven were woodland species (Rabbit, Badger, Otter, Fox, Mouse, Hedgehog, Squirrel). The sim keeps those ids, the `species` field, `SpeciesId`, `SpeciesDef` and the art's `species` param, because the contracts are additive and saved valleys hold them; they are keys, never shown. Everything a player reads uses `SpeciesDef.name` and `.plural`, which are both the folk name. Given names keep each list's length and order (the name picker indexes them); six that only made sense for an animal were replaced in place (Reynard, Prickle, Nutkin, Scamper, Tufty and Scurry became Rafferty, Priscilla, Noisette, Sylvester, Timothy and Spinney). In sentences the folk name reads as a people's name: the inspector opens "A cheerful, generous soul of the Riverfolk.", its kicker reads "Riverfolk, adult, 30 years", the People list says "Riverfolk craftsperson" (not the echo "Riverfolk, Craftsfolk") and a portrait is announced as "One of the Riverfolk". As-built notes below that say rabbits, foxes or hedgehogs are history and mean those ids. The figures' look was rebuilt in P9E (`17-presentation.md`, Residents on screen): people, who take after their family (skin and hair by the family name, `personLook`), with the folk shown only by the color of the neckerchief or scarf. Real animals stay animals: the Field Guide's wildlife, farm animals, pets and the wolf. `packages/content/src/folk.test.ts` fails on any content string that calls a villager an animal.

## Traits [I1]

Two per resident, compatible pairs only (no Cheerful + Grumpy).

| Trait | Effect |
|---|---|
| Cheerful | mood +5; spreads +2 mood to friends |
| Grumpy | mood -5; complains in wishes; befriends Grumpy fast |
| Curious | explores leisure spots further (radius +50%); finds pattern hints |
| Shy | prefers quiet leisure; befriends slowly but deeply |
| Bookish | wants a library [I4: "A Library Near Home", a library within 14 tiles of home, voiced from Town rank; favors the library on the round]; reading nook wishes |
| Sporty | wants greens and paths; walks faster |
| Romantic | forms couples [I2]; loves lantern-lit spots |
| Thrifty | buys cheapest substitutes [I2]; saves more |
| Generous | gifts to friends; donates to festivals [I3] (C5B: buys a unit of the menu at noon on the festival day when the household can pay) |
| Artistic | loves variety (charm variety weight x2); paints signs |
| Practical | productivity +5%; dislikes clutter (as built the +5% never reached production, which read a mood-only productivity; R1 wires it: a trait is a person, not an unlock, so P6 has no quarrel with it) |
| Night Owl | schedule +2 h |
| Early Bird | schedule -2 h |
| Green-Fingered | garden plots +20% yield; garden wishes [R1: market gardens and garden beds in their hands, and a keeper bonus for the gardener's trade] |
| Sweet Tooth | wants bakery and treats; likes to bake [R1: a keeper bonus for the baker's trade]; buys a treat first on the round [R2] |
| Homebody | short leisure trips; loves Kitchen Gardens |

## Names [I1]

- Given names in folk-flavored lists (Meadowfolk: Clover, Hazel, Pip, Bramble; Hillfolk: Barnaby, Morwen, Tobias; Riverfolk: Wendell, Marina, Finn...). Family names from a shared pool (Thistledown, Bramblewick, Ashby, Millbrook, Underbank, Fernsby, Mossgrove, Puddleford, Hollins, Quill...).
- Targets: 200 given and 100 family names in I1, 400 and 150 by I3. Content, not code.
- A given + family pair is unique among current residents.

## Arrival and departure [I1]

- **Attractiveness** `A` (0 to 100), recomputed each morning: vacant homes (weight 30), food cover in days (20), open jobs (20), average charm near vacant homes (15), average mood (15).
- **Arrivals** in waves every two hours from 08:00 to 16:00 (playtest round five; once a morning was too slow) if there is a vacant home and `A >= 40` *(tune)*, with `A` weighed afresh at each wave after the first: `k = 1 + floor(vacancies / 4)` households, max 3 per wave. They walk in from the valley gate and claim homes in order of desirability for their species.
- **Arrivals weigh the winter** [I3, C5A]: from autumn to the thaw a family comes only while the larder could feed the town, them included, to the thaw with a little in hand (`14-challenge.md`, Seasons, As built).
- **Household makeup** *(tune)*: single 25%, couple 30%, family with 1 to 3 children 35%, elder pair 10%.
- **Departure**: a household whose average mood stays below the departure threshold (25 at Standard, see dials) for 3 consecutive days leaves at 09:00, with a Chronicle line and a short farewell note.
- Sandbox: no residents.

## Ages and life events

Years are 24 days. Stages *(tune)*: child 0 to 3 years, young 3 to 5, adult 5 to 15, elder 15+.

| Event | From | Rule |
|---|---|---|
| Birthdays | I1 | stage changes create Chronicle lines for notable residents only |
| Friendships | I1 | see below |
| Couples | I2 | two adult or young friends at level 4+, compatible, one Romantic or both level 5 → couple; they merge households when a home fits |
| Weddings | I2 | a couple marries at the next festival or on a chosen day; mini event, Chronicle entry |
| Births | I2 | a couple with a spare bed and mood 60+ may have a child (chance per season) |
| Apprenticeships | I2 | young residents learn a trade at a workshop for 1 season, then take skilled jobs. [R3] An apprentice under a master becomes a master sooner (`19-evenings.md`, Masters) |
| Keeping a business | R1 | every grown business has a keeper (the first hand hired, or the resident whose trait or apprenticeship tipped the trade, `13-ledger.md`), with the family name on the sign, as C5B's named shops had; the seasonal shop-opening above folds into this, so a family may keep more than one kind of business over the years. A keeper who leaves is replaced by the longest-serving hand |
| Mastery | R3 | four hearts and sixteen working days in one trade make a master (R3X: was twenty), who brings the business a level and a good of their own (`19-evenings.md`, Masters) |
| Opening a shop | I3 | an adult with savings, a fitting trait and a vacant shop lot opens a named shop. As built (C5B): once a season, on day 2 at 10:00 from Village rank, the first grown-up whose household has 40 coins put by and who is Artistic, Cheerful, Generous, Practical, Sweet-toothed or Thrifty grows the shop zone's shop on a free shop lot (`growLot`) with a sign of their family name and their kind of shop ("Thistledown Sweets"), a Chronicle line and a letter; the town's builders put it up, so no money moves; one shop a family |
| Retiring | I2 | elders stop working |
| Moving to the seaside | I2 | elders past 20 years may leave to "live by the sea with family" (warm Chronicle entry). Nobody dies in City Qoti. |

## Schedules and activities [I1]

Default day, shifted by Night Owl (+2 h) and Early Bird (-2 h):

| Time | Adults and young | Children | Elders |
|---|---|---|---|
| 22:00 to 06:00 | sleep at home | sleep | sleep |
| 06:00 to 07:30 | morning at home, breakfast | home | home |
| 07:30 to 08:00 | commute | school [I2] or play near home | stroll |
| 08:00 to 17:00 | work (if employed), else errands and leisure | school or play | leisure, visiting friends |
| 17:00 to 21:00 | shopping if pantry low, leisure, visiting friends (builders and porters work until 19:00) | play | leisure |
| 21:00 to 22:00 | walk home | home | home |

[R2] From 17:00 to 21:00 grown-ups make their round (`19-evenings.md`): one whose pantry is low shops first and that shop is the round's first stop; the walk home at 21:00 stands.

- **Leisure spot**: the highest-charm reachable tile within 15 walking minutes, weighted by species tastes and traits; friends often choose the same spot.
- **The round** [R2]: the evening's outings become a planned round of one to three places, with seats, routes that prefer the pleasant way, and treats bought where folk stop (`19-evenings.md`). The scoring below (appeal, charm, species, traits, friends, distance, whim) carries over as a place's draw and a resident's taste for it.
- **Shopping**: when the pantry holds less than 2 days of food for the household, one adult walks to the nearest market stall with stock (or storehouse if no stall within 20 tiles) and carries back up to 4 units per trip, repeating until the pantry (8 units) is full or the outlet is empty.
- **Night**: residents outdoors after 21:00 are rare; Night Owls and Hedgefolk are the exception.
- **The riddle's errand** [E1]: on a riddle's nights (`23-two-at-the-table.md`, 4) whoever is behind it gets up in the small hours, goes, does it and comes home (`systems/riddle/errand.ts`), sent by a schedule override (`systems/riddle/override.ts`, priority 65: over a festival and the lamplighter's round, under a storm, the bell and the Watch). It sets out so as to be there at the riddle's hour, is skipped when there is a storm, wolves or a raid about, no way there, or nothing left to do it to, and gives up and goes home after five hours. Their card says only that they are out, and not why.

## Movement [I1]

- **Graph**: tiles. Blocked: water (except bridges), buildings (except the entrance tile of the destination), cliffs (height difference 2+).
- **Cost** per tile: road 1, grass or meadow 2, sand 2, forest floor 3, field 3, rock 4; +1 when entering a tile one level higher.
- **Speed** in ticks per tile: road 5, grass, meadow and sand 10, forest floor and field 15, rock 20. Sporty x0.8.
- **Pathfinding**: A* with Manhattan heuristic; ties broken by lower f, then lower h, then lower tile index. Max 20,000 node expansions. Paths are cached by `(from, to, networkVersion)`; `networkVersion` increments whenever roads, buildings or walkability change.
- **Unreachable**: the resident is "stuck", returns home, and may raise a "Proper Path" wish.
- **Position**: current tile, next tile and progress 0 to 255; the client interpolates.
- **Budget**: movement for 2,000 residents must fit the sim tick budget (`22-quality.md`).

## Needs [I1, extended per tier]

Satisfaction 0 to 100, updated daily at 06:00 (food) or hourly (others).

| Need | From | Satisfied by |
|---|---|---|
| Food | I1 | 1 unit per resident per day from the pantry; variety bonus +10 for 2+ food types in the last 3 days |
| Water | I1 | home within the coverage radius of a well with capacity left |
| Shelter | I1 | has a home |
| Belonging | I1 | at least one friend at level 2+ |
| Beauty | I1 | average charm around home (radius 3) at or above the tier threshold. [R2] Replaced by Evenings |
| Evenings | R2 | how good their evenings are: each night the need moves a third of the way to the evening's score (`19-evenings.md`, Good evenings). Takes Beauty's weight, and the tavern's `social` need for Craftsfolk |
| Warmth | I3 | winter: 1 firewood per household per day (2 in cold snaps) |
| Tier needs | I2 to I4 | goods, services and access per `13-ledger.md`. [R1] The `goods` need is the basket's amount and variety by family |

## Mood [I1]

- `mood = weighted average of needs` (food 25, water 15, shelter 20, belonging 15, beauty 15, tier needs 10 from I2) plus active modifiers, clamped 0 to 100.
- Modifiers decay linearly over their duration *(tune)*: wish granted +15 for 3 days, new friend +5 for 2 days, festival +5 to +15 for 2 days [I3], raid fright -10 for 2 days [I3], lean times -5 while active, cold -15 while cold [I3].
- Bands: Glowing 80+, Content 60 to 79, Meh 40 to 59, Unhappy 20 to 39, Miserable under 20.
- Effects: productivity (110%, 100%, 90%, 75%, 50%), tax factor (`13-ledger.md`), departure risk, Watch morale [I3].
- [R2] Beauty's 15 becomes Evenings' 15.

## Friendships [I1]

- Residents who share a leisure spot, a workplace, or live within 6 tiles gain friendship points with each other each hour they are together.
- Compatibility from traits *(tune table in content)*: matching traits x1.5, clashing x0.5.
- Levels at 10, 30, 60, 100, 150 points. Max 5 friends; the weakest is dropped when a sixth forms.
- Friendship decays slowly (1 point per day) when two residents no longer meet.

## Bond with the town [I1]

0 to 5 hearts. Gained from granted wishes (+1 each up to 3 hearts; above 3 only from festivals [I3], story steps and long residence of 2+ years). Lost slowly (1 heart per season) only while Miserable.

Effects: 3+ hearts sends letters (tips, gossip, pattern hints); 4+ occasionally gifts a rare decor piece; 2+ can volunteer for the Watch [I3]; bonded households tolerate lean times (departure threshold -10).

[R2] A season of good evenings gives a heart: four of its six evenings at 60 or more *(tune)*, once a season, up to 5 hearts. [R3] Four hearts and sixteen working days (R3X: was twenty) in a trade make a master. Until then hearts did almost nothing for the Ledger; from R3 they are how its businesses reach their top level and how new flavors arrive, so each lane has a reason to know residents by name.

## Story characters [I2]

Handwritten characters with arcs over several evenings (P17), stored as content:

```ts
interface StoryArc {
  id: string; character: ResidentTemplate;      // fixed name, species, traits, bio
  arrival: Condition;                           // when they move in
  steps: { text: string; goal: Condition; reward: Reward }[];  // 4 to 6 steps
  finale: Reward;                               // landmark, innovation or unique decor
}
```

Initial cast:

| Character | Folk (id) | Arc | Finale |
|---|---|---|---|
| Captain Wendell Rook | Riverfolk (`otter`) | a retired river captain who misses the water; promenade, moorings, a riverside inn | Lighthouse landmark |
| Pippa Quill | Lanefolk (`mouse`) | a young inventor; workshops, the water wheel, then the printing press | Water Wheel and Printing Press innovations |
| Mother Thornbury | Hedgefolk (`hedgehog`) | an herbalist; herb gardens, a clinic, the first remedies | Herbalist's Cottage and clinic upgrade |
| Barnaby Ashcombe | Hillfolk (`badger`) | a stonemason; quarries, walls, the Watch, a proper bridge | Stone Bridge landmark |
| Odette Fenwick | Marketfolk (`fox`) | a merchant; market days, the trading post, the first contract | Market Hall |
| Juniper Reed | Meadowfolk (`rabbit`) | a musician; a bandstand, festivals, a choir | Bandstand Green and festival music upgrade |
| Myrtle Applewhite | Woodfolk (`squirrel`) | a beekeeper; flowers by the hives, orchards, honey at the market and a Treat to go with it (P7H) | Honey Stand |
| Ansel Pendle | Lanefolk (`mouse`) | a clockmaker; a market to be on time for, a sundial where folk gather, a tower, quiet hours (P7H) | the Town Hall's bell chimes the valley's whole tune; Street Clock |

Story residents never leave and are marked in the UI. Their letters are the main way new systems are introduced (P6: teach through residents).

*As built (P7H)*: two more arcs come to a Village, written for the two of you (`content/src/beekeeper.ts`, `clockmaker.ts`):

- **Both lanes in every step.** Each step's goal is an `all` with a part for the Hearth and a part for the Ledger, both things set down on the map; the letter gives each part to its keeper by name and the hint reads "The Hearth: ... The Ledger: ...". A solo player does both. A step may be told in parts (`StoryStep.parts`: a lane, its words and its goal; `goal` stays the `all` of them, held by a content test): the story view then carries each part with whether it is done, the stories pass sends `story.updated` when a tick changes, and the Letters panel shows a row and a tick for each part in place of the hint.
- *As built (the solo dead-end hunt)*: a step may carry a solo ask, `StoryStep.solo` (a goal and a hint), which the stories pass, the story view and the health view read through `stepAsk` in place of the step's own while only one seat has ever joined (`soloValley`); nothing is saved, so a partner joining later puts the step's own goal and hint back. Odette's second step (pieces placed by each of you) asks one founder for a pattern discovered. Juniper's second step takes a plan approved or a request met (a closed gap counts), as the guide's together task does, since the plan tool is out of the interface. `packages/content/src/stories.test.ts` fails any step whose goal leans only on a partner-only counter (`builtTogether`, `plansApproved`) with no `any` alternative and no solo ask.
- **Myrtle Applewhite, the beekeeper** (one of the Woodfolk, an elder) comes once a Village keeps bees (an apiary or Hives on Farmland). Five steps: three flowers within 3 tiles of an apiary and an orchard on Farmland; a seat within 2 tiles of an apiary and a rain barrel within 3; two apiaries and twelve honey in store; a bee skep stand (her second step unlocks it) within 3 tiles of the stall nearest her home and two honey on that stall; a seat within 3 tiles of an orchard and two kinds of Treats on offer. Finale: the Honey Stand (decor). She is a master beekeeper by her arc (`mastery: 'hives'`), by title: an elder keeps no job, so she brews no mead.
- **Ansel Pendle, the clockmaker** (one of the Lanefolk, an elder) comes once one story is finished or the Market Square stands. Four steps: a lantern within 2 tiles of the stall nearest his home and five kinds of goods on the market shelves (unlocks the sundial); two seats, a brass weathervane and a sundial within 3 tiles of the Town Hall; the Tower module on the Town Hall and a Trading Post (gives the Carts innovation if the town has not earned it); four lanterns within 4 tiles of the Town Hall and a Cart Shed. Finale: the Street Clock (decor), and the Town Hall's chime plays the valley's whole tune from then on (the client reads the finished `clockmaker` story view: `step >= steps`).
- **Staged arrivals.** The stories pass walks the rows in arc id order, so each of the two names the arcs it lets go first with the code `storySettled` (the arc's character lives here, or its arrival does not hold): the beekeeper yields to the herbalist and the stonemason, the clockmaker to those two and the beekeeper. The one empty home is never fought over.
- **Condition codes** (`systems/stories/predicates.ts`): `decorBy` (ref `piece:host`: a built building answering to the host has `atLeast` pieces, by decor id or tag, `within` tiles), `fitted` (ref `module:host`), `storiesFinished` (`atLeast`) and `storySettled` (ref an arc).
- **Looks.** No new species (arrival waves weigh every species, so a new one changes every seeded valley). The two dress by their arc (`storyOutfit(species, arc)`): Ansel in a bowler and a workbench apron (P9E: the bow tie went with the old body; like everyone he wears his folk's color at the neck), Myrtle in a straw hat, a pale smock apron and a honey kerchief.

*As built (I4E, 2026-12-21)*: **Captain Wendell Rook** (`content/src/captain.ts`, arc id `captain`, appended last; one of the Riverfolk, an elder: early bird, generous, practical) comes at Town rank. Five steps: a Promenade by the Water standing; two mooring posts (the promenade's discovery unlocks them); an inn within 6 tiles of the river (`innByRiver`: river water, never a pond or a canal); three lanterns within 4 tiles of an inn (the Hearth's part) and a Treat in an inn's own stock ready to pour (`innPours`, the Ledger's part; the one step of his told in parts); and an evening at it: six folk under the riverside inn's roof in one evening, the town's own and guests counted together (`innEvening`, read from the place's saved evenings). Finale: the Lighthouse, a landmark raised by hand at the water's edge (`requires: { story: true }`, as Barnaby's Stone Bridge), renown 3. His letters are written to the town ("To {town}, from the bank"), never to a pair, so a valley of one founder reads them as they stand and no step needs a solo ask. **Juniper Reed** is the bandstand's bandmaster by her arc (`19-evenings.md`, Masters). **Bookish** residents voice "A Library Near Home" (a library within 14 tiles of home) from Town rank, where one can be built.

[R1] The arcs are rewritten for the zones-first Ledger, keeping their people and finales: Pippa Quill's steps ask for a baker in a windmill's reach, a forester's lodge by the river (her letter brings the Water Wheel and the Sawmill at once; without her, three working days of that lodge do, so no arc gates a building) and three kinds of workshop; Odette Fenwick's for three flavors on a stall, the Market Square, a Trading Post and a season's deal, and her finale roofs the square into the Market Hall; Juniper Reed's are as built, with "charm 25 around her home" becoming a place with seats near it in R2. Story characters are masters of their trades from R3. *As built (R3B)*: by their arcs, once the arc is done (`StoryArc.mastery`): Barnaby the quarry's, Pippa the carpenter's, Odette the shopkeeper's, Mother Thornbury the gardener's; Juniper waits for I4. Apprentices under a master need no school, and a finished one who stays in the trade becomes a master after ten working days of their own (`19-evenings.md`, Masters, As built).

*As built (R1D)*: Pippa: a baker's business (in a windmill's reach by its trade), a lantern by her door, a Forester's Lodge by the river (the Water Wheel, which opens the Sawmill), workshops of three different trades (`businessTrades`), three innovations. Odette, six steps: three kinds of Food on her nearest stall (`stallFlavors`), a pattern site by both seats, a seat and flowers by the stall, the Village claimed and a Market Square built (one letter), a Trading Post, a neighbor's deal on the season plan (`seasonDeal`); her finale unlocks `market-hall` (the roof over the square is art's to draw from that unlock). Mother Thornbury's herbs are a garden bed by her door. Barnaby's steps needed no change.

## Client needs

- Resident inspector: portrait, name, folk, traits, household, home, job, mood with breakdown, needs, friends, wish, short bio and history.
- Follow camera on any resident.
- Mood and wish bubbles above heads (toggleable).

## As built in I1 (C3A)

Where the I1 implementation fills in or differs from the sections above (`packages/sim/src/systems/residents`, `systems/movement`):

- **Tastes**: each `Taste` is measured as a presence from 0 to 1 around the home door (charm category averages, tags of buildings and decor, water, homes nearby for crowds, trees, height above the low ground, quiet) times its weight; `absent: true` counts the missing part ("far from water", "treeless streets"). Home desirability adds 0.15 x average charm (radius 3) and +4 for a well within 8 tiles.
- **Arrivals**: the founding arrival (first day, empty valley) fills every vacant home, up to 3, with working families of four of different species. Later arrivals pick a species weighted by the best vacant home for it, less likely the more households of that species live here, then claim that home.
- **Departure** thresholds follow the economy dial (15, 25, 35); a household whose home is removed moves to the best vacant home for its species, or leaves at once.
- **Schedules**: every resident thinks every 10 ticks at their own phase; departures carry a personal jitter of about 12 minutes. Free time is spent in outings of about an hour (home, a leisure spot, a friend's home, a stroll from home; children play within 4 tiles of home), re-chosen at each resident's own hour boundary. Hedgehogs ramble round the hedges after 22:00 on two nights in three. Children keep Early Bird hours but not Night Owl ones.
- **Leisure spot**: features within 12 tiles (Manhattan; Curious x1.5, Homebody x0.5): benches and seats, flowers, trees, the well, water's edge, the market for foxes and the bakery for mice, scored by appeal, charm, species, traits (Romantic and lanterns, Shy and quiet, Sporty and greenery, Sweet Tooth and the bakery), distance, friends already there (+8) and a little whim.
- **Food** is eaten at 07:00 (breakfast), not 06:00. Households of 4 or more always want a full pantry, so someone shops most evenings.
- **Water**: wells serve households in id order, each from its nearest well in range with capacity left. Needs other than food move a quarter of the way to their target each hour, staggered by household.
- **Beauty** target: 0.7 x min(100, charm x 100 / tier threshold (settler 25)) + 30 + the home's taste score, clamped.
- **Friendships**: an hour together is worth 3 points at a friend's home, 2 outdoors at the same spot, 1 at work (counted every other hour); neighbors within 6 tiles gain 1 point a day with their three nearest neighboring households; children befriend children, family does not count. A full list makes room only by dropping its weakest level 0 acquaintance. Shy friendships decay every other day.
- **Bond**: `addBond` gains from wishes stop at 3 hearts; `addBond(..., 'other')` reaches 5; long residence adds a heart every 2 years.
- **Movement**: a tile takes exactly its ticks (road 5, grass 10, forest floor and fields 15, rock 20; Sporty x0.8), by the tile being entered. Walks replan when the next tile becomes blocked; with no way left the walker stops, marked stuck, goes home, and after an hour finds their way in regardless.
- **Agent frames**: walkers keep to the left of their way, residents sharing a tile spread round it, and idle residents face what they came to see.
- *As built (P1, the owner's playtest: "characters clip through each other")*: the renderer keeps figures apart without touching the sim. Each walker takes one of three lanes by id round the keep-left line and hangs back up to 0.3 tiles by id, so a household leaving together walks in a little file; figures closer than about 0.32 tiles push apart (smoothed, at most 0.25 tiles, never forward for a walker; couples and sitters are fixed obstacles); and walkers step aside out of a passing cart's footprint (`render/separation.ts`).

## Lives and story characters (as built in I2, C4D)

`packages/sim/src/systems/residents/life.ts` and `systems/stories`; content in `packages/content/src/lives.ts` and `stories.ts`. Every life draw comes from the `misc` stream, so life events never change who arrives next.

- **Couples** (06:00): two young or adult residents of different households, not parent and child or siblings, with compatible traits (no clash) and a mutual friendship of level 2 when one is Romantic, level 3 otherwise *(tuned down from 4 and 5: most households arrive married)*; a 50% chance each morning, at most two couples a day. They move in together when a home fits: one who lives alone joins the other's home if it has a bed, else both take the best vacant home as a new household named for both families ("Thistledown-Underbough"); otherwise they retry each morning. Savings follow: a share of the old household's, or all of it from the last member.
- **Arrivals come married**: the first two grown-ups of an arriving couple, family or elder pair are partners, married on arrival.
- **Weddings** (18:00): a couple of at least two days marries on the season's festival day (day 6), or on any evening if one of them is Romantic ("a day of their own choosing"). Mood +15 for three days, a hop, +5 for friends of level 2+, a Chronicle entry, `life.event`.
- **Births** (06:00): a married couple living together, both mood 60+, with a spare bed and no child in the last three seasons, has a child with a 3.5% chance each morning *(tune)*. The child takes a parent's species, the family name (the household's when the parents' differ), one trait from a parent and one of their own.
- **Apprenticeships** (06:00): with a school open (a built building tagged `school` or with id `school`) and education satisfaction 50+, a young resident starts a season (`APPRENTICE_DAYS`) at a workshop: the one they work at, or the nearest with an open job. At most two start a day; the job rebalance leaves apprentices be. Finished apprentices count as trained (`isTrained`) and move to the nearest open Craftsfolk job if there is one.
- **Retiring**: elders stop working (`retired`), with a line when they leave a job.
- **The seaside**: an elder past 20 years (with an elder partner, together) may go to live by the sea: 12% each morning, one departure a day. Their share of the household's savings leaves with them (`pay(..., 'outside')`), a Chronicle entry, and they walk out through the valley gate. Story characters never go.
- **Words**: Chronicle and notice lines rotate through all their variants before any repeats, starting where the valley's seed says.
- **Story characters** (hourly, offset 120, 07:00 to 21:00): an arc whose arrival condition holds moves its character in when at least two homes are vacant (they never take the last one), as a household of one walking in from the gate, with a Chronicle line and the hello letter. The first step opens four hours later; each step stays open at least twelve hours, then closes when its goal holds (goals bind to the character's home and nearest market). One letter an hour across all arcs. Story households never leave (no low-mood departure; with their home gone they wait for another).
- **The cast in I2**: Pippa Quill (`inventor`, mouse: bread chain, a lantern, a sawpit by the river that brings the Water Wheel, six workshops, three innovations; finale: plans for a printing press), Odette Fenwick (`merchant`, fox: four goods at market, a request fulfilled, a seat and flowers by the stall, the Village Charter, a Trading Post, a standing order; finale: the Market Hall), Juniper Reed (`musician`, rabbit: charm 25 around her home, a plan approved, a wedding, four patterns, four lanterns; finale: the Bandstand Green and festival music). Arc ids name the calling so the registry puts the inventor first (the Water Wheel's condition names arc 0).

## Jobs (as built, C3X)

Residents take the open job that matters most, nearest first among equals:

| Priority | Jobs |
|---|---|
| 0 | the first builder (town hall or yard), the first porter of each storehouse, and producers of whatever the town is short of: food when under three days of eating are in town (shelves, buffers and pantries), logs, planks or stone when stock is under what open sites need plus 20 |
| 1 | the second builder, the second porter, stall vendors |
| 2 | food producers when food is plentiful |
| 3 | other producers |
| 4 | further builders and porters |
| 5 | jobs at a building that is stuck (no trees in reach, no fields, missing inputs) |

*As built since*: the ranks are `slotPriority`'s in `systems/residents/jobs.ts` (0.5, 0.75 and 6 came with P3A and R3H), and with the larder short while goods pile up for want of porters, a storehouse's first two porters are 0 and the rest 1 (a short autumn first; I4X, whenever food is short).

Each hour one worker may move from a job two levels less important (or any job, when the open one makes something short) to the most important open job; workers on a Ledger task finish it first. Pausing a building lets its workers go, which is the Ledger's lever on labor.

[R1] Labor needs no lever. The table stands with the new names (food when under three days are in town; timber, stone or brick when stock is under what open sites need plus 20; firewood toward the season plan's reserve from summer). A business with nothing to do rests by itself and frees its hands; a farmstead's go to the forester and the builders in winter. Pausing stays for emergencies. On willow the autoplayer paused or reopened a workplace 261 times in 70 days to do what this rule now does. *As built (R1B)*: a business rests (`BuildingStatus.resting`) when it is out of season, a farm has no fields or nothing standing, its shelf is full, or its raw good is nowhere in town and the carrier may not bring it; while it rests it hires nobody and its hands, unless mid-task or carrying, take the next most important open job. The first hand hired keeps a business (its family name on the sign), unless growth named a keen resident, who is seated when it opens; a keeper who leaves is replaced by the longest-serving hand. A Granary's porters rank behind a Storehouse's (1 and 4), so a fresh town's first hands are not all porters. Measured on the bench seeds at day 40 (`npm run hands -w @qoti/bench 40`): willow 33%, hazel 38%, oak 25%, birch 47% of working residents in food, 36% on average; winter days read near 0% as farmsteads rest and their hands go to other work.

*As built (C4X tuning)*: the jobs rules did not change. Measured with the autoplayer over five seeds and 90 days:

- About 65% of residents can work (the rest are children, elders and the retired).
- Workers are at their workplace for about 95% of the working day, but a plot or hut makes only 2.5 to 3 food a worker a day against 6 to 9 on paper. The rest is lost to full output buffers waiting for porters, so storehouses (porters at priority 0 and 1) matter as much as farms.
- A Village of 150 to 220 has 40 to 55% of its hands in food. Porters, builders, services and timber take most of the rest, which leaves few hands for the Craftsfolk chains (bread, cider, cloth, firewood).
- Households save toward the next tier and treat themselves only from what is left over (see 13-ledger.md, Market and prices, C4X).

[R1] Tuning target for the zones-first Ledger (`13-ledger.md`, Tuning targets): about a third of working residents in food instead of 40 to 55%, by farmsteads that hold their harvest (an output buffer of 30, a granary in reach) and one field hand feeding about eight through the growing seasons. *As built*: a farmstead keeps the plain 10, and every pace since was tuned on it (I4X tried the 30 and left it, `13-ledger.md`, Labor); what a hand brings in went from 3.5 food a day to about 6 in a grown Town once porters and granaries were where the food was. The hands that frees are what the workshops and shops need, which is why no household reached Craftsfolk in the runs of 2026-11-10.
