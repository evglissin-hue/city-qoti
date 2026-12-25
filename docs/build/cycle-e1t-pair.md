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

**The pair** (`tools/bench/src/pair/`, `npm run pair -w @qoti/bench -- [seed or save.qoti] [days] [company]`): two seats on top of the autoplayer (`AutoplayOptions.pair`), Ada in the first and Bo in the second, who play by commands alone. `company.ts` says who they are and when they are in: both, one away a season in three, one in every other day, solo, both in one lens, one who ignores all of it, one who gets everything wrong, and `nobody` (two seats that touch none of it). `cardPlay`, `walking`, `drafting`, `arguing`, `riddling` and `duetting` are how they play each feature, going by what their own screen shows: a sight within seven steps, their own half of the clues and what the other has told them of an evening, their own cards. What a season's cards have them set or leave alone the autoplayer beside them may not undo (`Hamlet.holds`). `duetHands.ts` is a pair of hands with human timing and a wire between them. `diary.ts` counts what they met and whose hands were on it; `run.ts` prints it by season with how the town did, and a `ROW {...}` line of JSON for the tables. `PAIR_SET=KEEPSAKES.draw=0,WALK.days=4` turns numbers of the content's for one run (`numbers.ts`). `cards.ts` plays every undertaking of a season from one morning, let alone and helped, in a town of the autoplayer's or one the pair has played (`PAIR_TOWN=both`); `turns.ts` plays a year with and without each of the valley's three. Under them the card's follower (`cardFollower.ts`) learned the walk's, the duets' and the valley's asks, and to build a bridge.

**The hunt** (`packages/sim/src/view/healthTable.ts`, in `HealthWatch`, so every audit has it): card-lies, lane-empty, riddle-unopened, riddle-astray, undertaking-lost, draft-stuck, petition-nobody, memory-lost, walk-endless, act-shut, stand-in-gone, turn-cut-off, beside the riddle-unsolvable that was there; a test a kind (`test/health/table.test.ts`). The pair adds what only a player sees: a line that does not fit its card or speaks to two where one lives (`card-words`), clues that point at the wrong person, an act that leaves no plate or will not end, a brief with fewer than three facts. `pair.long.test.ts` plays every company for two seasons of a grown village, and one of them again, and again from a save in the middle: the same hash each time.

### The doubts that were handed over

