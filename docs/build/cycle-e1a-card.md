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
