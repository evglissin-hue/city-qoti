# E1H: The valley takes a turn

**Branch**: `cycle/e1h-wilds` from the hub (after V8 has landed there). **Spec**: `docs/spec/23-two-at-the-table.md`, opening, 7 and Shared machinery. **Notes**: `docs/build/e1-wave-notes.md`.

## Goal

The land has a memory and a sense of humor. Every autumn it tells you what it means to do, every winter it does it, and in the tenth year your valley has a shape that you and the river made between you.

## Read first

`docs/spec/10-world-and-building.md` (Map layers, Terrain rules, Trees), `14-challenge.md` (Weather and events, One valley), `12-hearth.md` (Nature); `packages/sim/src/commands/{terrain,pond,tree}.ts`, `map/{layers,reader,dirty}.ts`, `rules/`, `state/{reach,worldIndex}.ts`, `systems/{trees,habitats,wildlife}/`, `systems/weather/{shelter,silt,spared}.ts`, `systems/seasons/{river,place}.ts`, `systems/movement/` (`networkVersion`), `systems/marks/`; client `ui/panels/FieldGuide.tsx`, `render/layers/{water,terrain,nature,wildlife,telegraph}.ts` as V8 left them.

## Build

1. **Deeds and regard** (`content/wilds.ts`, `systems/wilds/deeds.ts`): each deed counted where it is done (a tree felled or planted, a bank built on, a hedge grubbed, stone cut, land leveled, a pond dug, a hive set, a walk up the hill) in one line at the command or system that does it, cheap; regard moved at each month's turn of the season, drifting toward neither good nor bad if you leave it alone; the word and the reasons.
2. **Foretelling** (`foretell.ts`): autumn day 2, one move each, from those the ground allows, leaned by regard and rolled by the seed and the year; its exact tiles chosen then and kept; what would answer it, one thing the two of you could do by winter, checked as it stands every day.
3. **The moves** (`systems/wilds/turns/`, one file each: allowed, choose, make): the spec's fifteen. **Safety first, proven by tests on many towns**: never a building or its door, never a road tile that is anybody's only way (`reach`), never cuts a home, a field's farm or a bridge off, never a tile with a memory's place, at most a dozen tiles, water and height rules of the map hold afterward (`rules/`), the walk grid, charm, habitats, fields, lots and zones follow, pieces standing there are laid by and can be put down again free. A take always leaves something worth having. A gravel island is land you can put a bench on if you can get to it.
4. **At midwinter**: the night before day 4, all three (or fewer: one may be content), one at a time through the night, seen by anybody up; the morning's page with a before and after drawn on the map; the Chronicle; a memory at a place beside it.
5. **On screen**: the signs in autumn at the very tiles (V8's water and ground draw what they can; `render/layers/wilds.ts` and `kits/wilds.ts` draw stakes of light, slots of deer, a crack in the turf, the standing stone, the fallen giant, the spring); the page *The valley's turn* in the Field Guide: three portraits (the river, the wood, the hill, each a small painting with a mood), what each thinks and why, what it means to do and where (the ground lit), what would change its mind; the card's line (`systems/table/asks/wilds.ts`) in autumn.
6. Deer that winter at the edge, a spring that runs, saplings that grow: the consequences live on in the systems that already have them.
7. The letter that introduces it, from somebody old.

## Acceptance

- Every move made on at least twenty grown valleys of the bench's seeds, with every safety rule asserted before and after, the town played on for a season, no famine, nobody cut off, the hash the same in Node and a worker, a save in the middle of the night the same as none.
- Years: ten winters on three seeds, with a table of what each year did and what regard was.
- Pictures: each sign and each move, before and after, near and from the default view; the page in autumn and after.
- Spec 23 (7), `10-world-and-building.md` (the map can change by itself) and `12-hearth.md` (Nature) say what is built.

## As built

**The year.** `systems/wilds/` on the hour: a regard is made up when a month (two days) turns; on the second of autumn at six each of the three says what it means to do, on ground chosen then and looked at again every morning; in the night before the fourth of winter they do it, at eleven, one and three; at seven the Chronicle has it and the nearest place remembers it; at the thaw it is history, with its name and the reason. The rules are in `docs/spec/23-two-at-the-table.md`, 7.

**Deeds.** Twenty-three rows in `wildDeeds`. A pair that undoes itself (felled and planted, on a bank or a slope too) is one sum: what was felled less what was put back. Counted in one line each in `commands/{build,decor,pond,road,terrain,tree}.ts`, `state/place.ts` and `systems/production/forestry.ts`; eight are looks taken when the month turns (`looks.ts`).

**Fifteen moves**, a file each in `turns/`, each `grounds` (scored), `edits` (what the ground becomes), `count` (how far its answer has come) and sometimes `after`. Two things are asked of all of them in one place: `land.ts` says what the town stands on or uses, `safety.ts` whether a change would hurt anybody. A corner of a field is the one take on ground that is somebody's: never more than a fifth of a field, never by a door, and it always comes up with two saplings at the least.

**Safety, proven twice.** `packages/sim/test/wilds/safety.ts` knows nothing of the rules the moves are chosen by and asks the town before and after: buildings, doors on foot and by road, every walkable tile, places and their memories, fields, water, cliffs, the river from end to end, pieces, people standing in it, and that a take left something. It is asked on four saved towns in the fast tier, at the very tick in three running towns (`night.long.test.ts`), and on grown valleys by `npm run turns -w @qoti/bench` (`--play` plays a season on beside a twin that was let alone; `--winters 10` lets a valley run ten years by itself). On 24 autoplayed valleys fourteen of the moves are made on 23 or 24 and the corner of a field on 16 (it wants the wood within six tiles of a field, and a corner that is nobody's doorstep); no rule is broken. Two of the moves are about a walk nobody takes, which the autoplayer never lays, so the bench lays one first. With every move a valley has room for made in one night, a season later nobody has left, no morning was thin, and mood is one to three points up.

**What ten years found.** The skaters' spots are places, fixed at the freeze. A bite of the bank had all of them chosen again, so ice miles away lost its name; now only a spot the river ran over moves, to the nearest new bank, and one that remembers something is let alone (`change.ts`, `safety.ts`). After that one valley ran its ten years through with nobody the worse for it: about one take a year, the river's regard between 1 and 2, the wood's from 12 to 34, the hill's from 0 to 23, and twenty-seven places with a name. A second had run four when it was stopped to spare the machine, with nothing against it either.

**On screen.**

- `render/wildsSigns.ts` says what each move shows of itself in autumn and `render/wildsMarks.ts` draws what lies flat: the river's stakes and lines of ice-pale light, the wood's glow-worms with slots, seedlings, runners, fern and honey fungus, the hill's torn turf, ring, wet ground and rime. One static mesh; marks that stand in the river have a layer of their own, drawn with the water. The meadow's grass lies down round the low ones.
- `render/wildsNight.ts` is the night: mist and small lights over the ground for half an hour either side of each hour, hung on the town's clock. The night is not hurried then (`speed.ts`, `hours.ts`). `audio/synth/cues.ts` has a sound for each.
- The river draws its own moves: it is measured on the course it was founded with (`WildsState.bed`) and only the rows that moved are read again. A crossing is stepping stones (`Flags.ford`), not a bridge. Deer stand on their lawn all winter.
- The page (`ui/wilds/`): three portraits with seven moods each, the reasons, a sketch map with before and after, what would change its mind, and what they have done before with why. A hazel twig on the table, a line on the card in autumn, two lines in the feed: who goes when, and what there is in the morning.

**What it costs.** In processor time, on the build machine: an idle hour under a fiftieth of a millisecond, a month's turn 5 to 36 ms, a morning of autumn 2 to 5, a move 2 to 30; the telling, once a year, 0.1 to 0.2 s in the sim's worker.

**Left as it is.** The spots a move has chosen in autumn are not kept from the player's own pieces: a bench put there in November is laid by at midwinter and goes down again free. The bench's regard for a town left to itself settles near even for the river, fond for the wood and easy for the hill.
