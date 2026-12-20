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

Filled in by the cycle.
