# P6D report: water, second look

## 1. Direction check and done, in one (2026-12-06)

The prototype settled quickly enough that the direction check and the finished round are the same report. Branch `cycle/p6d-water`, pushed. Checks: see the end.

**What I chose, and why**

- **Reflection is painted, not rendered.** A small top-down standing map (768 x 768: trees, buildings, bridges by height, the foliage share, the ground above the water line; `render/standMap.ts`) is marched by the water shader along the mirrored view ray in eight taps. What it meets shows as a soft dark tone in the season's colors; the sky's gradient fills the rest. No second pass, no extra draws or triangles, and the same picture moving or at rest. A mirrored render pass would have doubled the scene's draws; a screen-space reflection of the kept picture would exist only at rest and pop when the camera moves.
- **An honest limit**: at the play camera's steep tilt a reflection is short (a tree mirrors about its own height into the water, and only from the far bank), so by day from above this is a quiet thing: a dark rim under the far bank, dappled green under trees, the bridge's shade. It will show far more from P6C's lower camera, where the mirrored ray runs long. I did not fake reflections on the near bank to make it louder.
- **Flow** is drawn in the river's own coordinates (distance downstream along the smoothed centerline, distance off it), so the pale streaks follow each bend. The river now flows at rest too: it is a moving layer and an idle frame draws it anyway, so the kept picture is untouched. A river that stops when you stop looking is the wrong kind of cozy.
- **Ponds are still**: no flow, a faint ripple, a stronger mirror, and they close over their beds. At dusk a pond is a pale lilac mirror with a green rim (`p6d-after-pond-19.jpg`), the shot I like best.
- **Light**: the big white glint squiggles (the standard highlight on low-frequency ripples) were the loudest thing on the water by day, dusk and night. They are gone: a softer highlight, a calm warm path under a low sun, small winking sparks in it, longer lamp streaks.

**Cut**

- Drifting foam specks: tried at three sizes, litter every time.
- The heavy white streak blob at bridges: now fine lines, about half as strong.
- Extra wet darkening of the bank: the ground's damp sand at the waterline already reads; more was mud.

**Not done, said plainly**

- Foam round P5C's pebbles and stones: they sit on the sand above the water line, so there is nothing to foam against.
- Lamps on the near bank lay no glow on the water (a reflection comes from the far side). Night water in these shots is calm and dark; with lamps across the river it glows as V2A built it, in longer streaks.
- The lower-camera look is unshot: the debug camera stops at the current tilt limit. Worth a look once P6C is merged.

**Shots** (`docs/build/screenshots/`, 1366 x 768, Medium; before left, after right)

- Sheets: `p6d-sheet-1.jpg` (opening, river at 20 tiles, close by day, golden hour, night), `p6d-sheet-2.jpg` (bridge, pond by day and at dusk, winter open water, the frozen river).
- Singles: `p6d-before-*` and `p6d-after-*` for `open-11`, `river-11`, `close-11`, `close-19`, `close-22`, `bridge-11`, `pond-11`, `pond-19`, `pond-22`, `winter-river-11`, `winter-close-11`, `frozen-river-11`, `frozen-close-11`.
- The grown fixture has no bridge, pond or bankside trees: the script (`apps/client/e2e/p6d-shots.mjs`) paints one of each into its own Mirror, the same for before and after.

**Numbers** (software renderer, so only draws and triangles mean anything; the spread between runs is residents walking)

| Preset, camera | Before: draws, triangles | After: draws, triangles |
|---|---|---|
| Low, opening | 84, 429,058 | 86, 429,247 |
| Low, river at 20 | 126, 425,064 | 126, 425,064 |
| Medium, opening | 206, 1,581,515 | 206, 1,581,364 |
| Medium, river at 20 | 172, 915,436 | 172, 912,925 |

No geometry or draw was added: the cost is in the water's fragment shader (Medium and up: eight taps of one texture, two more noise reads, two more light map reads at night; Low: one more noise read and the sky's gradient) and one 2.4 MB texture. I could not time it here (no GPU); it wants a look on a laptop with `__qoti.perf()`.

At rest: the still frame is not redrawn by the water (it was already an idle-drawn moving layer; the frame loop ran every frame before this, with the ripples frozen). The standing map repaints 1.2 s after the town, trees, ground or water change, about once per burst of changes, on the CPU.

**Edits outside my paths**: `packages/art/src/kits/cozy.ts` (the duck pond's surface, mine by the brief), one line in `CHANGELOG.md`, one paragraph in `docs/spec/17-presentation.md`, the As built section of my brief. New files: `render/standMap.ts` and its test, `e2e/p6d-shots.mjs`.

**Checks**: typecheck, lint (ESLint and Prettier), unit tests (506 files, 4,688 passed, 3 skipped) and the build pass. Not run: the end-to-end suite and the bench (no spec touches the water's look; the suite runs on Low, where the water adds no draw or triangle), and `v4-perf.mjs` (minutes a scene in software, and its timings mean nothing here). Not verified by a run: that `stats().mode` settles to `idle` on Medium; it is read from the code (the water returned true from `frame` before and after, and no static layer changed).

## 2. Round two (2026-12-06, after the master's review)

1. **The standing map repaints only what changed.** It now keeps what it painted from (the tree layer's bytes, each building's box) and `StandMap.repaint` clears and repaints only the nine tiles round a tree whose byte differs, a building's box that came, went or changed, and a bridge's rect (`paintStandRect`; a rect paints the same bytes a whole paint would). Changes are gathered for 3 s into one catch-up. The ground or the water changing still paints all of it, 1.2 s after the change and never sooner than 10 s after the last whole paint.
   - Times, Node on this container, a busy synthetic valley (trees on half the land, 600 buildings): a whole paint **10.6 ms** (as you measured); one tree changed inside a dirty chunk rect, with the town's diff, **0.27 ms** (144 texels repainted); twelve trees changed with every chunk marked dirty and the town's diff, **2.8 ms**.
   - **The upload is still the whole 2.4 MB texture**: a partial upload is awkward in three, so I took your second option for that half (one upload per 3 s burst at most, none when nothing differed). If it still shows on the weaker laptop the next step is a region copy through the renderer.
   - Test: `standMap.test.ts`, "repaints only round a tree that changed": no repaint when nothing differs, 9 tiles of texels for one tree, every changed texel within 1.5 tiles of it, and the result equal to a whole paint.
2. **The summer pond is a deeper green-blue in the middle**, the pale rim kept (`p6d-after-pond-11.jpg`, sheet 2 rebuilt). Still water's mirror is a little weaker (0.3 from 0.42), so the dusk pond is a shade darker than the one you liked, still a lilac mirror (`p6d-after-pond-19.jpg`); say if you want the old strength back at dusk only. `pond-22` reshot too. The other afters are from round one; ponds in their distance are the old color.
3. Noted: you run the end-to-end suite on Low.

Also: the session hook says this branch is 33 commits behind `origin/main` (M1's soundtrack merged there). I have not merged or rebased; that is yours at integration.

**Checks, round two**: typecheck, lint, unit tests (506 files, 4,689 passed, 3 skipped) and the build pass. Not run by me: the end-to-end suite, the bench, a GPU timing.
