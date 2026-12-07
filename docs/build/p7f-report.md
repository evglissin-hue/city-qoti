# P7F report: Walk with a villager through the evening

Newest last. Branch `cycle/p7f-evening-walk`, from the integration branch after P7.0 (merged at `e757927d`).

## Direction check (2026-12-07)

### Before: following a villager through an evening today

Shots: `screenshots/p7f-before-01.jpg`, `-06`, `-08` (Nutmeg Hedgerow, 17:57 to 18:04, Medium, 1366 x 768; the grown fixture run on headlessly to 17:36 with `r2x-evening-save.ts`).

What feels off:

1. **They vanish behind roofs.** At 10 tiles the camera stands about 9 tiles up and never turns; when the lane runs behind a cottage from where it stands, the villager is gone (`-08`: Nutmeg is somewhere behind the purple roof). P6C's sight line lifts over roofs between the camera and the *ground point*, but at 10 tiles and 45 degrees that is rarely the villager's own line.
2. **The view never turns with them.** Yaw stays wherever it was, so half the time you look at their face coming toward you and then at the top of their head as they pass under.
3. **Nothing says where they are going.** The card's "This evening" chips read "shop later, a bite later, sit later"; the name of the place is a hover away.
4. **Indoors, it stares at a door** for as long as they stay in, with nothing offered.
5. Frame cost following (Medium): 169 to 187 draws, 0.62 M to 0.77 M triangles.

### The walk as built so far

- **Card**: "Walk with them" beside Follow (`ResidentInspector.tsx`), a toggle; Follow takes over from a walk where the camera stands. A line under the evening rows says where they go next: the stop's glyph and "Next: **the Well Gathering Place**" (only 17:00 to 21:00, only tonight's round, never a stop rain or a full house took).
- **Camera** (`input/walk.ts`, pure; `CameraController.walkTo`, additive): about 6 tiles behind them and 0.32 rad to one side, the view's middle a tile ahead along their way, the player's own pitch on P6C's street curve. The heading is the **sim's** (the agent frame's heading and gait: it looks ahead along their path, and holds at any game speed and frame rate), eased over 1.4 s and capped at 0.7 rad/s, so a corner is a turn, never a swing. The focus sits at most 4 degrees under the middle (P6C allows 11), so they stay clear of the toolbar. While walking, tree crowns count on the sight line as roofs do, and the line is checked every 0.2 tiles in a band a quarter tile either side (a single line clipped eaves in the test).
- **At a place**: standing 2.5 s (the sim says idle or sitting) steps back to 7.5 tiles and eases into a half circle about them over 50 s, then holds; when they walk on, it walks on.
- **Indoors**: the camera holds at the door; after 4 s the strip offers "Walk with someone else? **Name**", the nearest grown-up out of doors.
- **Hand over**: a friend within 2.5 tiles, or (only while stopped at a place) anyone sharing it, friends first, at most two chips with their names; a press glides to them, and an open card follows the walk.
- **The strip** (`ui/panels/WalkChip.tsx`, a 'world' panel): "Walking with **Basil**", the chips, the offer and a × back to your view, top center under the bar (the bottom is the villager's and the toolbar's).
- **Giving the view back**: any press, wheel, pinch or touch on the valley, or any key, puts the player's view back exactly before it acts (window capture, as the tea break). The card's and strip's own buttons do not. Reduced motion: the walk cuts to a new framing only when they leave a 3-tile box, and never circles. Per seat: nothing is sent (it marks the villager followed locally, which also holds a tea break back).

Shots (Medium, 1366 x 768):

- `p7f-dc-walk-00` to `-02`: Basil Saltmarsh on the lane to the market stall, 19:09 to 19:11. `-00` mid glide down, `-01` behind and to one side, `-02` along the lantern lane with Basil in the middle.
- `p7f-dc-sit-01`, `-02`: Campion Heathergill sitting by a lantern at 19:37, the half circle begun, chips for Cassius and Marina who share the place, "Next: the Well Gathering Place" on the card.

Frame cost walking (Medium, same valley): 188 to 193 draws, 0.57 M to 0.63 M triangles on the lane; 149 draws, 0.42 M lingering. Not worse than following (169 to 187, 0.62 M to 0.77 M); the After table will measure both from the same cameras.

### What I am changing next (unless the master says otherwise)

1. **The camera rises steeply in close lanes** (`-01`, `-02` stand 5 to 8 tiles up instead of 2; `sit-02` is nearly top down at 11). The clearance is doing its job (no clipping) but it lifts too often. I will let the walk **choose its side**: every half second it asks the rig how high each of three yaws (behind, either side) would have to stand, and moves to a clearer one with hysteresis; the half circle starts from the clearest of eight directions and turns toward the clearer neighbor, skipping arcs that would lift it more than a tile.
2. Tests still to come: the host (input gives the view back, a stay indoors offers someone else, a hand over at the same place, nothing sent), the next-stop line, and the camera e2e specs (`p6c-camera.spec.ts`, `v4c` tea break) unchanged.
3. The After: one villager's evening (door, lane, a place, home), and the frame cost against following from the same cameras.

### Notes for the master

- **No sounds or pieces** needed: the walk hears P7A's street-level mix as the camera does; nothing extra.
- **This container's sim runs at 0.2 to 1 tick a second** under the software renderer (the local room's turn timer shares the main thread with the frames), so a live evening cannot be shot here at game speed. I shoot evening saves made headlessly (`r2x-evening-save.ts`) at the times the After needs, and the tracker reads the sim's gait so its decisions do not depend on frame rate.
- **Small edits outside my paths**: `app/debug.ts` (one hook, `residentDetail`), `ui/panels/Day.tsx` (`STOP_GLYPH` exported), `ui/panels/index.ts` (one registry line, `walk`). New files: `app/walk.ts`, `input/walk.ts` and its test, `ui/panels/WalkChip.tsx`, `walk.css`, `walkWords.ts`.

