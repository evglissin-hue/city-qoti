# V5B: The era's light, smoke, pieces, clothes and moment

**Iteration**: V5 Age of Steam, inside I4 wave one. **Wave**: parallel. **Branch**: `cycle/v5b-steam-light`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Fable. **Ports**: client 5280, relay 8890.
**Depends on**: I4.0. **Runs alongside**: I4A to I4H, V5A.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 5, 7, 12 to 14, 21, 22, 37, 41).*

## Goal

The Age of Steam arrives on screen as a moment and stays as a mood (`18-eras.md`, The era moment). On the evening after the trial is weathered, fireworks go up at dusk (in a solo valley too) and the evening's grade warms; the music follows the valley's era, not its rank. Over the next season clothing follows, a few households a day: waistcoats, bonnets and boaters. Lamps of the era burn with a gas light (still on candles: Ruling 5), so the town's light changes color district by district as districts are restyled. The steam mill and the Glassworks smoke from their stacks, thicker by the sim's smoke and drifting with the sim's wind, and the client's one wind follows the same wind, so trees, chimney ribbons and plumes agree. The era's Hearth pieces and the Town pages' unlock pieces get their looks. None of it pops the still frame or costs a moving frame more than the budgets allow.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; the rulings above; File ownership V5B; what V5B reads)
- `docs/build/i4-visual-planning-notes.md` (the V3 part: gas lamps, smoke, the era moment; "What V4 leaves V5"; its script names are gone)
- `docs/spec/18-eras.md` (Age of Steam, The era moment, Music); `docs/spec/17-presentation.md`: Visual direction, night and the light map, Residents on screen, Audio
- `docs/spec/20-architecture.md`: V2 contracts (the light map), R3 contracts (R3F's lamplight), V4 contracts (still changes), I4 contracts; `docs/spec/22-quality.md`: the budgets (night with the light map, rest-frame refinement)
- M1's brief (`docs/build/cycle-m1-old-age-music.md`: how the recorded music is chosen) and P9's notes on the bandstand's program (`docs/build/cycle-p9-people-and-plenty.md`, P9H)

## You own

The V5B paths in the wave notes: in the client, `render/{lightMap,lighting,look,material,wind,bandstand,lookInput}.ts`, `render/layers/{lights,effects,street,festivalFx,agents,decor,dressing,musicians,bandstand}.ts`, `apps/client/src/audio/**`; your scenes in `tools/shots/shots.mjs`; in `packages/art/src/kits`, `residents.ts` and the wardrobe it draws from (`people.ts`), `decor.ts`, `fineDecor.ts`, `garden.ts`, `festival.ts`, `props.ts`, `lamplight.ts`; `palette.ts` by append (shared with V5A); tests beside the files.

## You can rely on

- I4.0: the Mirror's `era` (`EraView`) and `districts` (`DistrictView`: each district's style and its era) signals; `era.changed`; `BuildingView.smoke` and `BuildingView.era`; `WeatherView.wind` (`dir` 0 to 7, the way it blows, 0 north, clockwise; `strength` 0 to 3); `KitAnchors.stacks` (V5A fills it for the steam mill and the Glassworks); the era's pieces (gas lamp, iron bench, iron railing), Old Town's plaque and lantern and the Town pages' unlock pieces in content with stand-in kits; `PlaceView` for tonight's performance at the bandstand (I4E's data) as it lands.
- As built: the light map and lamp colors by era (`render/lighting.ts`: `LAMP_COLORS`, `LAMP_ERA_PIN` from `?debug&era=`, `lampEra`, `lampColor`; one global flame color in `render/material.ts`, the lit-glass instances with no per-instance color); R3F's lamps lit at their reach tick and candle windows (`render/layers/lights.ts`, `render/lampSequence.ts`); V2C's ribbon smoke from every kit `smoke` anchor, gated by P13's hearth hours (`uSmokeShare`, `smokeShareAt`), capped at 400 ribbons shared with every chimney, and none on Low (`ambientMotion` off); the client's one wind (`render/wind.ts`: `windAt` gives the same westerly in every valley, eased into `env.windDir` in `renderer.ts`), read by trees, meadows, fields, washing, rain and snow, vanes, kites and smoke; the rank-up fireworks (`render/layers/festivalFx.ts`, played on the sim's `together.moment`, which needs two connected seats); the grade (`render/look.ts`); street furniture by district style (`render/layers/street.ts`); residents' looks (`render/lookInput.ts` into `residentLook`; Merchants already wear a bowler and coat; hats are `HatKind`s with an instanced pool a kind; portraits read the same input); the music (`apps/client/src/audio/`: recorded Old Age tracks chosen by `eraOf(rank)` in `tracks.ts`, read in `director.ts`, `engine.ts`, `musicians.ts` and `render/layers/musicians.ts`; the composer as a fallback); the bandstand's band (`render/bandstand.ts`, `bandstandPoses.ts`, `layers/bandstand.ts`: three players from 15:00 to 18:00 on dry days outside winter, never on a festival day).

## Tasks

1. **The one wind follows the sim's**: `render/wind.ts` eases its direction toward `WeatherView.wind` (keeping its own gusts by hour and weather), so every reader of `env.windDir` turns with the sim's wind; with no view yet it keeps today's law.
2. **Gas light by district**: a lamp's light follows the era of its district's style, else the valley's era (`EraView`), through the lamp colors by era; a restyle finishing changes that district's lamps once, batched, one light map redraw; the flame color becomes per lamp where the lit glass needs it (a per-instance color, not a global). R3F's walk keeps working: lamps still light at their reach tick. Every lamp still burns candles.
3. **Smoke plumes** (`render/layers/effects.ts`): from each works' stack anchor, thickness by `BuildingView.smoke`, leaning and drifting with the sim's wind, so the plume shows what the sim's smoke does to the land; a moving layer; never gated by the hearth hours; a budget of its own beside the chimney ribbons' 400; on Low nothing (as chimneys), or a static card if it costs nothing measurable.
4. **The era moment** (Ruling 14): on the first dusk after `era.changed`, fireworks and a warmer grade for that evening in `look.ts` (no new pass), on every connected screen, a solo valley included (read from the era's Chronicle entry; the together moment's fireworks of the same evening are not doubled); I4G's title card shows at the morning's change: check the two meet.
5. **The music by the valley's era** (Ruling 7): `eraOf` gives way to the valley's era from the Mirror in the director, the engine, the musicians and the musicians' layer, so a Town before its seal still plays the Old Age; while no Steam set is recorded, the Age of Steam plays the Old Age recordings (and the town musicians their tunes); leave the Steam set's slots ready for recordings (`tools/audio` and the tracks manifest name an era already). Spend no ElevenLabs credits: the owner decides the Steam set.
6. **Band nights on screen**: on a band night (I4E's data, the Age of Steam), the bandstand's band plays in the evening as well, and its listeners gather; a brass band's own instruments, poses and tunes wait for the Steam recordings.
7. **Clothing follows** (`render/lookInput.ts`, the wardrobe): a household's era look turns over the season after the era turns, a few households a day, derived on the client from the household's id and the days since `EraView.since` (both seats see the same); waistcoats (`vest`), and two new hats, a bonnet and a boater, cut on P11's body, inside the residents' budget (one instanced pool a kind, not a draw a resident); portraits follow.
8. **The era's pieces** (`lamplight.ts`, `decor.ts`, `fineDecor.ts`, `garden.ts`, `festival.ts`, `props.ts`): the gas lamp, the iron bench and the iron railing, Old Town's heritage plaque and old town lantern, and the Town pages' unlock pieces (hanging basket, garden gate, festival pole, cold frame, rowing boat, deck chairs, owl box), each with near and far levels; street furniture by district style and era (V3B's lamps, benches and bollards take the district's era). The era's own pieces first; a page's piece may keep a stand-in look if time runs short (say which).
9. **Pictures and numbers**: the fireworks evening; a street at 18:30 half restyled (gas light on one side, candle light on the other); a works' plume by day and at golden hour on two winds; clothing on a street a week after the era; each new piece by day and lamplight (scenes in `tools/shots/shots.mjs`, with the debug era switch and I4H's Town fixture once it lands); `tools/measure/perf.mjs` moving and idle on every preset against the before, plumes on; `tools/measure/lamp-round.mjs` with the gas color (no pop). Attach them to the pull request.

## Acceptance criteria

- [ ] No `I4 stand-in (V5B)` marker is left.
- [ ] The era moment, the gas light by district, the plumes by smoke and wind, clothing following over the season and each new piece read at a glance (pictures; the owner's and Kat's eyes at the playtest evening).
- [ ] The light map's redraw holds its 2 ms, once a change; moving frames on Medium hold the 12 ms GPU and 300 draw budgets with plumes on; idle frames return to budget; the still frame never pops (`perf.mjs`, `lamp-round.mjs`, `rest.mjs`).
- [ ] Nothing reads the sim beyond the views; nothing in the sim changes; a year hashes the same in Node and a browser worker; typecheck, lint, both unit tiers, build and e2e pass.

## Out of scope

Buildings and their era parameters (V5A); the title card and every panel (I4G); smoke's and the wind's rules (I4B, I4.0); canals, barges and the rim (wave two); electric light (V6); recording music.

## Notes

- A lamp outside any district follows the valley's era; a gas lamp post placed in a district still styled Old Age burns its own (gas) light.
- From R3F: lamps that change in one tick batch into one light map redraw; every static change goes through `ctx.invalidate()`.
- Never merge another wave cycle's branch into yours; merge the hub when you need what has landed.
- Run it as the build and review loop: one or two rounds of quality check and player's chair (look at every scene and hour, not only yours) before the pull request.

## As built

Built on `cycle/v5b-steam-light` as the build and review loop: a master and three executors (the music by the valley's era; the era's and Old Town's pieces; the Town pages' pieces), two rounds in the running game. Nothing in the sim, the contracts or the saved state changed.

**The one wind** (`render/wind.ts`). `windAt(n, day, hour, sim?)` takes the sim's `WeatherView.wind`: its direction is the compass point the wind blows toward (`compassAngle`, 0 north, clockwise), its gusts keep the client's law by hour and weather scaled by the sim's strength. With no view it is the westerly it was. The renderer passes the view in its one `stepAir` line, so every reader of `env.windDir` turns with it, the chimney ribbons included (their fixed street-level wind is gone).

**The era as the evening has it** (`render/eraMoment.ts`). One small module answers every "has the era turned on screen yet" question from the Mirror's views alone. The turn's tick is the `era-began` Chronicle entry's (Ruling 14), else midnight starting day `EraView.since` for a seat that never saw the entry. Lamps take the new light at once when they are out (07:00 to 18:00), else at the next 07:00 (`eraLightTick`), so a seal in the small hours never recolors a lit street. That day is the moment's day: the music and the first clothes change at its dusk (17:00, `eraFelt`, `daysOfEra`), the grade warms from 17:00 to 23:45 (`eraEveningAt`), the fireworks are due from five past nine until ten (`eraShowDue`).

**Gas light by district** (`render/lighting.ts`, `layers/lights.ts`, `layers/street.ts`, `render/material.ts`, `packages/art` `lamplight.ts`). A lamp's light is the light of its place (`lampTown`, `lampEraAt`): the pin of `?debug&era=`, a piece with one era of its own (a gas lamp burns gas anywhere), a district with a style (that style's era, `DistrictView.era`), an Old Town district (candles, whatever the valley burns), else the valley's. The flame is per lamp without a color attribute: a lit flame's glow carries its light in its fraction (`LIGHT_GLOW`: 2 or 3, plus 0.2 for gas and 0.4 for a bulb), and the kit material picks one of three flame uniforms from it, so the lit glass stays one instanced draw a light and the unlit lanterns' geometry never changes. The lights layer keys its lamps on the town's light (`lampTown(...).key`), so an era or a district changing recolors its lamps in one batched pass and one light map redraw; R3F's reach ticks and candle windows are untouched. *Departure*: a district's lamps follow `DistrictView.era` from the moment the style is chosen, not from the restyle's last building: the view does not say what the district burned before, and holding the old light needs it. Asked of the master in the pull request.

**Street furniture by era** (`layers/street.ts`). A verge piece follows the era of the building it fronts (`BuildingView.era`), else its place's: the lantern post becomes the gas lamp and the bench the iron bench (`ERA_PIECES`); the `crescent` and `terrace` styles have their furniture rows; a lamp's light follows its place as above.

**Plumes** (`render/plumes.ts`, `layers/effects.ts`). A works with `BuildingView.smoke` of 1 or more draws a plume from each `KitAnchors.stacks` top (until V5A's stacks are on the hub: its highest chimney, else above the plot's middle) in place of its chimney ribbons: 10 billboard billows a stack, one instanced draw named `plumes`, at most 240 billows (the thickest stacks keep theirs), beside the ribbons' 400. Thickness and opacity follow the smoke (0.35 at a wisp to 1 at 100); the lean follows the sim's wind strength (0.18 in still air to 1 in a gale, eased) along `env.windDir`. Never gated by the hearth hours; hidden with the ribbons on Low. `?debug&plumes=<n>` turns n on for pictures and the perf table. The first browser run found the vertex shader would not compile (a variable named `out`): fixed, and the lesson is in the round's notes below.

**The era moment** (`layers/festivalFx.ts`, `render/look.ts`). The fireworks start once on the moment's evening on every connected screen, solo included, unless that evening already had a show: any show (the together moment's rank-up, a festival's) marks the evening, and the era's waits five minutes past nine so the rank-up's arrives first. The grade is `eraEveningWarmth` (warmth plus 0.45 at the evening's height) fed to the existing warmth uniform in the renderer's `updateLighting`: no new pass. I4G's title card was not on the hub when this was built, so the two have not been seen together: the card is the morning's, the fireworks and the grade the evening's, by the same Chronicle entry.

