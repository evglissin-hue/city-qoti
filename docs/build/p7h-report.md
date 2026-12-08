# P7H report: the clockmaker and the beekeeper

Newest last. The master reads this file on `cycle/p7h-stories`.

## Before (2026-12-07)

The audit had no story table, so the first commit adds one (`tools/bench/src/audit.ts`: `StoryLedger`, `formatStories`; `AuditRun.stories` and `storyContested` in the JSON). Each hour it notes, per arc, the run day its arrival condition first held (ready), the day the character moved in (in), the hours it waited for a home with the condition holding, and the day each step closed. It also counts the hours two or more characters waited for a home at once.

`npm run audit -w @qoti/bench hazel` on the integration branch after P7.0 (run days; `.` is not yet; the last column of an arc is its finale):

| Run | Arc | Ready | In | Waited (h) | Steps closed on day |
|---|---|---|---|---|---|
| hazel/year (24 days) | inventor | 4 | 5 | 23 | none of 5 |
| | merchant | 7 | 9 | 46 | 10, 10, 16, 19, then none (2 left) |
| | musician | 10 | 11 | 21 | 19, 20, then none (3 left) |
| | herbalist | 13 | 13 | 3 | none of 5 |
| | stonemason | never | never | 0 | |
| hazel/village (44 days) | inventor | 4 | 5 | 23 | none of 5 |
| | merchant | 7 | 9 | 46 | 10, 10, 16, 19, then none |
| | musician | 10 | 11 | 21 | 19, 20, 36, 37, then none (1 left) |
| | herbalist | 13 | 13 | 3 | none of 5 |
| | stonemason | never | never | 0 | |
| hazel/newcomer (24 days) | inventor | 5 | 8 | 71 | none |
| | merchant | 11 | 12 | 25 | 13, 20, 21 |
| | musician | 16 | 17 | 25 | none |
| | herbalist, stonemason | never | never | 0 | |

What it says:

- **The one empty home is never fought over today**: 0 hours with two characters waiting at once, in every run. Each waits one to three days for a home alone (the merchant longest, 46 hours).
- **No arc finishes in the audit**, even in 44 days. The autoplayer reads only a few goals (a lantern, charm, a seat and flowers by the market, the lodge by the river, the partnership bench). The inventor sits on her first step (a baker) the whole run, the herbalist on hers (a garden bed by her door), the merchant on the Trading Post, the musician on four lanterns.
- **The stonemason never arrives** in 44 days (his arrival wants a quarry and a raid telegraphed).
- So "all seven arrive and both new arcs finish in the audit" needs the autoplayer taught to read story goals more widely, at least for the two new arcs. I will add that to the bench's together advisor for my arcs, and say in the done report what the other five would need.
- Order matters: `advanceStories` walks the rows in arc id order and sends one letter an hour, so `beekeeper` and `clockmaker` sort ahead of the other five and would take the empty home first. Their arrivals are staged with that in mind (below).

## Direction check (2026-12-07)

Both arcs are in content and playable end to end as drafts: `packages/content/src/beekeeper.ts` and `clockmaker.ts`, two lines at the end of the `stories` list. Please read the hello letters and the first two steps of each in the files; the later steps and finales are written too, and I will hold them loosely until you answer. What follows is what I chose and why, and what I need from you.

### Who they are

- **Myrtle Applewhite, the beekeeper**: a squirrel, an elder; green-fingered, generous, a homebody. "A beekeeper who tells the bees everything and has never once been interrupted. She walks slowly on purpose, and recommends it." Squirrels already like trees and fruit in the sim's tastes, so she picks a home by the orchards. She signs "Slowly yours" and addresses "My dears, both of you".
- **Ansel Pendle, the clockmaker**: a mouse, an elder; an early bird, practical, shy. "A clockmaker who has never been late and has never quite forgiven anyone who has. He has heard the rhyme about the mouse and the clock, and does not care to hear it again." He dates every letter to the minute ("To you both, at 7:50,") and signs "Punctually".
- **No new species.** A mole is not cheap: arrival waves weigh every entry of `content.species`, so a new one changes who walks into every seeded valley (the goldens, the fingerprint, every tuned run), and the resident kit keys heads, ears, tails, brows and socks on `SpeciesId` in about a dozen places, with the portrait and the far makes besides. So the clockmaker is an existing species with a look of his own: a mouse in a bowler and a bow tie, against Pippa's teal cap and goggles. For that `storyOutfit` has to know the arc, not only the species (below).

