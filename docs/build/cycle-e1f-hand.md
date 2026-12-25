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

## As built (2026-12-23)

What it is and how it plays is in `docs/spec/23-two-at-the-table.md`, 6. What follows is where things are, where it differs from the brief, and what a season of each card came to.

**Where things are**

- The deck: `packages/content/src/undertakings{Hearth,Ledger,Town}.ts`, thirty-nine cards in three lanes; what a field is for and the suits are in `undertakings.ts`, what is said outside the cards in `undertakingsChronicle.ts`.
- The sim: `packages/sim/src/systems/hand/`. `draft.ts` deals and passes, `sides.ts` knows who sits where, `taste.ts` plays an empty chair, `season.ts` turns the two over, counts and judges, `leave.ts` gives what is left behind, `names.ts` names the season. A card's own rule is a file in `rules/`, one line in its index; what needs more than a number bends through a term (`seasonTerm` in `api.ts`) in the system that has the thing in hand: lamps, lie-ins, the pot, the purse, the road, wishes.
- The screen: `apps/client/src/ui/hand/`. `CardTable.tsx` is the table, `poses.ts` where each card lies and `useTable.ts` how it gets there, `paintings.ts` thirty-nine small paintings in the pictograms' brush, `SeasonLines.tsx` the two on the go in the almanac, `onTheTable.tsx` the fan beside the day's card.
- The bench: `npm run undertakings -w @qoti/bench -- <village.qoti> [card ...]` plays a season of each card on a grown village and prints what it did; `UNDERTAKINGS_HELP=1` puts two pairs of hands on it that do what somebody who had read the card would do (`undertakingsHands.ts`).

**What differs from the brief**

- *The seed list was a list.* Twenty-odd of its thirty made it, some under a better name; the rest are the ones that came up while the rules were written, because a rule that already existed wanted a card (the goose, the marrow, the honest pound, the season nobody was home by ten).
- *A card is only dealt where it can be brought off.* Each rule's `ask` looks at the town first and sets its own target; a card with nothing to stand on (ice with no homes near it, players with no stage) is not in the drawer that morning. Early Ice was never dealt to either of the bench's villages for that reason.
- *Nobody waits, and nobody is hurried.* The cards lie there all the first day, with the clock stopped or not. On the second morning a resident takes the chair of a seat that is not here (sooner if whoever is here asks them to) and by noon has played whatever is still unplayed, by a taste of their own and with a line to say about it. A seat that comes back finds its hand as it stands and plays on.
- *The two together.* Two that share a suit make one name and leave a second thing behind; two that do not, share a sentence.
- *The Players* asked for a full house, and a well-run evening round gave them one without anybody lifting a hand. They ask for benches put out for them now.

