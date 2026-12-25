# P16: The first hour

**Iteration**: polish, after P15. **Depends on**: P15 (stacked on that branch). The save format, the protocol and the server do not change, and every valley opens as it was.

The owner, 2026-12-25, after an evening with the live game (`main` at `2882b0cc4`), the second half of the note P15 began with:

> Additionally, getting several letters at the very beginning of the game with a bunch of text is a bit overwhelming. If we can have a bit of a more step-by-step seamless tutorial for players, which will explain what to do. And that explanation of what to do should be depending on the type of village picked. Also, the screen where you choose from 3 types of the village, which one do you want, that can be improved. And the tasks that are needed could also, vary a bit depending on that.

## Goal

A player who has never seen the game picks a village by looking at it, and from then on is asked for one thing at a time, in the world and not in a letter, until the place runs by itself.

## What was wrong, and why

1. **A letter, then ten more.** A valley opened on a page of 130 words. Closing it left a list of five tasks and a second list behind the other lens, each task with a hint of two or three lines and a button to another letter. Nothing said which came first.
2. **The tasks were the same everywhere.** A valley with a broad river, a lake or an old shrine asked for the same lane, bench and pond as any other, and said not a word about the river, the lake or the shrine.
3. **They ticked late.** The guide looked once an hour (twenty seconds at 1x), and never with the clock stopped, which is when most people build. A thing done was a thing doubted.
4. **The pointing stopped short.** "Show me" outlined a button for twelve seconds. What to do with the tool once it was in hand, and where, was left to the hint.
5. **The three valleys looked alike.** The cards were three small green maps with a blue line through each and a line of gray wit. What picking one meant for the next hour of play was nowhere, and picking none, which is what the button did by itself, was in small print.

## What was built

| | What | Where |
|---|---|---|
| 1 | Six lists for six kinds of valley (the five leans and an ordinary one), sixteen new tasks, and for each what to take up, what to do with it and what is left to the town | `packages/content/src/guide.ts` |
| 2 | Goals that know the river, the lake, the shrine, a quarry at work and a screen of trees; counts ("4 of 6"); a tick in the very turn it is earned, clock stopped or not | `packages/sim/src/systems/guide/` |
| 3 | A postcard in place of the letter: the surveyor's two sentences for this kind of valley, and two ways on | `apps/client/src/ui/firstDays/Postcard.tsx` |
| 4 | One thing at a time: the card asks, the pointer shows the button, then the place, and the ground is chalked where the work would go | `StepCard.tsx`, `Pointer.tsx`, `coach.ts`, `chalk.ts` |
| 5 | Buildings that turn themselves to fit, and roads that start at a door and find their way | `apps/client/src/input/standing.ts`, `route.ts` |
| 6 | A half each for two, and a line on what the other one is at | `apps/client/src/ui/firstDays/partner.ts`, `StepCard.tsx`, `app/session.ts` |
| 7 | The choice: three picture cards, each with the survey of that very valley, a sheet that reads out the one looked at, and a button that says what it founds | `apps/client/src/app/title/ValleyPicker.tsx`, `valleySurvey.ts`, `valleyStep.css` |
| 8 | Five pictures by the game's own renderer, redrawn by one command | `tools/shots/kinds.mjs`, `npm run shots -- kinds` |

## As built

**The words.** The first thing on the screen was a letter of 130 words; it is a postcard of about 20. After it there is one sentence at a time, at most 90 characters, and the whole list is a click away for whoever wants it.

**What each kind asks for first.**

| Kind | First three | Its own |
|---|---|---|
| Ordinary | the lane to work, a footpath, homes | a pond |
| River | a fishery, a path to the water, homes | a bench by the river |
| Plain | farmland, a footpath, a farm at work | three trees |
| Works | a quarry, a footpath, homes | a screen of trees, a workshop |
| Garden | six beds of flowers, the lane to work, a path to the lake | a bench by the lake, farmland for fruit |
| Shrine | a path to the shrine, the lane to work, a light there | a bench at the shrine, flowers for the bees |

**One task has three turns.** *Take up* (the pointer is on the tool's button), *use* (the ground is chalked where the thing would go, and a pin or a chip says where that is when it is out of sight) and *wait* (the town's part: the builder, the family, the season; the next task comes up meanwhile). The chalk is worked out from the valley as it stands: a fishery on the bank nearest the hall, a path of at least six tiles from a door to the water, four spots for trees between the quarry and the homes.

