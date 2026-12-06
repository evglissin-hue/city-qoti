# P6C report: a closer camera

## Direction check (2026-12-05)

**What is built** (branch `cycle/p6c-camera`):

- **The zoom curve** (`input/camera.ts`): the play camera now comes in to 4.5 tiles (was 12). From 20 tiles in, the pitch eases (smoothstep on distance) from the player's angle toward 22 degrees plus 60% of the player's own tilt away from 45, so at the nearest the default 45 stands at 22 and the range is 13 to 34 (a player's T and G still tilt inside it). Closer in, the gaze also lifts off the focus toward the horizon (up to 55% of the camera's height over it), so at street level the view looks out over the lane at about 10 degrees below level and the far valley and the hills show. The camera still turns about the ground point, so pan, zoom-to-cursor and the follow behave as before. Photo mode uses the same curve (no jump on entering it).
- **Clearance**: the camera keeps 0.35 tiles above whatever is under it (its tile and four points a third of a tile round): the ground, a tree's crown, and a building's top as actually drawn (`KeyedBatch.topOf`, the buildings layer's `topOf`). It eases up over a roof and never goes below a hard floor 0.1 above it; the near plane comes in with the camera (0.15 at the nearest).
- **Haze and lens**: `hazeFor` takes the horizon share; at street level the haze opens to 480 tiles so the far valley shows softened (at 150 the valley's edge went flat grey against the rim hills, which keep their own haze). The tilt-shift returns below 10 tiles (0.55 at the nearest), so the foreground and the far hills soften and the street stays sharp. The renderer's focus (near detail, meadow, the lens) stays on the ground point the player looks at, not where the lifted gaze would hit the ground.
- **Follow and tea break**: following a resident from farther than 14 tiles comes in to 10 beside them; the tea break's follow is at 10 tiles (was 26), its circle stays at 34.

**Shots** (`docs/build/screenshots/`, Medium, grown village, 11:00, the street before a home door):

- `p6c-before-street-12p30-11.jpg`: today's closest view (12 tiles, 30 degrees).
- `p6c-dir-street-12-11.jpg`, `p6c-dir-street-8-11.jpg`, `p6c-dir-street-5-11.jpg`: the curve at 12, 8 and 5 tiles at the default tilt.
- `p6c-dir-street-5p30-11.jpg`: 5 tiles with the player's tilt at its lowest (13 degrees shown): the most sky and hills.
- Befores at all three spots and hours: `p6c-before-{street,play,green}-12p30-{11,18.5,22}.jpg`.

**Numbers** (Medium, draws and triangles; at rest the still frame's own passes count):

| view | at rest | moving |
|---|---|---|
| before, 12 tiles at 30, street | 154, 0.80 M | 103, 0.52 M |
| before, play place (worst of three hours) | 194, 1.28 M | 197, 1.46 M |
| before, green (worst) | 186, 1.29 M | 125, 0.71 M |
| after, 12 tiles, street | 152, 0.82 M | 102, 0.39 M |
| after, 8 tiles, street | 141, 0.57 M | 105, 0.33 M |
| after, 5 tiles, street | 141, 0.56 M | 102, 0.31 M |

Closer views draw less: the frustum holds fewer things than the 12-tile view, even with the hills in it.

**Tests**: `camera.test.ts` adds the curve (wide views untouched, 22 at the nearest, monotone in distance and in tilt), a wheel-in that tilts steadily toward the horizon, and clearance (never below a roof, the ground or a tree at any yaw while gliding in over a row of tall buildings, a rise and a tree; a snap lands clear). A new e2e spec `p6c-camera.spec.ts` rolls the wheel in over a street, turns round at street level, checks clearance, the budget and the still frame, and rolls back out.

**For the master**:

1. The rim hills (`render/layers/horizon.ts`, V3C) were painted for high views: from the street they read saturated green with a seam where the valley's ground meets them (see `p6c-dir-street-5p30-11.jpg`). The default tilt shows only a sliver of them. A camera-height term in their aerial haze would fix it; it is not my file, so I left it. Say if you want me to take it.
2. No double-click or key for "come down here": the single letters are nearly all taken and a double left click belongs to the tools. The wheel and + and - reach the street; the follow comes down beside a resident.

**Next**: after shots at the three spots by day, golden hour and night at 5 tiles, Low at the opening camera and at street level, the e2e camera, tea break and follow specs.

## Done (2026-12-06)

**Since the direction check**:

- **Detail distances at street level**: the first after set showed the play place at 1.73 M triangles at rest (before: 1.28 M), because standing inside the village put half of it within Medium's 60-tile full-detail distance. The renderer now shrinks the building and decor or tree detail distances by up to 60% along the zoom curve, in quarter steps (`renderer.ts` `applyStreetDetail`). The far end of the lane draws its far level, a few pixels tall.
- **Sight line**: at the green the camera stood behind a long cottage and its roof filled the frame. The clearance now also lifts the camera so the line from it to the focus clears every roof between them (sampled every 0.4 tiles from a quarter of the way out), eased like the rest and capped at 1.3 times the distance. In a narrow lane behind a long roof the view tips steeply down (`p6c-after-green-5-22.jpg`); a player can turn round to come back down. Pulling the camera in front of the roof instead is the other way to do it; I kept your "eases up".
- **Zoom to the cursor**: with the gaze lifted, the ground under the screen's middle lies past the focus, so each notch dragged the view forward. The cursor is now measured from where the middle meets the ground, so zooming at the middle never drifts.

**After** (Medium, grown village, 5 tiles, default tilt; befores at 12 tiles and 30 degrees; draws and triangles):

| spot | before at rest (worst hour) | after at rest (worst hour) | before moving (worst) | after moving (worst) |
|---|---|---|---|---|
| street | 158, 0.99 M | 142, 0.51 M | 115, 0.52 M | 104, 0.33 M |
| play place | 194, 1.28 M | 197, 1.12 M | 197, 1.46 M | 197, 0.93 M |
| green | 186, 1.29 M | 173, 0.55 M | 125, 0.71 M | 121, 0.34 M |

Low, opening camera: 525,648 triangles before, 527,656 after (noise; nothing changes at 60 tiles), 123 to 124 draws. Low at street level (5 tiles, street): 134 draws, 0.34 M (the base's closest, 12 tiles: 141, 0.35 M). The still frame holds at rest on Medium (`still` or `sample` in every row).

**Shots**: `p6c-after-{street,play,green}-5-{11,18.5,22}.jpg`, and `p6c-sheet.jpg` (before and after side by side, one row a spot, one pair a time of day).

**Checks**: typecheck and lint pass; all 4,684 unit tests pass (the camera's 14, with the sight line; `post.test.ts` moved its no-blur distance from 0 to 30 tiles since the lens now softens close in); e2e `p6c-camera.spec.ts` passes alone (1 test, 1.8 min) and `v4c-tea-break.spec.ts` passes alone (15). There is no separate follow spec; the follow's come-in is in `renderer.ts` `follow`.

**Files outside mine** (small): `render/batch.ts` (`topOf`), `render/layers/buildings.ts` (the layer's `topOf` and its `BuildingsLayer` type), `render/layers/index.ts` (the type's export), `render/look.ts` (`tiltFor`'s close ramp), `render/post.test.ts` (one distance). Shared: `CHANGELOG.md` (one line), `docs/spec/17-presentation.md` (the Camera section).

**Left for you**: the rim hills from the street (`horizon.ts`, direction check item 1), and whether you want a "come down here" key.

## Second round, on the master's answers (2026-12-06)

- **The rim hills** (`render/layers/horizon.ts`): their aerial haze now has a low-view term: how far a fragment stands above the camera's line of sight (rise over distance) fades from 0, seen steeply from above, to full, seen across. From the street the hills read pale and cool against the sky, each ridge hazier than the one before it (0.3 plus up to 0.55 more with distance). The street-level scene haze (`HORIZON_HAZE`) is now 260 tiles, so the valley's far ground and the first ridge meet at about the same paleness and the dark seam is gone. At the opening camera nothing changes (the hills sit far below the camera's line of sight). Shots: before `p6c-dir-street-5p30-11.jpg` and `p6c-hills-before-street-70-11.jpg`; after `p6c-hills-after-street-5p30-11.jpg` (low tilt), `p6c-hills-after-street-5-11.jpg` (default tilt) and `p6c-hills-after-street-70-11.jpg` (70 tiles, unchanged).
- **A band of sky at the default tilt**: rather than more gaze lift, which pushed the street (the focus) off the bottom of the frame, the street pitch is now 18 degrees at the nearest (was 22; the range is 9 to 30). The camera stands lower, the street stays in the lower third and the hills and the sky take the top tenth. Where a tree or a roof by the camera lifts it (the default street shot stands over a cherry tree), there is less sky; turning a little brings it back.
- **The lens's sharp band**: with the gaze lifted the focus sits below the screen's middle, so the moving frames' tilt-shift band is now centered on the focus's screen height (`LeanFrame.setTiltCenter`, kept between 0.2 and 0.8; at the wide views it projects to the middle as before). The close strength is 0.45 (was 0.55). At rest the lens is by depth: a figure 2 tiles past the focus at 5 tiles is inside the sharp band, one 2 tiles nearer gets a trace of softness. No resident near level added (P6G's).
- **Scope**: I did not touch `render/layers/meadow.ts` or `render/layers/nature.ts`. Note for P6F: `env.detailDistance`, which nature, trees, decor, dressing, animals, pets and street read, now shrinks by up to 60% at street level (`renderer.ts` `applyStreetDetail`); P6F's near ring should key off the camera's distance, not that value, or take this into account.

**Numbers** (Medium, street, 11:00): 5 tiles default 138 draws, 0.46 M at rest; 5 tiles low tilt 138, 0.46 M; 70 tiles 188, 1.16 M (before 190, 1.11 M; noise). **Checks**: the client's 1,549 unit tests, lint and format pass; `p6c-camera.spec.ts` passes alone (1.7 min). The tea break spec passed 15 of 15 before this round; this round changes nothing it reads.

## Round three (2026-12-06)

Merged `origin/claude/quirky-ramanujan-j4u3ow` (4b69c958) first; nothing under audio touched. Same camera before and after: the `home` street spot, 5 tiles, default tilt, summer, 11:00, 18:30 and 22:00 (`p6c-r3-before-street-5-*.jpg`, `p6c-r3-after-street-5-*.jpg`).

1. **The band at the top.** Two causes. The camera at this spot stands raised over a cherry crown, and the gaze lift was a share of the height *before* the raise, so a raise tipped the view down and the band was all hazed land. And far land and hills hazed toward the horizon's own color at under half strength, so they stayed grey-green, khaki or teal. Now:
   - The gaze lifts by up to 65% of the camera's height as it stands, a raise included, capped so the focus stays within 11 degrees under the middle of the view (`camera.ts` `liftHeight`). The horizon keeps its place and a band of sky shows.
   - At street level by day the scene's haze color leans 30% toward a pale air (`renderer.ts` `PALE_AIR`, `lighting.ts` `STREET_AIR`), and the haze reaches its full depth at 200 tiles (was 260). The rim hills seen from low fade toward the same pale air and more strongly (0.45 plus up to 0.5 with distance). Golden hour stays warm, because the pale air is mixed into the sky's own warm color. At night nothing is mixed in: the far land takes the night sky's color, darker than before but still blue-green. A darker night silhouette for the hills would be a further step if wanted.
2. **Chimney smoke** (`layers/effects.ts`): from the zoom curve's share (`streetShare` of the camera's distance to the focus), close in the smoke climbs half as high, is up to 1.9 times as wide, leans 1.6 times as far, follows P5D's one wind (`env.windDir`; the wide views keep their fixed direction), breaks into puffs sooner and is a quarter fainter. From the wide views it is unchanged.
3. Near crowns left as they are.

**Numbers** (Medium, street, 5 tiles; before then after, at rest): 11:00 147 draws and 0.466 M triangles, then the same; 18:30 151 and 0.507 M, then the same; 22:00 141 and 0.490 M, then 142 and 0.488 M. Nothing new is drawn.

**Checks**: the client's render and input unit tests (755) and lint pass; `p6c-camera.spec.ts` passes alone (1.7 min).
