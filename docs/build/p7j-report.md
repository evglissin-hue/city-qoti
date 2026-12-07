# P7J: The County Show, reports

## Direction check (2026-12-07)

Branch `cycle/p7j-county-show`, from the integration branch at `431d82e6` (P7.0's As built).

### Before

- **Summer day 4 today** is a free day in every valley: no festival (day 6), no stroll (day 3), no supper; the market day lever lands on it only if a seat picks it. Nothing in the sim or the client marks it.
- **The measures over the audit's years**, sampled with the autoplayer at summer day 4, 21:00, for willow and hazel over 72 days (three shows; year 1 a hamlet, years 2 and 3 a Village):

| seed, year | residents | raw Food made (total) | bakes (bread and pies) | goods at market | businesses | flower decor | evenings half out | Field Guide | pattern sites |
|---|---|---|---|---|---|---|---|---|---|
| willow 1 | 28 | 121 crops / 202 food | 0 | 8 | 6 | 23 | 6 | 0 | 6 |
| willow 2 | 113 | 1,436 / 2,707 | 147 | 14 | 10 | 144 | 26 | 16 | 12 |
| willow 3 | 193 | 3,790 / 7,230 | 372 | 16 | 22 | 167 | 40 | 20 | 17 |
| hazel 1 | 27 | 189 / 309 | 0 | 7 | 7 | 20 | 8 | 0 | 3 |
| hazel 2 | 93 | 1,674 / 2,740 | 0 | 13 | 20 | 347 | 23 | 20 | 14 |
| hazel 3 | 113 | 3,975 / 6,370 | 0 | 14 | 25 | 546 | 40 | 25 | 24 |

What I took from it: the produce and evening counts pile up, so those classes are judged on the year's growth since the last show; stock at market and the businesses standing are a state, judged as they stand. Average charm at buildings is flat (13 to 22 everywhere), so it cannot tell a good year from a poor one and is not a class. The autoplayer plants a great many flower pieces; a real pair will plant fewer, so the gardens bar is a guess between the two.

### The classes (eight: four Ledger, three Hearth, one together)

In content (`packages/content/src/show.ts`, `content.show`), in the card's order:

| class | lane | measure | judged on |
|---|---|---|---|
| Best Harvest | Ledger | `foodProduced` ref `raw` (new) | the year's growth |
| The Finest Bake | Ledger | `foodProduced` ref `made` (new) | the year's growth |
| Best-Stocked Stall | Ledger | `goodsAtMarket` | as it stands |
| The Busiest Trades | Ledger | `businesses` | as it stands |
| Best-Kept Gardens | Hearth | `decor` ref `flower` (new) | the year's growth |
| The Friendliest Evenings | Hearth | `eveningsHalfOut` | the year's growth |
| The Naturalist's Prize | Hearth | `fieldGuide` | the year's growth |
| Best Village in the County | together | `showPoints` (new) | the rosette points of the seven above (4 a first ... 1 highly commended, 28 at most) |

The brief listed nine; the contract says six to eight, so the Prettiest Street went (pattern sites as they stand would only ever rise) and the Hearth keeps three. Say if you would rather swap it in for the Busiest Trades.

**New `CountWhat` values**, each its own commit, one line in `types.ts` and one case in `countOf`:
- `foodProduced`: units of Food ever produced; `ref` `raw` keeps what came from the land, `made` what a kitchen or workshop made (`9d5ecb6c`).
- `decor`: decor pieces standing, linear runs (a fence or verge is many pieces) and unkept festival pieces left out; `ref` a tag or def id (`9527dcb4`, `65d5021d`).
- `showPoints`: rosette points at the latest show; a show class measured by it is judged on the classes before it at the same show (`01bee924`).

### The rosettes and the bar

- Thresholds by rank in content, `[highly commended, third, second, first]`, rising with rank (a test checks it).
- **The valley's own last show raises them** (`showBar`, `showDefend` in content): each threshold becomes at least 50, 70, 90 and 100 percent of the class's value last year; a class that took first last year needs 110 percent for first again. So a champion has to beat the year it won, and a class that slipped back takes first again by matching it. (A first version used 110 percent for every first; a class at its ceiling, like a perfect Best Village, could then never win first again. The test now covers that.)
- The judging is in the sim (`systems/show`, order 89, daily at 21:00, acting on the show's day only): `show.judged` with the result, a Chronicle entry (`show`, `show-best` or `show-none`, three variants each), and Best Village's first unlocks the year's prize (the County cup, then the prize marrow, then round again). One result a year: nothing is judged twice, and a save loaded on the day judges once.
- `showBar` and `showDefend` sit in `content/src/show.ts` beside `ShowDef`, not in it, so the contract is untouched. **Ask**: if you would rather have them on `ShowDef` (`bar?: [number, number, number, number]; defend?: number`), it is an additive line and I will move them.

### The dry run (the real judging, `npm run show -w @qoti/bench`, four seeds, three shows each)

Rosette and the value judged / the measure's total. Gardens' bar was raised after this run (to hamlet 6/12/18/26, Village 25/60/110/180), so its column reads high here.

```
seed    yr rank     harvest          bake             stall            trades           gardens          evenings         naturalist       village
willow   1 hamlet   3rd   202/202      -     0/0      2nd     8/8      3rd     6/6      1st    23/23     3rd     6/6        -     0/0      3rd    13/13
willow   2 village  2nd  2815/3017    HC    44/44     3rd    12/12      HC    11/11     1st   121/144    1st    20/26     2nd    17/17     2nd    18/18
willow   3 village  1st  3539/6556   2nd   206/250    3rd    11/11     2nd    18/18       -    23/167    3rd    15/41       -     4/21     3rd    14/14
hazel    1 hamlet   2nd   309/309      -     0/0      3rd     7/7      2nd     7/7      1st    20/20     2nd     8/8        -     0/0      2nd    15/15
hazel    2 village  3rd  1970/2279    HC    48/48     2nd    13/13     3rd    14/14     1st   327/347    2nd    16/24     1st    21/21     2nd    19/19
hazel    3 village  1st  4239/6518   3rd   110/158    3rd    12/12     1st    25/25      HC   199/546    1st    20/44       -     6/27     2nd    17/17
oak      1 hamlet    HC   142/142      -     0/0       HC     4/4      2nd     8/8      1st    20/20     3rd     5/5        -     0/0      3rd    11/11
oak      2 hamlet   1st  1304/1446    HC     8/8      3rd     7/7      1st    12/12     1st    36/56     2nd     8/13       -     0/0      1st    18/18     county-cup
oak      3 village  3rd  2420/3866   3rd   128/136    2nd    13/13     1st    20/20     1st   309/365    2nd    18/31     1st    23/23     1st    22/22     prize-marrow
birch    1 hamlet   2nd   295/295      -     0/0      3rd     6/6      3rd     5/5      1st    17/17     1st     9/9        -     0/0      2nd    15/15
birch    2 village  3rd  1961/2256     -    36/36      HC    10/10     3rd    14/14     1st   262/279    2nd    19/28     2nd    17/17     3rd    15/15
birch    3 village  2nd  3310/5566   1st   298/334    2nd    13/13     2nd    19/19      HC   143/422    1st    20/48       -     4/21     2nd    18/18
```

- **A decent village's first show** (a hamlet on its tenth day): five or six rosettes, a first at most, Best Village third or second.
- **Several, and never everything**: every show has at least two classes with nothing; Best Village's first comes to one seed of four (oak, twice running, at 18 and 22 points), never in year one.
- The naturalist wins nothing in year one (the Field Guide is not open yet) and little in year three (the guide is nearly full, and growth judges it against a big year two). The bake is empty in hamlets without a bakery. Both are the honest result of measuring what the village did.

### The judge's first notes (content `showNotes`, two a class for each of top, middle and none)

- Harvest, top: "The marrows were enormous. One may have been a canoe."
- Bake, none: "Nobody baked. I brought a sandwich, as advised by a colleague."
- Stall, none: "The market had two things and one of them was a cat."
- Gardens, none: "One brave geranium. I gave it a nod."
- Evenings, top: "Everyone out after supper, and three people invited me home. I declined two."
- Naturalist, mid: "A pleasing number of birds. One wren followed me for a while, critically."
- Best Village, top: "Best in the County, and they know it, and they are being very gracious about it."
- The County's letter, best: "The County is pleased to name {town} Best Village in the County, and sends the enclosed county cup with its compliments. Please do not use it as a planter." Signed Hester Plumtree, for the County Show.
- The summer card: "The County Show comes on day 4. A judge arrives at four with a clipboard and opinions, and the results are read at nine."

### What is built already (on the branch, typecheck clean, sim and content tests pass)

- Sim: `systems/show` (registry line), the three `CountWhat` values, ten tests (`test/p7j/show.test.ts`: the hour, both seats, the bar by rank and by last year, nothing twice, a save loaded before and after the judging, the storm, the prize in turn).
- Content: `show.ts` (the def, the bar, the notes, the letter, three Chronicle kinds, the two prize pieces), one line each in the lists.
- Art: `kits/show.ts`, the County cup and the prize marrow (decor kits), a rosette and the plaque (geometry for the layer).
- Client, first pass (shots next): the judge's walk (`render/show.ts`, a plan from the Mirror like P5G's moments: in at the valley gate at 16:00, the busiest evening places, a stall, a field and a garden from 17:00, at the town hall from 20:30 to 21:30; in a storm a market and the hall), the pose provider (`render/showPoses.ts`: the judge in a top hat with a clipboard, a crowd at each stop, the hall's crowd clapping at 21:00), the show layer (rosettes and the plaque on the hall's front), the results card (`ui/panels/ShowResults.tsx`, a moment card that opens when the `rosette` stinger ends), the summer card's line, `__qoti.showCard()`.

### Sounds I need (the master generates; spots in `render/showPoses.ts`, `showSpots`)

| id | what | prompt | length | loop | band |
|---|---|---|---|---|---|
| `show-cheer` | the crowd at the town hall when the results come in | "A small village crowd of thirty people cheering and clapping warmly outdoors, a few whoops and laughter, then the applause settling, close and friendly" | 5 s | no (once) | mid, 300 Hz to 3 kHz |
| `show-scribble` | the judge's pencil at a stop | "A pencil writing quickly on paper on a clipboard, two short bursts of scribbling and a tap of the pencil, close" | 2 s | no (every 6 to 14 s while the judge stands) | high mid, 1 kHz to 6 kHz |

### Next

Shots of the judge's walk, the crowd, the results card and the rosettes; the e2e spec; the audit's rosettes by year (the dry run as a bench test: a decent village earns at least one rosette); a nobody-walks-through-walls test on the walk; the docs.

## Done (2026-12-07)

Branch `cycle/p7j-county-show` at the commit that adds this section. Thanks for the answers: `showBar` and `showDefend` stay beside `ShowDef`; **`foodProduced` reads `economy.everProduced`, which the sim already saves, so there is no save change** (nothing for `migrate10`).

### What is built

As the brief's As built section says (`docs/build/cycle-p7j-county-show.md`), with what changed since the direction check:

- **The judge is drawn.** The first id (0x3ffffff0) did not survive the agents layer's Float32Array frame, so the judge was planned but never drawn; `JUDGE_ID` is now 16,777,000 (under 2^24), with a test.
- **The walk** takes one of each kind first (the busiest evening place, a market stall, a field, a garden), then more places, in nearest-first order while the walking and a quarter-hour look at each fit before 20:30, at a tile a game second (0.12 tiles a tick). Market stalls are found by the `market` tag (storehouses are outlets too, and one stood on the hall's doorstep). On the grown fixture: a place, a garden, the stall, then the hall; in a storm, the stall and the hall.
- **The results card arrives as post, not a moment.** P4B's rule (and its test) is that only the rank-up and the raid open by themselves, so the card goes to the corner pile as the `rosette` stinger ends. One line in `ui/cards.ts` turns it into a moment if you want it front and center; `quietNews.test.ts` lists the post kinds and would need the same change.
- **The catalog** labels the two prizes "The County Show".

### Shots (`docs/build/screenshots/p7j-*.jpg`, `apps/client/e2e/p7j-shots.mjs`, grown fixture, summer day 4)

- `p7j-judge-walk.jpg`: the judge (a hedgehog today: the species comes from the id's hash) in the green top hat, with a paper, arriving at the stores.
- `p7j-judge-stop.jpg`, `p7j-judge-garden.jpg`, `p7j-judge-mid.jpg`: at the first place and the garden, residents gathered.
- `p7j-hall-results.jpg`: on the hall's step at 20:45, the crowd in front.
- `p7j-hall-rosettes.jpg`, `p7j-hall-rosettes-dusk.jpg`: the year's rosettes beside the door and the plaque on the other side.
- `p7j-storm-walk.jpg`: the storm's short walk.
- `p7j-card.jpg`: the results card.

The debug camera frames the subject below the middle of the shot at these distances; the judge and crowd are in the lower half of the stop shots.

### The audit's rosettes by year (`npm run show -w @qoti/bench`, gardens retuned)

```
seed    yr rank     harvest          bake             stall            trades           gardens          evenings         naturalist       village
willow   1 hamlet   3rd   202/202      -     0/0      2nd     8/8      3rd     6/6      2nd    23/23     3rd     6/6        -     0/0      3rd    12/12
willow   2 village  2nd  2815/3017    HC    44/44     3rd    12/12      HC    11/11     2nd   121/144    1st    20/26     2nd    17/17     2nd    17/17
willow   3 village  1st  3539/6556   2nd   206/250    3rd    11/11     2nd    18/18       -    23/167    3rd    15/41       -     4/21     3rd    14/14
hazel    1 hamlet   2nd   309/309      -     0/0      3rd     7/7      2nd     7/7      2nd    20/20     2nd     8/8        -     0/0      2nd    14/14
hazel    2 village  3rd  1970/2279    HC    48/48     2nd    13/13     3rd    14/14     1st   327/347    2nd    16/24     1st    21/21     2nd    19/19
hazel    3 village  1st  4239/6518   3rd   110/158    3rd    12/12     1st    25/25      HC   199/546    1st    20/44       -     6/27     2nd    17/17
oak      1 hamlet    HC   142/142      -     0/0       HC     4/4      2nd     8/8      2nd    20/20     3rd     5/5        -     0/0      3rd    10/10
oak      2 hamlet   1st  1304/1446    HC     8/8      3rd     7/7      1st    12/12     1st    36/56     2nd     8/13       -     0/0      1st    18/18     county-cup
oak      3 village  3rd  2420/3866   3rd   128/136    2nd    13/13     1st    20/20     1st   309/365    2nd    18/31     1st    23/23     1st    22/22     prize-marrow
birch    1 hamlet   2nd   295/295      -     0/0      3rd     6/6      3rd     5/5      3rd    17/17     1st     9/9        -     0/0      3rd    13/13
birch    2 village  3rd  1961/2256     -    36/36      HC    10/10     3rd    14/14     1st   262/279    2nd    19/28     2nd    17/17     3rd    15/15
birch    3 village  2nd  3310/5566   1st   298/334    2nd    13/13     2nd    19/19      HC   143/422    1st    20/48       -     4/21     2nd    18/18
```

Every show judged, every village earns rosettes (five or six in its first show, a first at most), every show has classes with nothing, and Best Village's first comes to one seed in two of its three years.

### Checks (in the container)

- Typecheck, lint and the build pass.
- `npm test`: 537 files. Mine and the tests they touched pass after fixes (the slot list in `turn.test.ts`, the card lists in `cards.test.ts` and `quietNews.test.ts`, the prizes in the catalog, the layer's shadow opt-out, the two kits inside 400 triangles). **`r1-year` is regenerated** (`packages/sim/test/golden/r1-year.json`, hash `214dfbacba278ff4`): the Show's Chronicle entry moves the ids and the `misc` stream. Other wave-two tracks that change the sim will regenerate it too; take the last one at merge. **One failure is not mine**: `autoplay.test.ts`, "grows on as a Village with its loans in hand (oak)", fails the same way on P7.0's base (`431d82e6`, run in a worktree): oak is still a hamlet on day 27.
- The playability audit passes: no dead-end flags, no stuck commands, no Hearth site stalled (three wish-never-granted warnings, P7G's area).
- The bench: two lines over, both outside the Show (the r1 carrier day 0.77 ms against 0.5, the r3 specialized day 0.536 ms against 0.5), the container's known noise. The Show runs once a year and its plan once a day on the client.
- End to end: `p7j-show.spec.ts` passes (the judge planned, the card's eight classes and letter, closing).

### Files outside my paths (one line or a small, necessary edit each)

`content/src/index.ts` (the import, two decor lines, three Chronicle lines, the show line, the export line), `content/src/types.ts` (three `CountWhat` members), `sim/src/conditions/index.ts` (their cases), `sim/src/systems/index.ts` (the registry line and a comment), `art/src/kits/index.ts` (two kits) and `art/src/index.ts` (one export), `client/render/poseProviders.ts`, `render/layers/index.ts`, `ui/panels/index.ts`, `ui/cards.ts` (one line each), `ui/state.ts` (the `showCard` signal), `app/session.ts` (the hook), `app/seasonsHook.ts` (the card's case in `closeCard`), `app/debug.ts` (`judge`, `showCard`), `input/catalog.ts` (the prizes' earn label), `ui/panels/SeasonCard.tsx` (the summer card's section), the tests that list slots, cards and decor, `tools/bench/package.json` (`show`), `docs/spec/12-hearth.md` (an As built paragraph), `CHANGELOG.md`.

### Sounds (unchanged, accepted)

`show-cheer` and `show-scribble`, as in the direction check; the spots are silent until they land.

### After check-in two (2026-12-07)

The `rosette` stinger stays in `app/showHook.ts` and now plays only for a rosette proper: third or better in some class (`ROSETTE_FROM = 2`, P7B's rule). A results card with highly commended at best, or nothing, goes to the pile at once with no fanfare. Tests are in `app/showHook.test.ts`: a third or better plays the stinger and posts the card when it ends, highly commended only or nothing posts at once with no stinger, and a full load sends nothing. The wait is ready to point at P7B's `cardWait` at merge.
