# I4F: The seven pages and the feats

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4f-patterns-feats`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Opus. **Ports**: client 5276, relay 8886.
**Depends on**: I4.0. **Runs alongside**: I4A to I4E, I4G, I4H, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 4, 42 to 44).*

## Goal

The Pattern Book gains the Town's seven pages (Old Town, the eighth, is I4C's), each a place on the evening round with seats and a kind of its own, each with a rule a player can read and meet, a site bonus, an unlock, a hint and a closest attempt in words; and the achievements grow by the Town's feats, never "build 100 roads" (P42).

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Rulings 4 and 42 to 44; File ownership I4F; Handshakes)
- `docs/spec/12-hearth.md`: Charm, the Pattern Book (the I1 to I3 tables, how a rule is written, measured and hinted; playtest round six's closest attempt), Decorating that composes itself (layouts)
- `docs/spec/19-evenings.md`: Places (kinds), The Town Book (each page may pair with a Treat); `docs/spec/15-progression.md`: Achievements (the I4 rows)
- `docs/spec/22-quality.md`: Playability (the achievable check)

## You own

The I4F paths in the wave notes: `packages/sim/src/systems/hearth/patterns/detectors/{arcadeStreet,quietLane,festivalGround,allotments,riversideSteps,bandstandOnGreen,oldTreeSanctuary}.ts` and their registry lines, the Town pages' hint order in `systems/hearth/patterns/engine.ts`, their closest attempts in `systems/hearth/patterns/progress.ts`, the hint leak's line in `systems/hearth/wishes/index.ts`, the bodies of `fifteenMinuteTown`, `reformedAtBond` and `oldFriends` in `conditions/feats.ts`; content `townPatterns.ts`, `townDecor.ts`, `townAchievements.ts`; tests in `packages/sim/test/{hearth,achievements}/`.

## You can rely on

- I4.0: the seven pattern defs in `townPatterns.ts` (rank `town`, their detector ids not yet registered, so the engine yields nothing for them) and their unlock pieces in `townDecor.ts` with stand-in looks; the five feats in `townAchievements.ts` with their conditions (A Town Now on the rank; Contract Kept on `agreementsKept`, I4D's; Reformed, Old Friends and The 15-Minute Town on predicates stubbed false); `Building.era`.
- As built: the patterns engine (`systems/hearth/patterns/`: `engine.ts` with `HINT_ORDER` and `refillHints`, `progress.ts` with its explainers, which cover only the Hamlet pages today; `shared.ts` with the `Detector` type and helpers `tagged`, `taggedIn`, `taggedAlong`, `components`, `spanLength`, `roadTiles`, `treeTiles` (which returns every tree tile, whatever its stage); `detectors/village.ts`'s `openGround` and `paved`; `detectors/watchLookout.ts` as a short model); places from sites (`systems/places/build.ts`: seats from members' `DecorDef.seats`, `walk` and `meet` kinds from `content.places.walkPatterns` and `meetPatterns`); the pieces the rules name (the arcade module on `front` slots, `garden-bed`, `tool-rack`, `rain-barrel`, `Flags.stairs`, lanterns, benches and seats, `wildflowers`, kept festival pieces (`Decor.festival.kept`), the bandstand (P7I's project building), noise (`map.charmNoise`)); feats (`content/achievements.ts`, `systems/achievements/index.ts`, `packages/sim/test/hearth/achievements.test.ts` with `PENDING` and its splice-out fixture); former bandits (`bandit.decide`, `reformed` and bond on residents); friends (`Friend` levels to 5 at 150 points); households' `arrivedDay`.

## The seven rules (the master's, 2026-12-20; every number *tune*)

| Page | Rule | Site bonus | Unlocks |
|---|---|---|---|
| Arcade Street | 3+ buildings side by side on one street (facing one way, fronts on one line, at most 1 tile between neighbors), each carrying the arcade module, with 2+ lanterns or lamp posts within 1 tile of the run's fronts | comfort +7 r3 | Hanging Basket (`hanging-basket`) |
| Quiet Lane | a lane or path run of 8+ connected tiles with 4+ home doors facing it, noise of 1 or less on every tile of the run, and 2+ seats along it | comfort +6 r2 | Garden Gate (`garden-gate`) |
| Festival Ground | an open lawn of 6x6 tiles or more (no building, road, water or field) holding 2+ kept festival pieces, with 4+ seats on it or at its edge | comfort +8 r4 | Festival Pole (`festival-pole`) |
| Allotments | 4+ garden beds within 6 tiles of one another, a path or lane touching 2+ of them, a tool rack, a rain barrel and a bench within 3 tiles of a bed | nature +6 r3 | Cold Frame (`cold-frame`) |
| Riverside Steps | a path that reaches the river's edge (a path tile beside river water), with stairs on the path within 5 tiles of that edge, and a seat and a lantern within 2 tiles of where it meets the water | view +7 r3 | Rowing Boat (`rowing-boat`) |
| Bandstand Green | the bandstand on open lawn (nothing built, paved or farmed within 2 tiles of its footprint), with 6+ seats within 5 tiles of it and 2+ grown trees within 6 | comfort +8 r4 | Deck Chairs (`deck-chairs`) |
| Old Tree Sanctuary | 3+ grown trees within 3 tiles of one another, no building within 4 tiles of any of them, 2+ seats and 3+ wildflower pieces within 3 tiles of the trees | nature +8 r4 | Owl Box (`owl-box`) |

Each reads in one sentence on its hint, and its closest attempt names what it still wants in plain words ("1 more garden bed within six steps of the others"), as the Hamlet pages do. Riverside Steps on flat river banks needs the ground raised a level to make stairs (Earthworks): say so in its hint. If a rule proves unbuildable in a real valley, or trivially met, bring the master a change before building around it.

## Tasks

1. **Detectors** (one file each, registered one sorted line each): positive and negative fixtures; anchored on the smallest tile so a site that grows keeps its anchor (R2X); scanning only the pieces their rule names (as C4C and C5C did), so the whole pass with Old Town stays inside its budget.
2. **Hints and closest attempts**: the Town pages in `hintOrder` after the I3 ones; from Town rank, `refillHints` offers the Town's pages before older undiscovered ones; a curious resident's thank-you letter only names a page of a rank the town has reached (`wishes/index.ts` pulls from `HINT_ORDER` with no rank check today); each page's closest attempt in `progress.ts`.
3. **Each a place**: check that each site gets seats and a kind from its pieces (add a page to `content.places.walkPatterns` or `meetPatterns` where it is a walk or a meeting place: Quiet Lane walks, Festival Ground and Bandstand Green meet), and a draw a resident would walk to. Layouts (`layout`) for the pages that suit Lay it out (not those that need modules, stairs or the bandstand).
4. **Site bonuses and unlocks**: charm by kind and radius as the table gives; each unlock a piece in `townDecor.ts` (looks are V5B's; stand-ins until then). Say in the pull request whether any page should pair with a Treat in the Town Book (P12G: a paired page's sites call that trade); the master decides.
5. **The feats** (Ruling 44): A Town Now; The 15-Minute Town (every home within 10 road tiles of an outlet with Food on its shelf, a workplace and a green pattern site, in straight distances and spatial buckets, never a route search; false with no homes); Contract Kept (5, I4D's count); Reformed (a former bandit at bond 5); Old Friends (two residents friends at level 5 whose households have both lived in the town 48 days). Each cheap, since feats are checked hourly until earned; rewards are cosmetic.
6. **Tests**: each detector's fixtures; each page found in a scripted Town and its closest attempt in words; each site a place with seats; each feat unlocks once with a setup in `achievements.test.ts` and is not in `PENDING` (Contract Kept's setup may wait for I4D: say so); the hint order and the leak; the patterns pass stays inside 3 ms at Village scale with every new detector registered (the bench's `village passes` line, `VILLAGE_PASS_BUDGET_MS`) and I4H's Town line; a year hashes the same twice (a long test).

## Acceptance criteria

- [ ] No `I4 stand-in (I4F)` marker is left; `PENDING` holds no feat of yours.
- [ ] The seven pages are found in headless fixtures and in a scripted Town; each reads its closest attempt in words; each site is a place.
- [ ] The patterns pass with the new detectors stays inside its budget; a year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers and build pass.

## Out of scope

Old Town (I4C); the bandstand and the new hosts themselves (P7I, I4E); the unlock pieces' looks (V5B); the Pattern Book's panel (I4G checks it in place); advisors following the hints (I4H); Rooftop Garden (the Bright Age).

## Notes

- `content/validate.test.ts` pins the number of patterns and feats: update each with the reason.
- The bandstand's def has `modes: []` (never hand-placed): a layout cannot name it, and the achievable check reads buildings by `handPlaceable`.
- Quiet Lane's place is never "quiet" to the quiet-loving taste (that bit means no road tile on the place); the page reads noise, which is what its rule is about.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

- **Detectors**: one file each in `systems/hearth/patterns/detectors/`, registered one sorted line each, with shared helpers in `detectors/town.ts` (seat and light pieces by tag, grown trees, pieces near a set of tiles). Each file exports the measure its detector and its closest attempt both read: `arcadeRuns`, `quietRuns`, `lawnAround`, `allotmentPlots`, `riverMeetings`, `bandstandGreens`, `groves`. Anchors: Arcade Street on the smallest tile of the line in front of the run, Quiet Lane, Allotments and Riverside Steps on their smallest tile, Festival Ground on its lawn's north-west tile, Bandstand on the Green on the bandstand, Old Tree Sanctuary on its smallest tree.
- **Calls made in building** (each reversible): a seat is a seat piece (tag `seat`), as the Corner Cafe counts them, also for the Bandstand's six; a light is a piece tagged `lantern`; wildflowers are `wildflowers` and `wildflower-verge`; Riverside Steps takes a lane as well as a path to the water (stairs come only on paths); Quiet Lane's run is the quiet part of the lane (a tile over noise 1 ends it), lanes and paths only, never a street, its length the longest walk along it (as Hedgerow Lane measures), so a square of paving is no lane; Allotments' beds chain (each within 6 of another) and "beside a path" means a path or lane along a side of the bed; Old Tree Sanctuary's grove is the grown trees within 3 of one tree that has a wildflower within 3, looked for only round wildflower pieces (forests are large; the closest attempt also looks round seats), each grove judged on its own in tile order, a valid one claiming its trees; Festival Ground's lawn is an open square of 6 to 10 tiles (`maxLawn`), the smallest that makes the page kept, then the smallest anchor; Riverside Steps is judged at each road tile on land beside river water (a bridge's deck is not an edge), and the tiles that make the page and touch make one site; Arcade Street asks for no road at the fronts (the line and the facing make it one street, and a building without a road at its door does not work anyway).
- **Places**: Arcade Street and Quiet Lane join `places.walkPatterns`, Festival Ground and Bandstand on the Green `meetPatterns`; Allotments and Old Tree Sanctuary are places by their seats, Riverside Steps by its seats and the water (view). Arcade Street is a walk with no seats of its own.
- **Hints**: `hintOrderFor(state)` in `engine.ts`: the pages of reached ranks, the Town's first from Town rank; `refillHints` and the curious resident's postscript both read it, so a Hamlet's letter no longer names a Village page.
- **Layouts**: Allotments and Old Tree Sanctuary (its oaks go in as saplings).
- **Feats** (`conditions/feats.ts`, an executor's build reviewed by the master): `fifteenMinuteTown` (food outlets, workplaces and green sites in buckets `tiles` square; green is a nature page or one of `GREEN_PATTERNS`: Pocket Park, Tree Place, Festival Ground, Bandstand on the Green), `reformedAtBond` (`bond` 5), `oldFriends` (`level` 5, `days` 48, two households). The three hold only from Town rank: a Hamlet has every home a few steps from everything, and without the gate the long tier's pinned Village runs moved (the carrier's inert season, the golden year, the oak autoplay run), since a Village could earn Old Friends or Reformed. `PENDING` is empty; Contract Kept's setup was already in (I4D's count).
- **Cost**: on `townFixture()` (the village fixture made a Town with all seven pages laid out) the whole pass reads 1.66 ms at Town rank against 1.43 ms at Village rank in a cloud container (budget 3); inside a pass Festival Ground takes 0.09 ms, Quiet Lane 0.09, Riverside Steps 0.06, the rest under 0.05. The bench's `village passes` line now carries `patterns as a Town`, held through `held()`.
- **Review round one**: an independent reviewer found Festival Ground scoring a square with three kept pieces and no seats over a valid one and measuring one 6x6 window only, a moving Festival Ground anchor, a sanctuary lost beside a bigger grove near a house, Riverside Steps met by a bridge deck or a long bank path end to end, and Quiet Lane counting tiles; each is fixed with a regression test in `town-patterns.test.ts`, and the year test checks every site still stands at its end.
- **Tests**: `test/hearth/town-patterns.test.ts` (fixtures, 22), `town-pages.test.ts` (the scripted Town: all seven found and unlocked, each a place with its kind, closest attempts in words, hint order and the leak), `town-year.long.test.ts` (a year of `townFixture` hashes the same twice and keeps all seven), `test/achievements/town-feats.test.ts`, setups in `achievements.test.ts`; the browser half is a case in `apps/client/e2e/determinism.spec.ts` over `packages/sim/scripts/town-pages-year-hash.ts`.

