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