| Doubt | Settled |
|---|---|
| A town with memories may grow less | It does not. Forty towns each way, below. The draw stays at 3 |
| Four undertakings were never near, for nobody and for somebody | No pair could: their numbers asked for more than the town has. Twenty cards are turned, four are only asked where they can be done, and all thirty-nine have now been brought off |
| The valley's turn cost a town ten folk in one twin | Chance. Thirty-one autumns beside a twin whose valley kept still: 0.3 folk more, give or take 1.8, by the end of the next summer; purse, mood, hunger and cold the same |
| Is every third of it met within three years | Yes: the river, the wood and the hill each moved in every run of three years, and thirteen of the fifteen turns came. The overgrown path and the slip never did (0 of 144 winters): both want a path nobody walks, and a bench town has none. A garden path laid for looks is one |
| Does each of the five moments come in three years, in every company | The oak, the lamps and the frame do. The bells never did (56 of 58 runs) and do now in most valleys: the card asks the two of them for a tower. The bridge still waits for somebody to build one, below |
| Nobody out walking sees an invitation | They do now, and taking it goes home first |
| Taking up a plate or the oak beside a remembered place asks twice | One question, with what happened there written under it |
| The riddle's search at 2,000 residents | On GitHub's machine 22 ms for the first look, once a season, and 31 on the slowest one we met (19 at an ordinary host's speed, budget 25), and 3 to 5 after it; in a town of 450 the heaviest is 10. It has a budget and a bench line |
| Does the new card crowd out "cleared on many an evening" | No, the follower was only ignorant of the walk, the duets and the valley: taught, it clears the table on more than a third of evenings again |
| The recordings | Recorded again. Folk go where something has happened and tell each other of it, so the golden year is another from its eighth day; with both undone it is the old one up to the day the valley's own turns joined it, and so is the pinned season, to the last hash |

### Memories do not slow a town

Forty seeds, sixty days each, the autoplayer alone:

| Forty towns | People | Out of 100 | Evening | Mood | Hearts | Put by |
|---|---|---|---|---|---|---|
| As it is (3 of draw a memory, told twice over) | 162.3 ± 6.5 | 60.2 ± 0.7 | 57.1 ± 0.9 | 85.8 | 379 | 630 |
| Told, and no draw | 163.8 ± 6.9 | 59.8 ± 0.9 | 56.3 ± 1.1 | 85.4 | 373 | 642 |
| Neither | 164.6 ± 6.2 | 58.9 ± 1.0 | 54.4 ± 1.0 | 85.1 | 377 | 710 |

Birch, hazel and oak were chance: any change at all sends a bench town down another road, and the roads differ by a quarter either way (the standard deviation of one town is 41 people). Memories make an evening 2.7 points better and cost nobody a neighbor.

### What the pair tripped over, and what became of it

| What | Seen | Now |
|---|---|---|
| Whoever walks every evening had nothing for the two of them on the card: the morning after a walk held what was noticed and no more, so no petition, no undertaking, nothing that takes two | 416 of 504 mornings on eight seeds; a line for both on one in six | the line for both is still the town's (`TABLE.afterWalk`): on 94 mornings of 100 |
| The same mornings never said that the firewood was going, and homes woke cold in the third winter | 17 of 64 runs, up to 199 home-nights, and none without the table; undertakings leave a third less wood cut in summer | what has a day on it (`TABLE.overWalk`) is said on a walk's morning too, one line to a lane; and in winter the card sends the Ledger to the cart (Fuel on Always) and not to a lodge that would fell its first tree in spring. Cold third winters since: 2 of 72 played, 0 of 16 with no table |
| An undertaking's edge was worth nothing where it was most wanted: in a town that has been played for years the best places all stand at 100, the draw stops there, and "where it sits draws 15 more" drew nobody | nine cards brought off about once in ten by the pair, in its own years | what a card, a custom or the valley bends counts past 100 when folk choose where to go (`placePull`), and off an evening's score as before |
| A loud supper asked for what nobody could do: no hedge fits by most doors and quiet hours move one door in twelve | every seed; 363 of 373 noticed were let go | only noticed where three hedges at most, with room for them, bring the noise under what anybody minds; the card counts them and stamps them (12 of 12 since) |
| A quiet place, a bare street and somebody alone were noticed with no room for the cure | every seed, 1,131 tries refused | noticed only with room for it; a quiet place is seen to with two kind things by it |
| Undertakings nobody could bring off, and one anybody could | twelve cards done once in twenty tries or never, helped or not | the table below |
| Undertakings asked of the wrong town: lit lamps where there was not a candle, a story where nobody gathers, one warm roof where the taverns stand empty, the ice of those who live up the hill | willow and fern; willow; oak and fern; every winter | only dealt where they could be done (`hand/rules`, `cards.test.ts`) |
| Nothing Bought In was lost on its first morning, and wanted five full shelves of a town that is always building | birch, day 48; 1 of 65 brought off | asked with two days of food in store, not one and a half, and for four shelves of the five |
| A pond could be dug across the last way to a door: of everything a player lays, only `terrain.pond` did not answer `CUT_OFF`, and two undertakings and the guide ask for ponds | maple, day 34 to 36, in three companies: a herbalist's, an apiary's, a garden bed's | it answers as a hedge does (`pondShutsDoor`), and the tool says so before the click |
| Telling a riddle put a wishing well in the only way to the herbalist's door | birch, day 45 | what telling leaves is held to the rule every player's piece is (`decorShutsDoor`) |
| The river took the step in front of a fishery built after its ground was marked | juniper, day 69 | no doorstep is ever taken, whenever the door came |
| The wood laid its giant down, "a very good seat", on the far bank with no bridge | juniper, day 46, and one valley in six | only where the town can walk to it, and every gift with a seat in it is held to that (`test/wilds/safety.ts`) |
| A riddle picked over an empty house that was let the same evening was never heard of, and the season had none | four of the 80 played valleys had a season with no riddle for it, and nobody said why | it makes way for another, looked for the same evening while the season has room (`RIDDLE.latest`) |
| The bells never came: nobody in a peaceful valley has a reason to build a tower | 56 of 58 runs | the card asks the two of them for one |
| A plate with no room within four tiles was no plate at all | birch, day 44, the frame | looked for ten tiles off |
| The lantern lay on the table while the first days guide was out, and what was noticed then was on nobody's card | any new valley, day 1, 16:00 | no walk before there is a card |
| Whoever was out on the walk saw no invitation to the other end of what takes two | any evening | it is let down over the street too, and taking it goes home first |
| Taking up a plate or the oak where something had happened asked two questions, one after the other | any valley | one question (`duetGuard.ts`) |
| Lines too long for the card with the names a town really has: the bells, the bridge, the lamps, an idle or an empty shop, a loud one, an undertaking with four thin shelves, the riddle's choice, "The Tree Place on Upper Well Walk (the second)" | eight wordings | shortened, a place goes by its short name where there is no room for the long one, and each kind of line is held to the longest names there are |
| The deal at six in a city of 2,000 took half a second | the bench's city | a quarter of that: what is near what is worked out once |

### Undertakings, before and after

Before: each played from the first morning of a season, by a plain pair of hands that does what the card says, in 36 mornings of the autoplayer's villages. Now: the same hands in towns the pair has played for two and three years, let alone and helped, and then the pair itself in its own three years, with the card, the walks and everything else to see to as well.

| Undertaking | What was turned | Helped, before | Now: let alone | Now: helped | Now: in their own years |
|---|---|---|---|---|---|
| Early Ice | percent 22 to 15, least 12 to 3 | 0 of 3 | 1 of 4 | 1 of 4 | 5 of 29 |
| One Pudding Between Us | percent 32 to 18, least 18 to 12 | 6 of 8 | 6 of 7 | 6 of 7 | 3 of 15 |
| The Top End and the Bottom End | percent 25 to 75, least 20 to 60, apart 2 to 1, ahead 6 to 3 | 2 of 12 | 1 of 20 | 3 of 20 | 5 of 23 |
| The Writer from the City | words 8 to 7 | 7 of 19 | - | - | 7 of 31 |
| Somebody Saw Something | shun -8 to -5, percent 45 to 22, least 5 to 3 | 4 of 18 | 3 of 22 | 4 of 22 | 22 of 94 |
| Lanterns Out | percent 16 to 7, least 10 to 5, gain 150 to 105 | 6 of 27 | 2 of 32 | 9 of 32 | 29 of 104 |
| No Wheels in the Old Streets | evenings 3 to 4, hour 18 to 19 | 24 of 30 | 12 of 16 | 12 of 16 | 17 of 50 |
| Home at Ten | percent 70 to 50, least 8 to 6, more 175 to 125, over 6 to 2 | 0 of 27 | 9 of 16 | 9 of 16 | 6 of 16 |
| The Goose Is Mayor | audiences 3 to 2, percent 45 to 33, least 5 to 4 | 6 of 19 | 7 of 19 | 11 of 19 | 11 of 27 |
| The Long Story | evenings 4 to 3, percent 85 to 35, least 8 to 5 | 1 of 11 | 2 of 6 | 3 of 6 | 23 of 56 |
| The Night Market | percent 170 to 155 | 4 of 18 | - | - | 29 of 62 |
| The River's Turn | percent 24 to 13, least 14 to 8, gain 85 to 50 | 3 of 10 | 0 of 8 | 3 of 8 | 22 of 44 |
| A Swarm in Town | close 5 to 8 | 6 of 18 | - | - | 27 of 49 |
| The Lamplighter's Holiday | places 4 to 3, keep none to 60, percent 60 to 35, least 7 to 4 | 5 of 30 | 8 of 11 | 8 of 11 | 12 of 21 |
| A Good Strong Wind | percent 60 to 40, least 7 to 5 | 8 of 18 | 2 of 16 | 7 of 16 | 17 of 29 |
| Nothing Bought In | shelves none to 4, start 150 to 200 | 10 of 18 | 1 of 2 | 1 of 2 | 16 of 27 |
| The Marrow | pounds 100 to 90 | 6 of 17 | 3 of 24 | 9 of 24 | 6 of 10 |
| One Roof This Winter | evenings 3 to 2, percent 36 to 18, least 16 to 8, gain 115 to 80 | 0 of 9 | 0 of 8 | 4 of 8 | 8 of 12 |
| The Big Plant | more 8 to 5 | 7 of 18 | - | - | 32 of 42 |
| A Dry Summer | percent 80 to 45, least 8 to 5 | 0 of 8 | - | - | 24 of 30 |

Not turned, brought off in their own years: Raise the Roof 21 of 67; Tools Down at Four 49 of 120; The Honest Pound 30 of 65; A Wager with Millhaven 22 of 47; The Last of the Apples 21 of 41; The Players Are Coming 19 of 37; Ask Nicely 47 of 86; The Fair on the Hill Road 24 of 43; The Sledge Road 36 of 59; The Pass, Closed by Choice 15 of 19; Open Doors 85 of 105; A Day Off in the Middle 18 of 22; Everybody's Wedding 72 of 88; Nobody Stands 93 of 102; A Season of Soup 60 of 62; A Season in the Hedges 32 of 33; An Old Debt 62 of 63; The Children's Parliament 32 of 32; Wet Paint 5 of 5. All together 57 of 100, and before the last two rounds of numbers 49.

The aim was: seldom by itself, and with help about every other time. The pair's towns are the hardest there are for a card about a crowd: they have a hundred and more places to sit for two hundred people, twice what a person lays, so nobody is anywhere twice. Where hands add little (Home at Ten, the lamplighter's, No Wheels) it goes by how folk spread themselves, and the autoplayer has already dressed those towns as well as it can.

