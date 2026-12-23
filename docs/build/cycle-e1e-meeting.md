# E1E: The town meeting, and what bends the rules

**Branch**: `cycle/e1e-meeting` from the hub. **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 5 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

Two people you know want opposite things, both have a point, and you have been dealt the side you would not have picked. After ten seasons your town has ten customs nobody else's has, and you remember arguing about every one of them.

## First: what bends the rules (commit and push this part before the rest; two other tracks wait on it)

`packages/content/src/effects.ts` names eighteen keys. For each, find the one place its rule is decided and read it there (`bend` or `townEffect`), so that with nothing in force every number is exactly what it was. Percent keys are of the rule's own amount; the point keys add. Where a rule is spread over several places, bend it where it is summed. Not one system may learn whose doing an effect is. A test for every key: neutral at zero, moved the right way and by the right amount at plus and minus, clamped when stacked; and the golden year untouched. Say in your As built where each is read. If a key turns out to be the wrong lever, say so and change it (nobody else has used it yet); if a petition needs one more, add it.

## Then the meeting

Read first: `systems/stories/` and `systems/marks/` (how something is posted, how a letter goes out), `systems/residents/{traits,api}.ts` (moods, traits, bonds), `systems/townbook/`, `ui/panels/TownBook.tsx`, `content/{traits,customs? in townBook,stories}.ts`, `render/layers/{projects,musicians}.ts` (how folk are made to stand about), `docs/spec/11-residents.md` (Folk, Traits), `12-hearth.md` (voices).

1. **The petitions** (`content/petitions.ts`): the spec's fourteen (more if they come). Each side: who would bring it (by trait, trade, stage or street, two hearts at least), what they ask in their own words (three wordings), what it gives and what it costs (effects by key, or a flag a system reads if nothing else will do: say which), what is seen to change, six facts it could argue with. A petition needs its needs met by the town (no hens without a farm, no orchard without one); a town always has at least one it could hear.
2. **The facts** (`systems/meeting/facts.ts`): real numbers from the state on the morning it is posted. "Eleven people went home by the lane after ten last night." Each fact is a reader and three wordings, and says nothing when its number is dull. This is what makes the argument a good one: spend time here.
3. **The rules** (`systems/meeting/`): posted, heard, dealt crosswise by lens, hands, sealed in the command that brings them together, put off, never twice; the loser's three days; a memory at the meeting place (`remember`); the Chronicle; the letter that introduces the first one; solo and a partner away as the spec has it.
4. **On screen**: a petition nailed to a board (two sheets, two hands of handwriting, the two faces); your brief, held close, that the other cannot see; two hands on the table and a seal that comes down when they meet; the board by the Town Hall with the season's petition on it and the folk outside while the hall is open. *Settled at the meeting* in the Town Book, a page with every custom, who asked, who lost, both your names.
5. **The town shows it**: each custom changes something you can see (`visible`): shutters close at nine, the band plays on, hens in the lane, washing across the street, a stone laid by the oak. Do these with what the renderer has (an existing layer, a flag, a piece) and keep each small; V8 owns trees and water, so if a custom needs those, ask in your report.

## Acceptance

- The effects' tests; a test that runs forty seasons of meetings on three grown towns with either side winning at random and shows the money invariant, no famine, no departures wave, and every custom reachable; a test that every petition's two sides are of a weight (neither is the obvious answer: write down why).
- A pair, a pair with one away, and solo, each tested through commands.
- Pictures of the board, the brief, the seal, the Town Book page, four customs seen in the street.
- Spec 23 (5 and Shared machinery) and `12-hearth.md` (the Town Book) say what is built.

## As built

### What bends the rules

Twenty keys (the eighteen, and two the petitions need: `prices`, how far prices stray from what a thing usually costs, and `snow`, how much lying snow slows everybody). Each is read in one place; with nothing in force every number is what it was (the golden year replays to the same hash, `7d057b3ae2429df1`, before and after).

| Key | Read in | What it moves |
|---|---|---|
| arrivals | `residents/lifecycle.ts` `arrivals` | families in a wave (never past the homes standing empty; never the founders) |
| building | `construction/index.ts` `workUnits`, `repair` | a builder's work a tick, by twentieths |
| candles | `supplies/pieces.ts` `candlesFor`, `lanternsFor` | the settling, the carrier's shopping, a place's card, the gaps' words |
| carting | `movement/factors.ts` `haulTicks` | carts, and porters on a task with their barrows |
| crops | `production/crops.ts` `cropPace` (gardens, orchards, hives), `grows` (a field, tile by tile) | a grain farm's crew tends every tile it has, so its power would ripen nothing sooner: the growth is bent itself |
| draw | `places/draw.ts` through `placeEffect` | everywhere, or where the effect says |
| festival | `festivals/score.ts` | points on the score |
| firewood | `warmth/index.ts` `fireAsks`; `seasons/stores.ts` `firewoodADay` for the marks, the lodge, the job rule and the carrier | a log more or less in some homes; a home asked for none is not cold |
| friendship | `residents/friends.ts` `befriend` | every meeting in town comes through it |
| guests | `tourism/arrivals.ts` `arrivalsToday` | |
| making | `production/crops.ts` `workshopPace` | craft methods, a master's lane too |
| mood | `residents/needs.ts` `computeMood` | a line in the inspector ("How things are done here") |
| noise | `hearth/charm/compute.ts` | points where a workshop, a street or a cart is heard at all; a meadow stays quiet |
| prices | `market/index.ts` `updatePrices` | how far the price curve swings |
| snow | `weather/effects.ts` `snowWalk` | |
| threat | `threats/pressure.ts` `dailyGain` | |
| treats | `market/balances.ts` `treatsWanted` | a household's want and the town's use |
| trees | `trees/index.ts` | some saplings two stages a step, or none |
| upkeep | `economy/dial.ts` `upkeepPennies` | |
| wildlife | `nature/wildlife.ts` `rollSightings` | |

For whoever fills a source next: answer the same list object while nothing has changed (the sum is then a comparison a tick), and call `effectsChanged(state, moved)` from the command or the system that changes what is in force, with the effects that came or went. `withEffects(list, fn)` puts effects in force for a test. `test/effects/readers.test.ts` holds every key to its amount, both ways and stacked; a new key without a reading there does not compile.
