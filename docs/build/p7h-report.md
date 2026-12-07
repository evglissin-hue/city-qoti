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
