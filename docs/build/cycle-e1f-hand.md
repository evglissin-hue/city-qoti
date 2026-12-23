# E1F: A hand of undertakings

**Branch**: `cycle/e1f-hand` from the hub (after E1E's part one). **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 6 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

The first morning of every season is a card game for two that takes two minutes, and the season you play afterward is one nobody else has had.

## Read first

`docs/spec/14-challenge.md` (Seasons, Weather), `12-hearth.md` (Festivals, twists), `19-evenings.md`; `packages/content/src/{seasons,festivals,customTwists,effects}.ts`; `packages/sim/src/systems/{seasons,festivals,growth,carrier,tourism,threats}/`, `systems/effects/api.ts`, `view/season/`, `conditions/` (counts you can use for goals); client `ui/panels/{SeasonCard,Festival}.tsx`, `ui/{seasons,cards}.ts`.

## Build

1. **The deck** (`content/undertakings.ts`): thirty cards at least, so four seasons never repeat and every season has a dozen that fit. A card: its name, the two halves of a season's name it can give ("The Dry Summer", "of the Traveling Players"), the seasons it fits, its needs, how it bends the season (town effects, and where it needs more, a rule of its own in `systems/hand/rules/`, one file each: the players who come and want beds, the streets with no carts, the nights with no lamps, the pass closed by choice, the open doors), what is undertaken with a count to watch, what it leaves behind, its tags, its lane. The good edge and the awkward edge both have to be felt within a day. No card is a chore list, and none can be done by ignoring it. Seed list: a dry summer; no carts in the old streets; the players are coming; everybody's wedding; a season in the hedges (first sightings); lanterns out (three dark nights for the stars); open doors; the long table; a lean cart (nothing bought in); the great clear-up; music in the lanes; the apprentices' season; a wager with Millhaven; an early supper (work stops at four); the big plant; the strangers' bench (newcomers); letters home; the river's season; a season of soup; the lamplighter's holiday; the hill fair; a barn a week; the honest pound (no treats on tick); the children's parliament; bees; the quiet season; a debt called in; the ghost story; the snow roads; the last of the apples.
2. **The draft** (`systems/hand/draft.ts`): the spec's rounds; dealt fair; passes and picks through `hand.keep` and `hand.lay` while the clock is stopped or not; the stand-in at the table (solo, away, or after 06:00 on day 2), who chooses by a taste of their own (traits) and says why in a line; reconnecting in the middle; both seats choosing at once.
3. **The season** (`systems/hand/season.ts`): the name, the pairing, the counts read hourly, the judgment on the last evening after the festival, what is left behind, the Chronicle, the memory where there is a place for it, the line on the season card and in the season report, `effects.ts`.
4. **On screen**: a real table with real cards: thirty small paintings (made from the pictograms' own brush: `ui/icons.tsx` layers, larger; no two alike), printed names, a lane's edge. Yours in your hand, your partner's backs across the table, the pass across, your three kept, one laid face down, the turn-over together with the season's name lettered above. Playable by mouse and keys, quick, with a small sound to each thing. The other player's choosing is seen (a card lifts from their fan). It waits in the post like the season card and never takes the screen by itself.
5. **The two on the go**: they stand on the season card and one click from the clock, with their counts; `systems/table/asks/hand.ts` puts them on the day's card for *both*.

## Acceptance

- Unit tests: the draft in every order of play, fairness over a thousand deals, every card's rule and goal brought off and missed (a test a card), the clamp when both bend one key, solo and away.
- Runs: each card on two grown villages for its season, with nobody helping: no famine, no exodus, the money invariant; a table of what each does to coins, mood, evenings and growth against no card, in As built, and none worth always taking or never taking.
- Pictures: the hand, the pass, the turn-over, ten cards large, the season card with a name on it, by day and lamplight, solo and pair.
- Spec 23 (6) and `14-challenge.md` (Seasons) say what is built.
