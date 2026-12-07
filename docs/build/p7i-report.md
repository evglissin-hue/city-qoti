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