### Who does what, in every company

Three years on eight valleys each, a mean of a valley.

| Three years, a valley | Both | One away a season in three | One in every other day | Solo | Two of a kind | One ignores it | One gets it wrong | Nobody plays |
|---|---|---|---|---|---|---|---|---|
| Mornings with a card | 67 | 67 | 67 | 70 | 67 | 67 | 67 | 63 |
| of them after a walk | 53 | 52 | 54 | 54 | 52 | 59 | 54 | 0.0 |
| of them with a line for both | 63 | 62 | 64 | 65 | 63 | 65 | 66 | 63 |
| Ledger's lines done by Ada, Bo, both, the town | 17, 14, 0.0, 14 | 23, 7.4, 0.0, 15 | 20, 6.8, 0.0, 18 | 30, 0.0, 0.0, 17 | 17, 14, 0.0, 16 | 12, 11, 0.0, 11 | 16, 13, 0.0, 16 | 7.2, 0.0, 0.0, 5.0 |
| Hearth's lines done by Ada, Bo, both, the town | 2.8, 68, 1.8, 0.8 | 32, 42, 1.5, 1.2 | 37, 30, 1.5, 1.2 | 67, 0.0, 0.0, 0.9 | 3.5, 65, 2.4, 1.5 | 8.8, 0.2, 0.1, 4.0 | 3.4, 71, 1.9, 0.9 | 2.9, 0.2, 0.2, 0.4 |
| Lines for both done by Ada, Bo, both, the town | 24, 6.4, 7.5, 1.1 | 26, 3.9, 5.6, 1.5 | 29, 3.0, 6.6, 2.1 | 39, 0.0, 0.0, 1.2 | 22, 6.2, 7.8, 2.1 | 22, 5.2, 0.0, 3.4 | 17, 4.5, 3.4, 0.9 | 2.9, 1.9, 0.0, 0.4 |
| Lines let go or not done | 34 | 32 | 30 | 39 | 35 | 84 | 47 | 82 |
| Evening walks | 48 | 48 | 49 | 51 | 49 | 50 | 49 | 0.0 |
| Noticed by Ada, Bo | 85, 39 | 88, 24 | 88, 19 | 93, 0.0 | 85, 42 | 103, 0.0 | 92, 41 | 0.0, 0.0 |
| Put right by Ada, Bo, both; by itself; let go | 3.1, 73, 0.9; 21; 21 | 34, 44, 0.8; 20; 17 | 37, 33, 0.9; 24; 18 | 67, 0.0, 0.0; 21; 24 | 3.1, 70, 1.4; 24; 22 | 8.4, 11, 0.0; 20; 56 | 2.9, 77, 1.0; 21; 23 | 0.0, 0.0, 0.0; 0.0; 0.0 |
| Laps of honor | 15 | 19 | 16 | 15 | 18 | 4.0 | 16 | 0.0 |
| Petitions settled by both, with a neighbor, alone; come round again | 8.0, 0.0, 0.0; 0.0 | 4.9, 0.0, 0.0; 1.8 | 8.1, 0.0, 0.0; 0.0 | 0.0, 0.0, 8.0; 0.0 | 8.0, 0.0, 0.0; 0.0 | 0.0, 0.0, 0.0; 7.0 | 4.8, 0.0, 0.0; 2.5 | 0.0, 0.0, 0.0; 7.1 |
| Undertakings laid, brought off | 16, 7.4 | 16, 8.9 | 16, 9.9 | 16, 8.4 | 16, 8.5 | 16, 8.4 | 16, 9.2 | 16, 3.1 |
| Riddles opened, named by Ada, Bo | 6.9, 2.8, 4.1 | 6.5, 4.4, 2.1 | 6.9, 6.9, 0.0 | 7.0, 7.0, 0.0 | 6.9, 2.8, 4.1 | 7.0, 7.0, 0.0 | 6.6, 6.2, 0.0 | 7.1, 0.0, 0.0 |
| Told, kept | 3.0, 3.9 | 2.9, 3.6 | 3.1, 3.8 | 3.1, 3.9 | 3.0, 3.9 | 0.0, 7.0 | 2.8, 3.5 | 0.0, 0.0 |
| Wrong names given | 0.1 | 0.0 | 0.2 | 0.2 | 0.1 | 3.2 | 9.8 | 0.0 |
| Things that take two, done by both, with a neighbor | 4.0, 0.0 | 3.5, 0.6 | 3.0, 0.9 | 0.0, 3.9 | 4.0, 0.0 | 0.0, 3.9 | 1.0, 0.0 | 0.0, 0.0 |
| valleys of eight with the oak | 8 | 8 | 8 | 8 | 8 | 8 | 0 | 0 |
| valleys of eight with the lamps | 8 | 8 | 8 | 8 | 8 | 8 | 8 | 0 |
| valleys of eight with the frame | 8 | 8 | 8 | 8 | 8 | 8 | 0 | 0 |
| valleys of eight with the bells | 8 | 8 | 6 | 7 | 8 | 7 | 0 | 0 |
| valleys of eight with the bridge | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| The valley's moves made, talked out of | 5.0, 0.8 | 4.9, 1.0 | 5.1, 1.0 | 4.9, 1.5 | 4.8, 1.0 | 4.2, 1.4 | 4.6, 1.1 | 6.9, 0.0 |

