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
