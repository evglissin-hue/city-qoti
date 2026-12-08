# P7I report: Village projects

## 1. Before (2026-12-07)

A Village's day, measured on P7.0's golden save (`test/golden/v9-ember-day84.json`: ember, day 84, 187 residents, moods 95 to 100), residents by activity on the hour:

| Hour | At a workplace | Haulers and builders (task, porter, builder) | Children playing | Shopping | At home | Leisure, strolls, visits |
|---|---|---|---|---|---|---|
| 08 | 12 (46 commuting) | 27 | 11 | 22 | 49 | 3 |
| 09 | 51 | 26 | 22 | 21 | 40 | 6 |
| 10 | 69 | 29 | 27 | 19 | 20 | 5 |
| 12 | 79 | 36 | 25 | 17 | 22 | 4 |
| 14 | 80 | 38 | 24 | 12 | 24 | 9 |
| 16 | 76 | 38 | 26 | 11 | 12 | 23 |

- From 09:00 to 16:00 about 75 adults are at workplaces (farmsteads, fisheries, workshops, the herbalists, vendors), about 35 porters and builders run tasks (BUILD_HOURS 08 to 19), 25 children play, 15 to 20 adults are out shopping and 15 to 25 are at home (the retired, the jobless, house-sitters). Free leisure only grows after 15:00.
- **The town hall** is the builders' base: its builders and the builder's yards take sites in placement order (raised first) at up to three a site, work keeps pace with delivered materials (`allowedWork`), and `finish()` turns a site into a building with a toast.
- **The green and gatherings**: only the festival (day 6, 18:00 to 22:00, `festivalGuest`, priority 50) and P5G's moments pull folk out of the day table; the schedule hook (`residents/overrides.ts`) is how: one registry line, a priority, a `pick` that returns an Activity.
- **A building site**: haulers bring what `construction.needs` says (by good index, any construction site, priority sites first); the site draws as a staked plot, foundation, frame in scaffolding and roof (`art/kits/construction.ts`, per-kit massing) with the delivered goods in piles.
- **Duplicates checked**: the maypole (a pattern), the bell tower (Watch), the Stone Bridge (stonemason) and the town hall's belfry are untouched by the four. Juniper Reed's finale only *unlocks* `bandstand-green` (the festival's `music: 'bandstand'` option); nothing is drawn. The bandstand project builds the thing and gives the same unlock, so a town gets its bandstand by either road. There is no barn among hand-placed buildings (`barn` exists only as a grown farmstead's look), no sign at the gate beyond decor signposts, and no beacon.

## 2. Design (what I am building, for the master to stop early if wrong)