### Both lanes in every step

Every step's goal is an `all` with a part for each lane, and the letter gives each part to its keeper by name ("Hearth, a bench within two tiles of an apiary... Ledger, yours is the bigger job"). The hint (the letter's P.S. and the Storybook line) reads "The Hearth: ... The Ledger: ...".

| Arc | Step | The Hearth's part | The Ledger's part | Reward |
|---|---|---|---|---|
| Beekeeper | 1 Flowers and blossom | three flower pieces within 3 tiles of an apiary | an orchard at work on Farmland | 20 coins |
| | 2 Telling the bees | a seat within 2 tiles of an apiary | a farmstead keeping Hives on Farmland | the bee skep stand |
| | 3 A neighborhood | two apiaries | twelve honey in store | 30 coins |
| | 4 Market day | a bee skep stand within 3 tiles of the stall nearest her home | two honey on that stall | a heart |
| | 5 Something to go with it | a seat within 3 tiles of an orchard | two kinds of Treats on offer | 20 coins |
| | Finale | | | the Honey Stand (new decor), `mastery: 'hives'` (a master beekeeper brews mead), renown 2 |
| Clockmaker | 1 A market to be on time for | a lantern within 2 tiles of the stall nearest his home | five kinds of goods on the market shelves | the sundial |
| | 2 Where folk gather | two seats within 3 tiles of the Town Hall | a brass weathervane within 3 tiles of it (and a sundial there, a shared piece: either seat) | a heart |
| | 3 A tower and its brass | fit the Tower module on the Town Hall | a Trading Post | 30 coins |
| | 4 Quiet hours | four lanterns within 4 tiles of the Town Hall | a chandler at work and twelve candles in store | 20 coins |
| | Finale | | | the whole chime (P7D reads `step >= steps` on the `clockmaker` view), the Street Clock (new decor), renown 2 |

The beekeeper has five steps and the clockmaker four. Nothing is asked for before it can be had: the skep stand and the sundial are unlocked by the step before the one that asks for them (a test will hold that for every piece a goal names).

### Arrival, and the one empty home

- **Beekeeper**: Village rank and bees kept (a built apiary or a Hives farmstead; `buildings` with ref `hives` counts both).
- **Clockmaker**: Village rank and one story finished, as you suggested.
- **Not crowding out**: the stories pass walks the rows in arc id order, so `beekeeper` and `clockmaker` would be served before the other five. Each arrival therefore also asks that the arcs it yields to are settled: a new code `storySettled` (ref an arc id) is true when that arc's character lives here or its arrival does not hold. The beekeeper yields to the herbalist and the stonemason; the clockmaker to those two and the beekeeper.
- **In the audit** (hazel, the Village run, 44 days, with a story advisor in the bench): the beekeeper is ready and in on day 21 and closes her steps on days 28, 29, 31, 32 and 32 (finale); that makes the clockmaker ready on day 32, in on day 33, steps on 38 and 39 so far (the Tower and the Trading Post are next; I am on it). Two or more waiting for one home: 0 hours.

### What I added outside my files (all additive)

- **Four Condition codes**, one line each in `conditions/code.ts`, bodies beside R1D's in `systems/stories/predicates.ts`:
  - `decorBy` (ref `piece:host`, params `within`, `atLeast`): some built building answering to the host id (def, trade or tag) has that many pieces (a decor id or tag) within reach. The DSL's `near` only measures from the character's home, work and nearest market, so "flowers by an apiary" and "seats by the Town Hall" needed it.
  - `fitted` (ref `module:host`): a built host wears the module.
  - `storiesFinished` (param `atLeast`), and `storySettled` (ref an arc).
