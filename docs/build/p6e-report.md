# P6E report: wildlife

## Direction check (2026-12-06)

- **Deer and rabbits are in**, a new moving layer `render/layers/wildlife.ts` with its kit `packages/art/src/kits/wildlife.ts` (the farm animals' family: soft blobs, parts moved by instance matrices). Where they are is a pure, seeded plan from the Mirror (tiles, hour, day, season, the focus) so both seats match; the local clock only moves them.
- **Deer** keep to quiet forest edges (trees within 3 tiles, none overhead, no road or building within 4) at dawn and dusk, two to four with now and then a fawn; they graze, lift their heads, and bound for the trees when a walker comes within 3 tiles. On the grown fixture they graze the wood's edge by the river meadow, not the village grove (the edge-dawn camera, `forestEdge()`, sits in the grove, so its mid shot is honestly empty).
- **Rabbits** sit about meadows and grass by a field's hedgerow or the trees, by day, more in spring; they hop, sit up tall, wash, and dart into cover when folk come within 2.5 tiles. The heron is in too (first look: it stands in the river's shallows in the meadow shots).
- **Cost**: counts follow the critters' preset (none on Low, so Low is untouched; Medium at most 4 deer, 5 rabbits, a fox, a heron), a few instanced draws near the focus only. Before numbers: village Medium 158 draws, 0.87 M moving; Low 103, 0.36 M. After numbers come with the done report.
- **Close-ups** use photo mode's free camera (3.5 tiles), standing in for P6C's street level: the play clamp is 12 tiles, so the shots' "close" (7) draws at 12.

Shots (befores `p6e-before-*`, afters `p6e-after-*`): `edge-dawn-close|mid`, `meadow-day-close|mid` (a rabbit and the heron), `near-deer`, `near-rabbit`.
Next: the fox, the heron's strike and flight, the starlings at dusk, then the numbers and the sheet.
