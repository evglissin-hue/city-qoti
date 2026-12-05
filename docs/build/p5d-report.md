# P5D report: sky and light, and the one wind

Reports to the master, newest last (the master reads the branch; no messages).

## 1. Direction check

Sheet: `screenshots/p5d-check-sheet.jpg`.

- **One wind.** The meadow sways on `qGust` now. A gust is a soft pale band about ten tiles deep, rolling downwind at 5 tiles a second and patchy across the wind. On the crest the blades press downwind and show their paler, faintly silver side. `qGust` is 0 in a lull and on a still day, and rises to `uWindGust` on a crest. The weather sets `env.windGust` (`windAt` in `render/wind.ts`): still on a clear dawn and in fog, a breeze by day, brisk under rain, a gale in a storm. `env.windDir` turns by the day, and the rain and snow blow with it. Shots: `p5d-gust-clear-meadow-12-f0..3` (`?debug&wind=0.6`, the sway clock stepped 1.5 s a frame).
- **Cloud shadows.** A patch of the lights chunk (`lighting.ts`, beside the moon's) takes a share of the sun's direct light only, under soft patches from one tiling cloud field (one texture read a fragment). They fall on everything lit: ground, grass, roofs and crowns. They show only under a broken sky ('cloudy' is the peak), none under a clear sky or a full overcast. They drift on the clock that stops at rest, and their strength steps on the light revision, which folds into the still frame.

## 2. Round two (after the master's review)

- **Bolder cloud shadows** (the master's note): larger patches (one field every 140 tiles), a clearer step from sun to shade, the shade a touch cool and the sunlit gaps a touch warm; up to 0.68 of the sun taken. `p5d-after-cloudy-open-12.jpg` against `p5d-before-cloudy-open-12.jpg`.
