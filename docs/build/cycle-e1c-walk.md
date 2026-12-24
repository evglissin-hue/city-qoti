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

## As built (2026-12-24)

What it is and how it plays is in `docs/spec/23-two-at-the-table.md`, 3. What follows is where things are, where it differs from the brief, and what was measured.

**Where things are**

- Every number and word: `packages/content/src/sights.ts` (`WALK`, the twelve sights, the letter, what the edition says).
- The sim: `packages/sim/src/systems/walk/`. `way.ts` finds the ways, `course.ts` is the walk from the first point to the last step, `pace.ts` where it is (three pure functions the client asks too), `companion.ts` whoever comes along, `noticed.ts` what becomes of what was seen, `sights/` a reader a kind with its test for right, `letter.ts` and `record.ts`. The card's side is `systems/table/asks/walk.ts`, the paper's `view/walkPage.ts`.
- The street: `apps/client/src/render/strollScene.ts` puts everybody where they are, for the figures (`layers/strollers.ts`) and the camera (`input/stroll.ts`) both; `strollPath.ts` is the line two people really walk, `strollCompany.ts` the children, the dog and the lap of honor's open doors, `founderLook.ts` the two of you.
- The screen: `apps/client/src/app/stroll.ts` is the hands and eyes while you are out; `ui/walk/` the slips, tags, voices, the way card, the door card, the lantern under the clock and the paper's map (`wayMap.ts`).
- To see any of it: `?debug&fixture=grown&noguide&walk=at:18.5+steps:14+pair` (the parts are in `app/walkFixture.ts`), and `__qoti.renderer().strollScene.pin = 14` holds the walk at a step.

**What differs from the brief**

- *Slower, and shorter.* A tile every six ticks and not four, the clock ticking every third turn while a walk is out, and 110 tiles at the most and not 140. At the brief's pace the street went by like a tram; an ordinary way of 45 tiles now takes about eighty seconds, a long one three minutes and a half. A way too long for what is left of the evening is joined part way along, so that it still ends at its seat.
- *Fewer things to notice, all of them before you.* A sight counts only if it lies ahead of you for a couple of steps with no house in between. On the well-kept fixtures that is three to five a walk; a street that has been let go has more.
- *Noticed things hold still.* The readers go over the whole way each time, since a dark stretch read only from where you are retreats down the street as you walk up to it.
- *The companion goes home when your partner comes*, and what is noticed waits for the morning even when a valley's first card is dealt the same evening.
- *The children and the dog run ahead of you, or down the street to meet you*, and not behind: behind you is behind the camera.
- *The tune* comes down to under half and its next piece is played by as few as a hamlet has; nothing new was recorded. Footsteps are the street's own, under your own feet.

**Bugs the tests found on the way**: what was noticed was never looked in on (the clock has moved on by one when a system's turn comes, so `tick % 50 === 0` never was); a lap of honor could be walked by looking out of the door.

**The new trees.** Leaf and water's trees come down over a street and carry sprays of leaves close to, so the walk measures the very tree that stands there (`strollGround.ts`: its shape, its foot, its near make within two tiles) at the height of a head and of an eye. People go round its low boughs, the camera stands clear of its crown, and where two crowns meet over the road the nearest leaves give way (the near plane moves out, never as far as your back). `strollStreets.long.test.ts` walks the camera down the usual way of both fixtures past every tree as it is drawn, so a new shape of tree that hangs over a road fails there first.

**What was measured.** Reading the whole way for what there is to notice takes 0.9 ms on the grown village and 2.4 ms on the town (best of forty), once every forty ticks of a walk. On the same spot of the grown village at half past six, on the move and at Low, a frame of the walk is 0.8 million triangles in 162 calls; walking with a villager there (`walkWith`) is 0.87 million in 98: fewer triangles, and some sixty calls more for figures, posts and pots in their near make. At Medium the walk alone was 0.97 to 1.27 million in 219 to 246 before leaf and water came in. All headless, so there are no times: those want a machine with a screen.

**Not proven here.** `apps/client/e2e/evening-walk.spec.ts` plays the whole evening in two browsers, from the way to the morning's card. On this machine, with a dozen others at work, the second page never came up inside its four minutes, so it has not been seen to pass. The sound (the ducked tune, your own footsteps, the paper tag) was built from what the audio already had and was not listened to.

**What I would do next.** A few voices more, so that a street heard every evening keeps something back; the lap of honor with music of its own; and a way laid by dragging a finger along the street.
