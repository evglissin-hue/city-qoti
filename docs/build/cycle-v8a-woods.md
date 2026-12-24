# V8A: The woods

**Iteration**: V8. **Wave**: parallel with V8B. **Branch**: `cycle/v8a-woods` from `cycle/v8-leaf-and-water`.

## Goal

A wood you would walk into: different trees, old ones and young ones, light coming down through them, an edge that is a place of its own and a floor worth looking at. And a tree on a street that is lovely at arm's length.

## Read first

- `docs/build/cycle-v8-leaf-and-water.md` (the wave's direction and budgets), `docs/spec/17-presentation.md` from "Visual direction, third pass" to the end of "Models with a hand in them".
- `packages/art/src/crown.ts`, `kits/trees.ts`, `apps/client/src/render/{treeMaterial,treeTable}.ts`, `render/layers/{trees,countryside,nearGround}.ts`, and their tests.

## You own

See the hub brief's table. `render/layers/nature.ts` and `kits/nature.ts` are V8B's and V8C's: put what grows in and at the woods in your own files.

## What to build

1. **Broadleaf crowns that are not plates.** The far level (`farClumpInto`, `farCrown`) is the worst thing in the valley: from the middle distance the woods are folded green cards. Rebuild how a crown is made at every distance so that a tree is a mass of leaf with light on its top and depth in its middle: rounded lobes with broken edges, sky holes, a few boughs seen through it. Judge it at 20, 40, 70 and 130 tiles from the eye, one tree alone and four hundred together, and under the pen (`render/pen.ts` draws a line at every depth step: a far crown must not turn to scribble). Try more than one way and keep the best; say in As built what you tried.
2. **Seven species you can name from across the valley.** The map has oak, birch, pine, willow, maple, poplar and rowan (`content/trees.ts`; `species * 8 + stage` in the tree layer). Give each its own architecture: the oak wide and low on a thick forked bole with buttress roots; the birch slender, leaning in twos and threes from one root, its bark peeling; the pine with a bare lower trunk, whorled boughs, a ragged top, cones; the willow a fountain with strands to the ground; the maple a full round lamp on a clean stem; the poplar a feather; the rowan small, open, hung with berries late in the year. Trunks have bark with a direction to it, a root flare that grips the ground, moss on the north side in the woods, a fork where a fork belongs.
3. **Characters.** At least five shapes a species when grown (three now), chosen by the tile's hash, and one in about thirty a veteran: a hollow oak with a stag-headed limb, a pollarded willow, a birch with a broken top and a bracket fungus, a pine struck by lightning, an ivy-clad trunk. Among them, by the map's hash and never a sim fact, a standing dead tree in the deep wood, silver and bare.
4. **Ages and company.** A mature wood is not one height: vary size more by grove, let the middle of a wood stand taller, let trees at the edge lean out and keep their low boughs, and let a tree alone in a meadow grow wide and whole to the ground.
5. **The wood's edge and floor.** Between meadow and trees: bramble and bracken, hazel and hawthorn, foxgloves and ferns, a mantle that thins outward over two or three tiles. Under the trees: a floor of its own by kind of wood (needles and moss under pines; leaf litter, bluebells in spring, ferns in summer, fungi in autumn under oaks), fallen logs with moss on them, stumps, a boulder with roots over it, a shaft of light in the clearings at golden hour if it is cheap. All of it by distance, so the default view pays almost nothing for it.
6. **Hedgerows and orchards** in the country round the town (`kits/countryside.ts`, `layers/countryside.ts`): laid hedges with standards in them, old man's beard, a gap with a gate; blossom and windfalls.
7. **The seasons**: spring's first green comes tree by tree (birch first, oak last); autumn is a different color for each species and never all at once; winter crowns are boughs and twigs against the sky with snow lying along them, from every distance, and the pines carry the white.

## Acceptance

- The hub's budgets; `trees.test.ts`, `kits.test.ts` and `lod.test.ts` hold with budgets you may raise with a reason (near crowns up to about 1,500 triangles a mature tree and far up to about 220 are fine if the frame's cost holds; a wood is thousands of trees).
- Pairs in `/home/claude/shots/woods/`: a wood's edge at 16 tiles, the river wood at 38, the default view, the valley at 135; summer noon, golden hour, October, January; a sheet of all species, near and far, all stages.
- `docs/spec/17-presentation.md`: a section "Leaf and water [V8]" with the woods' part (V8B writes the river's part in the same section under its own heading).