**Music by the valley's era** (`apps/client/src/audio/`, `layers/musicians.ts`). `eraOf(rank)` is gone; the director, the engine, the musicians and their layer read the era the evening has (`eraFelt`), so a Town before its seal plays the Old Age and the music turns at the moment's dusk. `recordedEra(tracks, era, kind)` falls back to the nearest earlier era that has recordings of a kind, so the Age of Steam plays the Old Age set until a Steam set exists; `tools/audio/tracks.json` says how to add one. No ElevenLabs credits were spent. Known edges: a partial Steam set takes a whole kind over; the carol hums, the moment pieces and the title theme are not era-aware; a Steam set has no byte budget yet.

**Band nights** (`render/bandstand.ts`, `layers/bandstand.ts`). The client keeps no calendar: tonight is a band night when the bandstand's place has a positive `performance` in its draw (`bandNight`). The afternoon band plays on; from 18:30 the plan turns to an evening set, 19:00 to 22:00, whatever the afternoon's weather or the season (the sim called it), still never on a festival's day, with seven to ten listeners who come early and stay. The stand is lit for it: a lantern in every other bay in the light of its place and one pool on the light map (`band-night`). A bandstand set to rest still holds the town's band night, playing airs. The brass band's own instruments, poses and tunes wait for the Steam recordings. *Found in the sim, not changed*: a bandstand that earns Bandstand on the Green is a member of that site, so it is part of the site's place (`source: 'site'`), and `performanceAt` answers only `host` places: the best-placed bandstand holds no band night (checked on the hub at e554ce3d: 12 before the site, 0 after). The client reads the night from whichever place has the stand among its members, so it shows the set as soon as the sim's site place carries it. Reported to the master.

