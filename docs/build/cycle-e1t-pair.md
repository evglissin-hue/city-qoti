# E1T: A pair at the table

**Branch**: `cycle/e1t-pair` from the hub, once most of the wave has landed. **Spec**: `docs/spec/23-two-at-the-table.md` whole. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

Before the owner plays it, two tireless players have: three years on many seeds, in every kind of company, touching everything in this wave every day, looking for the place where a person would get stuck, bored or cheated.

## Read first

`docs/spec/31-parallel-development.md` (Dead-end hunt), `docs/spec/22-quality.md` (The lanes test, budgets); `tools/bench/src/{autoplay,planner,audit,lanes,goldenYear,outcomes,decisions}.ts`, `advisors/`, `packages/sim/src/view/health*.ts` (`HealthWatch`).

## Build

1. **The pair** (`tools/bench/src/pair/`): on top of the autoplayer, two seats that play the wave through commands alone, each knowing only what its own screen would show: they draft (by a taste, by a seed), lay and walk a way most evenings and notice what is there, put right what they noticed, argue and seal, find clues, talk (the only thing they share outside the state is what they have found), ask, choose, do every act that takes two, build so as to answer the land or not to. Company as options: both; one away for a season, or every other day; solo; both in one lens; one who never does any of it; one who does everything wrong. Off by default, so the autoplayer's own tables and the golden year stay what they are.
2. **The hunt** (`audit.ts`, `HealthWatch`): a check for each class the spec's acceptance names, and any you think of while watching: a line on the card nobody can meet or that stays past a week; a day with no line in a lane; a riddle that opens unfair, cannot be found out, or strands its culprit; a card whose undertaking could never be brought off that season; a petition nobody could bring, a custom with nothing to see; a place that loses its memories without having moved; a walk that cannot be left, or ends in a wall; something that takes two whose moment never comes in three years; a turn of the valley that cuts anybody off; a stand-in who is not there.
3. **What it does to the town**: tables of coins, mood, evenings, growth, hearts, hunger and departures with the pair playing all of it against the autoplayer alone, on the bench's seeds, a village year and a town year. The wave should make a town a little warmer and no richer: say where it does not, and what number to turn.
4. **How often**: for a year on five seeds, how many of each thing a pair meets in a season (asks stamped, memories, sights by kind, petitions, riddles solved and by which day, undertakings brought off, turns). Too many of anything is a chore and too few is a rumor: propose the numbers.
5. **Cost**: bench lines for each new system at village and town size, asleep and awake, with budgets.
6. Fix what is plainly a slip in the other tracks' code as you find it (small, with a test); report the rest with the seed, the day and the way to see it.

## Acceptance

The pair plays three years on five seeds in each company with no flag left unexplained; hashes the same in two runs and across a save in the middle; the tables in As built; `npm run audit`, `npm run lanes` and the golden year as before.

## As built

*(Written as it goes; the last section says what is still open.)*

**The pair** (`tools/bench/src/pair/`, `npm run pair -w @qoti/bench -- [seed or save.qoti] [days] [company]`): two seats on top of the autoplayer (`AutoplayOptions.pair`), who play by commands alone. `company.ts` says who they are and when they are in: both, one away a season in three, one away every other day, solo, both in one lens, one who ignores all of it, one who gets everything wrong, and `nobody` (two seats that touch none of it). `cardPlay`, `walking`, `drafting`, `arguing`, `riddling` and `duetting` are how they play each feature, going by what their own screen shows: a sight within seven steps, their own half of the clues and what the other has told them of an evening, their own cards. `duetHands.ts` is a pair of hands with human timing and a wire between them. `diary.ts` counts what they met; `run.ts` prints it by season with how the town did, and a `ROW {...}` line of JSON for the tables. `PAIR_SET=KEEPSAKES.draw=0,WALK.days=4` turns numbers of the content's for one run (`numbers.ts`). The card's follower knows the walk's, the duets' and the valley's asks.

**The hunt** (`packages/sim/src/view/healthTable.ts`, in `HealthWatch`, so every audit has it): card-lies, lane-empty, riddle-unopened, riddle-astray, undertaking-lost, draft-stuck, petition-nobody, memory-lost, walk-endless, act-shut, stand-in-gone, turn-cut-off, beside the riddle-unsolvable that was there; a test a kind (`test/health/table.test.ts`).

### Memories do not slow a town

Forty seeds, sixty days each, the autoplayer alone:

| Forty towns | People | Out of 100 | Evening | Mood | Hearts | Put by |
|---|---|---|---|---|---|---|
| As it is (3 of draw a memory, told twice over) | 162.3 ± 6.5 | 60.2 ± 0.7 | 57.1 ± 0.9 | 85.8 | 379 | 630 |
| Told, and no draw | 163.8 ± 6.9 | 59.8 ± 0.9 | 56.3 ± 1.1 | 85.4 | 373 | 642 |
| Neither | 164.6 ± 6.2 | 58.9 ± 1.0 | 54.4 ± 1.0 | 85.1 | 377 | 710 |

Birch, hazel and oak were chance: any change at all sends a bench town down another road, and the roads differ by a quarter either way (the standard deviation of one town is 41 people). Memories make an evening 2.7 points better and cost nobody a neighbor. The number stays at 3.

### What the pair found, so far

| What | Seen | Now |
|---|---|---|
| A loud supper asked for what nobody could do: no hedge fits by most doors and quiet hours move one door in twelve | every seed; 363 of 373 noticed were let go | only noticed where three hedges at most, with room for them, bring the noise under what anybody minds; the card counts them and stamps them (12 of 12 since) |
| A quiet place, a bare street and somebody alone were noticed with no room for the cure (OCCUPIED, 1,131 tries) | every seed | noticed only with room for it; a quiet place is seen to with two kind things by it |
| The lantern lay on the table while the first days guide was out, and what was noticed then was on nobody's card | any new valley, day 1, 16:00 | no walk before there is a card |
| The bell tower's moment never came in three years: nobody in a peaceful valley has a reason to build one | 56 of 58 runs | the card asks for a tower when there is nothing else to raise |
| A plate with no room within four tiles was no plate at all | birch, day 44, the frame | looked for ten tiles off |
| Whoever was out on the walk saw no invitation to the other end of what takes two | any evening | it is let down over the street too, and taking it goes home first |

Undertakings, second year, 20 mornings on six seeds, each card played three ways from one morning (`pair/cards.ts`: let alone, with plain hands, with the same hands and 600 coins): the first table is in this branch's history and the last one goes here when the numbers are turned.
