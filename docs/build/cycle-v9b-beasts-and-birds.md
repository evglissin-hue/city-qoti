# V9B: Beasts and birds

**Iteration**: the look, V9 (`cycle-v9-stone-boat-and-beast.md`). **Branch**: `cycle/v9b-beasts-and-birds`, from the visual hub with all of V8 in it. **Runs alongside**: V9A, V9C, V9D and E1H (whose signs of the wild, tracks, a deer's lie, are its own kits).

## What is wrong now (looked at on 2026-12-24, gallery and a side by side sheet)

1. **They are balloons with good legs.** A sheep is one smooth egg with a second, smaller egg for a neck: no curl breaks its outline, and the seam between the two is the strongest line on it. All three coats stand in one flock, so a flock has no breed.
2. **A cow's patches are smudges.** Paint is laid on the corners of large triangles and runs between them, so an edge is as wide as a triangle and as ragged. She has no hip bone to speak of, a thigh like a ham and a dewlap that is a sausage hung under the neck.
3. **A horse wears its mane like tape**: one smooth ridge from ear to withers, a tail that is a bean, a collar like a rubber ring, and legs as thin as a deer's under a carter's load.
4. **The wild ones are clay.** A roe has one coat all year (winter is a tint) and antlers that are sticks. Nobody lives here but deer, rabbits, a fox and a heron.
5. **A yard's hens are five blobs that never move**, there is no cock, and nothing else is kept: no pig, no goose, no goat, though the town's chronicle speaks of a goat twice.
6. **They all do one thing.** Graze, look up, walk a step. No lambs in spring, no shearing in summer, nothing lies down for a reason.
7. **The air is two triangles.** A swallow, a goose and a rook are darts; a songbird is a brown card; a butterfly one of four colors whatever the month; a duck is a paper boat.
8. **The triangles are in the wrong place.** A near sheep takes 3,700 and spends them on round tubes; the far make 490, and is still a balloon.

## The way

The rig, the bones, the gaits and every name the kits export stay. What changes is what hangs on them.

- **A body is masses first** (shoulder, barrel, haunch, a neck with weight, a skull with planes), then **a coat**: wool in curls that stand out of the outline, hair in locks, feathers in rows. One new file, `packages/art/src/kits/coat.ts`, holds the brushes.
- **Markings are cut, not blurred.** A patch is a line on the skin: the triangles it crosses are split along it, and each side is one flat paint. So a cow is a map, a badger has stripes, a blaze has an edge.
- **A herd agrees, neighbors differ.** Breed is by farm; size, set and the odd black sheep are by beast. A look is still one batch.
- **The year is on them**: fleece, shorn, lambs; a deer's red coat and gray, antlers that grow, harden and drop; a robin in snow.
- **Habits come from the hour, the season, the weather and the map**, on the Mirror's own clock, so both laptops see one ram shove another. A few seconds each, and rare.

## The list, in the order it is built

1. The brushes. Sheep: three breeds, fleece and shorn, a ram, lambs.
2. Cows: three breeds, patches, horns, a bell; calves.
3. Horses: mane and tail in locks, feather, harness of leather and brass. (Carts draw them too.)
4. The yard: hens that walk and scratch, a cock, geese, a pig, goats, by the farm's own seed.
5. The wild ones: roe (two coats, antlers by month, fawns), fox, hare and rabbit, badger, hedgehog, otter, squirrel; the wolves.
6. Dogs and cats: coat over the bodies they have.
7. Habits, the farm's, then the wild ones', then the pets'.
8. The air: swallows, geese, rooks, heron, owl, robin, kestrel; ducks and swans with their young; fish that rise.
9. The small ones: butterflies by kind and month, bees, dragonflies, moths, bats, glow worms.

## What this track owns

`packages/art/src/{quadGait,dogMotion}.ts`, `kits/{animals,wildlife,wildMotion,cats,dogs,birds,limbs}.ts`, the new `kits/coat.ts` and `kits/fowl.ts`; `apps/client/src/render/layers/{animals,pets,wildlife,critters,birds,wolves}.ts`, `render/birdsPlan.ts` and new planners beside it. Elsewhere only a line in a registry or an export. Nothing in the sim, the content table, the contracts or the save.

## Budgets

- A beast up to 1,600 triangles near and 260 far, all told, on jointed legs. (They take 3,700 to 4,000 and 490 to 810 today: this round is to look better on less than half.)
- All of a kind in the batches they are in now. Nothing new on an idle frame that was not there: whoever is not about draws nothing.
- The far make lies inside the near one's outline and wears its colors.
- Measured against the branch point with `cpu.mjs`, with the rest of the round when it is joined.

## Acceptance

- Each piece judged from two tiles at shoulder height, from fourteen, and from the default view of `grown` at Medium, before and after side by side.
- Tests: budgets by level, no holes, far inside near, every marking's edge clean, every season's coat; each planner and each habit a pure function of the map, the calendar and a hash; none reads `Math.random` or the wall clock.
- Reduced motion and Low as before.

## As built

**The brushes** (`packages/art/src/kits/coat.ts`, class `Hide`): a smooth skin over rings with few triangles; markings *cut* along a clean edge (a triangle the edge crosses is split); `curl`, `lock`, `stroke`, `dab`, `spot`, `eye`, `bar`, `ball`. Everything below is drawn with them, on the rigs, joints and walk cycles that were there.

**The farm.** `sheep.ts` (three breeds, fleece, shorn from the last days of spring, rams, lambs), `cattle.ts` (three breeds, three painted maps, calves), `horses.ts` (the carter's cob in three coats, feathered, in leather and brass), `yardBeasts.ts` (pigs, goats, their young), `fowl.ts` (hens, a cock, geese, chicks, goslings). Their day is `render/herd.ts`: a small seeded simulation in steps of a fifth of a second on the Mirror's clock from 4:00, so both laptops see the same ram shove the same ram. Habits: shove, race, rub, rear, dust, wallow, suckle, the cows at the gate at milking, the herd that lies down early the evening before rain, hens in at night, geese in file.

**Dogs, cats, wolves.** `dogCoat.ts` puts wire, ruffs, skirts, patches, collars with a brass tag on the four breeds' own measures; the wolf is lean, with a dark cape and amber eyes. `cats.ts`: a ginger, a gray tabby, a black with a bib and mittens, a cream with a mask; stripes are bands of the skin itself. A dog goes round three times before it lies down (`dogTurns` in `layers/pets.ts`); on a fine day a cat has the top of a wall or somebody's ridge (`render/sunnySpots.ts`).

**The wild ones.** `wildPaint.ts` (the roe in a red coat and a gray, antlers that grow, harden and are cast; fox, rabbit, hare, heron) and `smallWild.ts` (badger, hedgehog, squirrel, otter). The shy ones are planned in `render/wildPlan.ts`: hares box in the first three days of spring, the badger works its edge of the wood at night, the hedgehog balls up when folk come near, squirrels run up trees, an otter lies on its back with a fish, the fox goes by along a hedge if there is one. The heron rows home at dusk, the same way every evening.

**The air.** `birdPaint.ts` (swallow, gray goose with a wing in two pieces, rook, kestrel, barn owl, robin, stork, and the waterfowl) and `render/birdsPlan.ts`: swallows down on the river the afternoon before rain; rooks out of the tall trees at first light, over their field by day, and home at dusk, once round the wood before they settle; a kestrel that hangs over open ground, slides on and now and then stoops; an owl on one gable a night that looks about it and is out for an hour; a robin on somebody's spade from the end of autumn to spring.

**The small ones.** `smallOnes.ts` of the art kit holds two batches (every flyer in one geometry, every swimmer in another; an instance shows its own kind and folds the others away), `render/smallOnes.ts` the calendar, `render/critterShaders.ts` the motion: eight butterflies by week on flowers that are really out (`Flora.plantsAt`), bees on blooms and in and out of an apiary, five songbirds, dragonflies along the water's edge, moths and bats at the lamps (the light map's discs), glow worms in the first half of summer, ducks that upend and swans with their young behind them in spring, fish that rise and leave a ring.

**Differs from the brief.** The herd's walk cycles are the old ones; the wildlife's clock starts at the Mirror's second and then runs on its own (it goes on while the game is paused). Far makes over 260 triangles: the dogs (289 to 390, before 554 to 572), rabbit and hare about 285, the heron 301, the ram 295; near makes over 1,600: the longhair dogs and the wolf (to 1,900, before 3,200).

**Snow.** What is painted with `Hide` is marked warm (`WARM_SURFACE`, surface.ts): the kit material lets only a few flakes lie on it, where before a beast in winter was white from the ears back.

**Cost.** Not measured here. What should cost most: the swimmers' batch, where every bird on the water runs all 5,700 corners of the batch to show its own 1,200 (26 of them on Medium, 64 on High); then what is new when it is about, a set of parts for each kind of bird and wild one in view (nothing is drawn for who is not). A pen takes about as many sets as it did: one for each guise in it, where it was one for each of three coats. Turn down first: `CRITTER_CAP` in `layers/critters.ts` (it was 48 and 10 on Medium, and is 56 and 26), then `ROOKS` in `layers/birds.ts`.

**Next.** Voices for the rooks, the owl and the kestrel; the still hens in farmhouse yards and gardens (`hen` in `kits/details.ts`) are the old ones; a look at the habits in a farmyard, which `grown` has none of; the wolves on a raid night.