## Out of scope

The sim's trees (species, growth, felling, charm), planted ornamental trees that are decor (`kits/decor.ts`), the meadow (V8C).

## As built (2026-12-23)

Nothing in the sim, the map or the content table changed. What a wood looks like is in `docs/spec/17-presentation.md`, "Leaf and water [V8]"; what follows is where things are, what was tried and left, and what joining the river to it brought.

**Where things are**

- `packages/art/src/kits/treeForms.ts`: the seven species as architecture (stems, boughs, lobes; five grown shapes, a veteran and three young ones each) and not one vertex. `kits/trees.ts` draws a form at three distances. `crown.ts` has the lobe and its sprays, `leafCard.ts` the atlas of leaf cuts.
- `kits/woodland.ts`: everything in a wood that is not a tree. `kits/countryside.ts`: hedges, standards, gates, orchards.
- `apps/client/src/render/woods.ts`: what a tree is and what grows at its foot, from the tree layer and a hash of the tile (`woodlandAt`, `standing`). `layers/woodland.ts` lays it, `plants.ts` pools it, `orchards.ts` finds the old rows.
- `render/treeMaterial.ts`: one material for all of it. It lights a leaf from its lobe, turns the year tree by tree, and moves with the one wind. `render/shapePool.ts` keeps every far shape's vertices in one texture, so all the far trees are one draw.
- See them at `?scene=woods` in the gallery: every species, shape and stage, near and far, any day of the year.

**What was tried for a crown, and what was kept**

- *Leaf cards alone*, near and far, as V7 had them: a card takes its light from its own plane, so a crown came out as folded plates. Turning the normals outward softened it and left the seams.
- *Solid lumps with a leafy rim*: a good mass, and a hard ball the moment the pen drew round it. It lives on for the ghost of a tree nobody has planted yet, whose material knows no leaves.
- *Lobes* (kept): the mass is a card that always faces the eye, lit as the ball it stands for, and the sprays near by hang over that same card. All of a lobe's cards lie at the lobe's own depth, which is why the pen draws round lobes and never round leaves.
- *Shafts of light in the clearings* at the golden hour were built, looked at from four hours and taken out: they read as smudges on the glass.

**What joining it brought**

- *A third drawing of a tree.* The woods and the river were each within budget and the whole valley from its far rim was not: with every tree on the map in view, the forest cost twice what V7's did. From 74 tiles on, a tree is drawn with only what still shows of it there: its lobes, a stem and no boughs (`AFAR` in `kits/trees.ts`, `TREE_AFAR_DISTANCE` in `layers/trees.ts`), a third of the triangles, and the far level's own pool. No swap can be seen at any of the three distances (`packages/art/src/trees.test.ts`, `render/scatter.test.ts`).
- *Stand-in light.* The check that a far kit stays inside its near one's outline took a leaf card's four corners for its middle. It knows a card's foot from its spread now (`standIns.test.ts`).

**Numbers**: in the hub's brief (`cycle-v8-leaf-and-water.md`, As built), old and new in turns.

**What I would do next**

- The trees people plant (`kits/decor.ts`, the orchards' fruit trees) still draw in the kits' own material, as leaf cards over a dark core. Beside the new woods they look a little older than they are; growing them from `treeForms.ts` would bring them along.
- Where trees were felled there is grass a day later. A stump for a season would need something to remember it: the tree layer does not.