## Done (2026-12-07)

Everything in the direction check, plus the two changes it promised, and one more the After shots asked for.

### Since the direction check

1. **The walk picks its side** (`WalkTracker.consider`, `CameraController.raiseFor`): twice a second it asks the rig how high three yaws (behind, or 0.32 rad either side) would have to stand, and moves to one that needs 0.6 tiles less, easing over at half the turn cap. The half circle starts from the clearest of eight ways round, turns toward the clearer neighbor and waits out an arc that would lift it more than a tile. On Basil's lane the camera now stands 2.7 to 4.2 tiles up (5 to 8 before).
2. **The walk's sight line starts a tenth of the way out** (P6C starts at a quarter, since there the focus is often a building's own ground). The first After shot at a place had Basil hidden behind a cottage gable inside that quarter; walking, the focus is the villager, who has no roof of their own.
3. **A walk begun with them indoors** waits at their home (the strip says they have gone in, and offers someone else after 4 s) and walks on when they come out.

### After: one villager's evening

Basil Saltmarsh (86), the grown fixture run on headlessly to each time (`r2x-evening-save.ts`), Medium, 1366 x 768:

- `p7f-after-walk-18.98-01`: out of the door at 19:03, behind him on the lantern lane, at street level.
- `p7f-after-walk-19.15-01`: on the lane toward the market stall, 19:10.
- `p7f-after-walk-20.75-02`: at his second stop, "enjoying the view of the water", the half circle under way at 7.5 tiles, between a cottage and a hedge. The tightest spot of the evening: he is in view, a bush in front of his knees.
- `p7f-after-walk-21.3-01`: walking home at 21:18.
- `p7f-after-walk-21.8-01`: indoors at 21:48, the camera waiting at his door.

Frame cost, walking against following at the same moments (Medium; one sample each, the container's software renderer):

| Moment | Walking: draws, triangles | Following: draws, triangles |
|---|---|---|
| 19:03 out of the door | 202, 0.67 M | 164, 0.63 M |
| 19:10 the lane | 191, 0.58 M | 170, 0.54 M |
| 20:45 at a place | 140 to 145, 0.50 to 0.58 M | 148, 0.55 M |
| 21:18 walking home | 157, 0.77 M | 155, 0.60 M |
| 21:48 indoors | 108, 0.41 M | 205, 1.58 M (follow had nothing to frame and stayed at 60 tiles) |

Walking is on the same close-up quality path as following. Down at the street a lane facing a row of lit houses shows more of them than following's higher camera does, so draws are 0 to 23% up and triangles 0 to 28% up on the lane, inside P6's 15% at the place and indoors, and far inside 300 draws and 3 M triangles everywhere. **This is the one acceptance line I cannot say is met outright**: the lane frames run over P6's 15% against following at these moments. These are single samples on a software renderer, and the cameras differ (that is the feature). The master's perf table on real hardware decides; if it needs to come down, the walk can drop the street detail cut (`STREET_DETAIL_CUT`) a step while walking.

### Checks

- Typecheck and lint pass. Unit tests: `input/walk.test.ts` (15: framing, turning under the cap, the half circle, the door, reduced motion's cuts, the hand over, the offer, the sim's gait, the side choice, a route with roofs and trees kept off the line), `app/walk.test.ts` (5: input on the valley gives the view back and the interface's buttons do not, a key and a wheel too, the offer after a stay indoors, the hand over at the same place, nothing sent), `ui/panels/walkWords.test.ts` (3: the next stop line). `npm test`: 537 files, 5,049 tests (3 skipped) pass after one fix (the walk read `?debug` at import, which broke two files loading the panel registry outside a page). `npm run build` passes. End to end (alone, ports 5291 and 8891): `p7f-walk.spec.ts` (walk, a key gives the exact view back, the × does too, nothing submitted) and `p6c-camera.spec.ts` pass. The tea break is a script (`v4c-tea-break.mjs`), not a spec; its guard reads `ui.following`, which a walk sets, so a walk holds a tea break back as a follow does.
- Not done here: the door's offer shows after 4 s of frame time, and this container's frames come seconds apart (the renderer's frame time is capped at 0.1 s), so the live offer did not appear in the 21:48 shot within the run; the host test covers it.
