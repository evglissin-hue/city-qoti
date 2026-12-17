# P12 wave notes: how the tracks meet

Read this with `cycle-p12-one-valley.md` (the brief) and your own task brief. P12.0 fixed the saved shapes and the handshakes; these notes say who owns which file and where two tracks touch, so the pieces fit when the master merges them. If something here is wrong for your track, do the sensible thing, keep it additive, and say so in your report.

## How the wave works

- **One branch.** The master's branch holds P12.0. Every executor works in its own worktree, first merges the master's branch, commits there in small steps and does not push. The master reviews each diff, merges, and runs the full checks.
- **Wave one**, side by side: P12A, P12B, P12C, P12D, P12F, P12G, P12H. **Wave two**: P12E, then P12I last (it retunes the year once).
- **Contracts are additive** (`docs/spec/31-parallel-development.md`): new optional fields, new union members, new types. A new command or event goes in the contracts file in a commit of its own. Nothing is renamed or removed.
- **Saves are at version 13**, and 13 is P12.0's alone. No track bumps it. Every saved field a track writes is already declared (below); if you find you need another, stop and report.
- **Numbers.** Every number in the brief is a starting point marked _(tune)_. Put it in content (an optional field on the tuning type and its value in your file) or as a named, exported constant at the top of the system that owns the rule, never a bare literal in the middle of a function.
- **The machine is small** (4 cores, shared by every executor). Run `npm run typecheck`, `npm run lint` and the tests you touched (`npx vitest run <paths>`), not the whole suite; run a bench or the audit only when your acceptance checks name it. The master runs everything at the merge.
- **Words.** No em dashes anywhere. In-game text is warm, dry and witty, never babyish; US spelling; no exclamation marks. A solo valley never mentions a partner (see `soloWords` and the solo voice work in `packages/content/src/guide.ts` and the panels): any new line that names "your partner" or "both of you" needs its solo reading.
- **Either seat can do anything new**, so a solo founder is never stuck: no new command is refused for the lens of the seat that sent it.

## What P12.0 gives you

| Thing | Where | For |
| --- | --- | --- |
| `SAVE_VERSION` 13, `migrate12to13` | `packages/sim/src/state/{version,migrate13}.ts`, `test/p12-0/saves.test.ts` | everyone |
| The P12 types | `packages/sim/src/contracts/onevalley.ts` | everyone |
| `WATCHED` bits, `WATCHED_NOW`, `WATCHED_TONIGHT`, `LEAN_IDS`, `MARK_KINDS`, `TURN_OUT_KINDS` | `packages/sim/src/constants.ts` | A, B, C, H, E, D |
| `watchedTiles`, `watchedNow`, `watchedTonight`, `watchedDistance`, `invalidateWatched`, `watchedView` | `packages/sim/src/systems/threats/watched.ts` | A, B, C |
| `watched.updated`, `WorldView.watched`, the mirror's `watched` signal | `contracts/events.ts`, `contracts/views.ts`, `apps/client/src/state/mirror.ts` | B (draws the wash) |
| `sparedBy`, `SPARED_ASKS`; `flood` returns a `FloodToll` | `packages/sim/src/systems/weather/{spared,index}.ts` | D, F, E |
| `sandbagged`, `keptDoor`, `activeTurnOut` | `packages/sim/src/systems/projects/turnout.ts` | D writes, A reads `keptDoor` |
| `sheltered` (answers no until P12F) | `packages/sim/src/systems/weather/shelter.ts` | F |
| `LiveRaid.held`, `RaidHeld`, `RaidView.held`, `RaidHeldView` | `contracts/seasons.ts`, `contracts/seasonViews.ts`, `contracts/onevalley.ts` | A writes, D adds its door |
| `state.marks`, `markOf`, `sortMarks` | `contracts/state.ts`, `state/onevalley.ts` | E |
| `projects.turnOut` (`TurnOutState`), `emptyTurnOut` | `contracts/community.ts`, `state/community.ts` | D |
| `carrier.shipped`, `carrier.first` | `contracts/zones.ts`, `state/zones.ts` | I |
| `settings.lean` (`LeanId`) | `contracts/settings.ts` | H |

### Watched ground

`watchedTiles(state)` returns one byte of `WATCHED` flags a tile, memoized by tick and turn. It is a pure function of saved state: read it as often as you like, never write to it, never keep the buffer past the tick. If you change what it is made of inside a tick (move a Watch member, light a lantern) and read again before the tick ends, call `invalidateWatched`.