### How often each thing comes

The pair, eight valleys, a mean for each of the twelve seasons.

| What a season brings the pair | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| New lines on the card | 4.9 | 10 | 15 | 14 | 18 | 16 | 19 | 16 | 21 | 18 | 18 | 20 |
| Lines done | 4.2 | 9.2 | 15 | 12 | 16 | 14 | 15 | 10 | 17 | 14 | 14 | 15 |
| Evening walks | 0.9 | 2.4 | 5.0 | 4.0 | 4.4 | 4.4 | 4.6 | 4.8 | 4.4 | 4.2 | 4.0 | 5.0 |
| Things noticed | 1.9 | 3.8 | 10 | 5.0 | 10 | 12 | 14 | 12 | 14 | 12 | 12 | 16 |
| Laps of honor | 0.0 | 0.8 | 2.6 | 1.6 | 2.1 | 1.9 | 1.4 | 0.6 | 1.1 | 1.0 | 0.9 | 1.0 |
| Hands laid | 0.0 | 0.0 | 0.0 | 0.1 | 0.9 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| Undertakings brought off | 0.0 | 0.0 | 0.0 | 0.1 | 0.8 | 1.1 | 0.8 | 0.8 | 1.1 | 1.4 | 1.0 | 0.4 |
| Petitions settled | 0.0 | 0.0 | 0.0 | 0.1 | 0.9 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| Riddles opened | 0.0 | 0.0 | 0.0 | 0.0 | 0.1 | 0.9 | 1.0 | 1.0 | 1.0 | 1.0 | 0.9 | 1.0 |
| Riddles settled | 0.0 | 0.0 | 0.0 | 0.0 | 0.1 | 0.9 | 1.0 | 1.0 | 1.0 | 1.0 | 0.9 | 1.0 |
| Things that take two | 0.4 | 1.0 | 0.6 | 0.9 | 0.6 | 0.1 | 0.0 | 0.1 | 0.1 | 0.1 | 0.0 | 0.0 |

