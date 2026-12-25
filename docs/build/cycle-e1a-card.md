# E1A: The card on the table

**Branch**: `cycle/e1a-card` from the hub. **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 1 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

The two of you sit down, and one card says what tonight is about: a line for the Hearth, a line for the Ledger, a line for both. Everything else the town has to say is on its back. After this cycle the game asks for three things a day and is quiet about the other thirty.

## Read first

`apps/client/src/ui/{alerts,gaps,eveningFeed,seasonAlerts,shelf,GoalPill,GapTags}.ts*`, `ui/panels/{Alerts,Guide}.tsx`; `packages/sim/src/systems/gaps/`, `systems/charter/board.ts`, `systems/seasons/stores.ts`, `systems/hearth/wishes/`, `systems/festivals/`, `systems/projects/`, `systems/agreements/api.ts`, `view/health*.ts` (it already reads why things are stuck); `docs/spec/16-coop.md` (Lenses), `docs/spec/15-progression.md` (Charters).

## Build

1. **The deal** (`systems/table/index.ts`, `deal.ts`): 06:00, once a day; the spec's choosing rules; hourly `look`; the stamp with its seats (`by`: the seat whose command built, planted, planned or granted what did it, as the gaps' credit finds it); clear days; the lines of a walk's morning (when the walk source offers noticed things the card is those and only those); setting aside; turning a line out in the day for a 90. A valley whose day is under way when it first opens on this version is dealt at once.
2. **Opening** (`features.ts`): when the hand, the meeting and the riddle open, by the spec's "How they arrive", and `table.opened`.
3. **The sources** the spec lists, one file each in `systems/table/asks/`: pure, cheap (a walk over all residents once an hour at most), honest. Each with tests: offered when it should be, never when nothing can be done about it, done when it is done, gone when it is gone, solo words. Lane by whose tools do it. Weights in `content/table.ts` so tuning is in one place.
4. **The card itself**: an object at the lower left, printed on cream card, three lines in their lanes' inks with a pictogram each, the count, the stamp when it lands (a real thump of ink, with the hour and the seat's color), the foot with how many more, the turn to its back (today's feed, all of it working as it does now: news, dismissals, folds, the guide). At rest it is quiet and small; on a phone-sized or 1280 by 720 window it stays clear of the toolbar and the minimap. Hover lights the ground (`highlight`), click goes to the thing or opens its book on its page. "Not tonight" is a small corner to fold down.
5. **What it lets go of**: the left feed no longer stands open; gap pins stand only for the card's own ask or while the back is up; the goal pill folds into the card's `both` line and its hover unless the Charter is ready to sign; books with a card's ask in them stand a little out of the shelf. Look at the whole screen afterward and take away anything else that says a thing twice.
6. **A clear table**: when the third stamp lands, the card says the evening is yours in one dry line, and does nothing else until morning.
7. Keep the first days guide working: while it runs its tasks are the card.

## Acceptance

- Unit tests as above, and one that deals sixty days of a bench village and shows: no line twice in three days unless it is still open, no ask nobody could meet, every lane filled nearly always from Village rank, `clear` reachable. The existing alert and guide tests hold (move them where the thing moved).
- e2e: update the specs that read the feed (`alerts`, `feed-*` test ids stay on the back of the card), add one that deals, stamps, sets aside and turns over.
- Pictures: a hamlet's card, a village's, the morning after a walk (mock it), a clear table, the back, in each lens, by day and lamplight, solo and pair.
- Spec 23 (1), `16-coop.md` (Lenses) and `17-presentation.md` (the feed, the pill) say what is built.

## As built

What the card does and looks like is in the spec (`docs/spec/23-two-at-the-table.md`, 1); what it took off the screen is in `17-presentation.md` (The redesign's interface, the last bullet of E1A). This is the rest: how it was judged, where it departs from the plan, and what the tracks that fill it need to know.

**A player who follows the card and only the card.** `tools/bench/src/cardFollower.ts` does each line the plainest way a hand could, twice a day, and nothing else; `npm run card -w @qoti/bench -- <seed> <first day> <days>` prints what the card said each morning, who stamped it and what the town was like. That is how it was tuned: read as a player would, sentence by sentence, on oak, birch and willow, from a Hamlet nobody had touched to a Village of 180. As it stands: birch 48 clear tables in 52 days, a Village of 180 at mood 87; willow, left alone till autumn with eight people in it, 27 clear in 29 days and its Village Charter ready to sign after 28; nobody left either. `cardFollower.long.test.ts` holds sixty days of oak to the acceptance.

**Departures from the spec's first text** (all written into it):
- *A line gives way in the morning to something that weighs 25 more.* As first written a line stayed whatever came, and a picnic lay for three days on top of an emptying larder.
- *A line nobody gets to is let go after three mornings* and rests for six days. The spec had no such end, and the same nag for a week was the thing to avoid.
- *No two lines from one source, or about one thing*, but a second of a kind in a lane that would lie empty. *A second look at noon* for a lane with nothing in it.
- *More sources than the spec's first list*: the purse, unsold goods, deals, water, streets, page of the Pattern Book, letters, commissions, works and civic buildings, notebook, names, picnics. Without them the Ledger's lane in a Village was land and larder by turns.
- *`look` runs after every command* and not only on the hour, so a stamp lands with the deed, with the clock stopped too (`tableAfter` in `turn.ts`).

**Contracts** (additive, in `contracts/table.ts`): `Ask.about`, `Ask.base`, `Ask.take`, `TableLine.since`, `.from`; `table.setAside` takes an optional `key`. Save version 15 as the wave set it.

**For the tracks that fill the empty sources** (`asks/{walk,hand,meeting,riddle,wilds,duets}.ts`): an `AskSource` is `asks(state)` and `look(state, key)`, with `urgent` for one that may ask at 90 or more in the middle of a day and `rest` for one that should stay away longer than three days. Words go in `content/table.ts` (`askWords`, one row an ask, three wordings and more, under 84 characters with the longest names in; `test/table/words.test.ts` fills every one), weights in `TABLE.weight`. Give a place in `ref` and the tool in `take`, and the click, the light on the ground and the line in hand come by themselves. The morning the walk source offers anything the card is only that.

**For anything that wants to lie beside the card**: a line in `apps/client/src/ui/table/objects.ts`. Its `title` is what the hover says; when that ticks (a countdown), give `news` too, or it will look new every hour.

**Cost.** The hour's look is some 0.1 ms in a Village and a morning's deal 5 to 8; the larder's look for ground took up to 1.7 seconds when there was none to find, was found through a test that timed out, and is bounded now (`hasSpot` in `means.ts`: the town and forty tiles round it, by counting, a hundred and twenty tries). Nothing runs on a frame.

**Found on the way**: paper by lamplight was six hours out (`ui/cards.ts`, tick 0 is six in the morning): warm from half past one to noon. Fixed.

**Tests that changed their mind**: the feed no longer folds itself, so its fold test is now the turn of the card; at rest it is eight rows and not three (`FEED_AT_REST`); the strip's gaps chip and the pill's goal are gone, and their tests moved to the rank's hover.