- **Now** (`WATCHED_NOW`: light, a crowd of 6 at a place, a Watch member out in the raid, a crewed tower): what a raider or the scout meets. P12A and P12C use this.
- **Tonight** (`WATCHED_TONIGHT`: light, a place that drew 12 visitors on the last closed evening, the Watch, a tower the Watch would crew): what the town expects of the evening ahead, for a judgment made before the benches fill. P12B's homes that stay in and its `darkDoor` gap use this, so a household's evening does not hinge on who happened to be sitting where at one tick.
- Light is the raids' own `litTiles` (the night settled last), so it reads the same by day: the overlay can show at noon where the town will have eyes at dusk.

### Master's calls beyond the brief

- **`LiveRaid.held` is saved** (optional, declared by P12.0). The brief says P12A saves nothing, but a place judged at 18:00 has to still be held at 23:00 for both seats and for a seat that joins mid-raid, and that judgment cannot be made again from the state later in the night. An optional field on the live raid is the smallest honest home for it.
- **A spared building stays dry**: the flood does not set `rt.flooded` on it, so it works through the flood.
- **The Threat overlay's wash is drawn by P12B**, which owns the overlays' lens rows; P12.0 delivers the data to the mirror.
- **P12D's raid case does not wait for P12A.** P12D writes `keptDoor` (a `RaidHeld` with id `door:<building id>`); P12A's raid start asks it and treats what it returns exactly as a held place. Neither track edits the other's file.

## Who owns what

Outside your paths: small, necessary edits only (a registry line, an export, an additive contract field), listed in your report.