**Played by the card alone** (`firstDays/follow.test.ts`): all six lists, over four seeds each, with the founding coins and nothing refused. What hands can do is done within the first hour of play; timber comes at about one in the afternoon, food in store at about four, a wish the next morning, homes on the second or third day.

**A building in hand turns itself.** Playing it here with the mouse alone stuck twice at the same thing: a fishery on the far bank wants its door on the side the town is on, and the ghost stayed red until somebody thought of R. It finds the way round by itself now, everywhere and not only for the guide, and stays as it is put from the first R on. The question behind the red ghost walked the whole valley twice for every movement of the pointer (9 to 17 ms); it is asked only where the footprint has not got room to walk round (0.02 ms in the middle case).

**A road finds its way.** "Drawn from its door to the road", says the card, and a hand that starts on the building itself, as hands do, was told that something was already there; so was one whose L ran through a corner of the shed next door. A building at either end of a drag stands for its door now, and where the run the tool has always proposed cannot be laid it bends the other way, or goes round: over dry ground only (a bridge stays somebody's decision), and never more than about twice as far. The first F of a drag keeps it as it is bent. In the two grown towns the tests carry, of 1,387 roads drawn at random between open tiles 758 were refused, and 145 are now; it takes half a millisecond in the middle case and ten at the worst but one in a hundred, once for each tile the pointer comes to.

**The survey** counts tiles within forty of the hall, in the valley that will be founded: water, good soil, old trees, stone and clay, level open ground. An ordinary valley mostly gets two or three out of five.

**Found on the way.** The shelf of the Build tray holds out its first card, a market stall, as it opens; the card took that for the player's own choice and told them to set it down on a river bank. A first work is one somebody chose. A keepsake of something that happened under a cherry tree had nowhere to stand: the tree has nothing made in it to hang things on, so its corner of the town's keepsakes was not a number, and the browser said so in red at every change. It stands beside the trunk now. A river in a valley put away in winter was ice on the title screen, under trees in leaf.

**Three flat things in the evening**, seen while the title's pictures were redrawn, and of a kind with the paper P15 toned down. A river at dusk was the color of a dirt road: the water mixed the orange of the horizon straight with the blue overhead, where the sky itself goes through rose. It has the sky's own three paints now. The rows of a mown field were strips of tape: their paint was read by the slope of their sides, which never changes along a row. They are stalks laid across it, half green, ragged at the sides. And a gust over the meadow flashed orange after the sun had left it, because it alone never asked where the hills' shadow stood.

**What the carrier cost.** The bench said the carrier's day took three times as long. Every view of the town that goes out carries the guide, and each had the surveyor count every task over again, some of it by walking the whole map. He counts when he looks round, every two seconds and after a command, and the views say what he counted.

**Played by two** (two browsers and a relay on this machine): both were asked for the same thing at the same moment. The second seat has always been meant to start in the Ledger, but on a first visit the lens was set before the seat was there, so both sat in the Hearth, with the Hearth's list. Each has a half of the list now while both are in the valley, by seat and not by the lens that is up, with a line on what the other one is at; whoever is alone in it has all of it, so an evening without the other loses nothing. In a window of 1024 by 600 the card used to go away the moment a tray was open, and the chalk with it, which is when both are wanted; it lies on the tray there, and the postcard's picture gives way so that the card clears the bars.

**Decisions on the owner's behalf.** The guide no longer sorts by lens for whoever is alone: one list in one order, and the card switches the lens when a task needs the other. An ordinary valley is a fourth choice in plain sight, and the one that stands until a card is picked. The word "lean" is gone from the screen; the cards say what kind of village it will be. The three valleys on offer never share a name.

**Not seen on a real graphics chip, and not yet played by anybody new to it.** The order, the words and the pace come from playing it here, and from tests.

## Follow-ups

- The end of the list is a farewell letter, the one letter left. Whether that should be a postcard too is for whoever reaches it to say.
- The pictures are of towns the bench played, so they go out of date when the look of the game changes a good deal: `npm run shots -- kinds`.