**Clothes** (`packages/art` `residents.ts`, `render/lookInput.ts`, `ui/Portrait.tsx`). A household puts the era on at the dusk of its own day, 1 to 6 days after the moment (`eraDressDay`, a hash of the household's id), so the change crosses the town over a season and both seats agree. Steam looks: waistcoats on most grown folk (`vest`), a bonnet or a boater on some who went bare-headed (two new `HatKind`s, one instanced pool each); portraits read the same input and draw both hats.

**Pieces** (`packages/art/src/kits/`). New kits with near and far levels: `gas-lamp`, `old-town-lantern`, `iron-bench`, `iron-railing`, `heritage-plaque`, `hanging-basket`, `garden-gate`, `festival-pole`, `cold-frame`, `rowing-boat`, `deck-chairs`, `owl-box`; none keeps a stand-in. The client seats two on the iron bench and the deck chairs, floats the rowing boat at its draft on water (`FLOATING_DECOR`), and lights the gas lamp and the old town lantern on the lamplighter's round and on the endpaper map.

**Pictures** (`tools/shots/shots.mjs`): scenes `pieces`, `gaslight`, `plumes`, `clothes`, `era-evening`, `band-night`, all on the grown village with the era, districts, smoke, wind and band night written into that client's Mirror (never the sim). The scenes pause for sure and stand their cameras by absolute turns.

**Numbers** (this container: headless Chromium on SwiftShader, 4 cores, no GPU timer; a frame takes two to seven seconds, so GPU milliseconds cannot be read here and only draws and triangles mean anything. The 12 ms GPU budget wants a laptop run: `QOTI_HEADED=1 QOTI_QUERY='plumes=12&era=steam' node tools/measure/perf.mjs`).

- *Draws, plain against plumes and gas light, one build, the grown village settled (no static layer changing), a moving frame at a fixed stand* (four frames each, all within one draw of each other):

  | Preset | Stand | Plain: draws, triangles | `?plumes=12&era=steam` |
  |---|---|---|---|
  | Medium | street, 12 tiles | 154, 0.92 M | 155, 0.92 M |
  | Medium | village, 70 tiles | 165, 0.76 M | 166, 0.75 M |
  | Medium | far, 120 tiles | 110, 0.70 M | 111, 0.70 M |
  | High | street, 12 tiles | 169, 1.27 M | 170, 1.27 M |
  | High | village, 70 tiles | 177, 1.93 M | 178, 1.93 M |
  | High | far, 120 tiles | 147, 1.55 M | 148, 1.55 M |

  One more draw: the plumes' one instanced mesh. Gas light adds none (the flame's light rides in its glow), and a street all on gas swaps its furniture kits one for one. Medium moving frames hold the 300 draw budget with plumes on.