| Track | Owns | Touches lightly |
| --- | --- | --- |
| P12A | `systems/raids/{run,grid}.ts` (held spots, the step cost, fright), `systems/defenses/index.ts` (the drain on held tiles), `systems/watch/overrides.ts` (`bellIndoors`), `view` of the raid (`RaidView.held`), the raid card's words, `tools/bench/src/raids.bench.ts` | `systems/residents` (folk who stay out) |
| P12B | `apps/client/src/ui/lenses.ts` (the overlays' rows), the Threat and Floodplain overlays' drawing incl. the watched wash, `ui/panels/Watch.tsx`, `view/season/threat.ts` (`pressureBand`), `systems/residents/evening.ts` (homes that stay in), `content/gaps.ts` and `systems/gaps` (`darkDoor`), `view/health.ts` (`gapClosable`) | `GAP_KINDS`, `GapKind`, `GapDef.from` |
| P12C | `systems/threats/pressure.ts` (the scout's judging, the two signs), a new `systems/threats/scout.ts`, `view/season/visitors.ts` (his walker, his footprints), the edition's and the Threat panel's words for him | `systems/raids/grid.ts` read only (ask P12A's planned path through an exported function; if you must export one from `run.ts` or `grid.ts`, add it at the end of the file and change nothing else there) |
| P12D | `systems/projects/turnout.ts` and a new `commands/turnOut.ts`, `systems/projects/override.ts` (the hands' day), `frostFields` in `systems/production/fields.ts` (covered tiles), the alert's button and its words, the turn-out's view and client panel | `systems/weather/index.ts` only if the frost needs it |
| P12F | `systems/weather/shelter.ts`, the silt in `flood` (`systems/weather/index.ts`) and its read in `cropGrowth` (`systems/production/fields.ts`), the forecast's exposed buildings (view and words), the Floodplain overlay's shelter reading (data only; coordinate drawing with P12B by adding a view field, not by editing its overlay code) | `content/nature.ts` (shelter points) |
| P12G | `systems/growth/trades.ts` (`place` term), `content` trades, the three trade pieces (content and art kits), `systems/economy/decorCost.ts`, `apps/client/src/input/catalog.ts`, `ui/panels/levelWords.ts`, `ui/peekWords.ts`, the Zones overlay's calling glyph, the edition's line | `hearth.unlocked` writers |
| P12H | `map/worldgen.ts`, a new `content/leans.ts`, `apps/client/src/app/title/{NewValley.tsx,actions.ts}` and the three-valleys picker, the fishery's catch reader, the landmarks (content, art), day visitors before a calling (`visitorPennies`, `view/season/visitors.ts` for their walkers) | `packages/protocol` if valley creation validates settings |
| P12E | `state.marks` writers (a new `systems/marks/`), the three memorial pieces, `content/townBook.ts` and `content/customTwists.ts` (anniversaries), the building card's mark line, the Town Book's anniversary pages | the three troubles' own files, one call each |
| P12I | `systems/carrier/`, `commands/carrier.ts` (`carrier.setFirst`), `view/zones` (`BalancesView.trade`), `ui/panels/Balances.tsx` (the trade tab), `systems/commissions` (asked-for goods), the retune | `tools/bench` (`npm run tune` table) |

P12C and P12H both add view-only walkers in `view/season/visitors.ts`: each adds its own function and its own id base, and one line where the frame is assembled.

## Checks that belong to everyone

- A valley with no lean and no P12 feature in play must behave as it did: the P12 fields are empty and every new rule is inert on empty.
- Peaceful valleys: the raid tracks (A, C, and D's raid case) stay silent.
- The dead-end hunt (`npm run audit -w @qoti/bench`) must not gain a flag from your track, solo included. A new command needs a button; a new wish, gap or hint must be meetable.
- Determinism in `packages/sim`: no `Math.random`, `Date`, timers, `Math.sin` and friends, no `**`, no object-key iteration; ids compared with `<`. A derived value memoized across ticks must key on everything it reads, or a seat that joins later reads something else.

## Settled at the merges

- **One `firstRaiderPath`** (`systems/raids/run.ts`): P12C's, which takes the side. P12A's copy was dropped at the merge.
- **The edition's shared list** (`view/evening.ts`, `extra`): each track pushes its lines there, in the order the edition leads with (the turn-out, the scout, the flood). P12B's kept-in line sits after the evening's count, where it reads best.
- **The nerve rule** (P12A): four units a tick is about a tenth of a point a crossing, so the brief's check (a holding square turns back two raiders) could not pass on the drain alone. A raider under `HELD_NERVE` (9 of 10) will not step onto holding ground, and the drain is the lantern's rate for each neighbor holding the spot. A fresh raider still crosses, so a holding square matters most beside the town's other defenses.
- **The held list is the night's record**: never emptied; what holds now is read from the record and the clock (places to 23:00, kept doors to the raid's end), and the result card reads the record.
- **The kept door** (P12D with P12A): the hands keep the door from dusk until the raid ends, not until midnight; the work spots are memoized by tick, turn, the raid and the scheduled raid's day. `test/p12d/doorHolds.test.ts` checks the two tracks together.
- **The bank** (P12F): a piece counts on a floodplain tile or a tile beside one, so reeds in the shallows count; wild trees do not count (many bank chunks would start at 100). About one floodplain chunk in eight has too little open bank for eight hedges; sandbags or reeds do it there. The Floodplain overlay's green was added by the master after P12B's merge (`render/overlayFloodDraw.ts`).
- **A hidden book needs a way in**: the toolbar test's `OPENERS` lists the turn-out card (it opens from the feed's line).
- **The carpenter is no trap** (P12G): on the bench seeds the autoplayer never stands a carpenter by Village rank, because the sawmill waits on the Water Wheel innovation and the autoplayer does not chase it. Every step is in reach at Hamlet rank, so the check was read as "can stand", and the locked settle's hover line names the first step still missing (`reachFirst` in `apps/client/src/input/catalog.ts`).
- **A trade's piece is paid from the town's whole stock** (P12G): storehouses first, then the makers' own shelves, then other stores (`systems/economy/decorCost.ts`), so the count the picker shows is the count the sim charges.
- **The picker** (P12H): no card is preselected, so founding without a pick gives a valley with no lean; the card's name has a class of its own (`tf-valley-card-name`; it shared the Continue card's and shrank it). The landmarks are skipped by the checks that ask every locked piece for an unlock or a path: they come with the valley.
- **A mark's lines are capped** (P12E): the first and the latest five (`MARK_LINES_KEPT`), since wolf nights come every winter. Its words spell out the dials (three tiles, six tiles, twelve, two years); `test/p12e/troubles.test.ts` pins the two together. Anniversaries live in `content.anniversaries`, never in `customs`, so nothing that counts the book's pages reads them.
- **Named asks come on top** (P12I): the first build drew an ask for a good asked for by name in place of an ordinary ask, which cost the river valley five commissions the autoplayer would have taken (it lets a food ask lapse unless the larder is very full) and a fifth of its folk by day 70. They are now drawn from a hash of their own on one offer day in two, one open at a time, beside the ordinary asks, which draw exactly as before. This was the cycle's one retune.
- **The inert snapshot** (P12I, `test/p12i/inert.snapshot.json`) was retaken at the merge on the build just before P12I (after P12G and P12E, which move the hashes), and the merged branch matches it.
- **The Balances book opens on Trade** (P12I): a player-facing default, kept; Families and Neighbors are one click away.
- **The tuned year, read at the end.** Village rank comes on the same day as before P12 on every bench seed (day 13 on willow and hazel), with no lean days. The town's size at day 70 is another matter: it swings by about a fifth with any change that shifts a run (willow reads 119, 132 and 156 folk with P12B's two rules switched off one at a time and together; hazel reads 98 to 103 through the same three), so one seed's day 70 says little. Over willow, hazel and oak the towns end about a sixth smaller than before P12 (337 folk against 405), half of which comes back with the stay-in rule and the dark door off: the dangers cost a town that never answers them, which is their point, and the autoplayer lights no lantern for a dark door.
- **The siting advisor asks the sim** (`tools/bench/src/advisors/siting.ts`): after its mirrored checks it runs the build command's own validator, so a refusal nobody mirrored sends it to the next spot. Oak's Hearth had sent one tavern the sim called cut off on 37 visits, which put the run past the decisions limit and failed the lanes test; the audit's stuck-command rule covers the class but had no run that long.
- **Budgets, read on a quiet machine**: the raid tick 0.08 ms of 0.5, lamp settling 3.4 to 4.0 ms of 5, evening planning 0.37 to 0.41 ms against 0.4 (as on `main`, 0.38 to 0.41), the growth night 1.86 to 2.03 ms against 2 (as on `main`, 1.95). One full run read five lines over at once (the two carrier lines, the growth night, evening planning at 0.48 and the lamplighters' walk), every one of them a line that sits at its budget here; the runs either side of it read them under. **The carrier's day reads over in some runs and the trade page is not why**: its budget is 0.5 ms, and in the bench's real order it reads either about 0.47 or about 0.65 ms from one run to the next, with the trade page and with the page switched off alike (three runs each way: 0.47, 0.66, 0.56 with it; 0.65, 0.47, 0.55 without). The bench times twenty calls of code the engine has run only forty times, and `22-quality.md` already says this line swings by half in the container and that a reference machine decides. The two full runs before the trade page happened to read low (0.44, 0.48) and the three after it high (0.63, 0.64, 0.65), which looked like a regression until the page was switched off in place. The page is built inside the visit, for `balances.updated`, and cost about 0.05 ms a visit there by its own timers; it is trimmed to about 0.03 (the visit's totals read from the end of the trade log, a good's standing worked out once, the kept days read only for a row that asks, no second pass for the limit; the page it returns is the same, checked reading for reading over three autoplayed towns). If the laptop reads over, the visit's own reports are where the room is (`emitMoney` builds the whole town view there, a sixth of the visit).
- **The player's chair, at the end**: played solo on the title's picker, the grown village (the Threat and Floodplain overlays, the Watch board, the Decor picker's "With a trade" shelf, the trade page, the Town Book) and the raid at dusk (the raid bar, the morning-after card, the mark on the storehouse door, the mended-gate plaque on its shelf). One finding of the cycle's own: the note under the three valleys said "a plain seed, no lean" beneath a card headed Plain. It says "an ordinary valley" now, and `picker.test.ts` keeps every lean's name out of the notes. One older line fixed in passing: a past order read "ran out of time. they were gracious about it." Not reached from the chair (no fixture forecasts trouble a day ahead, and none has a mark two years old): the turn-out card with an offer on it, and an anniversary's page at the back of the Town Book. Both rest on their tracks' tests and screenshots.
- **Oak pays the bank back under its line** (`tools/bench/src/advisors/money.ts`): with the siting advisor fixed, oak's Village run ended 30 coins past its credit line (2,250 owed on a line of 2,220). Nothing was borrowed past it: the treasury held less than the season's interest at two season ends, and interest the treasury cannot pay is added to the loan. The Ledger's autoplayer only repaid above 500 coins, which oak never holds. It now pays the loan back a little under the line whenever the purse holds the difference. Oak rode its line before the cycle too (94% of it on day 70 at the build before P12).
- **End to end**: 101 specs, 96 passed, 3 skipped as on `main`, 2 failed in the full run and both were the master's doing (a source file edited under the dev server reloaded one page mid-spec; a second browser was open during the other). Alone, the season pages spec passes. The two-seat spec's "a cottage is visible to the other seat within 250 ms" reads 925 ms in this container and 867 ms at the build before P12, so it is the machine (software rendering on four cores), not the cycle; it wants a run on CI.

