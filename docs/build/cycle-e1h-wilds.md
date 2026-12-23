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
