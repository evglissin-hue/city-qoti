# P18: The town asks

**Iteration**: polish, after P17. **Branch**: `cycle/p18-the-town-asks`. **Depends on**: P17. Save version 16; every valley opens as it was.

The owner, 2027-01-02:

> For my CityCotti game, I would love to make sure that tutorial is interactive and is woven into the game.

With it came three notes on building games that he had kept: one on the documents that keep an agent honest, one on measuring a build in numbers before anybody has an opinion of it, and one on nine old tricks of the trade (landmarks, weenies, pity timers, forgiving jumps). The audit that followed measured the live game (`a79b575`) in 120 valleys; the owner said "go for it" to six changes and three one-page files.

## Goal

A newcomer's first task comes from somebody in the valley and not from a list, they see it used within the minute, and nothing is pointed at until they have had a chance to find it. Whoever follows the card always gets to the end of it.

## What was wrong, in numbers

| | Measured in the live game |
|---|---|
| The tutorial was about the town, and nobody in the town had asked | the first wish was granted at 7:54, in all 120 valleys |
| The valley was empty at first | the first resident came into sight after 40 seconds |
| What it asked for was not used | the bench by the river, the lake or the shrine stood 21 to 60 tiles from the nearest door, and nobody sat on it in 12 runs of 12 |
| It pointed before one could look | the button was outlined from the first second of every task |
| One did not see what the valley was about | the lake, the river or the shrine was outside the opening view in 11 valleys of 15 |
| It could not always be finished | 3 valleys of 120 never came through: a stretch of homes that came to one lot, and farmland with no street along it |
| Once it had nothing to ask, nothing was asked | the day's card was held back until the guide was over |
| Some animals were never seen | a stag beetle with a good wood to live in went unseen all year in 48 years of 100 |

## What was built

| | What | Where |
|---|---|---|
| 1 | Two families at the gate at six, each asking for one thing; granted in the turn it is done, used there and then, and the first evening spent at it | `packages/content/src/firstAsks.ts`, `packages/sim/src/systems/guide/asks.ts`, `asking.ts` |
| 2 | What is wanted first, where it goes after 20 seconds, the button after 40; their words over their own head and beside their face | `apps/client/src/ui/firstDays/ladder.ts`, `FirstVoice.tsx`, `StepCard.tsx`, `coach.ts` |
| 3 | A first look with the town and what the valley is known for in it | `apps/client/src/ui/firstDays/opening.ts`, `camera.ts`, `packages/sim/src/map/lean.ts` |
| 4 | The day's card from the first morning, on top whenever the list is waiting | `packages/sim/src/systems/table/`, `apps/client/src/ui/firstDays/quiet.ts`, `ui/table/TableCard.tsx` |
| 5 | Land asked for again where the first came to too little, on even ground, within the porters' round | `apps/client/src/ui/firstDays/coach.ts`, `chalk.ts` |
| 6 | Sightings that get likelier for every hour without luck, until the first | `packages/sim/src/systems/nature/wildlife.ts` |
| 7 | Three one-page files every agent reads first, and five more lines in the build and review loop | `docs/brief.md`, `docs/voice.md`, `docs/parked.md`, `docs/spec/31-parallel-development.md` |

## As built

The rules are in the spec: `12-hearth.md` (The first asks), `17-presentation.md` (The first hour), `02-game-overview.md`, `23-two-at-the-table.md`, `21-networking-and-saves.md` (version 16). What follows is what was found and decided on the way.

**A wish like any other.** The first asks are wishes in the Wishes book, granted by the book's own rules, so there is nothing to unlearn on the second day. They are only quicker: granted in the turn and not at the next stroke, and thanked for aloud and not by letter. Who asks is somebody with a job to go to and a bench to sit on that evening, and they are still there in year five.

**The evening had to be made room for.** A builder works until seven, a porter shops on the way home, and the river is a long way down: in the first run nobody from a family by the river ever got to the path they had asked for. On that one evening the family puts its tools down at five, whoever asked leaves the shopping to somebody else, and it is the one thing the whole house does.

**A lake too far.** From some doors the shrine is a walk of 68 tiles. Nobody goes that far of an evening, so nobody there asks for it: they ask for a bench, and the surveyor asks for the path as he always did.

**Land nobody would bring planks to.** Following the card through the works found two valleys that took ten days: the good soil was past the porters' round, so the card asked for land again and again, and none of it was ever built on. The chalk keeps within the round now. It also turned out that on the first morning all land was called out of the porters' reach, in every valley, because nobody had been hired yet; the bar in the Ledger said so until the night.

**A shrine is a small thing in a wood.** The shrine valley's own landmark could not be seen from anywhere: trees stood against it, and from the town it is fifteen pixels high. New valleys give it a glade, and the postcard is laid beside it. It still deserves to be a landmark (`docs/parked.md`).

**Decisions on the owner's behalf.** The families' arrival at six and everything that follows from it is only for valleys where somebody asked to be shown round; a valley made with the box unticked begins as it ever did. The guide's list is one task longer (the first evening), and one shorter where a family's wish stands in for the surveyor's.

## Before and after

BEFORE_AFTER

## Follow-ups

- The whole game was measured in the same way on the same day, in four parts (feel and warnings, chance and pacing, the screen and its words, two players and the machine). The best of what it found is the next pull request; the rest is in `docs/parked.md` or waits for the owner.
