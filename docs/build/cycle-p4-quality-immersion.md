# P4: Quality and immersion (the owner's playtest of R3X)

**Iteration**: R3 to I4. **Wave**: serial, one master session running the build and review loop (`docs/spec/31-parallel-development.md`) with a parallel wave of executors. **Branch**: `claude/quirky-ramanujan-j4u3ow` (the master's), executors in worktrees or their own sessions on `cycle/p4<x>-<slug>`.
**Depends on**: R3X merged (`main` at 83b3e9e8). **Runs alongside**: nothing; I4 waits until P4 is done (the owner, 2026-11-29: "I don't want to go to the next big stage of development, which is town. I want to improve quality and immersion of the game first, and smoothness of how it is running").

## Input: the owner's playtest (2026-11-29)

The owner reached Village rank for the first time and found the game "running more or less smoothly ... just brilliant". Then:

1. **Level flags.** "When buildings progress in their levels, they have some strange flags that start appearing next to them ... it just looks really off. So we need to remove it." (R3X's level pole, `packages/art/src/kits/levelPole.ts`.)
2. **The building card.** "More schematic and a bit less wordy. We can use icons, we can use progress bars."
3. **Pop-ups.** "Frequently moments in the game where I would have a bunch of pop-ups open, and it will take a lot of clicking." (The evening edition opens every evening at 21:00; season cards, festival results, story letters and the chapter queue behind it.)
4. **The grass is clickable.** "Not great." (A click on open ground opens a tile card: "Grass. Tile 120, 90. Level 3, fertility 91.")
5. **Hover more, read less.** "A lot of information can be available when hovering, but a lot of information in the UI could be more of schematic icons, progress bars ... right now, there's a lot of text."
6. **Villagers.** "Visually improve how they look ... the buildings right now look just brilliant, but the villagers themselves still feel a little bit unprofessional."
7. **Trees.** "I really don't like the way trees look ... aim for a bit of a moonshot here and try to really improve how the trees look."
8. **Festival music.** "Really strange, and I think there might be some overlays with other sounds ... strange and underwhelming."
9. **The festival itself.** "Could be cooler in a way it's implemented. Love it conceptually though."
10. **Places light up.** "When places are created ... it automatically starts highlighting them in some bit of a strange way, which again breaks the immersion."
11. **Immersion and smoothness** in general: keep it, enhance it, and keep it running smoothly.
12. **The Plan tool.** "I don't think it has a very good use ... we don't really have to do it. It takes up space."
13. **Gentle icons over buildings, not text.** "When building doesn't have workers, or if there's some other notifications that a player should know about, we could use gentle icons over the actual buildings ... rather than doing text notifications a lot. There's a lot of text notifications ... a bit overwhelming, and it breaks the immersion."
14. **The interface overall** "looks better, but I think it can look even better."

## Design calls (the master's)

- **Words move to hover; the card shows shapes.** Every inspector reads at a glance as a header (kind glyph, name, level pips), one status chip (glyph and at most three words), and rows of glyph plus bar, pips or count. The prose (what a building does, the lot it grew on, who built it, the thread's route in words) moves into tooltips and a folded "More" at the foot. Nothing a player can read today is lost; it is one hover or one click away. A short peek card follows the pointer on a building or a resident after a short rest, so most questions never need a click.
- **Open ground is not a thing to inspect.** A click on bare ground closes whatever card is open. Roads (streets keep their names) and places keep their cards.
- **Nothing interrupts but the moments that matter.** The evening edition, season pages, festival results, story letters, the chapter and the away letter arrive as one quiet pile of post at the corner (a glyph, a few words, a count) that opens a card on a click, and never as a stack of modal cards. Rank-up and the raid keep the middle of the screen. Esc and a click outside close any card. The evening edition replaces yesterday's instead of piling up.
- **Signs over buildings, not lines in the feed.** A building's own lasting trouble (no hands, an input missing, no road, a site waiting for materials or builders, disrepair, full shelves, no trees or fields) shows as a small soft sign over its roof once it has lasted a couple of game hours, and fades when fixed. The feed keeps what belongs to the whole town, in short lines with glyphs, and folds the rest. The evening gaps on the map become glyph pins with their words on hover.
- **The level pole goes.** A level shows in the building itself (R3H's looks) and as pips on its card and peek.
- **Plans leave the bar.** The Plans group goes; a note is pinned from the Alt+click menu; Lay it out builds its pieces at once (one undo), so no flow ends in a book the bar no longer opens.
- **Places appear without fanfare.** No overlay, outline or highlight switches itself on when a place forms or the evening starts; the ground highlight is for what the player asked to see.
- **Trees, a moonshot.** Soft, painted crowns that read as one mass of foliage lit by the sun (normals spherized to the crown, warm tops, cool undersides, translucent rims), silhouettes by species, branching trunks, wind, the seasons, inside today's budgets.
- **Villagers, a careful pass.** Smoother shapes and better proportions, faces that read at the default camera, clothes with a silhouette, and livelier motion, as finished as the buildings.
- **The festival sounds and looks like a village fair.** One festival tune at a time (a folk dance: fiddle, accordion or concertina, whistle, guitar, a frame drum), the everyday music out of the way, the crowd under it, and a show to watch: bunting and lanterns, folk dancing in a ring, a band, and fireworks to close.

## How it runs

The master traced every item (read-only explorers for festival audio, the places highlight and the trees and villagers pipeline), took the before shots (`p4-before-*`), then briefed seven tracks:

| Track | Brief | Items | Owns (summary) |
|---|---|---|---|
| P4A The schematic cards | `cycle-p4a-cards.md` | 2, 4, 5, 14 | inspectors, the peek card, `input/tools/inspect.ts` |
| P4B Quiet news | `cycle-p4b-quiet-news.md` | 3, 13, 14 | the card queue and post, the feed, gap pins |
| P4C Signs over buildings | `cycle-p4c-signs.md` | 1, 13 | status signs in the overlays layer, the level pole |
| P4D Calm tools and places | `cycle-p4d-calm-tools.md` | 10, 11, 12 | tool groups, plans and notes, the places highlight |
| P4E Trees | `cycle-p4e-trees.md` | 7 | the tree kits and layer, foliage shading |
| P4F Villagers | `cycle-p4f-villagers.md` | 6 | the residents kit, the rig and the agents layer |
| P4G The festival | `cycle-p4g-festival.md` | 8, 9 | festival music and the festival show |

The master keeps smoothness (item 11): before and after numbers from `npm run bench`, Measure this laptop's smoke run and a long-task trace of a busy evening, and fixes what the trace shows. After the wave: the quality check, the dead-end hunt and the player's chair, one or two rounds.

## Acceptance criteria

- [ ] Each of the 14 items is fixed or built, and the As built below says how, with before and after shots (`p4-before-*`, `p4-after-*`).
- [ ] A click on bare ground opens nothing; every card reads at a glance with its words a hover or a click away (a test walks the building defs and checks each card's prose is still reachable).
- [ ] In a scripted grown-village day no modal card opens except rank-up and the raid; the post pile never holds two evening editions.
- [ ] No overlay or ground highlight turns on without a player's action (a test).
- [ ] The playability audit runs clean on its seeds, or every flag is explained; every command still has a sender.
- [ ] Typecheck, lint, unit tests, build, bench and e2e pass; triangle and draw budgets in `docs/spec/22-quality.md` hold for the new trees and villagers.
- [ ] The spec updated where behavior differs (`17-presentation.md` UI, Residents on screen, Audio; `19-evenings.md` gaps on the map), a CHANGELOG line, the board row.

## Notes

- Executors start from `main`; each brief's first step merges the master's branch.
- Ports for parallel checkouts: P4A 5261/8871, P4B 5262/8872, P4C 5263/8873, P4D 5264/8874, P4E 5265/8875, P4F 5266/8876, P4G 5267/8877 (`QOTI_CLIENT_PORT`, `QOTI_RELAY_PORT`).
- Screenshots in this container use SwiftShader: `quality=medium` is the closest to a laptop that still runs; shots for the owner are at 1366 x 768.

## As built (2026-11-30)

The wave ran as four executors in worktrees (P4A to P4D) and three executor sessions of their own (P4E to P4G, for the rendering-heavy art and the festival), each reviewed and merged by the master, with direction checks on the trees (three rounds), the villagers (two rounds and a snow fix) and the festival's sound (one round of notes). Before shots `p4-before-*`, each track's `p4a-*` to `p4g-*`.

| # | Item | As built |
|---|---|---|
| 1 | Level flags | Gone (P4C): `kits/levelPole.ts` deleted, `withLevelPole` no longer applied; a level shows in the building's own looks (R3H) and as pips on its card and peek. |
| 2 | The building card | Schematic (P4A): a header (kind glyph, name, level pips), one status chip, rows of glyph and bar, pips or count, glyph buttons; the prose in tooltips and a folded "More". Visible words at rest in the grown village: granary 109 to 12, tavern 42 to 16, cottage 36 to 12, a site 41 to 10, a workshop 74 to 5, a resident 125 to 12, a place 104 to 25 (`p4a-before-counts.txt`); a test walks every building def and finds each line's words in the card, a tooltip or the fold. The master drew the nine goods that showed as blank dots on the new chips (pies, butter, jam, cordial, mead, coats, toys, soap, smoked fish), with a test that every good has a drawing. |
| 3 | Pop-ups | Quiet post (P4B): only the rank-up and the raid come to the middle; the away letter, the chapter, the evening edition, a festival's result, season pages and story letters wait in one pile above the toolbar, opened with a click, filed with "file all"; the edition replaces itself and files at 06:00; Esc and a click outside close any card. Two scripted game days in the grown village: cards that opened by themselves 2 before, 0 after. |
| 4 | The grass is clickable | A click on bare ground closes the open card and opens nothing (P4A); roads keep the street card, a tile in a place its card. |
| 5 | Hover more, read less | The peek card (P4A): after 450 ms at rest on a building or a resident, its header, status chip and two or three rows by the pointer; nothing over open ground. |
| 6 | Villagers | Rebuilt (P4F): smooth lathed bodies, the head about 37% of the figure on a short neck, legs that step, tapered arms with paws in a darker fur shade, faces with brows and a smile, soft fur markings, clothes bound to the rig, four work motions by trade, the dance, clap and play motions, hats on far folk, constant 12-triangle dots, one scale (1.7) against doors, a firmer contact shadow, snow only on clothes. Full 736 to 800 triangles (900 with a hat), simple 147 to 156; the agents layer costs 2 to 13% more a frame. |
| 7 | Trees | The moonshot (P4E): one lobed crown shell a tree with normals spherized to the crown and one baked light, a crown material of its own (wrap light, translucency toward the sun, sky rim, cellular leaf clusters), oak and birch silhouettes, tiered drooping pines, branching bare winters with snow, autumn by tree (green-yellow, gold, amber, orange, rust), blossom kept to a few birches and fading to a pink tint with distance, smooth fruit and orchard trees with beads, bushes and hedgerows rebuilt; real trees at the opening camera instead of 16-triangle domes. The grass keeps its own material. |
| 8 | Festival music | A village dance (P4G): a set of jigs and polkas in one bright key, AABB with a count-in and a written ending, the band growing with the town and the beat present at every rank; the everyday music fades properly and any pending gap ends at 18:00; at 22:00 the band finishes its part and plays its ending. The crowd is unpitched (16 voices of band-passed noise, laughs, a small cheer), 13 dB under the band and fading to nothing 40 tiles from the site (it was a pitched, warbling drone at full volume, as loud as the band); fireworks have sound; chimes take the music's mode; the synthesized accordion and fiddle sit at least 5 dB under the recorded lead (the stats tool fails otherwise). Measured, not heard: the owner's ears decide. |
| 9 | The festival itself | Dressed (P4G): lantern strings from the ring's middle, bunting that flutters, a bandstand with a fiddler, an accordion and a drummer, a maypole (spring), garlands (summer), sheaves and pumpkins (autumn), a bonfire (winter); folk dance in two rings in time with the band's beat, couples swing, others clap at the edge, everyone looks up at the 21:00 fireworks. The master wired the dance into P4F's rig (the two tracks had built against each other's old code) and made the dressing keep to open ground on a built-up site (`render/festivalGround.ts`: no stage, pole, string or dancer over a building, the river or, for the stage and the pole, a road; a test over 60 residents and many moments), and cut the bandstand to about two tiles wide. |
| 10 | Places light up | Calm (P4D): a card never turns into the place card by itself (the trigger: a stale grass or bench card under a place forming at half past); the place outline is a still, soft line in the lens accent; overlays a tool brings leave with it and across a lens switch; the Ledger opens on the plain valley; a resident's round is drawn when asked; a selection whose subject has gone is dropped. |
| 11 | Immersion and smoothness | The world labels (gap tags, blueprints, partners' names) forced a page layout per label per frame through the renderer's projection; the canvas is measured once between resizes now (a test keeps it so). Software perf, Medium, `v4-perf.mjs`, against `main`: the street 118 to 120 draws and 0.56 to 0.64 M triangles moving; the village at 70 tiles 163 to 203 draws and 0.75 to 1.38 M (the trees drawn at distance), inside Medium's 300 and 3 M; at rest the village still settles and idles (80 ms a software idle frame, 92 on `main`). The laptops' numbers wait on Measure this laptop. |
| 12 | The Plan tool | Off the bar (P4D): the Plans group is gone, a note is pinned from the Alt+click menu ("Leave a note"), Lay it out builds its pieces in one click (one undo step a piece), and the Plans book still opens from the feed's plan line for a partner's old plans. |
| 13 | Gentle icons, not text | Signs over buildings (P4C): one small paper sign over a building whose own trouble (no hands, an input missing, shelves full, no road, no porters, disrepair, a site's waits, no trees or fields) has lasted two game hours (four for a site), fading in and out with a slow bob, never for a pause, hidden far out, in photo mode and in a tea break; the pointer on a sign peeks at its building. The feed drops those building lines and keeps a town line at three or more (P4B); the evening gaps on the map are glyph pins with their words on hover (P4B). |
| 14 | The interface overall | Items 2 to 5, 10, 12 and 13 together; the feed is three one-line rows; the post pile one quiet corner. |

**Checks.** Typecheck, lint and the build pass; the unit suite passes (488 files, 4,535 tests, 3 skipped); the playability audit passes (no dead-end flags, no stuck commands, no Hearth site stalled; the two wish warnings and the one explained flag are `main`'s, the sim is unchanged). No sim, content, protocol or save change; one additive contract change (`AudioApi.cueAt` and three fireworks cue ids).

**End to end.** The full suite on one worker: 71 passed, 2 skipped, 9 failed and 4 did not run (the tea break's serial group stops at its first failure), then those thirteen again on servers of their own: 81 of the 86 pass, the 2 skipped are skipped by design, and 3 fail as on `main`. The four that had not run pass, among them the R3 surfaces that hold a tea break back while post waiting in the pile does not (P4B). Of the nine failures, four were tests the new cards left behind and are brought up to date: the inspector's pin is one of the card's glyph buttons (`r1c-books`), the masters' and the lamplighter's lines are read under the card's "More" and a place's supplies in its supply row's tooltip (`r3d-thread`), and the chapter is opened from the post pile, as a player would (`r3g-steps.mjs`). Two were the run's own doing and pass alone: the old valley (the run reused a relay with another data folder) and Ultra's settings (load from executors' servers left running). Three fail the same way on `main` in this container, where the software renderer draws about one frame a second (a long task of 1.1 to 1.7 s each, on both builds): the two seats' cottage seen after 3.5 s (on `main` here 3.5 s too; 89 and 164 ms on `main`'s CI runner), the tea break's 88 s (two hook calls outlast its 2 s margin) and the developing picture's lamps (a frame during the lamps reports a view change, the same on both builds). CI decides those three.

**Left for the laptops and the owner.** Listening to the festival; Measure this laptop on both laptops (the village view's extra trees); signs show two game hours after a valley loads (troubles count from first sight); fruit and orchard trees use the kit material (smooth, no leaf cells).
