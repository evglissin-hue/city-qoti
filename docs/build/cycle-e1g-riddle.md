# E1G: The season's riddle

**Branch**: `cycle/e1g-riddle` from the hub. **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 4 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

"Why is there one candle fewer every third night?" "Why does somebody keep leaving marigolds at the well?" You each have half of it, so you have to tell each other. It is true: if you follow the right person at the right hour you will see them do it. And then it is yours to tell or to keep.

## Read first

`docs/spec/11-residents.md` (Schedules, Traits, Story characters), `19-evenings.md`; `packages/sim/src/systems/residents/{overrides,schedule,round,records}.ts`, `systems/{supplies,economy,watch}/api.ts`, `systems/economy/api.ts` (`book`, `pay`: the money invariant), `systems/movement/api.ts`, `systems/stories/`, `view/{residentDetail,words,balances,inspect}.ts`; `docs/build/p7-takes.md`, `p9-takes.md` (voices); client `ui/panels/{Balances,Purse,BuildingInspector,ResidentInspector}.tsx`, `ui/BookTabs.tsx`, `render/layers/{agents,lights}.ts` (night, windows).

## Build

1. **The errand** (`systems/riddle/errand.ts`, a schedule override): the one behind it gets up, goes, does it, comes home, on the riddle's nights, unseen by nobody: they are there on the street with a lantern or without, and what they do is done to the state (a candle out of the store, a coin into the till through `book`, a posy down by the well as a piece only the riddle draws, a fence mended, the bell once). Never blocked by weather, a raid or a wall into looking stupid: they skip the night and the clues know it.
2. **The eight riddles** (`content/riddles.ts`): the spec's; each with who it could be (needs), why (three reasons each, true to a trait or a life), its nights, what it does, the clue kinds it can use, the page they tell you at the end, what *telling* makes of it for good and what *keeping* comes back as. Write them as eight short stories about people in a small town: funny, a little sad, never twee. The reasons are the point.
3. **The clues** (`systems/riddle/clues.ts`): kinds of *numbers* (what is missing and when, which door, how many paces, how the till stood, whose shift, how far from which house) and of *sights* (what flower and where it grows, a light at two, wet boots, a tune hummed, who yawned at work, who was not at the place they always are). Each is a predicate over people that is true of the culprit and false of some of the six, worded as something seen, checked against the state on the day it is dealt. **The generator proves the riddle fair** before it opens (either half alone leaves two or three, both together one, with at least one clue to spare in each half), or picks again. Property tests over every riddle, many towns, many days.
4. **Finding them**: a clue is somewhere: an asterisk by the line in the Balances, a smudge in the store's inspector, something on the ground by the well in the morning, a remark in a person's card. You come on it with your own lens, `riddle.find`, and it is pinned up. The world shows where only when you are near or in the right book; the card's line says no more than "there is something new about the candles".
5. **The board** (`ui/riddle/`): paper, pins and string on cork. Your half as you found it; the other half a stack turned face down with its count and your partner's name; the six faces, which you can cross out for yourself in pencil (each seat its own pencil, seen by both); the question at the top in the town's words. Solo: both halves.
6. **Asking and choosing**: once a day; every wrong answer worth hearing; the right one's page; two hands on *Tell the town* or *Keep it between us*. What each leaves: a custom, a piece or a memory told; a heart and a debt kept, paid back seasons later at a good moment (`owed`: a purse in a lean week, a door held in a storm, a cake), with a line that says what for.
7. The letter that introduces the first; the Chronicle; the stop when nobody solves it; `systems/table/asks/riddle.ts`.

## Acceptance

- The fairness property over at least 2,000 generated riddles; each riddle played to both ends through commands; the errand watched through a night in a long test (they leave, do it, are in bed by morning; the store is short by what the clue says); the money invariant; pair, away, solo.
- Pictures: the board early and late from each seat, a clue in a book and one on the ground, somebody on their errand at night, the page at the end, the choice.
- Spec 23 (4) and `11-residents.md` say what is built.