- **One export** from the sim's index (`storyBinding`), for the bench.
- **The bench**: the audit's story table, and `advisors/storyfolk.ts`: both seats read the open step of an arc whose goal is an `all` and do their parts (pieces by a building, a counted hand-placed building, a module), and the Ledger puts up a cottage when a character has waited a day with no home empty (the clockmaker waited 185 hours without it: a grown village's homes are all taken).
- **`validate.test.ts`**: the two new decor ids, story rewards counted as a way to unlock a piece, and the earn-line test's count.

### What I need from you

1. **The Storybook's two parts.** `StoryStep` has one `hint` string, so both parts sit in one line. If you would rather the Storybook showed two rows with a tick each, that is a contract change (say `StoryStep.parts?: { lane: 'hearth' | 'ledger' | 'either'; text: string; goal: Condition }[]` and the two flags on `StoryView`); I have not made it. Tell me if you want it and I will build on it.
2. **A look per arc.** I plan a small additive change: `storyOutfit(species, arc?)` in the art kit and `story: r.story` passed through in `render/layers/agents.ts` (one line in a layer P7A also touches). Say no if you would rather I keep to species.
3. **The clockmaker's arrival.** "One story finished" means a pair who finish none never meet him. In the audit it is the beekeeper who opens the door. If you would rather he came on something a player does on purpose (the Market Square, say), it is one line.
4. **No sounds or music asked for.** The chime is P7D's; the finale letter says the bell plays at eight, at five and at nine, as P7D's brief has it. Tell me if those hours move.
5. **Honey is a winter problem**: honey's season factor is 0 in winter, so steps 3 and 4 of the beekeeper can wait for spring in a valley that starts her in late autumn. Her third letter says so. I think that is right for her, but say if not.

## Done (2026-12-07)

Everything in the brief is built and pushed on `cycle/p7h-stories`. What changed since the direction check, the audit's table, the checks, and what I leave with you.

### What changed since the direction check