**What a season of each came to** (two grown villages of about 190 and 230 folk, the season each card fits, against the same season with no card; "helped" is the bench's two pairs of hands, which are diligent and not clever)

| Card | Left alone | Helped | Coins | Mood | Out of an evening | Evening score | Friendships | Folk |
|---|---|---|---|---|---|---|---|---|
| A Day Off in the Middle | 0 of 2 | 2 of 2 | -88 | +1.6 | +6 | +2.0 | 0 | -6 |
| A Dry Summer | 0 of 2 | 2 of 2 | -47 | +0.1 | +4 | +2.7 | 0 | +2 |
| A Good Strong Wind | 1 of 2 | 1 of 2 | +4 | -0.4 | 0 | -4.3 | +1 | +1 |
| A Season in the Hedges | 0 of 2 | 2 of 2 | -50 | -0.2 | +1 | +0.2 | 0 | +4 |
| A Season of Soup | 0 of 2 | 2 of 2 | -170 | -4.7 | +2 | +1.1 | +1 | +3 |
| A Swarm in Town | 0 of 2 | 2 of 2 | -25 | -0.1 | 0 | -0.4 | -2 | +2 |
| A Wager with Millhaven | 0 of 2 | 1 of 2 | -60 | 0 | 0 | 0 | 0 | 0 |
| An Old Debt | 0 of 2 | 2 of 2 | -94 | -0.1 | 0 | +0.1 | -2 | 0 |
| Ask Nicely | 0 of 2 | 1 of 2 | -9 | -0.8 | 0 | -0.1 | -2 | +2 |
| Everybody's Wedding | 0 of 2 | 2 of 2 | +14 | +0.3 | +2 | +0.5 | +6 | -1 |
| Home at Ten | 0 of 2 | 0 of 2 | -119 | 0 | +10 | +2.0 | -3 | -2 |
| Lanterns Out | 0 of 2 | 1 of 2 | +36 | +0.1 | +2 | +1.1 | 0 | -2 |
| No Wheels in the Old Streets | 1 of 2 | 1 of 2 | -63 | +0.1 | +2 | +5.9 | -2 | -2 |
| Nobody Stands | 0 of 2 | 2 of 2 | -26 | -0.1 | -6 | -4.4 | +5 | -2 |
| Nothing Bought In | 0 of 2 | 0 of 2 | +147 | 0 | +2 | 0 | +2 | +2 |
| One Pudding Between Us | 0 of 2 | 1 of 2 | -92 | +0.1 | +2 | 0 | +2 | -1 |
| One Roof This Winter | 0 of 2 | 0 of 2 | -152 | -3.8 | +4 | +3.6 | +4 | +2 |
| Open Doors | 0 of 2 | 2 of 2 | +25 | +0.6 | -3 | +4.6 | +6 | +2 |
| Raise the Roof | 0 of 2 | 0 of 2 | -77 | -0.1 | +2 | -1.4 | -1 | -3 |
| Somebody Saw Something | 0 of 2 | 0 of 2 | +12 | +0.3 | +1 | +0.2 | +13 | 0 |
| The Big Plant | 0 of 2 | 0 of 2 | -8 | +2.5 | 0 | -0.9 | -2 | +2 |
| The Children's Parliament | 0 of 2 | 2 of 2 | +34 | +4.4 | +1 | +1.9 | -2 | -2 |
| The Fair on the Hill Road | 0 of 2 | 1 of 2 | +8 | 0 | +2 | +0.1 | +2 | +2 |
| The Goose Is Mayor | 0 of 2 | 1 of 2 | -14 | -0.1 | 0 | +0.5 | 0 | 0 |
| The Honest Pound | 0 of 2 | 0 of 2 | +114 | -0.6 | 0 | +0.3 | +1 | +2 |
| The Lamplighter's Holiday | 1 of 2 | 0 of 2 | +6 | -0.1 | 0 | -0.6 | -1 | 0 |
| The Last of the Apples | 0 of 2 | 1 of 2 | -56 | +0.2 | +2 | -0.1 | +2 | -4 |
| The Long Story | 0 of 2 | 0 of 2 | -2 | 0 | +2 | -1.1 | -1 | 0 |
| The Marrow | 0 of 2 | 2 of 2 | -98 | -0.2 | +1 | 0 | -2 | -1 |
| The Night Market | 0 of 2 | 0 of 2 | +115 | -0.4 | 0 | -2.8 | +2 | 0 |
| The Pass, Closed by Choice | 0 of 2 | 0 of 2 | -90 | +0.2 | +2 | -0.3 | +18 | -4 |
| The Players Are Coming | 0 of 2 | 2 of 2 | -53 | 0 | +2 | +1.5 | +1 | -3 |
| The River's Turn | 0 of 2 | 1 of 2 | +8 | -0.1 | +4 | +2.4 | -2 | +2 |
| The Sledge Road | 0 of 2 | 2 of 2 | -50 | -0.3 | +4 | +2.2 | +1 | +4 |
| The Top End and the Bottom End | 0 of 2 | 0 of 2 | -52 | +0.4 | +4 | +6.8 | 0 | -2 |
| The Writer from the City | 0 of 2 | 1 of 2 | -18 | -0.2 | +3 | +0.7 | +2 | 0 |
| Tools Down at Four | 0 of 2 | 1 of 2 | -236 | +5.8 | +18 | +8.1 | -2 | -3 |
| Wet Paint | 0 of 2 | 2 of 2 | -9 | 0 | +1 | +1.6 | 0 | 0 |

Read it so: a card nobody touches should be missed and a card two people care about should be within reach. Left alone, seventy-three of the seventy-six were missed; No Wheels, a Strong Wind and the Lamplighter's Holiday were each kept once, by a town that happened to be the right shape for it. With help, twenty-six of the thirty-eight were brought off in one of the two towns at least, eight more came within a step or two (the avenue at 21 of 25, the closed pass at five parts of six), and four never came near: the ghost, the long story, one roof and the two ends. (The rows of the Honest Pound and the two ends are from before their last tuning: neither is dealt to these two towns in those seasons any more.) Those want wits and not diligence; the pair of `cycle-e1t-pair.md` is to say whether a person could, and their numbers go down if not. The deal has sixteen cards to choose from in those towns' winter and thirty in their autumn. No card brought hunger or a leaving worth the name: at the worst eight people went to bed hungry on one evening of a season (seven without any card) and four left in it (two without).

**What I would do next**

- A card for a Town: the deck was tuned on Villages, and the evening's crowds triple.
- Winter has nineteen cards and summer twenty-seven. In a valley's fourth winter somebody will meet an old friend.
