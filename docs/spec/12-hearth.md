# 12. Hearth

The Hearth lane is a complete game (P1): real rules, its own progression (Pattern Book, bonds, Field Guide, festival renown) and its own achievements.

**The redesign (owner, 2026-11-10)**: from R2 the Hearth has an economy of its own. The places it composes are where residents spend their evenings, buy their treats, make their friends and grow into masters (`19-evenings.md`). Charm stays the measure of how pleasant a spot is; what it earns the town now runs through those evenings. Tags [R1], [R2] and [R3] below mark what changes.

## Charm [I1]

A per-tile integer field, 0 to 100 (P20). Stored in sim state as `hearth.charm` (Uint8Array) plus five category fields used for breakdowns and species tastes: `nature`, `comfort`, `light`, `view`, `noise`.

**Recompute** dirty chunks (and their neighbors) at most once per in-game hour, and immediately after a Hearth command in that chunk (debounced to the next tick).

*As built (C3B):* `markCharmDirty(rect)` grows the rect by the charm reach (6 tiles: the largest source radius plus one, enclosure and the height window) before marking chunks, so "and their neighbors" means exactly the chunks a change can reach. The hourly pass runs at offset 50. Hearth commands (decor, trees, `build.customize`) set `hearth.charmSoon`, and the next tick recomputes. When the lanterns are lit (18:00) and put out (07:00) the chunks around every light source are recomputed. A valley's first tick computes the whole map. Recomputed layers are marked on `ctx.dirty`, so clients get LayerPatches only for layers that changed. Budget: under 2 ms per chunk (0.25 ms on the hamlet, 1.5 ms on a block packed with 300 pieces at night).

*As built (P1, the owner's playtest)*:

- **Window boxes are added, never assumed**: no kit draws them until a seat turns them on in Customize (choosing the flowers: geranium, rose, cream, cornflower, buttercup or a mixed bunch, `custom.windowFlowers`) or the household puts them up as its street grows pleasant (`13-ledger.md`, Homes improve on their own). What is drawn is what counts for charm and habitats. A fitted flower-boxes module replaces the kit's own boxes rather than doubling them.
- **Pieces that help the work**: five priced pieces (tool rack, flower trellis, painted shop sign, brass weathervane, rain barrel; `fineDecor.ts`) cost coins and goods like a building (refunded in full when removed) and make the workplaces of the kinds they name within their radius work 5 to 10% faster (the `decor` line of the yield registry, at most +15% a building). They sit in their own For the work group of the decor picker, and the six Village pieces have art of their own. *[R1]*: the yield line goes (P6: never "+5%"); the five stay as priced decor with their charm, in a Fine pieces group, and V3's dressing hangs signs on businesses by their level.
- **Muffling**: hedges and walls beside a tile, and mature trees, each take 15% off its noise (45% at most), so a home troubled by a workshop has a gentler remedy than moving it.

**Sources** (value at the source tile, linear falloff to 0 at the radius) *(tune)*. As built: value x (radius + 1 - d) / (radius + 1), where d is the distance in tiles from the tile's center to the piece (or to a building's footprint), so the last tile inside the radius still gets a little and nothing past it does. Sources come from content (`charm` on decor and buildings) plus the map:

| Source | Category | Value | Radius |
|---|---|---|---|
| Mature tree tile | nature | +3 | 2 |
| Ornamental tree | nature | +5 | 2 |
| Flower bed, planter, wildflower verge | nature | +4 | 2 |
| Wildflowers (free drift) | nature | +3 | 2 |
| Vegetable or herb plot | nature | +2 | 1 |
| Hedge segment | nature | +2 | 1 |
| Water in view (river or pond within 3) | view | +6 | 3 |
| Height 4+ above the 5-tile average | view | +3 | 0 |
| Bench, ring bench, sitting wall | comfort | +3 | 2 |
| Well, fountain, birdbath | comfort | +6 | 3 |
| Statue, landmark | comfort | +8 to +12 | 4 to 5 |
| Lantern | light | +2 by day, +6 at night | 3 |