- **Every part is now something a player sets down on purpose.** A real player cannot make a farmstead take up Hives or a workshop turn chandler (the pin only keeps a trade it already has), and a town running its lanterns near its candle supply never holds twelve candles. So:
  - the beekeeper's second step asks the Ledger for a **rain barrel within 3 tiles of an apiary** (bees want a drink; her letter floats corks in it), not a Hives farmstead; her third letter still tells the Ledger that Farmland among flowers keeps hives;
  - the clockmaker's fourth step asks the Ledger for a **Cart Shed**, not candles, and his third step's reward gives the **Carts innovation** if the town has not earned it (as Pippa's river letter gives the Water Wheel), so the shed can always be built.
- **Myrtle brews no mead.** She is an elder, elders keep no job, and a master makes the master's good only at work in their trade. Her finale no longer promises it: she is a master beekeeper by title (`mastery: 'hives'`, which counts for Master of the House), and "a treat to go with it" is her last step (a second Treat on offer beside the honey, and a seat in the orchard to enjoy it). If you want mead from her hands, she would have to be an adult with a job at a Hives farmstead, and the story system would need a hook to seat her there.
- **Salutations.** The letter card puts "Dear {reader}," above any letter that does not open with "Dear", so mine open with their own: "Dear hearts," (Myrtle) and "Dear both, at 7:50," (Ansel).
- **The story advisor is opt-in** (`storyfolk: true`; the audit's tuned runs ask for it). Playing in every run it moved the tuned numbers: oak's 70-day Village run ended at 96 residents where `autoplay.test.ts` wants more than 102 (145 without it).

### After: the audit's story table

`npm run audit -w @qoti/bench` (run days; `.` not yet; the last step is the finale). **PASS**: no dead-end flags, no stuck commands, no Hearth site stalled; two or more waiting for one home: **0 hours in all nine runs**.

| Run | Arc | Ready | In | Waited (h) | Steps closed on day |
|---|---|---|---|---|---|
| hazel/village (44 days) | inventor | 4 | 5 | 23 | none |
| | merchant | 7 | 9 | 46 | 10, 10, 12, 14, 15, 16 (finale) |
| | musician | 10 | 11 | 21 | none |
| | herbalist | 13 | 13 | 3 | none |
| | stonemason | never | never | 0 | |
| | **beekeeper** | 17 | 18 | 22 | 19, 19, 27, 28, **28 (finale)** |
| | **clockmaker** | 16 | 16 | 1 | 17, 17, 18, **30 (finale)** |
| willow/year (24 days) | beekeeper | 19 | 20 | 24 | 21, 23 |
| | clockmaker | 21 | 21 | 10 | 22, 23, 24 |
| hazel/year | beekeeper | 17 | 18 | 22 | 19, 19 |
| | clockmaker | 16 | 16 | 1 | 17, 17, 18 |
| birch/year | beekeeper | 15 | 15 | 0 | 20, 21 |
| | clockmaker | 20 | 20 | 1 | 21 |
| oak/year (still a Hamlet) | both | never | never | 0 | |
| newcomer pairs | beekeeper | never (no apiary) | | | |
| | clockmaker | willow 24, oak 22, else never | | | oak: 23 |

Against the Before table: the merchant now finishes (the story advisor builds her Trading Post), which is what brings the clockmaker; both new arcs arrive at Village rank and finish in the 44-day run.

**Not all seven arrive.** The stonemason still never comes in any audit run: his arrival wants a raid telegraphed and the audit plays with the threat dial at Peaceful. That is the audit's settings, not his arc. The inventor (a baker in a windmill's reach), the herbalist (a garden bed by her door) and, in most runs, the musician (charm 25 round her home) sit on their first steps because the autoplayer does not read those goals; the advisor reads the two new arcs' parts and any arc's counted building, no more. Teaching it the rest is a bench change of a few lines per goal shape; say if you want it in this round.

### Shots (1366 x 768, `docs/build/screenshots/p7h-*.jpg`, script `apps/client/e2e/p7h-shots.mjs`)

Letters in place on the village fixture, with the story views and letters laid into the Mirror from content as the sim's `story.step` events carry them: `letter-beekeeper-hello`, `letter-beekeeper-step4`, `letter-beekeeper-finale`, `letter-clockmaker-hello`, `letter-clockmaker-step2`, `letter-clockmaker-finale`, and the Hearth's letter box with both stories open (`letters-open-steps`) and finished (`letters-finished`). I took "the Storybook" to mean the Letters panel, where each character's story stands; the print storybook (R3G) lists story folk from households and needed no change.

Two things you will see in them that are the card's, not the letters': it signs every letter "Yours, {full name}" under the letter's own sign-off (as it does for the five earlier arcs), and the stamp borrows a neighbor's face of the right species in these shots.

### Checks (in this container)

- Typecheck, lint and the build pass.
- Unit tests: `npm test`, 535 files, 5,065 passed and 3 skipped. An earlier full run had 3 failures, all in `tools/bench` and all from the story advisor playing in every run (the advisors' order list, oak's Village run, the golden year); the advisor is opt-in now, the order list is updated and the golden year recorded again.
- The fingerprint test (`r1xEvents.test.ts`) passes with no change to its lists: nothing new unlocks at the Charter (both pieces come from finales).
- The playability audit passes (above), and `audit.test.ts` with it.
- The bench: "All sim and worldgen budgets met" in this container.
- End to end: `c4d-coop.spec.ts` (plans, requests, stories and letters between two seats), 2 of 2 passed, run alone on free ports.

### Edits outside my files (all small; please check at merge)

- `packages/sim/src/conditions/code.ts`: four registry lines and one import. `systems/stories/predicates.ts`: the four predicates. `packages/sim/src/index.ts`: one export (`storyBinding`).
- `packages/art/src/kits/residents.ts`: `storyOutfit(species, arc?)` and `ResidentLookInput.story` widened to `boolean | string`. `apps/client/src/render/layers/agents.ts`: the arc passed from the Mirror's story views (a few lines; P7A also touches this layer).
- `packages/art/src/kits/storyDecor.ts` (new) and two lines in `kits/index.ts`.
- `packages/content/src/validate.test.ts` (two decor ids, story rewards as an unlock, the earn-line count), `packages/sim/test/lives/stories.test.ts` (the arc list; the two new arcs are walked in `test/p7h`), `tools/bench/src/advisors/index.test.ts` (the order list).
- `packages/sim/test/golden/r1-year.json`: recorded again (`npm run golden:year -w @qoti/bench`); other tracks that change what the autoplayer's hazel year plays will need to do the same at merge.
- `docs/spec/11-residents.md` (two table rows and an As built paragraph), `CHANGELOG.md` (one line).

### Still open for you (from the direction check)

1. Two rows with a tick each in the Letters panel would want a contract change to `StoryStep` and `StoryView`; today both parts sit in one hint line.
2. The clockmaker comes once one story is finished. In the audit that is the merchant's (day 16). A pair who finish none never meet him; a different door is one line.
3. The chime's hours in his finale letter are P7D's (eight, five and nine).

## After the master's answers (2026-12-07, second pass)

Built on your message of 01:45 UTC, on the same branch.

- **Two rows with a tick each.** `StoryStep.parts?: { lane: 'hearth' | 'ledger' | 'either'; text; goal }[]` in content types (additive); every step of the two arcs is told in parts and its `goal` is the `all` of the parts' goals, held together by a new test in `validate.test.ts` (nine steps, both lanes in each). `StoryView.parts` carries each part's lane, words and `done`. The Letters panel shows a row and a tick box for each part in place of the hint line (`letters-open-steps.jpg`, retaken); the letter's P.S. keeps the one-line hint.
- **One thing you did not name, and I added: an event.** A view only reaches the Mirror with a `story.step` event (which carries a letter) or a snapshot, so the ticks would sit stale between letters. The stories pass now sends `{ e: 'story.updated'; s: StoryView }` when a part's tick changes (hourly, day and night; a small unsaved memo by world keeps it from sending an unchanged view), and the Mirror takes it. That is one additive line in `contracts/events.ts` and one in `apps/client/src/contracts.test.ts`'s list of event names. Say if you would rather carry the ticks another way.
- **The clockmaker's door**: Village rank and any of (one story finished, the Market Square built), with the `storySettled` staging kept.
- **The chime hours and the winter honey** stay as written.

### The audit again

PASS, exit 0: no dead-end flags, no stuck commands, no Hearth site stalled; two or more waiting for one home: 0 hours in all nine runs.

| Run | Arc | Ready | In | Waited (h) | Steps closed on day |
|---|---|---|---|---|---|
| hazel/village (44 days) | beekeeper | 17 | 18 | 22 | 19, 19, 28, 29, 29 (finale) |
| | clockmaker | 14 | 14 | 3 | 15, 16, 17, 19 (finale) |
| | merchant | 7 | 9 | 46 | finale on day 16 |
| | musician | 10 | 11 | 21 | finale on day 35 |
| willow/year | beekeeper | 19 | 20 | 24 | 21, 23 |
| | clockmaker | 20 | 20 | 5 | 21, 22, 23, 24 (finale) |
| birch/year | beekeeper | 15 | 15 | 0 | 19, 20 |
| | clockmaker | 17 | 17 | 0 | 18 |
| newcomer pairs | clockmaker | willow 19, oak 22 | | | oak: 23 |

The clockmaker now comes with the Market Square (day 14 in hazel, the day after Village rank), ahead of the beekeeper; he no longer waits on the merchant.

Two things the rerun turned up, both in the bench:

- **A known flag moved into the year run.** `treats-unsold` at hazel's tavern #319 was already explained for hazel/village (R3X's thin Treats want). hazel/year is the same run's first 24 days, and with the clockmaker in on day 14 the tavern's six evenings now fall inside them, so the same flag showed in hazel/year and failed the audit. I widened that one explained entry's run to cover hazel/year. It is the same tavern and the same text; please judge whether you want it traced afresh.
- **The story advisor sent pieces a town could not pay for** (birch: a weathervane and a sundial six days running with no stone). It now waits when the coins or goods for a piece are short.