### The town beside one with no table

| Village year (the second) | Folk | Coins less loans | Put by | Mood | Out of 100 | Evening | New friendships | Hearts | Hungry homes | Cold homes | Left |
|---|---|---|---|---|---|---|---|---|---|---|---|
| No table | 118 | -1944 | 438 | 85.4 | 58.7 | 56.6 | 73 | 396 | 1 | 0 | 0 |
| Nobody plays | 114 | -1907 | 351 | 86.3 | 65.2 | 60.9 | 82 | 410 | 1 | 0 | 0 |
| Both | 129 | -2074 | 418 | 88.5 | 65.3 | 65.9 | 92 | 408 | 1 | 0 | 0 |
| One away a season in three | 121 | -1561 | 338 | 88.4 | 67.7 | 66.9 | 92 | 430 | 2 | 0 | 0 |
| One in every other day | 122 | -1802 | 483 | 88.7 | 68.8 | 69.1 | 92 | 437 | 2 | 0 | 0 |
| Solo | 118 | -1605 | 466 | 89.6 | 68.0 | 74.3 | 86 | 427 | 1 | 0 | 0 |
| Two of a kind | 125 | -2128 | 382 | 88.1 | 64.9 | 66.5 | 94 | 425 | 1 | 0 | 0 |
| One ignores it | 134 | -2034 | 308 | 88.3 | 69.7 | 64.7 | 95 | 406 | 1 | 0 | 0 |
| One gets it wrong | 122 | -1663 | 370 | 88.9 | 70.8 | 72.0 | 80 | 435 | 1 | 0 | 0 |

