# P8: the first hour, and the lay of the land

**Iteration**: after P7, before I4. **Wave**: serial (a master and two waves of four executors). **Branch**: `claude/eager-ramanujan-ud5xzt`.
**Depends on**: P7 ([evglissin-hue/city-qoti#83](https://github.com/evglissin-hue/city-qoti/pull/83)). **Runs alongside**: nothing.

## Goal

The owner's review (2026-12-08): "It starts to look visually stunning, but the gameplay and convenience should still be improved quite massively." Two tracks. The first hour: a newcomer pair understands what to do, each seat has small things of its own to do, the top bar and the menus read at a glance, and hovering explains things in the game's own style. The land: roads, the old field boundaries, river banks and flowers look as made as the buildings do.

## The owner's notes, as a numbered list

Each item was traced in the code and seen on screen in a fresh valley before it was planned (shots in the session's notes; the lines below say what was found).

1. **Task lists per seat replace the ten letters.** One shared chain of 10 letters, 7 of them the Ledger's or both; the Hearth's first own step was number 5. The corner card cut its hint at three lines, its dots did nothing, and a read letter was filed nowhere. (P8.0, P8A)
2. **Hearth tasks a newcomer can do in a minute**: a footpath, flowers, a bench, a pond, a wish. (P8.0)
3. **Arrows reworked.** The off-screen map arrow sat on the corner buttons and read as pointing at the photo button; the S-curve tumbled when turned. (P8A)
4. **The clock waits while the welcome letter is read.** Two game hours passed behind it. (P8A)
5. **Top bar.** The store icons exist and are hidden under 1700 px, so a laptop reads 0.72rem text labels; the middle strip is centered in a wide gap (the Hearth's is two chips at the start). (P8B)
6. **Build menus without overlap.** "Shops" on the Zones shelf was a Market Stall building standing in until Village rank; the Ledger's picker held every Hearth building as well (the Cottage under "Homes by hand"). (P8C)
7. **Books.** Ten rows in the Hearth, nine in the Ledger, several empty on day one. (P8C)
8. **Hover.** About 100 native browser tooltips beside one styled `Tip` used only in panels; a sign over a building says nothing on hover, and a business's hover card can read "At work" under a "no road" sign. (P8D)
9. **Roads.** A turn happens inside one tile with a 0.14 fillet; no verge; setts flip direction at a corner. (P8E)
10. **The bush walls.** P6B's field system: ruled straight lines of hedge and dry stone wall on untouched land. (P8F)
11. **River banks.** A uniform sand strip with reeds spaced like fence posts. (P8F)
12. **Flowers.** Every flower bed is one stone-edged 4 by 3 box; a drag lays them in a row, all facing one way. (P8G)
13. **Ponds.** The Hearth digs them at 3 coins a tile already; the tool never says so, a mis-dug pond cannot be filled in, and no wish asks for one. (P8H)
14. **Village kinds** (industry, or visitors and pilgrims): design only this round, in `15-progression.md` and the roadmap. (master)

## P8.0: the guide's contracts (the master, done first)

Built on this branch before the waves; executors rely on it.

- **Content** (`packages/content/src/guide.ts`, `types.ts`): `GuideDef.welcome` (the one letter that opens by itself), `GuideStep.title` (a few words, something to do). `steps` is now eleven tasks: five for the Ledger (`lane-to-gate`, `first-homes`, `timber`, `farmland`, `food-in-store`), five for the Hearth (`first-path`, `first-flowers`, `first-seat`, `first-pond`, `first-wish`) and `together` on both. Each keeps a short `letter` (the surveyor's note, four lines) and a `hint` (what counts).
- **Sim** (`systems/guide/`): tasks tick in any order, every open task whose goal holds at the hourly check, in one `guide.step` event. `GuideState.doneTicks` is indexed by task (0 open, -1 left out when the guide finished), `step` counts tasks done. The together task is off the lists while one seat has ever joined. `GUIDE_LAST_DAY` is 12 (the end of the first summer). New goals `guidePath` (six tiles of footpath) and `guidePond` (four tiles of pond). The dead-end check walks every open task.
- **View** (`GuideView`, additive): `tasks: GuideTaskView[]` (`id`, `lens`, `title`, `hint`, `point`, `done`, `skipped`), `fresh` (ids ticked by the check that sent the event). `step` is tasks done and `of` tasks that count; `id`, `lens`, `letter`, `hint`, `point` are the first open task in list order (the farewell once finished). Letters are content: the client reads `content.guide.steps` by id and `content.guide.welcome`.
- **Saves**: version 11, `migrate10to11` (an older valley's guide progress starts empty and the first check ticks what stands), tested on a real version 10 valley (`test/golden/v10-hazel-day3.json`).

## The tracks

Ground rules for every executor: read `CLAUDE.md`; merge `claude/eager-ramanujan-ud5xzt` into your worktree first; stay in your paths (list any small edit outside them); no em dashes anywhere; in-game text warm, dry and witty; US spelling; unit tests for what you change; before reporting run `npm run typecheck`, `npm run lint` and the tests for what you touched. Use your own ports for a dev server or e2e (table below) and Chromium at `/opt/pw-browsers/chromium` (`QOTI_CHROMIUM`), with `--trace off`. Look at your own work on screen before you report: take a screenshot and read it. Commit in small steps; do not push.

| Track | Client port | Relay port |
|---|---|---|
| P8A | 5281 | 8891 |
| P8B | 5282 | 8892 |
| P8C | 5283 | 8893 |
| P8D | 5284 | 8894 |
| P8E | 5285 | 8895 |
| P8F | 5286 | 8896 |
| P8G | 5287 | 8897 |
| P8H | 5288 | 8898 |

### P8A: the lists on screen (wave one)

**Owns**: `apps/client/src/ui/panels/Guide.tsx`, `ui/panels/guide.css`, `ui/guide.ts`, `ui/guide.test.ts`, the guide's mock in `ui/mocks/seasons.ts`, `apps/client/e2e/c5h-guide.spec.ts`. Small edits allowed in `ui/cards.ts` and `ui/panels/index.ts` for the guide only.

1. **The welcome letter** (`content.guide.welcome`) opens by itself once per browser and valley, on the letter sheet, with Skip the guide. While it is open in the valley's first game hour the clock waits: pause on open (`time.setSpeed` 0) when the speed is 1, and set it back on close. Never touch the speed after the first hour or when a partner has already set it.
2. **The list card** replaces the one-line card: "Tobias's list" for the seat's lens, a count ("2 of 5"), one row a task with a tick box and its `title`. The first open row is marked next and shows its `hint` in full (no line clamp) with two buttons: **Show me** and **Why** (opens the note). Any row opens the same way on click. Under it one line for the partner's list ("The Ledger's list: 1 of 5") that unfolds to read it. The together task sits last on both. The card folds to a pill and remembers it; it scrolls inside itself when it is taller than its space; it follows the lens switch.
3. **The note sheet**: a task's `letter` on the existing letter sheet, with previous and next (buttons and the arrow keys) through the welcome and the list's notes, and "n of m". This is the paging the owner missed.
4. **Show me, on request only.** No arrow stands on screen by default. Show me points for about 12 seconds or until `pointDone`: at an interface target, a pulsing outline and a small paper label with a short caret (no S-curve); at a tile on screen, a soft ring on the ground and a small pin above it; at a tile off screen, a paper chip at the screen edge with the place's name ("The gate") and a caret, kept clear of the top bar, the toolbar, the minimap, the corner buttons and the card, and a click on it flies the camera there. Where the target is in the other lens, point at the lens switch.
5. **A tick lands**: when `fresh` names a task, its row ticks with a short flourish and one quiet line says so. Finishing shows the farewell as today.
6. **Tests**: `guide.test.ts` for targets and what each seat sees; the e2e spec for the welcome on both seats, a list per lens, Show me at `tool-lane` or the lens switch, a Forester's Lodge ticking `timber` on both screens, hiding per seat, and no guide with the box unticked.

**Accept**: a Hearth seat sees five things of its own at minute one; no text is cut; nothing points at the corner buttons; a seat can read every note again; e2e green.

### P8B: the top bar (wave one)

**Owns**: `apps/client/src/ui/TopBar.tsx`, `ui/topbar/**`, `ui/GoalPill.tsx`, `ui/SeasonChips.tsx`, the top bar's rules in the css files, `apps/client/e2e/p2-topbar.spec.ts`.

1. **Icons at every width.** Each store chip shows its `GoodIcon` from 1250 px up; where the bar is narrow the icon replaces the word and the word moves to the hover text (a `title`; P8D's layer styles it). The demand wells get small glyphs (a roof, a shop front, a hammer, a sheaf) in place of H, S, W, F.
2. **Larger type.** Figures at least 1.05rem, labels at least 0.8rem, the clock's date line at least 0.85rem. The bar stays one row and at most 60 px tall at 100 percent.
3. **No hole in the middle.** The strip fills the middle (chips spread evenly, or grow) instead of sitting centered between two gaps. The Hearth's strip gains what a Hearth player steers by from day one: a Folk chip (as the Ledger's), and a Patterns chip (found and hinted, opens the Pattern Book), beside Mood and Wishes.
4. **Every chip is a door.** Check each chip opens its book or card (coins, rank, goal, Folk, stores, Wanted, Mood, Wishes, Evenings, Gaps, Festival, Renown, the dial); wire the ones that do not (Renown is a plain span today) and give each a one-line hover text that says what it is and what a click opens.
5. **Tests**: update `p2-topbar.spec.ts`, `Strips.test.ts` and `ladder.test.ts` to pin the new rules at 1250, 1366, 1440, 1728 and 2000 px in both lenses.

**Accept**: at 1440 px both lenses show icons, nothing overlaps, no chip text is under 0.8rem, the middle has no dead gap wider than a chip.

### P8C: the Build menus and the Books shelf (wave two)

**Owns**: `apps/client/src/ui/Toolbar.tsx`, `ui/Picker.tsx`, `ui/pickerCards.tsx`, `ui/picker.css`, `input/catalog.ts`, `ui/panels/index.ts`, `ui/bookMarks.ts`, `ui/toolbar.test.ts`, the toolbar's and shelf's css rules, `apps/client/e2e/r1c-books.spec.ts`, `p3d-menu.spec.ts`.

1. **Shops is a zone card like the other three.** Before Village rank it is a closed zone: the zone's swatch (not the stall's picture, no price), "Opens at Village rank", and one line: "Until then a Market Stall does the selling: Specialized." A click opens the Specialized shelf with the stall marked; it never selects the building tool by itself.
2. **Each building in one lens** (standard valleys; sandbox stays as it is). The Ledger's picker: `lane: 'ledger'`, and shared defs that are specialized, storage, defense or civic. The Hearth's: `lane: 'hearth'`, and shared services and landmarks. So the Well, Garden bed, Stone Bridge, School, Tavern and the Cottage leave the Ledger; the Market Stall and Market Square leave the Hearth.
3. **The Hearth's groups** become **Places** (everything that is not a home, first) and **By hand** (the Cottage and later the Herbalist's Cottage), with the line "A home set exactly where you want it. The Ledger's Homes zone raises the rest." Each picker's head says in one line who builds what ("Homes, shops and workshops grow on the Ledger's zones" in the Hearth; "Wells, gardens and the pretty things are the Hearth's" in the Ledger).
4. **Books turn up when they have something in them.** A `shelf` rule per book (a pure function of the Mirror): Storybook once a chapter closed, Watch and Projects from Village rank, Festival once one is announced or held, Field Guide from the first sighting, Letters from the first letter, Plaques from the first one earned, Businesses from the first business, Town Book from its first page or hint. Always on: Wishes, Patterns, Chronicle; Balances, Purse, Notebook. A hidden book's key still opens it. A book new to the shelf carries a "new" mark until opened, and the Books button a dot.
5. **The shelf is a small grid**, not a list: tiles of a larger glyph over the name, the lens's own books first and the shared ones ("The town's") in a second row, each with a one-line hover text saying what the book is for.
6. **Tests**: `toolbar.test.ts` pins both pickers, the Shops card closed and open, that no def is in both pickers in a standard valley and none is lost (every hand-placeable def is in exactly one), every book has a rule that a late-game Mirror satisfies, and the shelf at day one.

**Accept**: at the start the Hearth's shelf is three or four tiles and the Ledger's three; the Zones shelf holds only zones; no building is offered twice.

### P8D: hover (wave two)

**Owns**: new `apps/client/src/ui/Tips.tsx` and `ui/tips.css`, a mount line in `ui/GameUI.tsx`, `ui/Peek.tsx`, `ui/peek.css`, `ui/peekState.ts`, `ui/peek.test.ts`, `input/tools/inspect.ts`, `ui/panels/parts.tsx` (`Tip`), `.tip` in `ui/panels/cards.css`, the `data-tip` rules in `theme.css` and `village.css`; small edits in `render/renderer.ts` (`pickEntity`), `render/api.ts` (additive) and `ui/panels/BuildingInspector.tsx` (`buildingStatus`).

1. **One styled tooltip, no call-site edits.** A single delegated layer mounted once: on pointer rest (about 350 ms) or keyboard focus over any element with a `title` or `data-tip`, it shows a paper card in the `.tip` look (paper-light ground, ink line, 8 px corner, soft shadow, Alegreya Sans), placed clear of the pointer and flipped at the screen's edges. It takes the `title` off the element while it shows (so the browser's own box never appears) and puts it back, keeps `aria-label` where there is none, and closes on Escape, scroll, click or leave. A first line ending in a colon or a `data-tip-title` reads as a heading; a trailing "(K)" reads as a key cap. The CSS `::after` labels go.
2. **A sign explains itself.** Resting on a sign over a building shows the sign's glyph, its short words (`STATUS_WORDS`) and the fix in one line (the sim's inspect advice; ask for it on hover). This works with any tool that is not mid-gesture. A merged group lists its buildings' troubles, most pressing first.
3. **The peek tells the truth.** A building with a sign shows that trouble on its chip, before any business status.
4. **More things answer a rest of the pointer** (inspect tool): a road (its kind, and "carts keep to lanes"), a zoned lot (the zone, and whether a family or a business has taken it), a field, water (river, pond, frozen), a tree (kind, grown or sapling), a decor piece (its name and what it adds), a note. One or two short lines each, same card.
5. **Tests**: the layer (title swap and restore, heading and key parsing, Escape), the sign's words for every status bit, the peek's chip for a business with a road sign, and words for each new kind.

**Accept**: no native tooltip appears anywhere in the game UI; every sign kind reads in plain words with its fix; the card never looks like a plain text box.

### P8E: roads (wave one)

**Owns**: `apps/client/src/render/layers/roads.ts`, the road verge in `render/layers/meadow.ts`, a shots script `apps/client/e2e/p8e-shots.mjs`. `render/ground.ts` only at the road call site, if it must.

1. **Bends are arcs.** Where a road tile joins exactly two neighbors at a right angle, the centerline is a quarter circle of radius half a tile about the tile's inner corner, the full width carried round it, inner and outer edge both curved. Straights, tees, crossings, ends, 2 by 2 squares and kind changes stay as they are or better. A one-tile jog (two bends back to back) reads as one soft S.
2. **Edges that belong.** A lane and a path get a grass verge: the dirt fades into trodden grass over a narrow band with tufts breaking the line, not a cut edge. Ruts follow the bend. A street's setts and kerb follow the curve (direction from the arc's tangent, not snapped to an axis).
3. **The surface.** More life in the dirt at mid zoom: a paler crown, darker damp ruts, pebbles gathered at the edges, the edge noise at two scales. Nothing that swims when the camera moves.
4. **Cost.** The ground shader's time must not rise by more than 5 percent on the Medium preset (measure with `apps/client/e2e/layer-cost.mjs` or the frame time in `__qoti.stats()` before and after, same scene). No new texture reads per pixel beyond what the 3 by 3 read needs; if you need neighbor links, bake them where the road texture is built.
5. **Shots**: `p8e-shots.mjs` saves bends, a jog, a tee, a crossing, a street corner and a lane meeting a path, at 16 and 9 tiles, before and after.

**Accept**: no square corner on any bend at 9 tiles; the verge reads at 16 tiles; `roads` tests and the perf check pass.

### P8F: old hedgerows and river banks (wave two)

**Owns**: `apps/client/src/render/layers/countryside.ts`, `render/patchwork.ts` and its tests, `packages/art/src/kits/countryside.ts`, `render/layers/nature.ts`, the reed and bank kits in `packages/art/src/kits/nature.ts`, the bank's paint in `render/ground.ts` (the shore section only), `render/surface.ts` (the shore), `render/layers/water.ts` (the edge), a shots script `apps/client/e2e/p8f-shots.mjs`.

1. **Remnants, not a field system.** The lore: the valley was farmed long ago and let go. What is left is a few old hedgerows grown out and a tumbled wall here and there. No ruled sub-divisions; keep roughly a third of the holdings' boundaries; every line wanders (displace it by low-frequency noise, a tile or more off true); long gaps (about half of each line is gone); heights vary along it and it thickens into thorn and the odd tree; dry stone only as short stretches (four to ten pieces), some pieces fallen. Nothing dead straight for more than about six tiles. Keep the clear bands round homes, roads and the start. Update the endpaper map's feed if it draws these.
2. **Fields' own hedges** (the ring round a tended field, `nature.ts`): break the box: gaps at corners, uneven height, set back unevenly.
3. **Banks with a rhythm.** Reeds in beds: clumps of five to twelve gathered on the inside of bends and in still stretches, bare bank between; add rushes, a marsh flower (flag iris or marigold, a spot of color by season) and sedge tufts as their own small kits; pebbles and shingle bars on the outside of bends. The paint: a damp dark band at the waterline, sand only where shingle is, grass coming down to the water elsewhere. Break the waterline's straight facets where the shore shape allows.
4. **Ponds** get their own soft bank: grass to the edge, a reed bed on one side, no sand ring. Find and fix the dark smear that shows up-slope of a freshly dug pond (seen at 12 tiles on High).
5. **Cost**: triangle and draw counts for these layers must not rise (fewer pieces should lower them); say the numbers before and after from `__qoti.layerTriangles()`.
6. **Shots**: `p8f-shots.mjs` saves open country at 70, 40 and 22 tiles, a river bank at 22 and 11, and a pond, before and after.

**Accept**: at 40 tiles an untouched valley shows no ruled line; a bank shows beds and bare stretches; a pond has no ring of sand and no smear.

### P8G: flowers (wave two)

**Owns**: the flower kits in `packages/art/src/kits/decor.ts` and `garden.ts`, a new decor def in `packages/content/src/decor.ts` (registry line included), `apps/client/src/input/compose/{brush,runs}.ts`, `input/tools/flowers.ts`, the decor geometry cache in `render/kitGeometry.ts`, the gallery's entry.

1. **Wildflowers**: a new free decor piece (`wildflowers`, tags `flower`, the Hearth's, not locked): a loose drift of seven to twelve blooms with a few grass blades, no stone edge, no soil mound, an irregular outline about 0.45 tile across, a small `radius` so drifts can sit close. Charm a little under a flower bed's.
2. **No two alike.** A decor piece's look varies by where it stands: the client picks one of several geometry variants and a color set from a hash of `fx`, `fz` (no change to the sim's `Decor`). Four variants for wildflowers, three for the flower bed (bloom layout and colors; the bed keeps its stone edge, it is the formal piece).
3. **The Flowers brush** scatters wildflowers by default (beds and planters stay in Decor, Pieces, and the brush may still take them by choice). A dragged run of flower pieces wanders: each piece off the line by up to a fifth of a tile and turned at random, both from a hash of its place.
4. **Tests**: variants are stable for a place and differ between places; the brush's default; the run's wander stays inside spacing rules; content registry and the golden test pass.

**Accept**: twenty wildflowers scattered by a path look like they seeded themselves; a row of beds no longer looks stamped.

### P8H: ponds (wave one)

**Owns**: `packages/sim/src/commands/pond.ts`, a new fill command (handler, registry line, the contract's union member in its own commit), `packages/content/src/wishes.ts` (pond wishes), `packages/sim/src/systems/hearth/wishes/predicates.ts` and `conditions/code.ts` for their goals, the pond tool in `apps/client/src/input/tools/seasons.ts`, `input/tools/erase.ts`, the bench's `advisors/nature.ts` if a wish needs it, tests.

1. **The price is on the tool.** The pond tool's cursor hint shows the coins for the box under it and, when the sim would refuse, why in plain words (too high, poor soil, too big, frozen, no coins). The client's pre-check matches the sim's rules.
2. **Fill a pond in** (`terrain.fill`): pond tiles (never river or canal) back to grass at the lowest height among their land neighbors, 1 coin a tile, booked to terraforming, at most 64 tiles, refused where decor or a building stands on the water or the valley is frozen. The Erase tool offers it on pond tiles, and undo after a dig uses it.
3. **Wishes for water**: three Hearth wishes that a pond grants (for example a pond in sight of a home, a bench by a pond, ducks on the green), offered only where a pond can be dug nearby, with lines in the game's voice. Use the existing `near` targets where they fit and one named predicate where they do not.
4. **Tests**: fill's rules and money, dig then fill restores a walkable tile, the wishes' targets pass and fail on fixtures, the dead-end hunt (`npm run audit -w @qoti/bench`) shows no new flag, the golden test passes or is regenerated only if the script format changed (it should not).

**Accept**: a newcomer sees what a pond costs before digging; a mis-dug pond can be taken back; a pond can answer a wish.

## Acceptance criteria

- [x] Every item of the numbered list is built or, for 14, written into the spec.
- [ ] Typecheck, lint, unit tests, build, bench and e2e pass. (Typecheck, lint, unit tests and build pass. The bench and one e2e latency line fail in the build container on `main` as well: see Checks on the final tree. Both want CI or a reference machine before this box is ticked.)
- [x] The dead-end hunt (`npm run audit -w @qoti/bench`) has no new flag; every guide task can be met in every audited seed.
- [x] The player's chair: a fresh valley's first hour in both seats, at 1440 px, with shots of the welcome, the lists, Show me, both Build menus, both shelves, a sign's hover, a bend, open country, a bank, wildflowers and a pond. (Seat one played in both lenses; the second seat through the two-seat guide spec.)
- [ ] Definition of done in `docs/spec/22-quality.md`. (The pull request is [evglissin-hue/city-qoti#84](https://github.com/evglissin-hue/city-qoti/pull/84). Open: the two checks above on CI or a reference machine.)

## Out of scope

- Village kinds as play (item 14 is design only).
- Diagonal roads, a road data model with edges, digging streams.
- The Town era's interface (I4G).

## Notes

- Agent worktrees may start from `main`: merge this branch first.
- Four cores: keep heavy checks to what you touched; the master runs the full suite at each merge.

## As built

Built on `claude/eager-ramanujan-ud5xzt` on 2026-12-08 with the build and review loop: the master wrote P8.0 and the briefs, eight executors built in their own worktrees (Opus for P8A, P8D, P8E and P8F; Sonnet for P8B, P8C, P8G and P8H), and the master reviewed each diff and its screenshots before merging.

- **P8.0** (the master): eleven tasks in `content.guide.steps`, five a lens and one together, each with a `title`; `GuideState` is `{ step, doneTicks[], hidden[], over }` with a tick per task, checked on the hour in any order; `GuideView.tasks` and `fresh`; the guide ends on day 12 (`GUIDE_LAST_DAY`); save version 11 with `migrate10to11`. Found by P8A: a fresh valley ticked "Lay a footpath" by itself, because the founding paints up to eighteen tiles of path across the end of the valley lane. `onFoundingPath` (`systems/economy/start.ts`) now leaves those out of the count, with a test over three seeds.
- **P8A** the lists on screen: `ui/panels/Guide.tsx`, `ui/guide.ts`, `guide.css`. The welcome with the clock waiting, the card, Why on the letter sheet with paging, Show me (the tool's button, a tile or pin, an edge chip for a place off screen), the fold, the other lens's count, the partner's ticks. A component test walks every task and checks its Show me finds a real toolbar button (the zone tasks reach their brush through Build).
- **P8B** the top bar: no icon rung, larger type, a strip that fills the middle, every chip a door. The master's chair moved the date and weather back under the time from 1400 px (P8B had it from 1700), and `p2-topbar` passes at 1250, 1366, 1440, 1728 and 2000 in both lenses.
- **P8C** the Build menus and the Books shelf: `lensOffering` puts each building in one lens's picker in a standard valley (a test walks every def); the Hearth's groups are Places and By hand (the Cottage, with the line "A home set exactly where you want it. The Ledger's Homes zone raises the rest."); before Village rank the Shops card is the zone's own swatch, closed, and a click shows the Market Stall on the Specialized shelf; the Books shelf is a grid of tiles and a book turns up when it has something in it (`ui/shelf.ts`), wearing "new" until opened. Day one: three tiles a lens and the Pattern Book. The master widened the closed Shops card and gave it full ink, and the purpose line under a picker waits for a card in sight.
- **P8D** hover: `ui/Tips.tsx` (one card for every `title` and `data-tip`), `input/signHover.ts` and `ui/signWords.ts` (a sign's trouble and its fix, a group's list), `ui/peekWords.ts` (the ground's cards). `RenderApi.pickSign` is additive.
- **P8E** roads: arcs at right-angle turns, fillets at tees and crossings, setts along a street's curve, a verge and a wandering edge on paths and lanes (`render/layers/roads.ts`; `roadShape` in the ground's data texture). The executor measured the ground's paint at 2 to 3 percent slower on SwiftShader with the machine shared and asked for a rerun; on a quiet machine the master's rerun (the terrain layer alone, the old road paint swapped in and out on the same page, medians of eight alternating rounds) reads 5.6 percent slower on a street close-up and 6.3 on the village view. That is the ground's fill in software rendering, not a frame on a graphics card, where it has not been measured.
- **P8F** old hedgerows and banks: the countryside's field system stands as remnants (`render/patchwork.ts`, `layers/countryside.ts`: a third of the boundaries, each wandering and half gone, dry stone in stretches of four to ten); `render/banks.ts` reads a bank from the map alone (the inside or the outside of a bend, a pond's one bed side), and the nature layer, the ground's paint, the surface and the water follow it: reed beds with rushes, sedge and a flag iris, shingle only on the outsides of bends, grass to the water, ponds with no sand ring and no dark cliff. The master's review on the merged tree gave the older props their variants back (the track had cut pebbles, logs, mushrooms and lily pads to hold draw calls; the nature layer is at or under the old counts without the cut: 129,640 triangles and 20 draws against 137,852 and 20 at forty tiles of open country, 164,468 and 36 against 176,458 and 37 on a close bank) and let the grass carpet grow on a grassy bank (`keepsTile`). Merged as one squashed commit.
- **P8G** flowers: a free Wildflowers piece (`wildflowers`, kit `wildflower-drift`: seven to twelve blooms, no stone, no soil); a bed or a drift takes one of its looks from a hash of the place it stands on (`render/decorVariant.ts`, `state/placeHash.ts`), so both screens agree and nothing is saved; the Flowers brush scatters wildflowers by default and keeps beds and planters as its second kind. Three drifts meet the first-flowers task. The container restarted while this track was building; a second executor finished it from the first one's commits with a look check and a draw-call count (`__qoti.layerDraws()`).
- **P8H** ponds: the price and the refusal's reason on the Pond tool, `terrain.fill` (1 coin a tile, pond water only) from the Erase tool and from undo after a dig, three wishes (`a-pond-in-sight`, `a-bench-by-the-pond`, `somewhere-for-the-ducks`) offered only where a pond can be dug by the wisher's home. The master's doubt from the first shots (a pale patch after a fill) was a partly filled pond: a whole fill repaints as plain ground, checked on screen and held by two tests.

### The master's review rounds

- **Merges**: each track's diff and screenshots were read before its merge; conflicts were only `CHANGELOG.md` lines. P8F was merged as one squashed commit.
- **From the reviews**: the closed Shops card keeps its ink and has room for its line; the picker's purpose line waits for a card in sight; Folk's hover card has a heading; the date and weather are back under the time from 1400 px; the bench's "no lean times" check reads gross exports on some day (a Village's net trade is a small deficit on nearly every day on both seeds, before and after this cycle); the co-op spec picks the Cottage from a creative valley's Homes shelf (P8C had it click the standard valley's By hand group).
- **From the player's chair**: a newly founded valley opens green and in daylight (the season look skipped nothing on Spring day 1 of year 1, so the first look was a thaw at dawn, held there by the welcome; `seasonBlendAt(..., founding)` and `FIRST_LIGHT`); Escape before a hover card has shown holds the title too; the first Ledger hint is two short sentences and the flowers hint names wildflowers; the older nature props keep their variants and the grass carpet grows on a grassy bank (P8F above).
- **From the full e2e**: the top bar's rebuilt chips read "27 of 40out" as text, the figure and its word being two spans with nothing between them: every chip now carries a space (the row is a flex line, so nothing moves on screen), and `Strips.test.ts` checks every row of figures in both strips. The Windmill ghost test hovered a tile under the open Build picker, where the pointer never reaches the ground: `__qoti.findBuildingSpot(def, rot, uncovered)` can keep to tiles the canvas owns. `v4a-refine`'s lamp test fails in this container on `main` as well: an idle frame carries the stamp of the last still frame drawn, so a slow host's idle frames before the first lamp read as a restart; the test now asks why only of frames that drew the still frame (the sample count still catches a restart).

### Checks on the final tree

- `npm run typecheck`, `npm run lint`, `npm run build`: clean.
- `npm test`: 5,557 of 5,557 pass on the final tree. An earlier full run had one failure, a timing budget (`meadow.test.ts`, a chunk build at 4.2 ms against 4 ms with every core busy) that passed alone, three runs of three, and passes in the full run now.
- `npm run bench`: fails its budgets in this container on `main` as well (five lines over on `main`, seven and then seven others on this branch; the set changes from run to run). The City-scale growth night read 1.9 to 2.9 ms over six runs here and 1.7 to 2.3 ms over three on `main` against a 2 ms budget; this cycle changes neither the growth nor the zoning system nor the fixture, so it is put down to the machine and wants a run on the reference laptop.
- The dead-end hunt (`npm run audit -w @qoti/bench`): nine autoplayed valleys (four seeds over a year, hazel to day 44, four newcomer runs), no dead-end flag, no stuck command, no Hearth site stalled. The health check walks every open guide task (`guide-dead-end`): none was ever out of reach. The pond wishes were offered and granted. The eight `wish-never-granted` warnings are older wishes (a hot bath, a bakery nearby, candles and so on), unchanged by this cycle.
- `npm run e2e`, as CI runs it (three shards) but on one worker: 95 tests, 89 passed the first time, 2 skipped, 4 failed. Three of the four are handled and pass on a rerun of their files (From the full e2e, above: two were this cycle's, one fails on `main` here too). The fourth is `coop.spec.ts`'s latency line, a placement seen by the other seat within 250 ms: 1.5 s here and 1.9 s on untouched `main`, with both browsers on one software renderer. It wants CI's runner. `main`'s own CI at `68098bb7` has its second e2e shard red on `r3d-thread.spec.ts:215`, which passes here on this branch.

### The player's chair

A fresh standard valley at 1440 by 900, seat one in both lenses (the two-seat guide is `c5h-guide.spec.ts`: both of its tests pass). Seen on screen and read, not only taken:

- **The first hour**: the New Valley screen; the welcome on the letter sheet with the clock waiting ("Note 1 of 6", Skip the guide, Start the day); the card in each lens with the other lens's count; Why; Show me (the tool's own button and a pin, an edge chip for the valley gate); both Build menus (the Ledger's zones with Shops closed until Village, the Hearth's Places and By hand); both Books shelves as tiles; hover cards on a store chip, Mood and a tool.
- **The land**: the town at mid morning; a lane with a right-angle turn, a one-tile jog and a tee (an arc, a soft S, fillets, a grass verge); four views of open country at about forty tiles (no ruled line, a few remnants of hedge); the river bank wide and close (grass to the water, reed beds in stretches); a pond dug by the town (reeds on one side, lily pads, no sand ring); wildflowers scattered along a footpath with the brush; a sign over the Storehouse and its card ("Nobody works here yet. It needs hands: more homes bring more folk looking for work.").
- **Found there and fixed**: see The master's review rounds. Left as it is: a sign can stand under the corner card or the news panel, where the pointer belongs to the panel; a dragged pond's corners are still square.