### Checks

Typecheck and lint pass. `npm test`: 535 files, 5,067 passed and 3 skipped (run after the parts and the event; the golden year did not move). The audit passes as above; the bench's own tests (`audit.test.ts`, the advisors' order, the fingerprint, the golden year, the autoplayer's runs) and the client's UI tests pass after the two bench fixes (73 files, 683 tests).

### Edits outside my files, added in this pass

- `packages/content/src/types.ts`: `StoryStep.parts` and `StoryPart` (yours, as asked).
- `packages/sim/src/contracts/views.ts`: `StoryView.parts`. `contracts/events.ts`: `story.updated`. `view/village.ts`: `storyView` fills the parts. `systems/stories/index.ts`: `announceParts` and its call in the pass.
- `apps/client/src/state/mirror.ts`: one case. `apps/client/src/contracts.test.ts`: one event name. `ui/panels/Letters.tsx` and `ui/village.css`: the rows.
- `tools/bench/src/audit.ts`: the explained entry's run, as above.

## After check-in two (2026-12-07, third pass)

Built on your message of 11:25 UTC. Pushed, and I stop here.

1. **`story.updated`'s memo.** It is a `WeakMap<WorldState, Map<arc, string>>` in `systems/stories/index.ts` (`partsSeen`), keyed by the world object, so two worlds on one page (tests, the replay check) each have their own and a dropped world's goes with it. Nothing in it reaches the state: `announceParts` reads the state, writes only the memo and pushes events. Proof in the tests: the full unit suite's golden replays and `p7-0`'s "leaves the state alone" hash test pass with it, and `test/p7h` walks the same fixture twice to the same hash.

