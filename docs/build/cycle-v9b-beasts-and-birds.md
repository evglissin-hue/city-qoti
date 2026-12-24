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
- Measured against the branch point with `cpu.mjs` at the end; the table goes here.

## Acceptance

- Each piece judged from two tiles at shoulder height, from fourteen, and from the default view of `grown` at Medium, before and after side by side.
- Tests: budgets by level, no holes, far inside near, every marking's edge clean, every season's coat; each planner and each habit a pure function of the map, the calendar and a hash; none reads `Math.random` or the wall clock.
- Reduced motion and Low as before.
