# V5D: The wider valley's look

**Iteration**: V5 Age of Steam, inside I4 wave two (`docs/build/i4-wave-two-notes.md`). **Wave**: parallel. **Branch**: `cycle/v5d-wider-valley-look`, from wave two's hub after I4.5; pull request into the hub. **Model**: Fable. **Ports**: as I4.5 assigns.
**Depends on**: I4.5. **Runs alongside**: I4J to I4R.
*Written 2026-12-21 by I4X from wave one's hub; I4.5 checks it against its rulings (W1, W6, W10, W11 to W15 above all) and makes it final.*

## Goal

The wider valley looks like the rest of the book. A new valley slopes out into the hills instead of standing in a cliff ring, and the land not yet open lies desaturated under a soft fog edge that lifts when a parcel opens. Canals run in stone banks with towpaths, step up through locks whose gates swing as a barge passes, and carry barges drawn along the towpath; wharves stand at their ends. Levees are grassed banks along the river, ditches are thin water channels with reeds between fields, and a moat is a canal at a wall's foot. At night the great owl crosses the sky, a big soft shape against the moon, and river raiders row low boats up the water toward a boom. Camps and dens sit in the far parcels as places a storybook would draw (tents and a fire; a rocky hollow in the trees), and the Watch walks out to them with lanterns. A landmark raised by blocks joins its walls, roofs, arches and stairs as one building. The time-lapse plays as the endpaper map in ink and wash, frame to frame. None of it pops the still frame or costs a frame more than the budgets allow.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-two-notes.md` (the rulings that shape what you draw: W1, W3, W6 to W16); the wave's ownership table and handshakes (I4.5 writes them)
- `docs/build/i4-visual-planning-notes.md` (the V3 part, now V5: canal banks and locks static, lock gates and barges moving, canal water darker and stiller with stone banks and no reeds; the renderer's rules)
- `docs/spec/17-presentation.md`: Visual direction (both passes), the endpaper map, Style kit (eras); `docs/spec/18-eras.md`: Age of Steam; `docs/spec/10-world-and-building.md`: Parcels (desaturated with a soft fog edge), Customization (Phase 3)
- `docs/spec/20-architecture.md`: Rendering, the still frame (V4), the wave two contracts; `docs/spec/22-quality.md`: the budgets by preset, rest-frame refinement
- V5A's and V5B's As builts (the Steam kit's parameters, the smoke and the light map as wave one left them)

## You own

As I4.5's ownership table sets them; by the plan: in `packages/art/src/kits`, new kits for canals, locks, wharves, barges, levees, ditches, the boom, camps, dens, the owl, the raiders' boats and the block pieces, and `patterns.ts` and `surface.ts` for a `canal` surface; `palette.ts` by append; in the client, `render/surface.ts`, `render/ground.ts` and `render/layers/horizon.ts` for the wide land's rim, new layers for the parcels' fog, canals and locks, barges, the owl and the raiders' boats, the block-built landmark's geometry in `render/kitGeometry.ts` (with I4O's handshake), the endpaper worker's time-lapse painting (with I4P's handshake); your scenes in `tools/shots/shots.mjs`; tests beside the files.

## You can rely on

- I4.5: the setting (`ValleySettings.land`), the Mirror's parcels with their open state, the canal tiles and their water level, locks as pieces, the barge's view rows, the owl's and the raiders' agent rows (`AgentFlags`), the features list (camps and dens), `Building.blocks` and the block kinds, levees and ditches as decor runs, the frame store's frames; stand-in content with existing looks.
- As built: the fake rim for old valleys (`render/surface.ts` `rimLevel`, `RIM_TILES`, `RIM_GORGE`; `render/ground.ts`; `render/layers/horizon.ts`); the water shader and banks (V1C), the river's reeds and shingle (P5C), the canal's hover words and still water already drawn for `Water.canal`; the walls' joins and modules (the pattern for blocks that adapt); carts and boats as moving layers with blob shadows; the wolves as view rows (the pattern for the owl); the endpaper map in a worker (`render/endpaper.ts`, `EndpaperInput`, `endpaperStill`); the Steam kit (V5A) and the era's light and smoke (V5B).

## Tasks

1. **The rim for the wide land**: with the setting, the sim's slopes are the ground (the fake rim steps aside), the horizon meets them, and the river's exits and the valley road's pass read as before; without it, nothing changes (the client's rim test pins it).
2. **Locked parcels**: desaturated with a soft fog edge along the parcel's border, lifting over a few seconds when it opens (a moving change that settles, then folds into the still frame); never on the endpaper's ink; Low draws the tint without the fog.
3. **Canals and locks**: stone banks and a towpath edge, canal water darker and stiller than the river's at its own level (W11), the step through a lock with gates that swing while a barge passes, bridges over canals; wharves.
4. **Barges**: drawn along the water with a horse on the towpath (moving, blob shadows), from the barge's view rows.
5. **Levees, ditches, the moat and the boom**: a grassed bank, a thin channel with reeds and a plank crossing, a canal at a wall's foot, a floating boom of logs and chain.
6. **The night's threats**: the great owl (a large, soft silhouette on slow wingbeats, its hoot V5D's or the audio owner's as I4.5 rules), the river raiders' low boats and oars, their landing.
7. **Camps, dens and expeditions**: a camp of tents and a smoking fire; a den as a rocky hollow under trees (cozy, never grim); the Watch's lanterns walking out and back.
8. **The block pieces**: walls, arches, roofs, stairs and towers in the Old Age's and the Steam kit's materials, joined by neighbors (roofs meet, stairs where levels differ, arches over a passage), two levels each, the far level of a whole landmark within 600 triangles; the Lighthouse as the first one.
9. **The time-lapse's look**: frames painted as the endpaper map in ink and wash, a soft crossfade from frame to frame, the date in the margin.
10. **Pictures and numbers**: before and after in every scene and hour with `npm run shots`; `tools/measure/perf.mjs` against `22-quality.md`; a wide-land scene and a canal town scene in the shots script.

## Acceptance criteria

- [ ] Every item above on screen in the shots, before and after, at day, dusk and night, in summer and winter.
- [ ] The still frame holds at rest (nothing redraws a resting frame; the fog's lift and the lock gates settle).
- [ ] Budgets in `22-quality.md` hold on every preset, with the wide land and a canal town; far levels within their triangle budgets.
- [ ] Typecheck, lint, both unit tiers, build and the e2e smoke set pass; nothing in `packages/sim` changes.

## Out of scope

Any sim rule (the wave's I4 cycles); the horse tram and the factory fire (not in wave two).

## As built

Filled in by the cycle.