2. **The double sign-off, fixed in the card for every arc** (`ui/letters.ts` `letterEnding`, used by `ui/panels/StoryLetter.tsx`).
   - As you asked: a letter whose last line is a closing (a short line ending in a comma) is signed under it with the name alone, and the card adds no "Yours,". A letter with no closing keeps "Yours,".
   - One thing more, because the five earlier arcs do not end on their closing: they end on a name line under it ("Hungrily," then "Pippa"; "Mother T."; "B. Ashcombe"). So the card first takes off a last line that is the writer's own name (in full, the given name, or with an initial), then applies your rule. Pippa's letter now ends "Hungrily, / Pippa Quill"; Barnaby's, which has no closing, "Yours, / Barnaby Ashcombe". I did not touch the five arcs' text.
   - The name lines are gone from my two arcs' letters; their hellos and finales close in their own words ("Slowly yours,", "Punctually,", "Yours, to the minute,") and their step letters, which have no closing, get the card's "Yours,".
   - Tests: `ui/letters.test.ts` (each case, and every letter of every arc in content never signs twice) and two card tests in `ui/panels/village.test.ts` (signed under its own closing with no second "Yours,"; "Yours," where there is none, and a written name line never repeated). Shots retaken.

3. **The story advisor reads three more first steps** (`storyfolk.ts` `first`, opt-in as before): a windmill where the inventor's baker wants one in reach, a garden bed within three tiles of the herbalist's door, and flowers, a tree and a seat round the musician's home for her charm.

### The audit's story table again

`npm run audit -w @qoti/bench`: **PASS**, exit 0: no dead-end flags, no stuck commands, no Hearth site stalled; two or more waiting for one home: 0 hours in all nine runs.

