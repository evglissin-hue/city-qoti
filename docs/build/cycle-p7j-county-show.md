# P7J: The County Show

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Opus. **Branch**: `cycle/p7j-county-show` from the integration branch after P7.0. **Wave**: two, alongside P7G to P7I.

## Goal

The festivals give each season a party, scored by its site, pieces, menu, music and twist. Nothing yet looks at what the village made and grew through the year. When this track is done, the County Show comes every summer, on day 4:

- the summer card announces it;
- at 16:00 a judge arrives at the gate with a clipboard, and from 17:00 to 21:00 walks the busiest places, looking at gardens, stalls, fields and folk;
- at 21:00 the results come in: rosettes (first, second, third, highly commended) in six to eight classes, about half for each lane and one for the two of you.

The rosettes hang on the town hall through the season, and a plaque records each year. The overall prize earns a decor piece, the Chronicle writes the day up, and a letter comes from the County. Next year's bar is set by this year's.

## What exists

- **The calendar** (`packages/sim/src/constants.ts`, `systems/festivals/`): 6 days a season. The festival is on day 6 (18:00 to 22:00), the evening stroll on day 3 (20:00), and the market day is a lever on a day the players choose. P5G's harvest supper is on autumn day 5. Summer day 4 is free.
- **Festival scoring** (`systems/festivals/score.ts`): site, variety, menu, music and twist, joy times turnout, and stars. The Show judges different things.
- **Measures**:
  - `countOf(state, what, ref)` (`packages/sim/src/conditions/index.ts`) over `CountWhat`: `goodProduced`, `goodsAtMarket`, `foodFlavors`, `buildings`, `businesses`, `eveningsOut`, `fieldGuide`, `weddings` and more;
  - the Condition's `charm` and `stock`, and the charm map.
- **The County** is the authority that grants charters ("By order of the County, {town} is a village") and sends commissions.
- **Elsewhere**:
  - the season's card and letters;
  - P4A's schematic cards;
  - visitors' figures and the resident kit (`packages/art/src/kits/residents.ts`);
  - pose providers and P5G's moments for staging on the client.
- **P7.0**:
  - `ShowDef` in content: its day, classes with a lane and a `CountWhat` measure, rosette thresholds by rank, the prizes by year;
  - `state.show`: results by year, capped, with each class's measured value;
  - the event `show.judged` and the `rosette` stinger.

## Direction (the master's)

