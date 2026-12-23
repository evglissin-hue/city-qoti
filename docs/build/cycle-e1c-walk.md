# E1C: The evening walk

**Branch**: `cycle/e1c-walk` from the hub. **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 3 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

The heart of a session. At five the light turns gold, one of you presses a key, and the two of you are standing in your own street at the height of your own people, side by side, with a lantern each. You stroll it. You see what is wrong with it and what is lovely about it. When you sit down at the end you know what tomorrow is for.

## Read first

`docs/spec/19-evenings.md` (The day in two acts, The round, Footfall); `apps/client/src/app/walk.ts`, `input/walk.ts`, `render/renderer.ts` (`walkWith`), `input/camera.ts` (the rig, `saveView`, how low it goes), `input/teaBreak.ts`, `render/layers/{agents,lights,musicians,presence}.ts`, `render/greetings.ts`, `net/` and `render/presence.ts` (the partner's cursor); `packages/sim/src/systems/movement/paths.ts`, `systems/residents/{round,overrides,evening}.ts`, `systems/places/`, `systems/gaps/darkDoor.ts`, `systems/supplies/api.ts` (`decorLit`), `systems/threats/watched.ts`, `view/tourism.ts` (`writeGuestRows`: walkers that exist only on screen).

## Build

1. **The way** (`systems/walk/way.ts`, `commands/walk.ts`): points, the path through them on roads and paths (`pathFor`; a stretch over open ground only where there is no other), the usual way, the end with a seat. Laying it is a pleasure on screen: the camera eases up to see the town, a ribbon of light runs along the way as either of you puts a point down, each point in its owner's color, both screens at once; the length in minutes, the places it passes by name.
2. **The walk** (`systems/walk/index.ts`): setting off, joining, leaving, the pace, the end and the seat, the clock held to 1x at most while it is on (`speed.ts`: one small read), what happens if the way is broken mid-walk, a storm, a raid's bell, a pause, a reload, a seat that drops. Where you are on it is a pure function of the way and the tick.
3. **The two of you** (`render/layers/strollers.ts`): figures from the residents' own kit with a coat, a scarf in the seat's color and a lantern that lights the street (the light map), walking side by side, with real footsteps; you see your own shoulder and lantern at the edge of the picture and your partner beside you. Folk greet you (`greetings.ts`), by hearts; children and a dog fall in behind for a while; the fourth-heart ones say a word (a bubble in their own voice). The companion of a solo walk is a real resident on a real errand (a schedule override).
4. **The camera** (`input/stroll.ts`): a head's height above a doll's, a tile or so behind your own shoulder, never through a wall or a tree; looks where you go; turns with a drag or the arrow keys and drifts back; steps of the same smoothness as `walkWith`; reduced motion cuts instead of gliding. At that height the near level, the grass and the lamps must be beautiful: look hard at your pictures and tune the distance, the lens and the haze for it.
5. **Sights** (`content/sights.ts`, `systems/walk/sights.ts`): the twelve kinds of the spec, each a pure reader of the state near the way, each with its lane, wordings, what would put it right, and its test for right. Quality over count: at most nine or ten along a way, spread, never two of a kind in one street unless it is true. On screen a sight is a catch of light at the thing itself as you come near, a word when you look at it, a press to notice, and a small paper tag in your color that stays. Three each; the companion notices up to three of what you passed by.
6. **Tomorrow** (`systems/table/asks/walk.ts`): the noticed things are the next morning's card; put right, let go after three days, the lap of honor, hearts, thanks, the memory at the end place (`remember`).
7. **Around it**: the key (free, with its line in the help card), the door card for the partner, the offer at 17:00 (one small quiet thing by the clock, never a popup), the places' memories rising in handwriting as you pass (they are `PlaceView.memories`), a page in the evening edition with the way drawn on it, the letter that introduces it, music that comes down to a few instruments (`audio/`), and the end of it: sitting side by side until nine.

## Acceptance

- Unit tests: the way, the pace on both screens from a save in the middle, each sight offered and put right, three each, solo and away, the clock.
- e2e: two browsers lay a way together, set off, both see both figures, each notices one, sit; next morning's card holds both.
- Pictures: laying the way; four along a walk at 17:40, 18:30, 19:30 and 20:30 in spring, one in autumn, one in snow; a sight before and after noticing; sitting at the end; solo with a companion.
- The frame's cost on a walk at Medium against `walkWith` today.
- Spec 23 (3), `19-evenings.md` and `17-presentation.md` say what is built.