| Run | Arc | Ready | In | Waited (h) | Steps closed on day |
|---|---|---|---|---|---|
| hazel/village (44 days) | inventor | 4 | 5 | 23 | 17, 18, then none (3 left) |
| | merchant | 7 | 9 | 46 | 10, 10, 12, 32, 33, then none (1 left) |
| | musician | 10 | 11 | 21 | 35, 36, 36, 37, 41 (finale) |
| | herbalist | 37 | 37 | 8 | none of 5 |
| | stonemason | never | never | 0 | |
| | beekeeper | 32 | 32 | 3 | 33, 34, 41, 42, 42 (finale) |
| | clockmaker | 32 | 32 | 2 | 33, 33, 34, 36 (finale) |
| willow/year (24 days) | inventor | 5 | 5 | 8 | 21, 22, 23, 24, 24 (finale) |
| | merchant | 8 | 9 | 31 | 10, then none |
| | musician | 10 | 11 | 22 | 18, 19, then none |
| | beekeeper | 19 | 19 | 1 | none yet |
| | clockmaker | 19 | 20 | 17 | 21, 21, 23, 24 (finale) |
| birch/year | inventor | 2 | 3 | 22 | none of 5 |
| | merchant | 6 | 7 | 26 | 8, 14, 15, 18, 21, 22 (finale) |
| | musician | 9 | 10 | 23 | 14, 15, then none |
| | herbalist | 14 | 14 | 0 | 15, 15, 18, then none |
| | beekeeper | 16 | 16 | 0 | 19, 20 |
| | clockmaker | 18 | 18 | 1 | 19 |
| hazel/year | inventor | 4 | 5 | 23 | 17, 18 |
| | merchant | 7 | 9 | 46 | 10, 10, 12 |
| | the rest | never (still a Hamlet on day 24) | | | |
| oak/year | inventor, merchant, musician | in on days 5, 10, 12 | | | none (still a Hamlet) |
| newcomer pairs | clockmaker | willow 19, oak 22 | | | oak: 23 |

What it says, and what sticks (listed, not fixed, as you asked):

- **Six of seven arcs arrive and are walked** in the grown village's run; the stonemason needs a raid and the audit plays Peaceful. Both new arcs arrive and finish there (the beekeeper on day 42, the clockmaker on day 36), and the musician finishes too.
- **Teaching the first steps moved hazel a good deal**: the windmill for the baker goes up early, hazel is still a Hamlet on day 24 (it was a Village on day 13) and reaches Village rank about day 31, so everything Village-gated in that run starts later. It ends larger (159 residents, 121 before). This is the opt-in advisor's doing in the audit only; the tuned tests and the golden year do not play it.
- **The inventor** sticks on her third step in hazel (a Forester's Lodge within three tiles of the river) and on her first in birch and oak (no baker opened: a windmill alone does not make one where no Workshops land is in its reach or the town does not want bread yet).
- **The herbalist** sticks on her first step in hazel's Village run: she arrives on day 37 and no garden bed is up by day 44 (no free spot within three tiles of her door in a grown street, or it waits its turn; I did not trace it). In birch she closes three steps and sticks on the fourth (two lodges and a hundred firewood).
- **The merchant** sticks on her last step in hazel (a neighbor's deal on the season card) and on her second in willow (a pattern site with pieces from each seat).
- **The musician** sticks on her third step in willow and birch (a wedding) inside the year; in the 44-day run she finishes.

4. **Left as you said**: the widened `treats-unsold` entry stays for you to trace on the joined branch. The golden year on this branch is the one I recorded in the first pass (it did not move in the second or third, since the tuned runs do not play the advisor); record it once at merge as you plan.

### Checks for this pass

Typecheck and lint pass. The affected suites pass (content, `sim/test/p7h` and `lives`, the client's UI tests, the bench's audit, advisors, golden year and fingerprint tests: 87 files, 847 tests). The audit passes as above. I did not repeat the full 5,000-test run, the build, the bench or the end-to-end spec in this pass: the changes are the letter card, its tests, the two arcs' sign-off lines and the opt-in advisor.

### Edits outside my files, added in this pass

- `apps/client/src/ui/letters.ts` (`letterEnding`), `ui/panels/StoryLetter.tsx` (the signature), `ui/letters.test.ts` (new), `ui/panels/village.test.ts` (two tests).