| Town year (the third) | Folk | Coins less loans | Put by | Mood | Out of 100 | Evening | New friendships | Hearts | Hungry homes | Cold homes | Left |
|---|---|---|---|---|---|---|---|---|---|---|---|
| No table | 190 | -3033 | 711 | 85.5 | 58.0 | 56.5 | 100 | 402 | 4 | 0 | 0 |
| Nobody plays | 172 | -3017 | 518 | 87.0 | 62.3 | 61.3 | 99 | 428 | 6 | 0 | 0 |
| Both | 208 | -3521 | 658 | 89.2 | 60.8 | 68.7 | 121 | 426 | 6 | 0 | 0 |
| One away a season in three | 192 | -3162 | 724 | 90.3 | 64.5 | 71.0 | 109 | 453 | 8 | 0 | 0 |
| One in every other day | 190 | -2938 | 746 | 90.2 | 65.6 | 73.5 | 99 | 449 | 4 | 11 | 0 |
| Solo | 172 | -2394 | 766 | 90.5 | 67.6 | 78.2 | 98 | 460 | 4 | 0 | 0 |
| Two of a kind | 202 | -3378 | 533 | 89.5 | 65.8 | 75.3 | 110 | 435 | 5 | 11 | 0 |
| One ignores it | 207 | -3123 | 637 | 89.7 | 66.9 | 68.2 | 124 | 441 | 3 | 0 | 0 |
| One gets it wrong | 189 | -2612 | 513 | 88.9 | 71.4 | 76.9 | 112 | 458 | 4 | 0 | 0 |

Beside the same valley with no table, twenty-eight of them, at the end of the third year: 27 more folk, give or take 10; mood 3.3 higher; an evening 17 points better; 28 more friendships that year; the purse 460 coins lighter, which is what the benches, the lamps and a tower cost; hunger and cold the same. A founder alone gets the same warmth and no more folk. A little warmer and no richer, as the wave was meant to be.

### What it costs

`npm run bench`, the `table` lines (`table.bench.ts`), on a slow one of GitHub's machines, with the reading at an ordinary host's speed in brackets, which is what the budgets are held against:

| Scene | An hour, all eight systems | Nobody there | Heaviest tick | The deal at six |
|---|---|---|---|---|
| Village, 196 residents | 1.95 ms (1.18), budget 3 | 1.21 (0.73), 1.5 | 13.7 (8.3), 12 | 31.5 (19.1), 25 |
| Town, 447 residents | 4.76 (2.88), 6 | 2.95 (1.79), 4 | 16.2 (9.8), 12 | 38.6 (23.4), 40 |
| City, 1,999 residents | 35.4 | | 31.3 (19.0), 25: the first look for the season's riddle | 205.8 (124.6), 200 |