**The site is a building** (the def's `building`, `modes: []` so it is never in the build menu, never hand-placed and never a wish) inserted as a construction site by `project.start`, with:

- `construction.needs` = the *current stage's* goods only; haulers bring them through the ordinary site path. When a stage is done, the next stage's goods are added. `delivered` accumulates, so `build.remove`'s refund and `project.cancel` give back everything delivered.
- `construction.work = 0`, so no builder ever takes it (`workAt` sees `workDone < allowedWork` false), its status reads only "waiting for materials", and `finish()` is called by the projects system after the last work day. No change to the construction system.
- One small hook outside my paths: the growth pass's midday "nothing under construction" test skips the project site (else a project would hold the midday growth pass for its whole week).
- The client draws the site with the art's construction geometry, but at the *project's* stage (pegs and string, stacks, frame in scaffolding, roof or top), not the generic progress; so one line in the buildings layer skips the active project's site and `render/layers/projects.ts` draws it.

**The rules** (`systems/projects/`):

- `project.start`: Village rank and up, none active, not already finished, its gate met (the village sign's `unlocks` lists the other three, so the sign is the small first one), the site passes the build checks (`canPlaceBuilding`, reachable door, encloses nothing). No coins: materials only. Chronicle line, `project.updated`.
- `project.workDay`: the stage's materials are all in and no day is called; the day is tomorrow, or the first day after that is not a festival day or the County Show's day. Either seat may send it (the panel puts it on the Hearth's side).
- At 09:00 on the work day: in a storm it moves to the next fair day with a note. Otherwise volunteers are picked (stored in `active.volunteers`): working-age adults in a good mood (mood 60+), not hauling or building, in a deterministic order (a hash of id and day); how many is a few plus more for a happier town, up to a cap (`stage.volunteers + 4`, at most 12); a food workplace (a method or trade that makes Food) never loses more than half its hands, and never its last.
- A schedule override (`project`, priority 45: under the festival and storms, over Watch duty) sends them to stand round the site from 09:00 to 16:00 instead of work or outings.
- At 16:00 the stage is done if those who came (over this stage's work days) reach `stage.volunteers`; else the hands so far count and another work day finishes it (no dead end in a small town). After the last stage: `finish()`, the `project` stinger (client, on `project.done`), a Chronicle line, the unlocks into `hearth.unlocked`, and `state.projects.done`.
- `project.cancel`: the site goes (as `build.remove`), what was delivered goes back to the nearest storehouse, Chronicle line. A site removed by hand ends the project the same way.

**The four** (goods a Village makes: timber, stone, brick, firewood):

| Project | Stages | Gives |
|---|---|---|
| The village sign (gate) | 3: Pegs and string; The posts; Carving and paint | charm at the gate, the valley's name on a carved board; opens the other three |
| Barn raising | 5: Footings; Sill and floor; The bents (the raising); Rafters; Boards and roof | storage, and a barn dance on an autumn evening (folk gather there 19:00 to 22:00, one evening a year) |
| Bandstand on the green | 4: Footings; Deck and posts; Roof; Rail and bunting | `bandstand-green` (the festival band plays from it); P7C's musicians may play there on fair days (the view's `projectsDone` says so) |
| Beacon on the hill | 3: Stone plinth; The brazier; First wood | lit (client) on festival evenings and while a raid is telegraphed; light charm |

**Contract asks** (additive, the master's call):

1. `ProjectView.volunteerIds?: EntityId[]`: the client's volunteers pose provider needs to know who; today it only has a count. Without it the provider would guess from position.
2. `ProjectView.losing?: [workplace: EntityId, n: number][]`: who loses hands if a work day is called now, for the panel ("the panel shows which workplaces will lose the day before you call it"). Without it I can only show the totals the client can derive.
3. Note: I use `ActiveProject.volunteers` as "who came over this stage's work days" (cleared when the stage advances), slightly wider than the comment's "on the stage's work day".

## 3. Direction check: the village sign end to end (2026-12-07)

Built as section 2 says, with these differences: the beacon's last stage takes timber, not firewood (the hearths burn the town's firewood in winter and the stage stalled in the test); `planVolunteers` uses mood 50 as "good mood"; the hands that came on a short-handed day are kept in the site's `construction.workDone` (its `work` stays 0), so no new saved field.

- **The sim test** (`packages/sim/test/p7i/sign.test.ts`): on the Village fixture seat 0 starts the sign, a second start is TOO_MANY, a work day before the goods is NOT_READY; the goods come by haulers (no builder ever takes the site), seat 1 calls three work days (days 1, 2, 3), the volunteers (at least the stage's ask) are out at the site at 13:00, and at 16:00 on day 3 the sign stands, `project.done` fires, the Chronicle writes it and the other three open.
- **The dead-end tests** (`rules.test.ts`, `all.test.ts`, 16 tests): cancelling and removing the site by hand give back every unit delivered; no work day falls on a festival day (and the County Show's, once P7J sets `content.show`); a storm at 09:00 moves it to the next fair day; a Food workplace never loses more than half its hands nor its last; a happier town sends more; two runs with the same seed, and a third saved and loaded mid-project, end byte for byte the same; every project finishes from where it starts, one after another (work days: sign 3, barn 5, bandstand 4, beacon 3; days from start to finish 3, 6, 5, 4); the great barn's dance on autumn day 3 gathers folk and writes the Chronicle.
- **The audit's Village run** (hazel, 44 days, the autoplayer's new projects advisor: the Hearth starts the next project the stores can spare and calls a work day at each visit the goods are in): Village rank day 13; the sign days 13 to 20 (6, 7, 7 volunteers); the bandstand days 27 to 36 (8, 8, 9, 9); the barn starts day 41. Food in hand on work days against the day before: 347/308, 315/363, 188/238, 377/284, 602/535 (the dips on days 18 and 20 sit in a fall that runs days 17 to 23 whatever the work days). The autoplayer calls only at its 09:00 and 15:00 visits, so it takes two days a stage; a player who calls when the goods come in gets one.
- **Shots** (`docs/build/screenshots/p7i-projects/`, the `?project=` debug fixture): `p7i-piles0.jpg`, `p7i-piles1.jpg`, `p7i-piles2.jpg` (the sign's site by stage, with the stage's stack and the project's pennant), `p7i-work1.jpg` (a work day at noon: volunteers hammering and carrying a plank), `p7i-done.jpg` and `p7i-finished-village-sign.jpg` (the sign), `p7i-finished-bandstand.jpg`, `p7i-finished-beacon.jpg`, `p7i-beacon-lit.jpg`. The great barn has no shot yet: the fixture found no road-side spot in the grown village.
- **The player's side** (merged): the Projects book (toolbar and the town hall's inspector), placing the site with a ghost, the stage list with materials, "Call a work day" on the Hearth's half, "Call it off" behind a confirm, the alert when a stage's goods are in, the finish card after the `project` stinger; the e2e spec `apps/client/e2e/projects.spec.ts` starts and cancels the sign through the real tool (passes).

**Contract asks** (additive; the master's call), now three:

1. `ProjectView.volunteerIds?: EntityId[]`: the volunteers' pose provider now guesses (idle residents within 2.6 tiles of the site, nearest first, at most the count).
2. `ProjectView.losing?: [workplace: EntityId, n: number][]`: the panel is written to show it the moment it exists.
3. `ProjectView.hands?: number`: the hands so far on the stage (the site's `workDone`), so the panel can say "5 of 8 hands" after a short-handed day.

**Sounds wanted** (the master generates): none required (the `project` stinger is P7.0's). Nice to have: a `spot` loop at a work site, id `project-work`, "a few hammers on timber and a handsaw, unhurried, outdoors, a village building a frame", 20 s loop, mid band (500 Hz to 3 kHz); and a barn dance live tune (P7C's or P7D's call) on its autumn evening.

**For other tracks**: the bandstand gives `bandstand-green` (the festival's `music: 'bandstand'`); P7C may want its musicians there on fair days (`projectsDone` has `bandstand`, the building's def is `bandstand`). P7J: `restDay` already skips `content.show`'s day once it is set.

## 4. Done (2026-12-07)

Everything the brief asks is in on `cycle/p7i-projects`; nothing waits on the master but the three additive view fields asked in section 3 (the panel and the poses work without them).

**Checks**, in the container, on the merged branch:

- `npm run typecheck`, `npm run lint` (ESLint, Prettier, conflict markers) and `npm run build`: pass.
- `npm test`: 539 files; the three failures of the first full run were mine and are fixed (a Chronicle line that did not end on `{credit}.`, the advisors' visit order, and the r1-year golden file, re-recorded with `npm run golden:year -w @qoti/bench` because the autoplayer now starts the sign and calls three work days in that year). The P7I tests: 17 in `packages/sim/test/p7i`, 18 panel tests, 10 pose tests.
- e2e: `projects.spec.ts` passes (it found a real bug: `project.start` sent the site before its first stage's needs were on it, so the panel thought the goods were in; fixed, with a sim test), and `r1b-ghosts.spec.ts` passes.
- `npm run audit -w @qoti/bench`: **PASS**, no dead-end flags, no stuck commands, no Hearth site stalled; its one issue (hazel/village treats-unsold) is the explained one from R3X.
- `npm run bench`: one over, `r2a city place pass 3.680 ms an hour`. Nothing of P7I runs in that bench (its city has no project or bandstand); P7.0 found `main` over six budgets in this container, so CI's bench decides.

**Edits outside my paths** (one line each unless said):

- sim: `systems/growth/index.ts` (the midday pass ignores the project's site), `systems/residents/overrides.ts` (the `project` and `barn-dance` overrides), `systems/index.ts`, `commands/index.ts`, `src/index.ts` (exports `nextWorkDay`, `restDay`, `spareHands`, `WORK_FROM`, `WORK_TO`), `test/turn.test.ts` (the system's slot), `test/golden/r1-year.json` (re-recorded).
- content: `index.ts` (four buildings, four projects, four Chronicle templates), `validate.test.ts`, `evenings.test.ts` (the bandstand is a host), `hearth.test.ts` (the templates' params).
- client: `render/layers/buildings.ts` (skips the project's site while it is under construction), `render/layers/index.ts`, `render/poseProviders.ts`, `input/tools/index.ts`, `input/context.ts` and `app/session.ts` (an optional `ui.leave?()` so the one-shot placement tool can put itself away), `ui/state.ts` (`projectCard`), `ui/icons.tsx` (a scaffold glyph), `ui/alerts.ts`, `ui/panels/BuildingInspector.tsx` (the town hall's button), `ui/panels/buildingWords.ts` (three lines), `registries.test.ts`, `toolbar.test.ts`, `app/fixture.ts` (the `?project=` debug fixture for shots).
- art: `kits/index.ts`, `kits/construction.ts` (four massings; sites now also pile timber, firewood and brick), `kits/residents.ts` (hammer and plank props), `src/index.ts`, `doings.test.ts`.
- bench: `advisors/index.ts` (the projects advisor), `advisors/index.test.ts`; a script `src/projectsRun.ts` that prints the projects of an autoplayer run.
- root: `test/every-command-has-a-sender.test.ts` (the three project commands are off the owed list).

**Not done, for the master's chair**: a shot of the great barn (the shot fixture found no road-side spot in the grown village; the barn kit is 1,058 triangles high, 42 low, and nobody has seen it rendered); the finish card after a real stinger (only the silent engine's 0 s path is tested); the beacon casts no ground light when lit (the lights layer reads anchors without params; ask if wanted); the board row is the master's.

## 5. The master's answers (01:45 UTC), done

- `ProjectView.volunteerIds?` and `ProjectView.losing?` are in (`contracts/community.ts`, additive; `view/community.ts` fills them). `losing` is there only while a stage's goods are in and no day is called, and the projects pass sends the view every hour while it waits, so it follows the town. The volunteers' poses use `volunteerIds` (the nearest-standing guess stays as the fallback); the panel already reads `losing`. P7.0's `test/p7-0/views.test.ts` expects the new `volunteerIds` (one line).
- The comment on `ActiveProject.volunteers` now says what it holds: who turned out today, with the earlier short-handed days' hands on the site's `construction.workDone`.
- **The Watch stays above**: the `project` override is now priority 35 and the barn dance 38, both under Watch duty (40), over skating (20). A test pins the order. The golden files replay unchanged.
- Listed again for the merge: the growth pass hook (`systems/growth/index.ts`, `noSites` skips the project's site) and the buildings layer's skip line (`render/layers/buildings.ts`).

## 6. Check-in two (11:25 UTC), done

1. **`ProjectView.hands?`** (additive, `contracts/community.ts`; `view/community.ts` fills it from the site's `workDone`). The panel's current stage reads "5 of 8 pairs of hands so far" after a short-handed day (`handsLine`, tested). P7.0's view test expects it (one line).
2. **The `project` stinger**: left in `app/projectsHook.ts` as you said.
3. **`project-work`**: the projects layer publishes it (`registerSoundSpots('projects', ...)` in its init, taken down in dispose; `projectSpots` in `render/layers/projects.ts`): a loop at the site's middle while the work day is on (the day called, 09:00 to 16:00, someone came), gain 0.8, range 14 tiles.
4. **`barn-dance`**: same provider, a loop with `music: true` at the great barn's middle from 19:00 to 22:00 on its autumn day (`BARN_DANCE`, `barnDanceDay` now exported from `@qoti/sim`), range 22 tiles, only while the barn stands. Tests: `render/layers/projectSpots.test.ts`.
5. **The beacon's ground light: left, written down.** The kit already returns a light anchor when `lit: true`, but the lights layer reads building anchors without params, and its only fire pool (`fires`) is fed from decor and gated by the supplies clock's `cold` set. It needs: a building fire source in the lights layer's rebuild (the finished beacon's flame anchor as a `Fire` disc, warm, about radius 3), and a rebuild when `festival.live` or the threat band changes (today it rebuilds on building and decor changes only). That is more than an optional anchor param, so not done.
6. **The great barn, shot** (the fixture asked for the building's id instead of the project's `barn-raising` and tried one turn only; fixed): `p7i-finished-great-barn.jpg` (close, with the bandstand across the lane) and `p7i-great-barn-wide.jpg` (Medium, beside the cottages: a red gambrel barn about two cottages long, a hay loft door and bales by the double doors). The gallery shot is skipped: the fixture shot answers the massing.

**Sounds for the takes** (the master generates):

| id | what | prompt | length | loop | band |
|---|---|---|---|---|---|
| `project-work` | volunteers at work on a site | "A few hammers on timber and a handsaw, unhurried, outdoors, a village raising a timber frame together, a mallet on a peg now and then" | 20 s | yes (seam) | mid, 500 Hz to 3 kHz |
| `barn-dance` | the barn dance, heard from outside the doors | Music, M1's band (the same instruments and room as the anchor): "a lively country reel, fiddle-led, with the band's accordion and a foot-stomp rhythm, played for dancers in a big wooden barn; instrumental" | 30 s | yes (live loop) | full (music) |