- *`tools/measure/perf.mjs` on every preset, the hub (be5b0498; the render code did not move to e554ce3d) against this branch with `plumes=12&era=steam`*: the moving path is timed, so at two to seven seconds a frame each row averages three or four frames at different points of the path while the village is still streaming ("not settled" on every row); the rows scatter either way and say only that nothing left its budget's neighborhood. Medium moving: street 162 then 150, village 195 then 202, far 141 then 154 (budget 300). Low: 102 then 85, 126 then 128, 95 then 110. High: 160 then 150, 187 then 165, 175 then 175. Ultra: 198 then 331, 145 then 190, 185 then 217. At rest every row with a still-frame cache drew no moving frame, on the hub and here alike; this host does not finish developing the still frame inside the settle limit, so the idle frames' own cost is not measured here (the lamp steps below reach idle frames on a smaller scene, with plumes a moving layer over the cached still).
- *`tools/measure/rest.mjs grown medium 22` with `plumes=12&era=steam`*: no static layer changed in 40 s after a four-minute settle (`changed: {}`): the plumes are a moving layer's, the lamps settle.
- *`tools/measure/lamp-steps.mjs`* (new: the lamplight scene posed lamp by lamp with the sim held at 19:00, Medium; `lamp-round.mjs` plays the same scene from a running clock, where the sim's own supplies view now replaces the scene's at the evening's settling, so no lamp lit in it):

  | Step | Lamps lit | Light | Light map redraws | Redraw ms | Still frames | Shadow renders | Fewest samples |
  |---|---|---|---|---|---|---|---|
  | lamps 1 to 6, one a step | 1 to 6 | candle | 1 a step | 0.30 to 0.80 | 1 a step | 0 | 9, 17, 25, 33, 41, 49 |
  | the rest of the street at once | 15 | candle | 1 | 0.60 | 1 | 0 | 57 |
  | the era turns under them | 15 | gas | 1 | 0.30 | 1 | 1 | 65 |
  | all out | 0 | gas | 1 | 0.50 | 1 | 0 | 73 |
  | gas lamps 1 to 6, one a step | 1 to 6 | gas | 1 a step | 0.30 to 0.50 | 1 a step | 0 | 81 to 121 |

  One redraw of the light map a change, however many lamps it holds, each well inside 2 ms even in software; a lamp folds into the developing picture (the samples only climb: no pop); the era's turn is one redraw and one shadow render, the street's furniture changing kits once.
- *Bench* (same host, back to back, a perf run beside both): this branch passed every budget; the hub (e554ce3d) went over on one line, `r3 specialized day` 0.827 ms against 0.5 (0.509 on this branch): the sim's code is the same on both, the host was not.

**Checks**: typecheck and lint clean; unit tests, fast tier 686 files, 6585 passed; long tier 45 files, 121 passed, and its tagged pass 64 files, 120 passed; build passes. E2E_HERE

**Outside the owned paths** (small and listed in the pull request): two lines in `render/renderer.ts`; `render/eraMoment.ts` and `render/plumes.ts` (new); the new pieces' seats, float and map dots in `render/kitGeometry.ts`, `sitting.ts`, `endpaper.ts`, `layers/ghosts.ts`; the hats in `ui/Portrait.tsx`; `e2e/audio.spec.ts` and the new `e2e/era-on-screen.spec.ts`; the art package's exports, registry lines and palette appends; the pieces' `art` lines in `packages/content`; `tools/audio/tracks.json`; `tools/measure/` (`QOTI_QUERY` on two scripts, the lamp round's stop, `lamp-steps.mjs`).
