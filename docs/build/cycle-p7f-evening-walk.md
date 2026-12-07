# P7F: Walk with a villager through the evening

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Opus. **Branch**: `cycle/p7f-evening-walk` from the integration branch after P7.0. **Wave**: one, alongside P7A to P7E.

## Goal

You can already follow a resident: the camera glides to 10 tiles and keeps them in the middle, holding at the door when they go in. P6 brought the camera down to the street and the figures up close, and the evening round is where the village is at its best. A stroll mode, walking the streets at eye level, is planned for I5, and the spec says the evening round is the natural stroll. When this track is done, "Walk with them" takes the camera down beside a villager. It walks their evening with them: out of the door, along the lane to the places they chose, a slow look around while they sit, then on and home. The street's sounds (P7A) are close around you, and you can hand over to a friend they meet.

## What exists

- **Following** (`render/renderer.ts`: `follow(id)`, `followStep`, `FOLLOW_NEAR` 10): the focus glides after the resident at 0.42 s, yaw and pitch untouched, holding at the door indoors; `ui.following` is set in `ui/panels/ResidentInspector.tsx` and cleared when the resident is gone (`session.ts`). Following turns on the close-up quality path (`render/quality.ts`).
- **The camera** (`input/camera.ts`, P6C): 4.5 to 320 tiles, the street curve from 20 tiles (pitch eases to 18 degrees at 4.5, the gaze lifts toward the horizon, clearance over ground, roofs and trees). Photo mode relaxes the limits.
- **Tea-break mode** (`app/teaBreakHost.ts`, `input/teaBreak.ts`): an idle camera that follows a resident at 10 tiles with a slow turn, gives the view back exactly on any input, and cuts instead of gliding under reduced motion.
- **The evening round** (`packages/sim/src/systems/residents/round.ts`): between 17:00 and 17:30 each grown-up plans 1 to 3 stops, saved in `EveningsState.routes`; places (`systems/places/`) have names and draws; the mirror carries routes and places to the client.

## Direction (the master's)

1. **Walk with them.** On the resident card, "Walk with them" (beside Follow) brings the camera down to about 6 tiles, behind and a little to one side, looking along their way. It turns with their heading, smoothed so it never swings, and keeps P6C's clearance. Any input gives the view back, as tea break does. It is per seat and sends nothing.
2. **Their evening.** During the round, a small line on the card says where they are going next: the place's name and its glyph, no paragraph.
   - On arrival, the camera eases into a slow half orbit of the place while they sit, then walks on with them.
   - When they go indoors, the camera waits a moment at the door, then offers "Walk with someone else?" with a neighbor who is out.
   - Outside the round it works the same through the day.
3. **Hand over.** When they meet a friend or share a place with someone, a chip with that person's name lets you switch with a glide.
4. **Sound.** P7A's street-level mix is what you hear; nothing extra here.
5. **Comfort.** No sudden cuts, no roof or tree between you and them (fall back to a higher angle for a moment rather than clip), reduced motion respected, and the frame rate held (the close-up quality path as today).

## You own

- `input/camera.ts` (a walk mode, additive), the follow step in `render/renderer.ts`, `ui/panels/ResidentInspector.tsx` (the controls and the next-stop line), a small chip for handing over, tests, shots

Not yours: the round in the sim, P7A's sounds, tea-break mode's own behavior (keep it working), photo mode.

## Tasks

1. **Before**: following a resident through an evening today, as shots and a short note on what feels off.
2. The walk mode's framing and turning on a lane at dusk: the **direction check** with shots.
3. The places (the half orbit), indoors and the offer, the hand over, the next-stop line.
4. Tests: the camera stays clear of roofs and trees along a route; it gives the view back on input; it offers someone else when the resident stays in; the hand over picks a person at the same place; reduced motion cuts; nothing is sent to the other seat.
5. **After**: shots along one villager's evening (door, lane, a place, home), and the frame cost against following today.

## Acceptance criteria

- [ ] "Walk with them" walks a villager's evening at street level, smoothly, clear of roofs, with the next stop shown and a hand over to a friend.
- [ ] Any input gives the view back; reduced motion respected; per seat only.
- [ ] Frame cost no worse than following today on Medium; typecheck, lint, unit tests and the camera e2e specs pass.

## As built (P7F, 2026-12-07)

"Walk with them" on the resident card (`ResidentInspector.tsx`, beside Follow) walks the camera beside a villager: `input/walk.ts` (the pure tracker: framing 6 tiles behind and 0.32 rad aside, the sim's heading and gait eased and capped at 0.7 rad/s, the clearer side, a half circle at 7.5 tiles while they stop, the door, reduced motion's 3-tile cuts, the hand over and the offer), `CameraController.walkTo` and `raiseFor` (additive; walking, crowns count on the sight line, which is checked from a tenth of the way out in a band a quarter tile wide, and the focus stays within 4 degrees of the middle), `Renderer.walkWith` and `walking` in the follow step, `app/walk.ts` (the session side: saves and restores the player's view, ends on any input on the valley, finds the hand over and the offer, sends nothing) and `ui/panels/WalkChip.tsx` (the strip under the top bar). The card's next stop line is `ui/panels/walkWords.ts`. Shots, frame costs and the checks: `docs/build/p7f-report.md`. Open: on the lane the walk drew up to 23% more draws and 28% more triangles than following at the same moments (single samples on a software renderer, inside the 300 and 3 M budgets); the master's perf table decides.
