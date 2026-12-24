# E1D: Things that take two

**Branch**: `cycle/e1d-duets` from the hub. **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 8 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

Five moments in the life of a town that the two of you do with your own hands at the same second, laugh at when they go wrong, and find a plaque about three years later.

## Read first

`docs/spec/12-hearth.md` (Village projects), `16-coop.md` (Together moments); `packages/sim/src/systems/{projects,watch,festivals/together,hearth/patterns}/`, `systems/supplies/api.ts` (`decorLit`), `speed.ts`, `turn.ts` (when a command lands); `packages/protocol/src/roomCore.ts` (how long a command takes to come back); client `render/{proclamation,moments,lampSequence}.ts`, `render/layers/{projects,lights,moments}.ts`, `audio/{bells,bellSynth}.ts`, `ui/panels/ProjectDone.tsx`, `packages/art/src/kits/{memorials,projects}.ts` (what a plaque looks like).

## Build

1. **The machine** (`systems/duets/`): an act's moment comes (`ready`), a hand is laid (`duet.begin`, with or without asking a resident), the other hand (`duet.join`), the call and the beat judged in ticks with a window wide enough for a relay a quarter of a second away (measure it; about 12 ticks at 1x is a start, and the clock is held to 1x while hands are on), a miss, letting go, a seat that drops, done: plaque, memory, Chronicle with a picture, once and never again. The resident's hand is good but human: it leans on the beat, and one in eight is late.
2. **The five acts**, each its own small game with its own feel (`content/duets.ts` for words and numbers):
   - *Raise the frame*: eight heaves, the bent rising a notch with each, slipping one on a miss; the foreman's calls are his own.
   - *Light the walk from either end*: each of you walks a taper along the lamps with the pointer; the pools of light come toward each other; the last lamp is lit by both.
   - *Ring them in*: three bells, a phrase of up to five notes played by keys or clicks, answered by the other; real bells (`bellSynth`), and the town stops to listen.
   - *Plant the green's oak*: one holds the sapling true against a lean that wanders (few, slow inputs: this goes through the relay), one fills; it stays a named tree with a rail round it and is never felled by a mistake (the guardrail asks).
   - *Open the bridge*: both walk out from their bank and meet on the crown; the ribbon.
   If one of these turns out less than lovely, make a better one in its place and say so.
3. **On screen**: the ready act is a small thing standing at its spot (a rope coiled round a peg, a taper in a jar) and a line on the card (`systems/table/asks/duets.ts`); joining is one press for the partner from wherever they are; during it the camera comes down close for both (each from their own side), the interface goes away, and what your partner's hand does you see the moment it lands. It must feel good: weight in the haul, a creak, dust, a cheer.
4. **Afterward**: the plaque (`packages/art/src/kits/duets.ts`, a real piece with the act, the date and the names cut in it, readable near), what folk say about it, a small page in the Storybook or the Chronicle with the picture.
5. A valley where the moment passed before this version (the hall long built, the bridge long open) is offered it anew, kindly (the frame of the *next* project; "the bridge has never been opened properly").

## Acceptance

- Unit tests: each act through commands, on the beat and off it, at 0, 100 and 250 ms of relay, a drop in the middle, solo, away, once only.
- e2e: two browsers raise the frame.
- Pictures or a strip of frames for each act from both seats, and the plaque.
- Spec 23 (8) and `16-coop.md` (Together moments) say what is built.
## As built

**All five acts are in, each whole**: a mark on the ground, a pin and a tag, a line on the card, both hands (the other founder's or a neighbor's), the act, the plate, the memory, the Chronicle's page with a picture, words from people who were there.

### How it is put together

- **The sim** (`packages/sim/src/systems/duets/`): `act.ts` is what an act is, `course.ts` the way of every act (a hand, the other hand, the count, a drop, letting go, done), `acts/` one file each, `ground.ts` the clearing an act on open ground is put on, `plaque.ts` where a plate can be read and stands. What an act keeps in its `data`, and what a hand's number means, is one table an act in `rules/duets.ts`, which the screens read too. The content is `packages/content/src/duets/`, one file an act with its numbers, its lines, its plate, its Chronicle page and its memory.
- **Fair over a wire**: an act has a clock of its own, a count a turn, held while the clock is stopped or somebody has dropped. A hand's word (`duet.act { n, at }`) carries the count its own screen stood at, and is judged by that up to twelve counts back (`DUETS.lag`). The oak keeps the last fourteen bends of its lean, so a spadeful is judged by how it leaned on the thrower's screen; a loop of the bow is measured by its puller's clock.
- **Felt at once**: each act has a scene (pure sums, `render/duets/<act>/scene.ts`), a rig that draws it, hands that answer the keys and the pointer (`app/duetHands/`) and a face (`ui/duet/acts/`). What one's own hand does shows and sounds on the frame it is done, by the sim's own rules, and the relay's word is believed after. Anything the relay has not confirmed in 28 counts is let go of (`TRUST`): a word lost in the moment somebody dropped would otherwise have left a founder waiting on a foot that was never put down.
- **The camera** (`clearShot`) has a few ways of taking each picture, takes the first with no wall, crown or lamppost in it, and comes in where there is none. A thing on open ground turns to where there is room to stand and look (`openHeading`).
- **Adding one**: a content file, a sim act, a scene, a rig, hands, a face, a mark, a plate's kit; one sorted line each in six registries.

### Against the brief

- *Ring them in* is judged by its order and never by its time, so a relay cannot spoil it. The tower keeps the last phrase and rings it every evening at seven (`app/towerTune.ts`).
- *The green's oak* grows a stage a season (`systems/trees`), is no lodge's timber (`forestry.ts`), and has a rail that is a piece like any other, so nothing is built or paved where it stands. It is grown and drawn as the valley's trees are (`kits/duetSapling.ts`: a form of its own for the tree kit, with their leaves, wind and year), a season each as three sizes of itself, and after that it is the valley's oak that grows alone in the open, as wide as the chalk ring they drew for it.
- *Open the bridge* has no drum: a drum over a relay is somebody else's beat. The two keep step with each other instead, never more than one ahead, and the bow is as even as they make it.
- The guardrail is `app/duetGuard.ts`, asked in `Session.submit` before a command leaves (and before the memories' own gate): the oak, its rail and the plates.
- The five memories (`duetMemories`) are in the list of what a place can remember, so the nearest place to sit within five tiles keeps one, with its keepsake and its tellers. Where there is nowhere to sit there is still the plate and the Chronicle's page.
- A valley whose moments passed long ago is offered four of them as it stands (the lamps, the bells, the oak, the longest bridge) and the frame with its next Village project. One that has finished every project with a frame in it has no frame left to raise.

### Checks

- `packages/sim/test/duets/`: every act through commands at 0, 100 and 250 ms, on the beat and off it, a drop in the middle, solo, put down, once only, the same hash twice over; and the bench beside one remembers it.
- `app/duetHands/hands.long.test.ts`: every act played by its real keys and scenes over a 100 ms wire, and over a 250 ms one that loses a word in eight. `ui/duet/acts/words.test.ts`: everything that is said, all the way through each act, to a pair and to a founder alone.
- `e2e/raise-the-frame.spec.ts`: two browsers raise the frame and have the same plate. It has not been seen to pass yet: on the machine it was written on, short of memory and shared by ten, the farthest it came was the second browser loading the valley. What comes after that is unproven in a browser.
- Fixtures: `?debug&fixture=grown&duet=<spec>` (`app/duetFixture.ts`); several acts at once with a plus between them.