What the card and the valley look at after every command: 0.003 ms, budget 0.1.

A heaviest tick is one reading out of some fifty thousand, so one stall of the machine's was enough to fail it: the same build read 12.4 ms on one host and 8.0 on another. The season is played through twice now and a tick counts at the lesser of its two readings (`clocked`).

### The flags that are left, and why

Share of three-year runs with each. Of the table's own kinds only three ever showed: a line that lay for days (`card-lies`, where nobody reads the card), a riddle that came to nothing and a thin brief.

| Flag | No table | Nobody plays | Played | Why |
|---|---|---|---|---|
| hands-spiral | 38% | 62% | 38% | the autoplayer's own, with a table or without |
| treats-unsold | 44% | 62% | 24% | the autoplayer's own, with a table or without |
| site-unsupplied | 6% | 25% | 22% | the autoplayer's own, with a table or without |
| meals-missed | 6% | 12% | 4% | the autoplayer's own, with a table or without |
| gap-dead-end | 6% | 12% | 3% | the autoplayer's own, with a table or without |
| card-lies | 6% | 0% | 0% | nobody is there to read the card |
| demand-unanswered | 6% | 0% | 11% | a season of holding back (Tools Down, The Honest Pound, Nothing Bought In): the pair has the autoplayer lay out no more land in it |
| business-short | 6% | 0% | 24% | the cart comes back with twenty brick for the bandstand or the tower the card asked for, and a cider maker waits a day for fruit |
| service-clustered | 0% | 0% | 4% | the card asks for somewhere to buy by a place, and the stall that stands seven steps off is out of that place's reach and inside half its own |
| place-unreachable | 0% | 0% | 4% | a bench or a porch of the autoplayer's that the river or a pond has round it |
| riddle-unopened | 0% | 0% | 3% | a storm on its first night, and by the next the empty house was let: too late in the season for another |
| meeting-thin | 0% | 0% | 3% | a petition that comes round again is heard though the town has moved on and it has a fact fewer |
| engine-cold | 0% | 0% | 4% | once or twice each; the cart again, or a quarter with no workshop in it |
| policy-idle | 0% | 0% | 1% | once or twice each; the cart again, or a quarter with no workshop in it |

96 runs (16 with no table, 8 where nobody plays). Not once: undertaking-lost, card-words, turn-cut-off, act-shut, draft-stuck, petition-nobody, walk-endless, lane-empty, memory-lost, riddle-astray, stand-in-gone, riddle-unsolvable.

### Left as it is, and why

| Worst first | How often | Why it is left, and what I would do |
|---|---|---|
| A partner who is there and never comes to the meeting: the same petition goes up again and again, and the valley never has a custom | every valley with one who ignores it: none settled, the petition round again seven times in three years | a hand is lent only for somebody who is away, and the spec says no majority. I would lend one the third time round (`lender`, `meeting/rules.ts`) and say whose place it is in; it wants its own sentence in the room |
| Two who touch none of it: the season's cards are laid for them by whoever sits down in their chairs, and the snags fall on a town that does nothing with the edges | 17 fewer folk in the third year, give or take 16, on eight valleys, and much the same in the two sweeps before; mood and evenings are up all the same | it may be chance. If a playtest says otherwise, a hand that nobody has touched for two seasons running could stay in the drawer |
| The bridge to open: nobody in a bench town has a reason to cross the river, and only the stonemason's letter asks for a bridge | opened in 6 of 64 valleys (the bells rang in 60) | people cross. If a playtest shows a valley without one, the card can ask for it as it asks for the tower |
| Ghosts, stars and ice in a town with more benches than folk | brought off about one time in four there, every other time in a village | let a playtest say how many benches people really lay before easing them further |
| With every village project finished there is no frame left to raise | an old valley only | the bell tower's own frame could be raised the same way |
| A third of all that is noticed on walks is a quiet place, and four of the twelve kinds make four fifths; a cold door, somebody who stood, somebody alone and a view are rare | every valley | they are what a bench town has. Watch it in a playtest before turning weights |
| One who gets everything wrong never plants the oak or raises the frame | that company | nobody is wrong every time, and nothing is lost by it |
