# E1B: Places that remember

**Branch**: `cycle/e1b-keepsakes` from the hub. **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 2 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

Ten evenings in, the straightest road in town runs through the spot you can least bear to lose, and that is a real decision. A bench stops being four planks because of what happened on it, and the town can tell you what that was.

## Read first

`docs/spec/19-evenings.md` (Places, The round); `packages/sim/src/systems/places/` (index, build, rows, draw, names, occupancy), `state/evenings.ts`, `systems/residents/{friends,life,lifecycle,round}.ts`, `systems/raids/{run,held}.ts`, `systems/{festivals,gatherings,wildlife,marks,projects}/`, `systems/hearth/wishes/`, `systems/chronicle/`; `commands/{decor,move,road,build,plan,wall,zone}.ts`; client `ui/panels/PlaceCard.tsx`, `input/removal.ts`, `ui/RemovalConfirm.tsx`, the tools that remove, move or build over (`input/tools/{erase,move,road,building,plan}.ts`), `state/undo.ts`; `docs/build/p7-takes.md` and `p9-takes.md` (how folk talk).

## Build

1. **`remember`** (`systems/keepsakes/api.ts`, `write.ts`): finds the place (an id, or the nearest within reach of a tile), the kind's row, one of a kind a season, the heaviest five, the spot, the Chronicle where the kind says so. `content/keepsakes.ts`: the kinds, each with a weight, three to five wordings, what the keepsake is, and how a regular tells it. Sentences name people, the season and the year, and read well a hundred evenings later.
2. **What writes one**: every kind in the spec that exists today, each called from the one place that knows (friends, life events, raids turned or captives taken, gatherings, festivals, wishes, first sightings, newcomers, retirements, flood marks). For a couple's "first evening together" and the like, decide from the round's stops which place it was. Ordinary things stay ordinary: watch sixty days on three seeds and tune until a village has perhaps a dozen remembering places after its first year, and most of them with one.
3. **What it is worth**: `parts.memories` in the draw (`draw.ts`: cheap, it runs every tick; keep the sum on something that changes only when a memory does), the regulars' count (bounded, a few more than are shown, decayed at the year's turn), and the telling: once an evening a place, a regular beside somebody who is not a friend.
4. **How it is lost**: the spot (more than two tiles), taken down, built or paved over, a pattern's site broken; orphans until 06:00, taken on by whatever is put within two tiles; undo and plans; a porch goes with its home, a host with its building, and a home that upgrades in place keeps its memories. A test for each way in and each way back.
5. **The guardrail**: one shared check (`placesAtStake(mirror, { tiles | ids })`) that every tool asks before a command that would lose memories, one question listing them, *Leave it be* and *Move it anyway*. A plan shows it at approval. The partner's-handmade question and this one are asked as one.
6. **On screen**: the place card's page *What happened here* (each memory in the handwriting of its season, the regular who tells it, their portrait); a keepsake a memory, small and real, standing on the place (`render/layers/keepsakes.ts`, `packages/art/src/kits/keepsakes.ts`: initials cut in a seat, a horseshoe over a well, a ribbon, a paper star, a pressed flower behind glass, a chalk mark at the water's height, a cork on a string: ten or so, drawn in one batch, near level only); a small mark on the endpaper map; the hover on the ground names it.
7. The card's ask, if it earns one: a place with memories that people cannot sit at any more.

## Acceptance

- Unit tests as above; sixty-day runs on three seeds with numbers (memories written, by kind; places remembering; draw moved; lost), and the bench's evening tables within a tenth.
- e2e: a memory seeded on a bench, the move tool warned, left and moved, undo within the day brings it back.
- Pictures: the card's page, six keepsakes near, the warning, the map.
- Spec 23 (2), `19-evenings.md` (Draw) and `16-coop.md` (Guardrails) say what is built.

## As built

**What there is.** `remember` with its body (`systems/keepsakes/write.ts`) and seventeen kinds of what the town does (`content/memoriesOfFolk.ts`, `memoriesOfTheTown.ts`), dressed with the eight of the hand and the meeting's (`content/keepsakes.ts`), each written where it is known (`happenings.ts`, and one call each in the raids, gatherings, festivals, wishes, wildlife and weather systems). The draw's part, the regulars and the telling (`draws.ts`, `regulars.ts`). The spot and all that moves a memory (`spots.ts`). The guardrail as an exact dry run (`stake.ts` in the sim, `input/stake.ts` in the client). The page *What happened here*, the line of keepsakes on the card's front, the hover, the piece's own card, the news, the slip a telling is overheard on (`ui/memories/`). Fourteen keepsakes and a stake (`art/kits/keepsakes.ts`), one mesh for the town (`render/layers/keepsakes.ts`), a bow a place on the endpaper map. A letter with the first memory, and an ask for the card. To look at it: `?debug&fixture=grown&memories=town+full` (`app/memoriesFixture.ts`), the gallery's `?scene=keepsakes`, and `npm run memories -w @qoti/bench` to read a town's as a player would.

