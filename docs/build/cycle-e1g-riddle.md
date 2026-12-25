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

## As built

What it is and how it plays is in the spec (`docs/spec/23-two-at-the-table.md`, 4, rewritten as built, and the errand's bullet in `11-residents.md`). This is the rest: where it departs from the plan, how it is held to its word, and what the next hand needs to know.

**A riddle from one end to the other.** On a season's last evening, from nine, the sim looks for somebody a riddle is true of (`generate.ts`, `behind.ts`). That night they get up and do it (`errand.ts`, an override of the schedule in `override.ts`), and in the morning the question goes up (`course.ts`, `open`). The clues are dealt over four mornings (`deal`), worded from what is so on that morning (`clues.ts`), found where they lie (`riddle.find`), and hang on the board (`ui/riddle/Board.tsx`). One person is asked a day, the right one tells you a page, and two hands settle it. A secret kept comes back from two seasons later (`payBack`).

**Departures from the plan**
- *The first night is the evening before the question*, so the question is always about something that has already been done, and somebody who was up saw it.
- *It stops at 20:00 on day 6*, an hour before the next is looked for, and the morning after whoever it was has left town. A riddle named and not settled by then is kept: silence is a way of keeping a secret.
- *`riddle.cross`* was added: each seat's pencil on a face, seen by both.
- *The six never share a given name* ("Ask Sage" has to be a question to one person), and nobody asked wrongly says what another has said already.
- *Where the till, the bell and the grass are what it is done to*, the clues lie at the hall door, the market stall, the edge of the grass (`step` beside `spot` in the words): nobody writes in the dew on a till.
- *Two of the eight had to be looked for wider than the plan says*: candles and bread are taken from any building that holds two or more, the storehouse and the baker for choice, and a town with no fence set down by hand has its rail on a farm's.
- *The ring needs room*: it is danced on five clear tiles across for choice (three will do), and nothing wild is drawn in it while it is there (`ringTile`, read by the nature and woodland layers).
- *What telling leaves*: a piece at the spot, a memory of the place (`remember`, which does nothing until E1B's keepsakes land), a friendship where there was one in it, and the Chronicle's line. No new custom: the eight pieces are what the town does about it, and they are for good.

**Held to its word**
- *Fair*: `fair.long.test.ts` draws a thousand riddles in each of three grown towns, all eight in turn, with people moved about between draws; every one leaves two or three to a half, one to both, one with any clue missing, and six names.
- *True*: `night.long.test.ts` watches each of the eight through a night, tick by tick: out, seen on the street with what they carry, at the spot, home by half past six; one candle, one loaf and one coin exactly, and the money balance at nothing.
- *Both ends, by command*, for a pair, a pair with one away and a founder alone: `course.test.ts`; the debts: `owed.test.ts`; the card's lines: `card.test.ts`; every sentence it can say, filled in, in three towns and for all twenty-four reasons: `words.test.ts` and `content/riddles.test.ts`.
- *Each seat its own half*: `ui/riddle/riddle.test.ts`. The Mirror holds both halves on both screens, as the wave's notes allow; the board, the marks, the slips and the Storybook ask `riddleState.ts` what a seat may read.
- *Never stuck*: the health watch has a kind for it, `riddle-unsolvable`.

**What a town that ignores it feels.** Three grown towns played a season and a day on their own, with the riddle and without it, compared each noon. In two of them (a bell rung, a rail mended) nothing moved: the same people, coins and mood to the second decimal. In the third a loaf changed shelves every other night, and by the seventh noon that town was a little beside itself: 168 people for 172, mood 82.8 for 82.6, 9 coins apart. Nothing is given and nothing is taken but the candle, the loaf and the coin of the clues.

**Cost.** Nothing on a tick but a look at the state. The search was up to 400 ms at 2,000 residents when it was first timed; it looks over 160 people at the most now, a few of the possible culprits to a pass of the system, from nine until it has found one (as a rule in the first three passes; all forty-eight are done before midnight), and a pass is some 3 ms of processor time in a city of 2,000 on this slow machine and under one in a village. The question's morning is about 2 ms, a morning's clues 1. On the client nothing runs on a frame but the marks' projection, and that only while there is a mark to place and the camera moves.

**For pictures and for playing it alone**: `?debug&fixture=grown&riddle=<spec>`, the parts of a spec joined with plusses (`app/riddleFixture.ts` lists them): `is:flowers-at-the-well+day:5+found+asked:4+pair+stopped` is a late board, `+named` the page, `+night:3.6` the last night really walked, to that hour of it.

**For E1B (keepsakes) and E1C (the walk)**: telling calls `remember(state, ctx, tile, 'riddle', people, { who, other, thing })`, and the piece it leaves is an ordinary one in `state.decor`. Whoever is out at night is an ordinary resident on an ordinary walk: a player at the lamplighter's elbow at four in the morning will meet them.

**Not done**: a sound of its own for anything but the pin and the pencil (the bell rings with the hall's); the town's talk of an open riddle beyond the news and the card (a line or two in the residents' remarks would be a good small thing to add).