1. **The classes.** Six to eight, each measured in the sim from what the village did this year (compare with last year's values in `state.show`, not with what has piled up):
   - for the Ledger, the best harvest, the best-stocked stall, the finest bake and the busiest trades;
   - for the Hearth, the best-kept gardens, the prettiest street, the friendliest evenings and the naturalist's prize;
   - for you both, Best Village in the County.

   Use `countOf` where a measure exists, and add a `CountWhat` value (additive, one line, listed in the report) where none fits.
2. **The rosettes.**
   - First, second, third and highly commended, against thresholds that rise with rank and with the valley's own last show.
   - A decent village earns at least one rosette in its first show. A great one earns several, and nobody wins everything every year.
   - The judging is in the sim at 21:00 (`show.judged`), the same on both seats.
3. **The judge.**
   - A visitor in a good coat with a clipboard, seeded from the Mirror so both seats see the same walk.
   - They arrive at the gate at 16:00 and walk the busiest places from 17:00 to 21:00, stopping at gardens, stalls and fields to look and write. Residents gather where the judge stops.
   - Client-side, like P5G's moments.
4. **The results.**
   - At 21:00, a results card in P4A's style: each class's rosette, with a short note from the judge in the house voice ("The marrows were enormous. One may have been a canoe.").
   - The `rosette` stinger and a cheer from the crowd (a sound spot).
   - Rosettes hang on the town hall's front through the season, and a small plaque records each year.
   - The Best Village rosette's decor piece (a cup on a plinth, say) is unlocked to place, one a year.
   - A Chronicle entry, and a letter from the County.
5. **The day.** The summer card says the Show is coming, and P7I's work days skip it. A storm on the day moves the judge's walk under cover (the market or the town hall) but the judging still happens.

## You own

- `packages/sim/src/systems/show/**` (one registry line), `packages/content/src/show.ts` (and its list line), new `CountWhat` values if needed
- The judge's figure, walk and poses (`render/show.ts` or a layer, one registry line; a provider, one registry line), the results card (`ui/panels/ShowResults.tsx`), the rosettes and plaque on the town hall (art, one export line), the decor piece
- The summer card's line and the judge's notes; tests and shots

Not yours: the contracts (P7.0), festival scoring, P7I's work days (they skip the Show by reading its day), the stinger's player.

## Tasks

1. **Before**: summer day 4 in a grown village today, and the audit's numbers for the measures you plan (two seeds, a few years).
2. The classes, the thresholds and a dry run over the audit's years (which rosettes a decent village wins): the **direction check**, with the judge's first notes.
3. The judge's visit, the results card, the rosettes and plaque, and the decor piece.
4. Tests:
   - the Show is judged every summer day 4 at 21:00, the same on both seats;
   - thresholds rise with rank and with last year's show;
   - a decent village earns at least one rosette;
   - nothing is judged twice, and a save loaded on the day judges once;
   - the judge's walk is the same on both seats and nobody walks through walls;
   - the storm case.
5. **After**: shots of the judge's walk, the results card and the rosettes on the town hall; the audit's rosettes by year.

## Acceptance criteria

- [ ] Every summer day 4, a judge visits and the Show is judged at 21:00 in six to eight classes, both lanes and one together.
- [ ] Rosettes against rising thresholds; a decent village earns at least one; nobody wins everything every year.
- [ ] The results card, the stinger and cheer, rosettes on the town hall, the plaque, the decor piece, the Chronicle and the County's letter.
- [ ] Medium and Low budgets hold; typecheck, lint, unit tests, bench and the dead-end tests pass.

## As built (P7J, 2026-12-07)

- **The sim** (`systems/show`, order 89, daily at 21:00, acting on the show's day): eight classes in content (`content/src/show.ts`), four for the Ledger, three for the Hearth and Best Village for both (the Prettiest Street went, to keep to the contract's six to eight). Counts that pile up are judged on the growth since the last show. Thresholds by rank, raised by the valley's last show (`showBar` 50/70/90/100 percent, `showDefend` 110 percent for a first being defended). Best Village's first unlocks the County cup, then the prize marrow, in turn. One result a year, the Chronicle's three kinds, `show.judged`. New `CountWhat`: `foodProduced` (reads `economy.everProduced`, already saved: no save change), `decor` (linear runs left out) and `showPoints`. The dry run is `npm run show -w @qoti/bench`.
- **The judge** (`render/show.ts`, `render/showPoses.ts`): a figure of its own (`JUDGE_ID`, kept under 2^24 since the agents frame is a Float32Array) in a green top hat with a paper, planned once a day from the Mirror. In at the valley gate at 16:00 (down the lane when the gate is far), at the first stop by 17:00; the busiest evening place, a market stall, a field and a garden, one of each, then more places, in nearest-first order while the walking and a quarter-hour look at each fit before 20:30; on the hall's step from 20:30 to 21:30 with twelve residents, who clap at 21:00. Four residents gather at each stop. A storm keeps the walk to a market and the hall. `__qoti.judge(hour)` stages it today in this client.
- **The results** (`ui/panels/ShowResults.tsx`, `app/showHook.ts`): a moment card that opens when the `rosette` stinger ends (at once when the cue plays instead); each class's rosette and the judge's note (content `showNotes`, picked by a hash of the year and class), Best Village last, the prize line and the County's letter (`showWords`). `__qoti.showCard()`.
- **On the town hall** (`render/layers/show.ts`, art `kits/show.ts`): the year's rosettes in a row beside the door through the rest of the summer, and a plaque with a gold line a show. The prizes are decor kits (`county-cup`, `prize-marrow`).
- **The summer card** says the Show is coming. Sound spots wait for `show-cheer` and `show-scribble`.
- **Tests**: `packages/sim/test/p7j/show.test.ts` (the hour, both seats, the bar, nothing twice, a save loaded on the day, the storm, the prize in turn), `apps/client/src/render/show.test.ts` (the day only, the same walk on both seats, walkable steps between neighboring tiles, stops in order, crowds, the storm, the judge's id), `tools/bench/src/show.test.ts` (willow's first show earns a rosette and not every first), `apps/client/e2e/p7j-show.spec.ts`. Shots: `docs/build/screenshots/p7j-*.jpg` (`e2e/p7j-shots.mjs`).