**Where it differs from the brief and the spec** (the spec now says what is built):

- *A memory has a spot of its own*, not one for the whole place. A green with six benches was otherwise one spot, and moving the bench where somebody proposed cost nothing while taking up a lamp at the anchor cost all of it. `PlaceState.spot` went (it had not shipped); `PlaceMemory.tile` came.
- *Only a seat, a fire or an open door holds a spot.* At first anything of a place's within two tiles did, and in the grown village no bench could be lost at all: the Lantern Walk runs past every one of them and took its memories. Now a walk keeps what happened along it and takes nothing else, and a family's porch the same.
- *Kinds rest* (`MemoryKindDef.rest`), town-wide. Without it a village of 150 wrote down a first evening, a first friend or a newcomer most days, which is a register and not a memory.
- *Eight hours at least* before what waits is forgotten: a bench taken up at five in the morning has until six the next day.
- *One gate instead of a check in every tool.* `session.submit` holds any command that comes near a place that remembers while the worker says what it would really cost, so a tool written tomorrow cannot forget to ask, and undo and a plan's approval are asked about like the rest. The question comes only when something would be lost: in the grown village, with nineteen memories in twelve places, taking up the very piece a memory hangs on asks for one in five of them, and the other four are held by a bench beside it or the cafe it belongs to.
- *A road asks nothing by itself*: it cannot be laid over a piece, so the question comes when the bench is taken up to make way, or when the plan that does both is approved.
- *Tellers are somebody*: in it, saw it, or only heard. The three have words of their own by temper, and the page never has a regular say "I was there" of a thing from before their time.
- Two kinds more than the spec named: a gang stopped before it began, and the circus.

**Found on the way.** The place card had been laid out as a button on the meeting's table, 194 pixels wide and cream on cream, since `.place` in `ui/meeting/meeting.css` was a rule for every element of that class. It is `button.place` now, and `stylesheets.test.ts` holds any class a stylesheet styles by itself to one feature. The piece's own card also removed a partner's piece without asking; it asks now.

**Numbers.** Sixty days on three seeds with raids on, the bench's own player and no pair to set out a picnic (`npm run memories -w @qoti/bench`):

| Seed | People | Places | Remember | With one, two, three, four, five | Written | Lost |
|---|---|---|---|---|---|---|
| oak | 155 | 70 | 16 | 11, 3, 2, 0, 0 | 23 | 0 |
| hazel | 162 | 59 | 18 | 12, 4, 1, 1, 0 | 27 | 0 |
| birch | 56 | 22 | 7 | 4, 0, 1, 1, 1 | 16 | 0 |

By kind, of the 66: a new family's first evening 14, a wish 14, a first sighting 14, a last working day 9, a festival 5, a wedding 4, a couple's first evening 2, a captive 2, the circus 1, a first friend 1. A first year alone leaves six to eight memories at four to six places. A place that remembers draws 4 to 6 points more for it on average.

*What they move in an evening.* The grown village with sixteen memories in twelve places, played on six days from the same morning: 77.1% out on a fair evening with them and 79.0% without, 4% fewer people at a place in an evening hour, as many gaps (24), 250 friendships and 255, 196 people and 202. Within the tenth asked for.

*What they move in sixty days is not settled.* Played from the first morning, any change at all sends a bench town down another road, and the roads differ by far more than a tenth: oak ends with 155 people with memories and 103 without, hazel with 162 and 203, birch with 56 and 163. Over the three the share out on a fair evening is 5% higher with them and the people 20% fewer, which three seeds cannot tell from chance. Birch is the one to watch: with nothing drawn it came to 163, with the telling alone 101, at one point a memory 94, at two 52, at three 59 and 56. The bench's player does not read a place's draw, so if that is more than luck it comes through where folk spend their evenings.

*What they cost*, in processor time in the grown village: the hourly pass 0.15 ms at the median, a few milliseconds in the hours something is written (the whole list of places is sent then); settling with nothing to settle 0.06 ms; the dry run behind the question 40 to 60 ms in the worker.

**In the browser** (`apps/client/e2e/keepsakes.spec.ts`): a bench that remembers, its page told, the Move tool asked, left, moved and undone. It passed before the hub was merged in. On the merged branch it got as far as the question with both memories written out, and then ran out of its time on a machine that drew a frame a minute; the last three steps want one run on an ordinary host.

**What I would do next.** Six or eight seeds more of the sixty days, with and without, before the wave ships. A line of the evening edition when something was written down that day. The walk is to raise a place's best line off it in passing (3, The camera): `toldAt` and `lineOf` (`ui/memories/telling.ts`) have the words, `hearsay.ts` the slip.