*As built (P8G)*: Wildflowers (`wildflowers`, kit `wildflower-drift`) is a free, unlocked Hearth piece: a loose drift of seven to twelve blooms and a few grass blades, about 0.45 tile across, radius 32 so drifts sit close, tag `flower` (so the guide's first-flowers task, wishes and patterns that ask for a flower by tag take it). No two flower pieces look alike: the client picks one of four looks for a drift and three for a bed from a hash of the piece's place (`render/decorVariant.ts`), nothing saved. The Flowers brush scatters wildflowers by default, with a second choice, Beds and planters, for the old mix; a dragged run of flower pieces strays up to a fifth of a tile off the line and turns, both from a hash of its place.
| Path tile | comfort | +1 | 0 |
| Workshop (noise) | noise | -6 to -10 | 3 to 4 |
| Smelly workshop (fishery, tannery [I2]) | noise | -6 | 3 |
| Storehouse, construction site | noise | -3 | 2 |
| Busy lane or street (traffic) [I2] | noise | -1 to -3 | 1 |

**Rules that keep it thoughtful:**

- **No spam**: for each decor type, only the 2 strongest instances within the radius count for a tile. Fifty identical benches add no more than two. (As built: per type and category; building defs and forest trees are types too; noise is never capped, two sawpits are louder than one.)
- **Variety**: +2 per distinct decor type within 3 tiles, up to +10. (Decor only: ornamental trees count, forest trees do not, so a forest is pleasant but not "varied".)
- **Clutter**: more than 12 decor items within 2 tiles gives -5. (Linear pieces, fences, walls and hedges, are boundaries and never clutter.)
- **Enclosure**: an open tile (no building, not a road wider than a lane) with buildings on 3 or 4 sides within 4 tiles gets +5 (squares feel good). (Looking straight out along each axis; one-tile buildings such as wells and flat plots do not close a square.)
- Pattern site bonuses add on top (below). (As built: a site's bonus radiates from its anchor and member tiles with the same falloff; per tile the strongest site of each pattern counts; a bonus with a category goes to that layer too.)
- *Additions (C3B, tune)*: younger trees (stages 1 and 2) give nature +1 r1; customized window boxes count as nature +2 r1; lanterns are lit from 18:00 to 07:00; "height" means 4+ levels above the average of the 11 x 11 tiles around; water tiles have no charm.
- *Total* = nature + comfort + light + view - noise + variety - clutter + enclosure + uncategorized site bonuses, rounded and clamped to 0 to 100; the five category layers are stored rounded (noise as a magnitude).

**Effects**: home desirability and arrivals, the Beauty need, tier thresholds [I2], wish targets, pattern detection, tourism [I4], Watch morale near defenses [I3]. Charm overlay uses a colorblind-safe ramp.

*[R2]*: charm becomes the larger part of a place's draw and the pleasant way of a route (`19-evenings.md`, Places, The round). The Beauty need and the tiers' charm threshold give way to the evenings need. Home desirability, arrivals and the dressing ladder read charm as before. The scoring rules above stay; what changes is that sprinkling pieces by every door no longer opens a tier, and a composed place with seats does.

## The Pattern Book [I1]

The core of Hearth progression (P19). Good places are made of patterns, inspired by Christopher Alexander's *A Pattern Language*. Patterns are discovered by building them, never bought.

**Definition** (content):

```ts
interface PatternDef {
  id: string; name: string;
  flavor: string;          // shown after discovery
  hint: string;            // shown before discovery
  rank: RankId;            // when it can appear
  detector: string;        // id of a detector module in packages/sim
  params: Record<string, number>;
  siteBonus: { charm: number; radius: number; extra?: Effect[] };
  unlocks: string[];       // decor, building or style ids
}
```

*[R1]*: detectors that name buildings read the new ones by tag: a bakery is a baker's business, a corner shop a shop, market buildings are stalls, shops and the Market Square, an orchard is an orchard farmstead. The vegetable plot and the herb garden return as one Hearth piece, the garden bed: placed by hand beside a home for 4 timber, it gives that home vegetables as a flavor through the growing seasons (variety, not volume: the Kitchen Garden page no longer adds food, so no town is fed by beds alone) and counts for charm, wishes and habitats as the plots did. No pattern is lost with the chains. *[R2]*: every standing pattern site is a place on the evening round, with seats from its pieces and a draw of its own, and its page shows who came last night. *[R3]*: a pattern pairs with a good in the Town Book (`19-evenings.md`).

*As built (R1D)*: the garden bed (`garden-bed`, a 2x2 Hearth building, 4 timber, 4 builder-hours, no jobs) counts as a plot for the Kitchen Garden, A Garden Plot and the habitats. A household whose home has a built bed within 3 tiles has vegetables as a flavor for its variety in spring, summer and autumn (`gardenFlavors`, read by breakfast's variety bonus and, from R1A, the household's variety); the Kitchen Garden's harvest is gone. A bed is not tied to a home by a placement rule: one far from any home simply gives nothing.

**Engine:**

- Each in-game hour, run every pattern's detector over dirty chunks. A detector returns site instances `{ anchorTile, members: EntityId[] }`. *As built (C3B):* the pass runs at offset 100 over the whole map (0.5 ms on the hamlet, 2.7 ms with a dense block added), which keeps re-validation exact for long walks whose anchor sits outside the changed chunk; scoping to dirty chunks is a later optimization. Detectors are modules registered by id in `systems/hearth/patterns/detectors`. Credit ties go to the seat that placed the newest member.
- Instances are keyed by `(patternId, anchorTile)` so they are stable. An existing instance whose members change is re-validated; an invalid one is removed with its bonus. *As built (R2X)*: most detectors anchor a site on its smallest tile, so a site that grows keeps its stored anchor while that tile is still one of its own (exact anchors are matched first); a Lantern Walk lengthened at its low end had become a new site, and its place a new place with a new name, fresh evening counts and its open gaps dropped.
- **First valid instance anywhere** = discovery: Book entry, Chronicle line, both seats notified. The seat that placed most member pieces is credited; if both seats placed members, the discovery also counts for "Built Together".
- Every valid instance (not only the first) applies its site bonus.
- The Book shows discovered pages (name, flavor, first site snapshot, date, credit) and hints for 3 undiscovered patterns at a time; each discovery reveals the next hint. Curious residents' letters can reveal extra hints.

**I1 patterns (8):**

| Pattern | Rule | Site bonus | Unlocks |
|---|---|---|---|
| Well Gathering Place | a well with 2+ benches within 3 tiles and a tree (any tree on the map, a sapling too, or an ornamental one) within 3; 3+ homes within 8 (round six: 2 tiles and grown trees only) | +8 r4 | Curved Bench |
| Sitting Wall | 4+ low-wall segments in a continuous line (gaps under 0.2 tile) beside a path, with flowers or hedge on the side away from the path | +6 r3 | Planter Wall |
| Tree Place | a mature or ornamental big tree with 2+ benches within 2.5 tiles (round six; 1.5 before), and path tiles leading off in 2+ directions within 2 tiles | +8 r3 | Ring Bench |
| Pocket Park | an area of 2x2 to 4x4 free tiles holding 1+ tree, 1+ bench and 2+ flower pieces, with buildings on 2+ sides within 2 tiles | +6 r3 | Birdbath |
| Kitchen Garden | a home with 2+ vegetable or herb plots within 3 steps of its footprint or of another of its plots, diagonals counting as one step (so two empty tiles may lie between; a row of plots is one garden; playtest round six) and a fence or hedge within 2 steps of them | +5 r2; household food +1 per day | Herb Planter |
| Lantern Walk | a continuous path or lane of 10+ tiles where every run of 3 consecutive tiles has a lantern within 1 tile, and 3+ lanterns in all (C3B: two lanterns made a "walk" too cheaply) | +6 light along the walk; night safety [I3] | Hanging Lantern |
| Promenade by the Water | 8+ consecutive path tiles each within 2 tiles of water (round six; a path on the sand counts), with 2+ benches and 2+ lanterns along it | +10 r2 | Mooring Post; otter arrivals favored |
| Hedgerow Lane | a straight path or lane run of 6+ tiles with hedges on both sides along 4+ of them, a hedge in either of the two rows beside the road (round six: a tile of verge may lie between) | +5 r1; hedgerow habitat [I3] | Wildflower Verge |

Playtest round six: the Pattern Book shows, under each hint and on each page not yet found, the valley's closest attempt and what it still wants in plain words ("1 more bench beside the well; a tree for shade within three steps of it"), with Show me to fly there (`systems/hearth/patterns/progress.ts`, inspect kind `progress`, which reads each detector's own rules). Each wish in the Wishes book says what it still wants the same way ("1 of 3 flowers within 3 steps of the home", "the walk crosses 5 tiles of grass").

**I2 patterns (6, C4C)**, looked for and hinted from Village rank on (each pattern's `rank`; hints follow the Hamlet ones in `hintOrder`):

| Pattern | Rule | Site bonus | Unlocks |
|---|---|---|---|
| Small Square | a paved open space of 3x3 tiles or more (path or street, nothing built on it) with buildings on 3+ of its sides within 2 tiles, and a bench and a lantern on it or at its edge | +8 comfort r4 | Fountain |
| Corner Cafe | a tavern, bakery or corner shop whose door lies within 2 tiles of a corner (a road tile with roads leaving at right angles), with 2+ seats and a flower piece within 2 tiles of it | +6 comfort r3 | Cafe Table |
| Village Green | an open lawn of 5x5 tiles (no building, road, water or field) holding a grown tree (mature or ornamental), with a bench on it or at its edge and 4+ homes within 3 tiles | +8 nature r4 | Maypole |
| Window Gardens | 3+ homes with window boxes side by side on one street: facing the same way, doors on one line, at most 1 tile between neighbors | +5 nature r2 | Flower Cart |
| Market Cross | a crossroads (roads leaving in all four directions) with a well or a grown tree within 1 tile and 2+ market buildings (stalls, shops) within 4 | +8 comfort r4 | Notice Board |
| Bridge Crossing | a bridge (road over water) whose two ends each have a lantern within 1 tile, with a bench within 3 tiles of an end | +6 view r3 | Lamp Post |

The six unlocks are new decor (stand-in art until C4E draws them). Detectors only look at trees near homes (Village Green) and scan the map's roads once a pass (Market Cross, Bridge Crossing); the whole pass stays under 1 ms on the village fixture.

**I3 Hearth patterns (4, C5C)**, looked for and hinted from Village rank on (`seasonsPatterns.ts`; C5D writes Town Gate and Watch Lookout):

| Pattern | Rule | Site bonus | Unlocks |
|---|---|---|---|
| Orchard Path | an orchard with 3+ path or lane tiles running along it (touching its footprint, diagonals too) and a bench within 2 tiles of the orchard | +6 nature r2; pollinator habitat | Pear Tree |
| Children's Corner | a play piece (the Swing, a Village piece) within 8 tiles of 3+ homes where children live, with a bench within 3 tiles of it; play pieces within 3 tiles of a corner belong to it | +6 comfort r3 | See-saw |
| Reading Nook | a bench with 3+ wall, hedge or fence pieces, a flower piece and a lantern within 2 tiles, and noise at its tile of 2 or less | +5 comfort r2; garden nook habitat | Arbor Seat |
| Pond Garden | a pond of 2+ tiles with 2+ flower, reed or tree pieces and a seat within 2 tiles of its water, and a path or lane within 2 tiles | +7 nature r3; wetland habitat | Reed Bed |

The four unlocks and the Swing are new decor with stand-in art until C5E draws them. The detectors look only at orchards, play pieces, benches and pond tiles, so the whole patterns pass stays under 1 ms on the village fixture (bench: `village passes`).

**I4 Town patterns (7, I4F)**, looked for and hinted from Town rank on (`townPatterns.ts`; Old Town, the eighth, is `18-eras.md`'s):

| Pattern | Rule | Site bonus | Unlocks |
|---|---|---|---|
| Arcade Street | 3+ buildings side by side on one street (facing one way, fronts on one line, at most 1 tile between neighbors), each carrying the arcade module, with 2+ lanterns or lamp posts within 1 tile of the run's fronts | +7 comfort r3 | Hanging Basket |
| Quiet Lane | a lane or path run of 8+ connected tiles with 4+ home doors facing it, noise of 1 or less on every tile of the run, and 2+ seats along it | +6 comfort r2 | Garden Gate |
| Festival Ground | an open lawn 6 to 10 tiles square (no building, road, water or field) holding 2+ kept festival pieces, with 4+ seats on it or at its edge | +8 comfort r4 | Festival Pole |
| Allotments | 4+ garden beds each within 6 tiles of another, a path or lane beside 2+ of them, and a tool rack, a rain barrel and a bench within 3 tiles of a bed | +6 nature r3 | Cold Frame |
| Riverside Steps | a path or lane reaching the river's edge (a road tile beside river water), with stairs on it within 5 steps of that edge along the path, and a seat and a lantern within 2 tiles of where it meets the water | +7 view r3 | Rowing Boat |
| Bandstand on the Green | the bandstand on open lawn (nothing else built, no road and no field within 2 tiles of its footprint), with 6+ seats within 5 tiles of it and 2+ grown trees within 6 | +8 comfort r4 | Deck Chairs |
| Old Tree Sanctuary | 3+ grown trees within 3 tiles of one of them, no building within 4 tiles of any of them, 2+ seats and 3+ wildflower pieces within 3 tiles of the trees | +8 nature r4 | Owl Box |

*As built (I4F)*: a seat is a seat piece (tag `seat`), as the Corner Cafe counts them; a light is a piece tagged `lantern` (the lantern, the lamp post, the gas lamp); wildflowers are the Wildflowers drift and the wildflower verge. Each page's file exports the measure its detector and its closest attempt both read (`arcadeRuns`, `quietRuns`, `lawnAround`, `allotmentPlots`, `riverMeetings`, `bandstandGreens`, `groves`), so the Book asks for what the page needs in words ("1 more garden bed within 6 steps of the others"). Quiet Lane's run is the quiet part of the lane: a tile with noise over 1 ends it, and its closest attempt says so; its length is its longest walk end to end. Festival Ground keeps the smallest open square that makes the page (then the smallest anchor), so a ground that gains a piece keeps its anchor. Riverside Steps' stairs come from a path that climbs a level, so on a flat bank the hint says to raise the ground first; it is judged at each road tile on land beside the river (a bridge's deck is not an edge), so a long bank path is not one meeting end to end. A grove is looked for round each wildflower piece (forests are large and wildflowers few), each judged on its own, so a grove beside a bigger one near a house is still found. Arcade Street and Quiet Lane are walks on the round, Festival Ground and Bandstand on the Green meeting places (content `places.walkPatterns`, `meetPatterns`); the others are places by their seats (Riverside Steps a view too, by the water). Allotments and Old Tree Sanctuary have a Lay it out (the sanctuary's trees go in as saplings); the others need modules, stairs, homes, kept pieces or the bandstand. From Town rank the Town's pages are hinted before older undiscovered ones (`hintOrderFor`), and a curious resident's postscript only names a page of a rank the town has reached (it could name a Village page in a Hamlet before). Detectors that look over the whole map share one walk of it (`patterns/shared.ts`): on the village fixture made a Town with all seven pages laid out, the whole pass reads 1.6 to 1.7 ms in a cloud container (the bench's `patterns as a Town`), against 2.5 to 3.0 when three of the older pages each walked the map alone. From Town rank the Town's pages are hinted first, and they always find room: a hint stays up until its page is found, so while a Town has pages of its own left at most one of the three hints is an older page (the one that has been up longest); the others come round again after the Town's.

**Later patterns** (rules written in their iteration's planning cycle):

- **I3**: Orchard Path, Children's Corner, Reading Nook, Town Gate, Watch Lookout, Pond Garden.
  - **Town Gate** (C5D, Village rank): a built gate in a wall run (a palisade or stone wall piece beside it), with two lanterns within two tiles and a stone wall dressed with a module (C5C) within three tiles. Site bonus view +6 within 3; unlocks the gate banner.
  - **Watch Lookout** (C5D, Village rank): a built watchtower with a bench within three tiles and a view over a lane (or a better road) or water within six. Site bonus view +5 within 3; unlocks the lookout bench.
- **I4**: Arcade Street, Quiet Lane, Festival Ground, Allotments, Riverside Steps, Bandstand Green, Old Tree Sanctuary, and Old Town (`18-eras.md`), looked for from Town rank. *Ruled (2026-12-20)*: Rooftop Garden moves to the Bright Age (I5), where `18-eras.md` lists it: nothing in the Town has a roof anyone stands on. The rules are in `docs/build/cycle-i4f-patterns-feats.md`.
- **I5**: Grand Avenue, Clock Square, Harbor Quay, Cathedral Close, Night Market, Garden City Block, and more per new valley.

Target: about 40 patterns by City, 60 with later valleys.

## Wishes [I1]

Specific, often spatial wishes; granted ones deepen bonds, ignored ones fade (P18).

**Generation** each day at 07:00:

- Active cap: `2 + floor(population / 15)`, max 12.
- Pick residents weighted toward low mood, no active wish, bond under 5.
- Pick a template whose conditions match the resident (species, traits, needs, home) and whose target is not already met. Bind parameters (their home, their workplace, the nearest market).
- Expiry: 6 days (one season) by default. Expired wishes fade quietly, no penalty.
- *As built (C3B, tune)*: at most 2 new wishes a morning; a resident's weight is 20 + (100 - mood); the same template is never active twice at one home. Distances in conditions are steps between tile rectangles (a tile touching the home is 1 step) within a rounded disk (steps squared at most n x n + n), so diagonal neighbors are within 1. The mood reward is the `wish-granted` modifier for 3 days, fading. Thank-you letters are `notify` events of kind `letter` (body, then a sign-off with the resident's name; a curious resident, or a wish whose reward has `hint`, adds a P.S. with an extra hint: the next undiscovered pattern beyond the three on show). Generation can be limited to a template list for tests and debug tools.

**Template** (content):

```ts
interface WishTemplate {
  id: string; lane: 'hearth' | 'ledger';
  text: string[];                    // variants with {name}, {place}, {species}
  when: Condition;                   // resident and town conditions to offer
  target: Condition;                 // checked hourly; true = granted
  reward: { mood: number; bond: number; unlock?: string; hint?: boolean };
  expiryDays?: number;
}
```

**I1 templates (12), and P1's A Second Well:**

| Wish | Target |
|---|---|
| River Bench | a bench within 2 tiles of water and within 10 tiles of home |
| Tree by My Window | a tree within 2 tiles of home |
| Bakery Nearby | a bakery within 12 tiles of home (Ledger) |
| Lantern on My Way Home | lanterns along 50%+ of the route home from work |
| A Garden Plot | a vegetable or herb plot within 3 tiles of home |
| Flowers on the Lane | 3+ flower pieces on the street in front of home |
| Somewhere to Sit | a bench within 3 tiles of home |
| A Proper Path | a road route from home to work with no grass tiles (Ledger) |
| Quiet, Please | noise at home under 3 |
| Fresh Fish | fish in stock at the nearest market stall (Ledger) |
| A Well Closer | a well whose radius reaches home with room for the household (P1: was a well within 4 tiles; offered only where no well's radius reaches home) |
| A Second Well (P1) | room at a well, for a home inside a full well's radius |
| Neighbors | another occupied home within 4 tiles |

*As built (P1, the owner's playtest)*: a wish is offered only when the town can do what it asks now: every building, tag or category its target names must already stand or be placeable (rank, innovation, mode, not grown-only), every decor piece unlocked (`wishes/achievable.ts`; the playability audit checks every template and goal statically). Fresh Fish is not offered while the river is frozen and Neighbors only in spring and summer (arrivals pause from autumn). A wish whose workplace or market is gone is rebound to the current one, or let go quietly. Routes for Lantern on My Way Home cross bridges and open gates. A Garden Plot counts the herb garden. The Wishes book names the gentlest remedy it can (for Quiet, Please: a hedge, a low wall or trees beside the home, then moving the noise, then Quiet Hours).

*As built (P7G, wishes that come and go)*: thirty-nine templates, twenty-six of them new and most of those seasonal (`packages/content/src/wishes.ts`): a bird table and a brazier in winter, a lantern on the bank for the skaters, blossom and a swing in spring, shade at the market and a seat outside the tavern in summer, apples, cider and a full woodpile in autumn, and a tavern, a bath house, a school, a herbalist and an apiary once the Charter allows them.

*As built (P8H, water)*: three Hearth wishes, `a-pond-in-sight`, `a-bench-by-the-pond` and `somewhere-for-the-ducks` (forty-two templates). They wait for three households (four for the ducks) and for a pond that can be dug within reach of the wisher's home (`pondCouldBeDug`: grass or meadow at height 1 or less, fertility 20 or more, free, unfrozen, under the 24 tile cap, and the town able to pay); the bench waits for a pond to exist (`pondNear`). Targets are `pondNear` (a pond of at least `size` tiles in one piece with a tile within `within` of home) and `benchByPond` (a bench within `within` of home and within 2 tiles of pond water), registered in `conditions/code.ts`. The pond wishes are heard in spring, summer and autumn.

- **Seasons are data** (`WishTemplate.seasons`, 0 spring to 3 winter). A template is offered only in its seasons, and not with fewer than two days of them left. The wish's expiry is capped at the end of its run of seasons, so the card counts down to it. A wish still open when its season is over leaves: `wish.expired` as for any ended wish, no mood change, not counted in `stats.wishesExpired`, and a kind word in the week's digest from the template's `gone` phrases (`stats.digestGone` holds the week's departed until the digest: "Meanwhile, the skating wish went out with the thaw."; in a week with no wish granted the digest is written for them alone). Neighbors (spring and summer) and Fresh Fish (spring to autumn) keep their seasons this way; no template asks the calendar in a condition any more.
- **One at a time, then a rest.** A template is open at one home at a time, town-wide (it was one per home), so the open wishes are all different things. Granted, let go or gone with its season, it rests town-wide for `rest` days (default one season, 6 days) before any home asks again. A wish dropped because its resident or home went starts no rest.
- **Freshness.** At the 07:00 pick a template's weight is its own times 1 to 2: one twelfth more for each day since it was last offered, double at two seasons or when it was never offered.
- **Memory.** `state.wishMemory` (save version 10) holds, per template and sorted by id, the tick it was last offered and the tick its rest ends; a row is made when the template is first offered. Only the wishes system writes it.
- **Achievable.** A wish for a good on a stall (`shelfInReach`) is offered only once the town holds the good or can make it: a maker stands or can be placed, or its trade could open (`goodAvailable`). A Full Woodpile reads the wisher's own pantry (`pantryHolds`) and is asked only while the town's pile is low.
- **The audit** prints the wish table by season and counts the wishes gone with their season; `AUDIT_ONLY=village AUDIT_VILLAGE_DAYS=68 npm run audit -w @qoti/bench` is the wishes' year.

**Feedback**: a wish icon above the home; the Wishes panel; selecting a wish highlights the target area as a soft ghost; on grant, the resident does a little hop, sends a thank-you letter and the Chronicle may note it (weekly digest to avoid spam).

*[R1]*: a wish that names a workplace names its trade instead (Bakery Nearby wants a baker within 12 tiles), and is voiced only where a Workshops lot inside a windmill's reach could put one there, or one already can (the achievable check). Fresh Fish wants fish on a shelf in reach. *[R3]*: a granted wish still gives a heart up to three; hearts now matter to the Ledger too, because four make a master (`19-evenings.md`, Masters).

*As built (R1D)*: Bakery Nearby is offered only when Workshops land lies within 12 tiles of the home inside a standing windmill's reach (`tradeCouldOpen`). Fresh Fish is granted by fish in stock at a market stall or square whose food reach covers the home's door (`shelfInReach`), and is let go when no market stands. A Garden Plot wants a garden bed within 3 tiles.

### The first asks [P18]

*As built (P18)*. A founder who wanted to be shown round (`settings.guide`) meets the town before the surveyor does.

- **Who and when** (`systems/guide/asks.ts`): the founding families set foot in the valley at 06:00 instead of 08:00, and one grown-up of each asks for one thing there and then. Who it is is a roll of the valley's own. A valley made with the box unticked, and one nobody said either way for (the benches), has its families at eight as ever, asking for nothing.
- **What** (`content/src/firstAsks.ts`, by kind of valley): the first that can be done of a short list, and a bench behind it. An ordinary valley and the works: a bench by their door. A plain: a tree by the window. A river: a path to the water. A garden or a shrine: a path to the lake (at most 50 tiles from the door) or up to the shrine (at most 60), and a bench where it is farther than that, since nobody walks it of an evening. The other family asks for work of its own: a fishery, a quarry, land, or any of the three.
- **They are wishes**, in the Wishes book and under its rules, with four differences that last as long as the guide does. They are granted in the turn they come true, with the clock stopped too. The thanks are said, not posted. They keep for eleven days. And the surveyor's own task of the same kind is off the list while they stand; if the family lets it go, his is back.
- **They use it.** Whoever asked waits by their own door for up to five hours, where they can be seen to want something. Whoever has just got it goes and sits on it, stands under it or walks to the end of it, whatever the hour (`guide/asking.ts`, a schedule override). Whoever asked for work turns down a porter's job for a day, and is first through the door of the first place the players open.
- **The first evening.** The whole family puts its tools down at five, builders and porters or not, and goes to their own place: the seats nearest to what they asked for, or the spot itself. After that evening it is where they go on two evenings in three (one in three where it is a long walk), so a bench by the river that was out of everybody's reach is no longer empty for good. What the place is remembered for (`keepsakes`) is written on that evening, and the letter about keepsakes comes with it.

## Festivals [I3]

One per season, day 6 from 18:00 to 22:00 (P23).

**Planning** from the start of the season:

- **Site**: a pattern site or an open area of 6x6+ tiles.
- **Layout**: temporary festival pieces (stalls, bunting, lanterns, a stage, tables, a bonfire in autumn and winter) placed like decor; removed automatically the next morning (or kept as permanent decor where allowed).
- **Menu**: up to 4 goods from stock, quantities reserved (for example pies, cider, bread, fish).
- **Music**: requires a musician resident or a bandstand; quality from both.
- **Theme twist**: a rotating secondary goal so no two festivals feel alike (a pie contest, lanterns on the water, a costume parade, a harvest display, a snow sculpture contest).

**Outcome**: attendance = residents within walking reach x mood factor x weather; joy = site charm + piece variety + menu variety and sufficiency per attendee + music + twist bonus. Rating 1 to 5 stars.

**Rewards**: town mood +5 to +15 for 2 days, bond +1 for attendees (cap per season), renown, Watch morale, a Chronicle entry with a snapshot, unlocks at milestones (first 3, 4 and 5 stars). A poor festival only yields less.

**Seasonal festivals**: Spring Blossom Fair, Midsummer Lantern Night, Harvest Supper, Winter Hearth Feast.

*[R1]*: a menu is up to four flavors of Food and Treats (`13-ledger.md`, Goods), put by from the granaries and storehouses as built; the carrier never sells what a festival has put by. A twist that names a good the town cannot yet make is not offered: the pie contest waits for a master baker [R3], and the costume parade asks for cloth. *[R3]*: a specialty can go on the menu as a dish of its own and a custom can be the twist (`19-evenings.md`, The Town Book).

*As built (R1D)*: `festival.plan` refuses a menu good outside Food and Treats (NOT_ALLOWED), and a twist whose goal names a good the town neither has in stock nor makes at a standing building or business (LOCKED); `FestivalView.offered` lists the twists that may be planned now, and the poster offers only those. The pie contest stays in no season.

*As built (C5B)*:

- **Planning** (`festival.plan`, either seat, any day of the season until the evening starts): a rect of 6 to 24 tiles a side with no building, water or tree on it, or a pattern site standing now (its ground is the members' bounding box grown by 2 tiles and to 6x6). Up to four menu goods, a twist that is in season and is not the last festival's, and music: `resident` needs a musician in town (Juniper Reed, else an Artistic grown-up), `bandstand` needs Juniper's `bandstand-green` unlock. Re-planning keeps what is already put by for goods still on the menu (up to the new quantity) and sends the rest back to the storehouses. A plan belongs to its season; the 04:00 tidy on day 1 puts a stale one away.
- **Pieces**: festival pieces are locked decor that the ordinary decor tool may place while this season's festival is planned; they are flagged `festival` and listed in `festival.pieces`, and come down at 04:00 on day 1 of the next season unless kept (`festival.keepPiece`, keepable pieces only: bunting and the flower arch). A piece unlocked by a milestone is ordinary decor.
- **The day**: at 12:00 on day 6 the Generous grown-ups with the coins each buy a unit of the cheapest menu good still short at market price (`pay`, `sales`) for the table, then the menu is put by from town stock (no porters; the goods simply leave stock for the evening), never taking food below a unit a resident. At 18:00 the guests are chosen: residents whose home door is within walking reach (24 tiles) of the site, each with a chance of mood (50% at mood 0 to 100% at mood 100) times the weather (rain 70%, storm 45%, snow and fog 90%), drawn from a hash of id and day. The schedule override (priority 50) walks them to a spot on the site, after any shopping trip under way, until 22:00; then the day table sends them home. Weddings due that evening happen as C4D wrote them.
- **Outcome** at 22:00 (content `festivalTuning`): site = average charm over the site against 40 (a pattern site adds 25); variety = distinct festival pieces on the site out of 4; menu = half distinct goods put by out of 3, half units put by a guest; music = none 0, a stand-in musician 35, Juniper with her festival music 70, the bandstand 80, both 100; twist = 100 when its goal holds (pie contest: 10 pies on the menu; harvest display: 12 vegetables; lanterns on the water: within 6 tiles of open water with 2 lights on the site; snow sculptures: the river frozen and 3 festival pieces; costume parade: 8 cloth or 2 coats in stock). Joy is the weighted sum (site 20, variety 20, menu 30, music 15, twist 15); the score is joy x turnout (60% with nobody in reach coming, 100% when everyone does); stars at 20, 40, 60 and 80. A bare Hamlet green with bread and vegetables earns two stars; a planned site with a few pieces, a full table and a twist, three or more.
- **Rewards**: guests eat up to a unit each (the rest goes back to store); the mood lift (+5, 8, 10, 13, 15 by stars, two days) goes to those who came (most of the town; a town-wide lift brought Village claims forward through the mood-weighted tax in a way the tuning did not want); a bond heart for each guest (one festival a season is the cap); renown 1, 2, 4, 6, 9; the history feeds `festivalMorale`; a `festival` Chronicle entry marked for a snapshot; unlocks the first time the town reaches 3 stars (bunting), 4 (the flower arch) and 5 (the festival stage); `seasons.bestStars` for Five Stars. An unplanned day 6 is a quiet evening.
- **A site that goes** (C5X): a festival planned on a pattern site that has stopped standing by the evening (a piece moved, a home built in its corner) is still held, on the smallest ground round the site's anchor (`heldRect`, 6x6), where the guests gather and the stars are scored. Before, the evening silently never happened.
- *As built (P1)*: planning on the festival day from 18:00 is refused (`TOO_LATE`); a plan made after the noon menu pass puts its menu by at once. A countdown chip in the top bar ("Festival in 2 days", "tonight at 18:00") opens the poster, a toast says when the poster is up and the feed when the evening begins. While a plan is up, the decor picker shows the festival pieces in a Festival group (otherwise they say "With a festival plan"). The poster keeps a rejected draft, greys out what cannot work now (last festival's twist, a musician nobody in town is, an unmet twist's goods), counts the homes within reach of the site and estimates with the sim's own weights and thresholds; a Pattern Book site can be picked anywhere inside it. The morning-after card offers to keep each keepable piece still standing (`festival.keepPiece`). *Since E1A* the chip is in the strip's own quiet lettering until the day itself, when it is a poster stuck on it; a festival nobody has planned is the card on the table's to mention, from day 4.
- **Together**: with both seats connected the closing dance comes at 21:00 (`together.moment { kind: 'dance' }`, the guests on the site dance in the agent frame). See `16-coop.md`.

### The County Show [P7J]

*As built (P7J, 2026-12-07).* Every summer, on day 4, the County sends a judge. The sim judges at 21:00 (`systems/show`, order 89) in eight classes (`content/src/show.ts`): four for the Ledger (Best Harvest and The Finest Bake on the Food made from the land and in kitchens since the last show, Best-Stocked Stall on the goods at market, The Busiest Trades on the businesses standing), three for the Hearth (Best-Kept Gardens on the flower pieces placed since the last show, The Friendliest Evenings on the fair evenings with half the town out, The Naturalist's Prize on the Field Guide's new pages) and Best Village in the County for both, on the rosette points of the other seven. Rosettes (highly commended, third, second, first) come against thresholds by rank, each raised to 50, 70, 90 and 100 percent of the class's value at the last show, and to 110 percent for a first that is being defended, so a champion has to beat its own year. Best Village's first unlocks the year's prize to place (the County cup, then the prize marrow, in turn). One result a year is kept (the newest eight), nothing is judged twice, and a storm does not stop the judging; the Chronicle writes it up (`show`, `show-best`, `show-none`). New counts: `foodProduced`, `decor` and `showPoints`. On the client, the judge (a figure of its own in a green top hat with a clipboard, `render/show.ts` and `showPoses.ts`, planned from the Mirror as P5G's moments are) comes in at the valley gate at 16:00, walks the busiest evening place, a market stall, a field and a garden from 17:00 with residents gathering at each stop (in a storm, a market and the hall), and stands on the town hall's step from 20:30 with a crowd that claps at 21:00. The `rosette` stinger plays and the results card opens as it ends (`ui/panels/ShowResults.tsx`: each class's rosette and the judge's note, then the County's letter); the rosettes hang on the hall's front through the rest of the summer and a plaque beside the door gets a line a year (`render/layers/show.ts`). The summer card says the Show is coming. Sound spots wait for two recordings (`show-cheer`, `show-scribble`).
### Gatherings: a picnic and a tea party [P9I]

*As built (P9I).* Either seat, together or apart, sets out a small gathering with the Hearth's **Gather** tool (on the Decor shelf, beside Dress up; modes Picnic and Tea party): `gathering.host { kind, x, z }` takes the three by three tiles round (x, z). The rules are rows in `packages/content/src/gatherings.ts`:

| | Picnic | Tea party |
|---|---|---|
| When | 12:00 to 15:00 | 15:00 to 18:00 |
| Guests | up to 8, any age but babies | up to 5, grown-ups and elders |
| From the stores | 6 of the food family | 4 of the treats family |

- **The ground** must be open grass: no water, building or tree (the festival's rule), and also no road and no decor (`siteBlocked`). Set before its hour it is for today, after it for tomorrow. Refused, each with its own line: not open ground, one of that kind already set or under way (`ALREADY_SET`), that kind already held that day (`HELD_TODAY`), winter on the day (`TOO_COLD`), the stores cannot spare it (`LARDER_SHORT`; food never below one a resident). The tool checks the same as far as the Mirror shows (not `HELD_TODAY`) and says when and what it costs.
- **The goods** leave the stores when it is set, most plentiful good first, and are kept on the gathering. At its hour (`systems/gatherings`, order 49, every quarter hour) guests are chosen by a hash roll: the right stages, home door within 16 tiles, nearest first, up to the cap. Rain, a storm or snow, fewer than two guests, or its ground built on calls it off and the goods go back.
- **While it runs** a schedule override (priority 30: under the project's work day, the barn dance, the Watch and the festival; over skating, the rain and the day table) walks each guest to the tile under their seat as `leisure`; the inspector reads "At the picnic" or "Taking tea" (on the way, "Off to the picnic, with a cushion"). Guests seated count as come.
- **At the end** those who came get `gathering` (+6 mood for a day, "A lovely afternoon out"), the goods are added to the day's consumption, the first picnic and the first tea party each get a Chronicle line, and the site clears an hour later. The Hearth's news has a line when it is set (the host's seat), starts, ends or is called off.
- **Drawn**: the dressing (`art/kits/gatherings.ts`: two of the cozy picnic blankets and a hamper; a tea table with cloth, teapot, cups and a cake stand, five stools and the festival's bunting) stands from set to cleared; guests who have reached their seat sit (`render/gatherings.ts`, pose priority 16) on a stool or the blanket, facing the middle and turning to a neighbor now and then. Sound spots: `picnic-chatter` (a loop) and `tea-clink` (now and then).

## Nature and the Field Guide [I3]

Wildlife you invite (P24).

- **Habitat layers** (per chunk, daily): pollinator (flowers, orchards, wildflower verges), wetland (ponds, reedy banks), hedgerow (hedges, shrubs), woodland (mature forest, old trees), meadow (unmown meadow), garden nooks (walls, gardens, roofs).
- **Species** (about 30 in I3, 60 eventually), each with habitat thresholds, seasons, time of day and rarity. Examples: bumblebee, honeybee (needs a hive), peacock butterfly, common blue, ladybird, dragonfly, common frog, newt, kingfisher, wren, robin, swallow, mallard, mute swan, grey heron, firefly, glow-worm, moths, song thrush, snail, stag beetle, trout, perch.
- **Sightings** are decided by the sim (deterministic RNG) from habitat scores; the first sighting adds a Field Guide entry for both seats. The renderer shows ambient critters near qualifying habitat (cosmetic, client-side).
- **Effects**: pollinator score raises orchard and farm yields up to +20%; songbirds and frogs cut summer pest losses (pests reduce yields 0 to 15% in summer); a kingfisher marks a healthy river (achievement); a rich garden district attracts Patrons [I4].
- Wildlife never conflicts with residents: residents are folk, wildlife is wildlife (no resident species appear as wild animals).

*As built (C5C)* (`systems/nature`, content `nature.ts`):

- **Habitats**: six scores per chunk (16 x 16 tiles), 0 to 255, the sum of content's `habitatSources` (`from` a decor or building tag per piece, a module per building wearing it, a map terrain, water or tree stage per tile, a pattern site per site anchored in the chunk, or window boxes), capped at 255. Pollinator: flower pieces 10, fruit and blossom trees 8, orchards 60, herb gardens 40, window boxes 6, an Orchard Path site 30. Wetland: pond tiles 14, shallow river 3, deep river 1, reeds 25, birdbaths and fountains 10, a Pond Garden 40. Hedgerow: hedges 14, fences 3, a Hedgerow Lane 80. Woodland: mature trees 1 a tile, ornamental trees 6. Meadow: meadow tiles 1, wildflower verges 12. Garden nooks: low walls 8, planters 8, birdbaths 15, gardens 25, window boxes 10, ivy and flower boxes 30, a Reading Nook 30. The 02:00 pass scores the chunks the charm was told about since the last pass (`nature.dirty`, filled by `markChunks`) plus a rolling sixth of the map, so trees growing up are caught within six days; a valley whose habitats are all zero (new or migrated) scores every chunk. Chunks that moved go out in `habitats.updated`; the snapshot carries the scores (`ViewSnapshot.habitats`).
- **Sightings** (hourly at 140, from Village rank, when the Field Guide opens with the Village patterns and the apiary; a Hamlet's runs stay exactly as tuned): for each species in its seasons and hours, the suitable chunks are those that meet every habitat need and are watched: near homes (a chunk with a home or next to one) and with a path or lane in it or a resident outdoors. Fish need a fisher at work on open water in the chunk instead, the honeybee an apiary. With n suitable chunks the chance is rarity x min(n, 3) permille, at most 900, on the `nature` stream. A first sighting writes a Field Guide page (`species.sighted`), a Chronicle line with a snapshot (`first-sighting`, its wording picked from the nature stream) and refreshes the hints; later sightings only count. Credit goes to the seats whose pieces in that chunk add to the habitats the species needs, like pattern credit; a wild place nobody built credits the seats connected.
- **Hints**: the three commonest species not yet found (highest rarity, then id), each with content's `hint` in words a player can act on ("A pond near a garden, on spring and summer evenings"); `ViewSnapshot.fieldGuideHints`.
- **No long run of bad luck** (P18): until a species is in the Field Guide, every hour in which it could have been seen and was not adds a quarter of its own chance to the next one (`nature.missed`, `sightingChance`); once it is found the count is dropped. With one good place for it, a stag beetle went unseen all year in 48 years of a hundred and a glow-worm in 38; now it is 5 and 2, and less for every other species. Where there is nowhere for it to live nothing is counted.
- **Species**: 32 (`content.wildlife`): 9 birds besides the kingfisher, 11 insects (the garden snail files under insects, and says so), 3 amphibians, 2 fish, 4 small mammals (pipistrelle, water vole, roe deer, stoat). Specialists ask for what a player builds: the kingfisher wetland 170 (the river and a pond beside it), the mute swan 200, the woodpecker 200 woodland.
- **Effects** (yield hook, `pollinators` and `pests`), from Village rank (a Hamlet's handful of plots is beneath the notice of bees and pests alike; with bees from the first day the autoplayer reached Village a season later on five seeds of eight, so the I2 Hamlet stays as tuned): a crop grower (a farm, or a gatherer of apples, herbs, vegetables or wheat) gains up to +20% at a pollinator score of 200 in its chunk; an apiary makes a quarter of its honey with no flowers about, all of it at 200 (honey rests in winter, `GoodDef.seasons`). Each summer morning every crop grower loses 15% to pests, less each Field Guide species with a `pests` effect (wren, song thrush, blue tit, swallow, ladybird, pipistrelle, common frog, common toad) whose habitat needs the farm's chunk meets: each cuts its share (a wren 30%), together up to all of it. A Hamlet's few plots are beneath a pest's notice.
- **Apiary**: a Hearth building from Village rank (20 coins, 8 planks, one keeper), gathering 2 honey in 6 hours, by the pollinator score as above. *[R1]*: hives are also a Farmland trade the town starts by itself where the pollinator score is 100 or more, and the Apiary stays the Hearth's way to place one by hand (8 timber). Honey now matters twice: it is a Treat, and the chandler's candles are made of it, which from R3 light the lanterns and the windows.
- The season report's nature lines: new Field Guide pages, good habitat (60+) by chunks, and for the Ledger the bees' lift, the honey made and summer's pests.
- **Three who are not in it by name.** At the back of the Field Guide is a page of its own, *The valley's turn*: the river, the wood and the hill, how each is with the town and why, what each means to do at midwinter and where, what would change its mind, and what they have done before (`23-two-at-the-table.md`, 7). What they leave feeds the habitats like anything else: a lawn the deer keep short is meadow, saplings grow into woodland, a backwater is wetland, brambles and a fallen giant are cover. While the deer are down for the winter every sighting is a quarter likelier; a drift on the hill is worth two points of mood until May; a spring gives water to the homes within thirteen tiles, as a small well does.

## The Chronicle [I1]

The town's history, written as it happens (P25).

```ts
interface ChronicleEntry {
  id: EntityId; tick: number; kind: string;
  text: string;                 // rendered from a template at creation (deterministic)
  refs: EntityId[]; seats: SeatId[];
}
```

- **I1 kinds**: founding, household arrived, household left, first-of (first bread, first planks...), pattern discovered, wishes digest (weekly), achievement, season summary.
- *As built (C3B)*: written like a small-town gazette, three or more variants per kind (`packages/content/src/chronicle.ts`, with the phrase tables the sim stitches in: books, credits, place names, letter sign-offs). The founding entry is always first (if another kind is written in a valley's first hour, the founding goes in just ahead). The season summary is written at midnight as a season starts, after the economy closes the books; the wishes digest every seventh evening at 19:00, naming up to three granted wishes. Place names come from what stands at the spot and the nearest family ("at the well, near the Underbank cottage").
- **Later kinds**: rank-up, festival, raid, trial, wedding, birth, story step, flood, innovation, new parcel.
- **While you were away** [I1]: when a seat connects after 1+ in-game day away, the client builds a letter from entries and stat changes since that seat's `lastSeenTick`, plus notes and requests addressed to them. *As built (C3B)*: the worker's `inspect('away', seat)` returns the notable entries since the seat left (newest 12, the rest counted in `more`), the stat rows, notes from the other seat and an `opening` ("Dear Ada, / You were away for three days. While you were gone, one household moved in and four wishes came true. Bo held the fort.").
- **Snapshots** [I3]: the client captures a thumbnail for notable entries and uploads it to valley storage. *As built (C5F)*: the lowest connected seat's client takes it, keyed by the entry's id, first write wins; the gazette shows it as a small print beside the entry. Pictures stay out of sim state and, in I3, out of `.qoti` files (`21-networking-and-saves.md`, Chronicle snapshots).
- **Time-lapse** [I4]: rendered from stored periodic snapshots.
- **Claude-written letters** [I5, optional]: one client asks Claude (with an API key from settings) to write a resident letter from Chronicle data, then submits the text through a `letter.add` command, so both seats see the same text and the sim stays deterministic.
- **The storybook of the valley** [V4, R3]: Chronicle pictures are taken as developed stills in ink and wash (`17-presentation.md`, Visual direction, second pass), so the gazette reads as an illustrated book. When a chapter closes (a sealed Charter), "Print the storybook" lays the chapter out for the browser's own print dialog, to paper or a file: the valley's endpaper map, the chapter's entries with their pictures, the Pattern Book and Town Book pages found, and the residents' portraits. It is made on the client from what the valley already stores, and nothing about it is sim state.
  - *As built (R3G)*: the Storybook is a book on P3B's Books shelf in both lenses (`ui/panels/Storybook.tsx`, last on the shelf), and opens from the Chapter card's "Print the storybook" (the Charter board's "Read it again" brings the card back); the bottom bar gains no button; with no chapter closed it says when one will. A chapter runs from the founding (or the last chapter's close) to the Chronicle's `trial-passed` entry after the Village rank-up; a chapter that closes on a season's first day is dated to the season before ("Spring to Winter, Year 1"). On screen the panel is a title page (the map, the span, the keepers, what the book holds, A4 or US Letter, remembered per device and guessed from the language) and the Print button, which waits until every picture is in. The book is drawn into a print root on `<body>` that only `@media print` shows, and only while the panel is open: the root and `body.qoti-storybook` go the moment the open panel stops being the storybook (the close button, Escape, another book), not when an unmount's cleanup runs; its `@page` rules (size, margins of 18 to 20 mm, the running head and the folio, none on the cover) live in the root, so printing anything else is unchanged (`ui/storybook.css`). In order: the cover (the town's name, the chapter, the endpaper map drawn at 2048 px by a one-shot worker, `RenderApi.endpaperStill` and `endpaperStill` in `render/endpaper.ts`, clean of the two inks; the span and the keepers), a foreword counted from the chapter's own entries, the Chronicle as one two-column gazette read down each column (a small rule-and-caps heading a season, the kind's mark and the date over each entry, one body size and leading for every entry (length flows on to the next column or page, never shrinks), a picture a column wide at 4:3 inside its entry so the two never part, hyphenated `en-US`; a picture whose mean light is under 0.18, a lamplit night, gets a gentle lift for print only, up to 1.6 times, from a small canvas sample, while day and dusk, 0.20 to 0.33 on the valley's own pictures, print as they are), the Pattern Book's pages noticed in the chapter and the Town Book's found, each a 60 x 45 mm slot beside its name, words, date and credit (an empty slot is a dashed frame with photo corners: "Room for a picture of..."), the folk by household (elders first, the Portrait at 16 mm with the given name), and a closing line. A slot asks `pictureFor` first, then the entry's own snapshot (a Pattern Book page borrows the snapshot of the Chronicle line written when it was noticed), else stays empty. Seats print by name, never "you".

### Settled at the meeting

The Town Book (`19-evenings.md`) also keeps what the town has settled at its meetings (`23-two-at-the-table.md`, 5). *Settled at the meeting* stands in its contents under the places and specialties, a line a custom with its date, and each has a page: what became of it in a sentence or two, what it bends in small print (a gift with a plus, a price with a minus), what to look out for in the street, who asked for it, who asked for the other, when it was sealed and whose hands were on it, with the hall's wax at the foot. Both people are links to them while they live here. In a valley of one the page has one name; where a hand was lent it says whose. These pages stand outside the book's count and lean toward no calling: they were argued for, not found. The book is on the shelf from the first of them, opens at the page when it is opened from the table, and in a book with nothing else in it yet at the latest one.

## Decorating that composes itself [R1]

The Hearth's tools do more of the arranging, so a place takes a few gestures and looks composed (the owner, 2026-11-10; Kat's move mode from playtest round three). The helpers live in the client; every result is still an ordinary command, so the sim and the partner see plain pieces.

- **A seat faces what is worth looking at**: a bench, curved bench or arbor seat set down without turning it faces water within 4 tiles, else the open side, else the path. R still turns it.
- **A dragged run spaces itself**: lanterns dragged along a path stand every third tile on alternating sides; flowers dragged along a wall or path follow it.
- **Runs meet roads gracefully**: a hedge run that crosses a path leaves an arch, a fence or wall run a gate, as wall runs already do for defenses.
- **A flower brush**: dragging paints a drift of mixed flower pieces, chosen by a seed from the pieces unlocked, as one undo step (`decor.placeRun`).
- **Move**: pick up a decor piece, or a building placed by hand, and set it down elsewhere (`decor.move`, `build.move`). A piece keeps its identity, its builder and its customizing; a building is taken down and raised again by the builders for a third of its work and no materials. Moving the partner's handmade work asks first, as removing it does.
- A pattern's page offers "Lay it out": a ghost of the pattern's pieces to place as a plan, once that pattern has been discovered.
- *As built (R1D)*: a seat (bench, curved bench, arbor seat; not the ring bench) set down unturned faces open water within 4 tiles, else the side with the most open ground within 3 tiles when one side is clearly more open, else the nearest path within 5; the first R starts from that facing. Dragging a lantern or a flower piece two tiles or more is a run: lanterns every third tile on alternating sides, flowers a tile apart, skipping spots that cannot take one. Hedge, fence and wall runs leave the road tiles open (the arch or gate is the gap). The Flowers brush is a tool of its own beside Decor: a seeded drift of the coin-priced flower pieces unlocked, up to 24 a stroke. All of these go out as one `decor.placeRun` with `pieces` (an additive field: exactly those pieces, all or nothing, their costs counted together). Move: `decor.move` and `build.move` (below, in 10-world-and-building.md's Moving). Lay it out: thirteen patterns carry a `layout` (content `PatternPiece`s); the button on a discovered page puts the layout on the cursor, R turns it, and a click sketches it in as one plan named after the pattern, to approve in the Plans book.

## District styles [I4]

- A style sets defaults for grown buildings: wall material (timber frame, plaster, stone, brick), plaster swatches, roof type and material, accent swatches, detail probabilities (window boxes, shutters, chimneys, ivy).
- Ledger draws districts; Hearth assigns or edits the style (P22). Grown buildings pick variant parameters from the style with RNG keyed by building id.
- Restyling an existing district costs paint and materials and is applied by builders over time.
- Starter styles: Riverside Timber, Hill Stone, Market Brick, Garden Plaster.
- Styles are keyed by era [I4] (`18-eras.md`): restyling to a newer era's style modernizes a district, and an older era's style is a revival, allowed at the same cost. An Old Town (a preserved older-era cluster) is a pattern of its own.
- *As built (C4B, I2 ahead of districts)*: the four are content (`packages/content/src/styles.ts`, ids `timber`, `stone`, `brick`, `plaster`, with names, a blurb and where each comes naturally). Until districts arrive the zoning pass picks one per lot: its neighbors' on the same side of the same road, or what the place suits (`13-ledger.md`, Zoning and growth). `Lot.style` and `Building.style` carry the id.
- *As built (I4C)*: a building takes its style when it grows, not when its lot was cut (`grownStyle`, `systems/growth/api.ts`): its district's style; else, once the town has earned a calling that leans to styles, the lot's pick taken again with the calling's weights added where the lot reads the land (Mill Town brick 3 and stone 2, Garden Village plaster 3 and timber 1, Pilgrims' Rest stone 3 and timber 1, summed over the callings earned), so the lean shows on lots cut before the calling; else the lot's own pick, as C4B left it. A style belongs to an era (`DistrictStyleDef.era`) and may be grown in that era or a later one: the two Steam styles, Brick Terrace (`terrace`) and Stucco Crescent (`crescent`), open with the Age of Steam.
- *As built (I4C), restyling*: `district.setStyle` with `restyle` sets the builders on the district. Each morning at 06:10 the districts pass opens the day's job (one a district, *tune*) on the building nearest the district's middle that is not yet in the style and that a builder can walk to. A job is paid for when it opens: the style's materials by the tile of footprint from the town's whole stock (3 brick and 1 glass a tile for a Steam style, 2 timber and 1 stone for an Old Age one, *tune*) and 3 coins of paint a tile booked as construction. With a good or the coins short nothing opens and the restyle waits; so it does while no builder can reach the building (`DistrictView.restyle.short` names the good, `coins` or `builders`). The job is then a builder's task of four builder-hours *(tune)*, taken ahead of the sites by one builder; the building is never a site and keeps working and housing. Done, it takes the style, the style's era and `restyled`; its own custom choices are not touched. Landmarks, the Town Hall and defenses are passed over, and an old town is never restyled. A paid job and its progress are saved on the district's row (`restyle.jobs`) and kept through a builder called away, a repainted tile and a change of the district's style (it finishes in the new one); they go, with what was paid, when the building is removed, the restyle is called off or the district is removed. Nothing is refunded. When nothing is left to turn the restyle ends with a line in the feed, and the district keeps its style for what grows next. A sandbox district turns at once, for nothing.
- As built in C4E: the art kit draws the four starter styles (ids `timber`, `stone`, `brick`, `plaster`; longer names containing them work too) from `Building.style`; see `17-presentation.md`, Village.

## Village projects [P7]

At Village rank the town can take on one project at a time, something big that the whole village turns out to build (docs/build/cycle-p7i-projects.md).

### As built (P7I)

- **Four projects** (`content/src/projects.ts`): the carved village sign (three stages, the small first one; its `unlocks` open the other three), a barn raising (five stages: a great barn that stores Food, Fuel and Materials, and holds a dance one autumn evening a year), a bandstand on the green (four stages: it gives `bandstand-green`, the festival band's stand, as Juniper Reed's finale also does) and a beacon on the hill (three stages: lit on festival evenings and while a raid is telegraphed). Their goods are timber, stone and brick only, so any Village can finish them. Their buildings are `modes: []`: never in the build menu, never hand-placed, never a wish.
- **The site** is the project's building under construction (`project.start`, either seat, checked as a building placement, no coins). Its `construction.needs` hold only the current stage's goods, so the haulers bring them stage by stage as for any site; `delivered` adds up, so `project.cancel` (or removing the site by hand) gives everything back. `construction.work` stays 0, so builders never take it and its status only ever says it waits for materials; `workDone` counts the hands that have come on the stage's work days so far.
- **Work days**: once a stage's goods are in, either seat calls one (`project.workDay`; the panel puts it on the Hearth's side) for the next day that is not a festival day or the County Show's. At 09:00 a storm moves it to the next fair day with a note; otherwise volunteers turn out (`systems/projects/api.ts`, `planVolunteers`): working-age residents in a mood of 50 or more who are not builders or porters, in a hashed order of id and day, the stage's ask plus one for every ten points of the willing's average mood over 50 (up to four more, at most twelve); a Food workplace spares at most half its hands and never its last. A schedule override (`project`, priority 35: under Watch duty, so a telegraphed raid always takes its watchmen) stands them round the site until 16:00, when the hands are counted: enough and the stage is done (the next stage's goods go on the site, or the piece is finished), else the hands so far stand and another day finishes it.
- **The view**: `ProjectView.volunteerIds` (who turned out today) for the volunteers' poses, and `losing` (the workplaces that would give up hands, [building, hands]) while a stage's goods are in and no day is called; the projects pass sends the view hourly while it waits, so `losing` follows the town.
- **The finish**: `finish()` turns the site into the building, the unlocks join `hearth.unlocked`, the Chronicle writes it (with a snapshot), `project.done` tells the clients (the `project` stinger and the finish card).
- **The barn dance** (`barn-dance` override, priority 38, also under Watch duty): on autumn day 3 from 19:00 to 22:00 a third of the town (a hash of id and day, mood 40 or more) stands round the great barn, and the Chronicle notes it.
