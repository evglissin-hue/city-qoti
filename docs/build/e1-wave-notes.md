# E1 wave notes: two at the table

The owner, 2026-12-23: "love the new style, and ALL gameplay suggestions. Pls build all." Eight features for a pair, designed in `docs/spec/23-two-at-the-table.md` (read its opening and "Shared machinery" whatever your track). This file says who owns what and how the pieces meet. Hub: `cycle/e1-two-at-the-table`, stacked on `cycle/v7-poster-paint` ([#102](https://github.com/evglissin-hue/city-qoti/pull/102)); beside it V8 (`cycle-v8-leaf-and-water.md`) owns `packages/art` and `apps/client/src/render` for trees, water, meadow and rock.

## Tracks

| Track | Feature | Brief | Its own files (beside its spec section) |
|---|---|---|---|
| E1A | The card on the table | `cycle-e1a-card.md` | `contracts/table.ts`, `systems/table/` (deal, features, source, every ask but the other tracks'), `commands/table.ts`, `content/table.ts`; `ui/panels/Alerts.tsx`, `ui/alerts.ts`, `ui/gaps.ts`, `ui/GapTags.tsx`, `ui/shelf.ts`, new `ui/table/` |
| E1B | Places that remember | `cycle-e1b-keepsakes.md` | `contracts/keepsakes.ts`, `systems/keepsakes/`, `content/keepsakes.ts`; the place card's page, the guardrail (`ui/RemovalConfirm.tsx`, `input/removal.ts`), new `render/layers/keepsakes.ts`, `packages/art/src/kits/keepsakes.ts` |
| E1C | The evening walk | `cycle-e1c-walk.md` | `contracts/walk.ts`, `systems/walk/`, `commands/walk.ts`, `content/sights.ts`, `systems/table/asks/walk.ts`; new `app/stroll.ts`, `input/stroll.ts`, `ui/walk/`, `render/layers/strollers.ts` |
| E1D | Things that take two | `cycle-e1d-duets.md` | `contracts/duets.ts`, `systems/duets/`, `commands/duet.ts`, `content/duets.ts`, `systems/table/asks/duets.ts`; new `ui/duet/`, `render/layers/duets.ts`, `packages/art/src/kits/duets.ts` |
| E1E | The town meeting, and what bends the rules | `cycle-e1e-meeting.md` | `contracts/meeting.ts`, `systems/meeting/`, `commands/meeting.ts`, `content/petitions.ts`, `systems/effects/`, `content/effects.ts` and **every reader of a town effect in every system**, `systems/table/asks/meeting.ts`; new `ui/meeting/`, `render/layers/meeting.ts` |
| E1F | A hand of undertakings | `cycle-e1f-hand.md` | `contracts/hand.ts`, `systems/hand/`, `commands/hand.ts`, `content/undertakings.ts`, `systems/table/asks/hand.ts`; new `ui/hand/` |
| E1G | The season's riddle | `cycle-e1g-riddle.md` | `contracts/riddle.ts`, `systems/riddle/`, `commands/riddle.ts`, `content/riddles.ts`, `systems/table/asks/riddle.ts`; new `ui/riddle/`, `render/layers/riddle.ts` |
| E1H | The valley takes a turn | `cycle-e1h-wilds.md` | `contracts/wilds.ts`, `systems/wilds/`, `content/wilds.ts`, `systems/table/asks/wilds.ts`; new `ui/wilds/`, `render/layers/wilds.ts`, `packages/art/src/kits/wilds.ts` |

`view/table.ts` holds all the views to start with: move yours to `view/<feature>.ts` when you fill it (leave the re-export in `view/index.ts` and `index.ts` pointing at it).

## What is laid already

- **Saves are at version 15**, for the whole wave (`state/table.ts`, `state/migrate15.ts`). It has not shipped, so *your* slice's shape is still yours: when you add or change a field, change it in your contract file, in `emptyTableSlices` and in `migrate14to15`, all three, additively for anybody already reading it, and never bump the version. Nothing outside your slice may be added to saved state without telling the master.
- **Registered and asleep**: your system (its slot is in `systems/index.ts`; you may change `every` and `offset`, not the order without saying so), your commands (they answer `NOT_YET`), your event, your view, your Mirror signal, your ask source. Take your commands off `OWED_SENDERS` in `test/every-command-has-a-sender.test.ts` as you build their buttons.
- **`systems/effects/api.ts`**: `townEffect(state, key)`, `bend(state, key, n)`, `placeEffect(state, place)`. E1E writes every reader; E1F, E1E and E1H each fill their own `effects.ts` (what they have in force). Call `effectsChanged(state)` from a command or a system that changes what is in force.
- **`systems/keepsakes/api.ts`**: `remember(state, ctx, where, kind, who, words)`. E1B writes the body and the kinds of what exists today; each other track adds its own kinds as content rows (in its own content file, joined in `content/keepsakes.ts`'s list) and calls it. Until E1B lands it answers false and nothing breaks.
- **`systems/table/`**: `AskSource` (`source.ts`); your source's file is there with nothing in it. An ask is one sentence that says what is wanted and one that says what would do it, both under about 95 characters, true now, and something the two of you can act on today.
- **`systems/table/standIn.ts`**: `alone(state)`, `otherHand(state)`, `otherSeat(state, seat)`. `soloValley(state)` tells a one-seat valley from a partner who is away.
- **`systems/table/features.ts`**: `hasOpened(state, 'hand' | 'meeting' | 'riddle')`. E1A opens them on their days; until it lands, E1E, E1F and E1G open their own in their tests by pushing to `state.table.opened`.
- **`rng/roll.ts`**: `roll`, `rollBits`, `rollOrder`, fixed by the seed, a name and numbers. Use these. No track adds an RNG stream or draws from one: another system's dice must not move.

## What has landed (the card, the meeting, the hand)

Use these; do not write your own.

- **An ask for the card**: put it together with `ask(state, { source, subject, lane, weight, words, fills, ref, take, about })` (`systems/table/ask.ts`), its words as rows of `askWords` in `content/table.ts` (what is wanted under `TABLE.most` characters, what would do it under `TABLE.mostCloses`, several of each, and `solo` wordings where they speak to two). Read one that works first: `asks/meeting.ts`, `asks/story.ts`. `test/table/words.test.ts` fills every wording.
- **The object on the table**: your line in `ui/table/objects.ts` beside `hand` and `meeting`; the row, its mark for what is new and its keys are built (`ui/table/Things.tsx`). Four lie there at most.
- **A room of your own**: `session.renderer`'s `cover(true)` stops the valley being drawn while something stands in front of all of it (the meeting and the card table do). Give your panel `side: 'overlay'` in `ui/panels/index.ts`.
- **When you open**: `systems/table/features.ts` opens the hand, the meeting and the riddle; ask `hasOpened(state, 'riddle')`.
- **What the town has settled** is asked in the client through `state/settled.ts`; a rule of the season's own in the sim through `seasonTerm(state, term)` (`systems/hand/api.ts`).
- **A debug town for your pictures**: `?debug&fixture=grown&meeting=open`, `&hand=season:2+pair` (`app/meetingFixture.ts`, `app/handFixture.ts`): write one like them.
- **Sounds**: `audio/synth/cues.ts` has a section a feature; `sounds.test.ts` counts the untuned ones.
- **Who stands in**: `otherHand(state)` gives the same person to everybody who asks on one day.

## Rules of the wave

- **Nothing happens to a valley that ignores you.** A town where nobody lays a hand, walks or drafts plays as before, but for what the spec says happens by itself (memories, the riddle's errand, the valley's turn). The bench's autoplayer does none of it: its tables may move by a tenth at most, and you say by how much.
- **Every path, three ways**: a pair together, a pair with one away, a solo founder. A solo valley never reads of a partner. Tests for each.
- **Everything works while the clock is stopped** that is not made of time: laying a hand, choosing a card, laying a way.
- **Two screens, one truth.** What both must see alike comes from the state. What a seat should not see yet (the riddle's other half, the brief you were not dealt, the card laid face down) is in both Mirrors and hidden by the interface alone: the pair are friends, not opponents.
- **Budgets** (`docs/spec/22-quality.md`): your system costs nothing measurable on a tick when it has nothing to do, and its hourly pass stays under half a millisecond in a village. The interface adds no work to an idle frame.
- **The look** is V7's (`docs/spec/17-presentation.md`, third pass): enamel for what the town owns, paper for what folk write, pictograms in `ui/icons.tsx` as small poster paintings, letterpress buttons. These eight are the most played things in the game from now on, so give each an object of its own that one could pick up: a card lying on the table, a petition nailed to a board, a hand of printed cards, a riddle pinned up with string. Read the frontend-design guidance in your own head: no template panels.
- **Words**: warm, dry, witty, specific to the town, never babyish, no exclamation marks, no em dash. Show, by name and number, what is true in this town today. Write several of each line so a second season does not repeat the first.
- **Sound**: `audio/api.ts` names the cues that exist; a new one is synthesized as the others are (`audio/`), short and soft. Never spend the owner's ElevenLabs credits.
- **No new books.** The Books shelf has nineteen; none of these features adds a twentieth. Your way in is an *object on the table*: while your feature has something live it lies beside the card at the lower left as a small painted thing one can pick up (the petition with its nail, the fan of cards, the folded note with a string round it, a coiled rope, a lantern when there is a walk to go on), and it is gone when there is nothing. The row is a registry, `ui/table/objects.ts`, one alphabetical line each: `{ id, title(session), shown(session), open(session), Picture }`; E1A builds it (until it lands, make the file with your own line and the same shape). What is over and worth keeping goes into a book that exists: customs settled in the Town Book, riddles and duets in the Storybook, seasons' names in the Chronicle, the valley's turns in the Field Guide.
- **Letters**: a feature introduces itself once, in a letter from somebody in town (`stories` and the County's letters show how one is sent), three or four lines, and never in a popup.
- **Keys**: `input/` has the shortcuts; check for a clash and list a new key in the help card.

## Order

E1E and E1A first (what bends the rules, and the card). Then E1B and E1F, then E1C and E1D, then E1G and E1H; a track starts when there is room on the machine, from the hub as it stands. When yours is done, push and report; the master reviews, merges into the hub, and may send it back once.
