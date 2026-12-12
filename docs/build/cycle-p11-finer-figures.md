# P11: finer figures, the villagers and the animals remade and moving better

**Iteration**: after P9 (P10, village kinds, still waits on the owner). **Wave**: serial (a master and two waves of builders). **Branch**: `claude/beautiful-mayer-wnqnza`.
**Depends on**: P9 ([evglissin-hue/city-qoti#85](https://github.com/evglissin-hue/city-qoti/pull/85)). **Runs alongside**: nothing.

## The owner's words (2026-12-11)

> there's recently been some changes shipped. i would like some quality improvements to villager models, just think overall quality of models and animation. also maybe for some animals, rabbit for example looks quite underwhelming now.

Asked which way the villagers should go, the owner chose **more realistic** (over "the same figurine, refined" and "more stylized"): taller, slimmer proportions, a smaller head, finer features. Asked where it matters: **both evenly**, the play camera and the close view. Asked which animals: **all four groups**, the wild rabbit, the other wildlife, the dogs and pets, the farm animals. Delivery: one cycle, one pull request.

## Goal

When this cycle is done a villager is a small, well-made person and not a peg doll: about six and a half heads tall at the same standing height, with a neck, sloping shoulders, a chest and a waist, arms and legs that taper and bend without a crack, hands and feet with shape, a face with features in the right places and hair that lies in locks. They move with a spine: shoulders turn against the hips on a walk, a worker bends at the waist and not like a plank, and a body at rest stands like someone and breathes. Their clothes, hats and tools fit the new body. The animals are remade to the same hand: a rabbit with haunches, paws, cheeks and a scut that sits, washes and bolts; a deer, a fox and a heron with real legs and gaits; dogs that are dogs and not toys; sheep, cows and ponies that graze, walk and stand with weight. At the play camera all of them read better than before, and close up they hold up to a long look.

## What the master saw (2026-12-11, `main` at 26ab8622)

Looked at on the gallery's sheets (`?scene=people`, `?scene=motion`, `?scene=animals`) and P9's shots.

1. **The villagers read as wooden peg figures.** Five heads tall with the shoulders 36% of the height across; the sleeve is a capsule bolted to a box of a chest; the arms and legs are straight tubes; the trousers step out at the hips like shorts worn over them; the hands are mitts; the hair is a cap; the face's features are small on a wide egg. One body serves men and women.
2. **They move like planks.** The torso is one rigid piece (rig group 0), so every bow, lean and turn is the whole body tipping from the feet; the elbows and knees are one ring bending by half, so a bent arm is two tubes meeting at a corner; the feet are part of the shins, so there is no heel or toe to a step; a figure standing still stands to attention with its arms out from its sides.
3. **The rabbit is a lump with ears.** One loft for the body, an ellipsoid head, no legs, no feet, no cheeks, an eye that hardly shows; it moves as one piece.
4. **The other animals are toys.** Legs are straight pegs swung from the hip with no knee or hock; heads are blobs on blobs; the dogs' heads are a ball with a ball for a muzzle; nothing has weight in how it stands.

## The master's decisions

- **Proportions.** A grown-up keeps the crown at 0.2685 figure units (`FIGURE_HEAD_TOP` 0.27), so doors, benches and the camera's framing hold, and becomes about 6.5 heads tall. The table below is the target; the builder tunes by eye within a few percent and writes down what was built.
- **One body still, slimmer.** Men and women share the body (the look's `woman` flag chooses clothes and hair, and the builds' scales stay); the body is sculpted so that both read. No second body pool.
- **A spine with no new attribute.** The resident programs are at the attribute limit. The spine is a last stage in the rig's vertex code that turns everything above the waist about a pivot at the small of the back, weighted by the vertex's group (arms, forearms, head and what rides it: all of it; legs: none) and, for the trunk and what is worn on it, by its rest height through the waist. The motions set its three angles as they set the arms'. Every mesh drawn with the resident material follows with no change to its geometry.
- **Joints that close.** The elbow and the knee get a short run of rings whose share of the bend steps from 0 to 1 (the share written in spare bits of the `rig` attribute, or as more ring groups: the builder's call, no new attribute), a ball at the shoulder and the hip, and an ankle so a foot can roll from heel to toe.
- **The animals keep their layers and gain joints.** Each animal's parts stay instanced meshes posed by matrices on the CPU; legs gain a second segment (knee and hock) where the animal has one, and heads, ears and tails become parts where a motion needs them. Draw calls may rise by the parts added, within the budget below.
- **Budgets.** Medium's frame holds 300 draws and 3 M triangles (`docs/spec/22-quality.md`); the grown village draws 239 and 1.44 M today. This cycle may add at most 25 draws and 0.25 M triangles there. A triangle cap in a test is raised only with the measured number beside it.
- **No change to the sim, to saves or to contracts.** Everything here is art and rendering.

### The figure's measures (figure units, feet at y 0; a grown-up)

| Landmark | Today | Target |
|---|---|---|
| Crown | 0.2685 | 0.2685 |
| Chin | 0.2122 | 0.227 (a head 0.0415 high, about 0.031 wide and 0.036 deep) |
| Shoulder joint (pivots 1, 2) | (±0.048, 0.196) | (±0.031, 0.214); the shoulders about 0.08 across with the arms |
| Neck pivot (7, 8) | y 0.207 | y 0.224 |
| Chest, widest | y 0.19, 0.085 across | y 0.20, about 0.062 across |
| Waist (`WAIST_Y`) | 0.15 | 0.165, about 0.05 across |
| Hip joint (pivots 3, 4) | (±0.021, 0.118) | (±0.017, 0.138) |
| Fork of the legs | 0.109 | 0.128 |
| Elbow | 0.15 | 0.172 |
| Wrist | 0.114 | 0.134 |
| Fingertips, arm hanging | 0.09 | 0.106 |
| Knee | 0.064 | 0.074 |
| Ankle | none | 0.013 |
| Foot | a round shoe | about 0.038 long, heel to toe |

A child stays the body at 0.7 with a bigger head on the neck (about five heads now); an elder stays 0.96 tall. Limbs must not vanish at the play camera: no arm or leg thinner than 3.2% of the height (0.0086 across) at the full level, and the simple level may be a little stouter than the full one so a figure 30 px tall still shows two legs and two arms.

## Common rules for every track

- First: `git merge claude/beautiful-mayer-wnqnza` into your worktree, work on a branch named for your track (`p11a-figure`, `p11h-farm`, ...), run `npm ci`, commit in small steps, do not push. Read `CLAUDE.md`, this file's top and your own track; nothing else unless your track names it.
- **Look at what you make, often.** The gallery (`cd apps/gallery && npx vite --port <your port>`; ports: A 5181, H 5182, F 5183, G 5184, B 5185, C 5186) and Playwright's Chromium on the software renderer (`apps/client/e2e/p6g-gallery-shot.mjs` shows the launch arguments; `QOTI_GALLERY_PORT` and `QOTI_OUT` point it). Take a before of every sheet from the camera you will use for the after, before you change anything. Look at every shot yourself and fix what you see; a number passing is not the look passing. Judge at two sizes each time: close (a figure 300 px or more) and game size (30 to 60 px, from above at 45 to 60 degrees).
- The game, when you need it: `QOTI_CLIENT_PORT` and `QOTI_RELAY_PORT` move its servers (use your gallery port plus 100 and plus 200); `?debug&fixture=grown&clean&noguide&fixedres&quality=medium` and the `__qoti` hooks (`look`, `setHour`, `p6gSpots`, `wildlife`, `wildlifeSpots`, `doingsShowcase`) set a scene. The software renderer draws one or two frames a second: judge motion on contact sheets.
- Style: realistic in proportion and anatomy, quiet in detail. These are small painted figures of real people and real animals, in the Painted Miniature's soft palette and flat, warm shading: nothing photoreal, nothing uncanny, nothing busy. When in doubt, a better silhouette over another detail.
- Tests: update the tests your change moves and add the ones your track lists; a cap is raised only with the measured number in the test's comment. Before you report: `npm run typecheck`, `npm run lint` and the tests you touched (`npx vitest run <paths>`), all passing.
- Shots go in `docs/build/screenshots/p11<track>-*.jpg` (JPEG, quality about 82), a before and an after from the same camera.
- Report (in your final message, and as an "As built" section for your track at the end of this file): what you built with the numbers that matter (triangles per level, pivots, draws), the edits outside your paths, what you looked at, what you doubt or left. Be factual.

## The tracks

### P11A: the figure and its rig (wave one; model: Fable)

**Owns**: the body, the head, the face and the hair in `packages/art/src/kits/residents.ts` (about lines 159 to 1150), `packages/art/src/rig.ts`, the rig's vertex code in `packages/art/src/materials.ts` (`qRigPoint`, `qRigNormal`, the pivots, the joints, the new spine; not the motions' angles beyond what keeps them standing), `packages/art/src/walk.ts` where it reads the pivots, `packages/art/src/kits/people.ts`, the figure's tests (`people.test.ts`, `joints.test.ts`, `figuresNear.test.ts`, `hamlet.test.ts`, `walk.test.ts`, `gait.test.ts`), `apps/gallery/src/people.ts`.

1. **The body to the measures above**, at the full and the near level: a neck that shows; shoulders that slope into the arm under a rounded cap centered on the joint, so the arm turns in a socket and no sleeve is bolted on; a chest flatter in front and behind than at the sides, a waist, a pelvis; trousers that run from the belt down the leg with no step at the hip (a ball at the thigh's top inside the seat); upper arms and forearms that taper to a wrist; thighs, knees, calves and ankles; a foot with a heel and a toe in a shoe with a welt; a hand with a palm, a thumb and the fingers as one slightly curled mitt (near: the fingers' lines). The arm at rest hangs close to the side, the palm toward the thigh.
2. **The head**: a skull and a jaw (not an egg), about 0.0415 high; a brow ridge and eye sockets that catch shade, eyes that read as eyes at 300 px (a dark iris, a hint of the white at the near level, a lid line; the blink stays), a nose with a bridge, a mouth with a lower lip's shade, ears, a chin; a child's face rounder and its eyes lower and wider. At game size a face must still read as a face: check, and keep the eyes dark and big enough to hold at 40 px.
3. **Hair in locks, not a cap**: the six styles (`HAIR_STYLES`: crop, part, bob, bun, braid, curls) rebuilt on the smaller head with a hairline, a parting, volume that stands off the skull and breaks into a few large locks at the edge; beards and mustaches to match; a thinning crown still switches. Same paints and switches, same pools (one body, six heads).
4. **The far levels** (`buildSimple`, `buildDot`) to the new measures: the simple figure still shows a head, shoulders, two arms, a waist and two legs at 30 px.
5. **The rig**: `RIG_PIVOTS`, `ELBOW_Y`, `KNEE_Y` and every copy of them in the shader moved to the measures (write the shader's literals from the TypeScript constants where you can, so they cannot drift again). Add: (a) **graded joints**: three or four rings through each elbow and knee whose share of the bend runs from 0 to 1, with no new attribute; (b) **ankles**: groups 17 and 18 (the foot), bending about the ankle after the shin, with `qAnkleL` and `qAnkleR` for the motions to set (the walk gets a plain heel strike and toe-off from you: the foot level in stance, the toe down at push-off, up at the strike); (c) **the spine**: `qSpine` (three angles: bend forward, lean sideways, twist) applied last in `qRigPoint` and `qRigNormal` about a pivot at the small of the back (0, 0.16, about -0.004), weighted 1 for groups 1, 2, 5, 7, 8, 9, 10, 13, 14, 0 for the legs' groups and the feet, and for group 0 and group 6 by rest height through a band about the waist (smoothstep from about 0.145 to 0.19). The walk gets from you a small counter-twist of the shoulders against the hips (about 0.07 rad at stride 0, more at a run) and the stand a breath (the chest's rise and fall, not the whole figure's scale); the rest of the motions are P11C's. Mind the head and hat matrices (`headMatrix`, `hatMatrix`), which scale about the neck after the shader's turn: a child bowing must keep its head on its neck.
6. **Everything that rides the body still sits on it.** Do not re-cut the wardrobe (P11B does). Move it: one refit in one place (a piecewise map from the old landmarks to the new in y, and the old torso's and head's radii to the new at each height) through which the clothes, hats, extras and props pass until P11B re-cuts them; hats by `hatMatrix` and `HAT_SEAT`; the hand anchors (`HAND_R`, `HAND_UP`, `POLE_GRIP`, `CARRY_AT`, `handProps.ts` `PALM_R`, the mouth in `instruments.ts`) moved to where the new arm puts the hand in the poses they were solved for, re-solving `ARM_UP` and `ARM_FULL` if needed so `walk.test.ts` holds. Seats: `SEAT_DROP` to the new hip. The game must run and nothing may float or be worn inside out; fine fit is P11B's and P11C's.
7. **The gallery**: `?scene=people` gains `&old=1` only if it is cheap; otherwise the befores are P9E's sheets retaken now from your cameras. Sheets: twelve people front, three-quarter, side, back and from above at close and at game size, full, near, simple and dot; one figure large at the near level (face, hands, feet); a child and an elder; an arm and a leg bent through 0, 45, 90 and 130 degrees (the joints closing); a bow of 30 and 60 degrees and a twist of 30 (the spine).

**Acceptance**: side by side with P9E's sheet nobody would pick the old figure; the proportions measure within 3% of the table (a test reads them off the geometry); a bent elbow and knee show no crack and no corner at the near level; the spine bends a dressed figure without tearing shirt from trousers; triangles: full body and head together at most 1,400 (from 888), near at most 6,500 (from 4,848), simple at most 200, dot 16; 15 attributes; draws unchanged; typecheck, lint and the art and client tests pass.

### P11B: the wardrobe on the new body (wave two, after P11A; model: Opus)

**Owns**: the clothes, hats, extras and props in `packages/art/src/kits/residents.ts` (from about line 1156), `kits/handProps.ts`, `kits/instruments.ts`, `tailoring` and what is worn in `people.test.ts`, the look assignment and dress in `apps/client/src/render/layers/agents.ts` (`dressFor`, `lookOf`), `apps/client/src/ui/Portrait.tsx` (the bust to the new head and shoulders, lightly), `apps/gallery/src/people.ts` wear pages.

1. Take every garment off P11A's refit and cut it for the new body: shirts with a collar and a placket that follows the chest, rolled sleeves with a cuff's thickness, waistcoats, coats with lapels, a hem and skirts that hang from the waist and flare, trousers' creases as shade, skirts and dresses with a waistband and folds (a few broad vertical folds as geometry at the near level and as shade at the full one), aprons with a bib that lies on the chest and ties behind, shawls and cloaks that fall from the shoulders' slope, scarves and neckerchiefs with a knot, overalls, the story outfits, the Watch and the raiders. A woman's and a man's cut should differ in the clothes (a waist seam, a skirt's line, a coat's length), since the body is one.
2. The eleven hats on the smaller head with hair under and round them (a brim's thickness, a band, a crown with a dent where a felt has one), bows, goggles, hoods, flower crowns.
3. Props and tools at the scale of the new hand: nothing thicker than the hand can close on, grips where P11C's poses put the palm (build from the anchor constants, never a literal), the bundle, the sling and its baby, umbrellas, lanterns, the instruments (the mouth and the chin moved).
4. Winter dress and rain dress on the new body; the far levels' color blocking so a trade still reads at 40 px.
5. Tests: every extra and hat on every look sits on the body (the existing checks, to the new numbers); no garment vertex inside the body at rest by more than a hair; hems on the tail group; caps (clothes near at most 1,400 a piece).

**Acceptance**: garments read as cloth cut for this body, close and at game size; a trade's dress still tells the trade; nothing clips at rest, on a walk, seated or bowed 45 degrees; typecheck, lint, tests.

### P11C: how they move, with a spine (wave two, after P11A; model: Opus)

**Owns**: the motions in `packages/art/src/materials.ts` (`qRigSetup`), `packages/art/src/walk.ts`, `packages/art/src/tasks.ts`, `apps/client/src/render/gait.ts`, the per-frame motion in `layers/agents.ts`, the seated and staged heights (`momentPoses.ts`, `gatherings.ts`, `leisure.ts`, `leisurePoses.ts`, `doingPoses.ts`, `layers/musicians.ts`), the values of the hand anchors, `apps/gallery/src/figures.ts`, their tests.

1. **The walk**: with the longer legs, re-derive the cycle; shoulders against hips through the spine, the hips' drop to the swing side, a heel strike and a toe-off through the ankle, the arms swinging from the shoulder close to the body with the elbow easing, the head steady. The run, the carry (the spine leans against the load), children, elders, the unhappy and the sleepy: each with what the spine and the ankle add.
2. **Standing**: weight on one leg with the hip out and the shoulders level over it (contrapposto through the spine), arms at rest by the sides, a breath; the idle acts redone from the waist and shoulder (the look round turns the chest a little after the head; the stretch arches the back).
3. **Every motion in `qRigSetup` and every task in `tasks.ts`**: bend at the waist where a person would (the hammer, the dig, the sweep, the scythe, the hoe, the chop, picking, reaching, the bow, the throw, the dance, the seat's slouch, the sleep), keep the feet planted and the hands on what they hold. Re-solve every hand pose for the new arm with `armPoint` and hold each to its anchor in a test, as `walk.test.ts` does for two today. Seats at the new hip and knee heights on every seat kind (bench, stool, ground, blanket), feet on the ground.
4. **The stops, starts and turns** kept from P9D; check each with the spine in.
5. **The gallery's motion page**: every sheet retaken; add a sheet for the spine's part in each motion.

**Acceptance**: no motion tips the figure as a plank; in the walk's side sheet the shoulders and hips counter-turn and a foot rolls; every held thing stays in the hand through its motion (tested); seated folk sit on their seats with feet down; no new attribute, draw or mesh; frame time on Medium within noise; typecheck, lint, tests.

### P11H: the shared limb and gait, then the farm animals (wave one; model: Opus)

**Owns**: `packages/art/src/kits/animals.ts` (the shared helpers and the sheep, the cow and the pony; not the dog or the wolf after your first step), new `packages/art/src/kits/limbs.ts` and `packages/art/src/quadGait.ts`, new `apps/gallery/src/beasts.ts` and its route, `apps/client/src/render/layers/animals.ts`, the ponies in `layers/carts.ts`, the hens in `kits/details.ts`, the farm animals' part of `figuresNear.test.ts`.

**Step one, reported before step two** (P11F and P11G wait on it):
1. `kits/limbs.ts`: a jointed leg for any four-legged animal: an upper and a lower part with a ball at the joint so it closes at any bend, the joint's place, the rest angles (a hind leg stands in a shallow Z with the hock behind, a foreleg nearly straight with its knee in front), a hoof (whole or cloven) or a paw with toes, at the `far` and `near` makes. Far away (past the distance where legs are drawn jointed) a leg stays one piece, in the standing shape.
2. `quadGait.ts`, pure, shared by the client and the gallery as `walk.ts` is: the footfalls of a walk (four beats, lateral sequence, a foot down about 65% of the cycle), a trot (diagonal pairs), a canter or bound (hind pair then fore pair, a flight between) and a hop (the rabbit's: the hind feet push together and land outside the forefeet); for a leg at a phase, the foot's place (planted through its stance, moving back at ground speed; lifted through an arc in its swing) solved to the two parts' angles; the body's rise, pitch, roll and sway and the head's nod for each gait; standing weight (a hind leg cocked at rest). A helper that turns it into the parts' matrices. Tests: planted feet do not slide, the beats are in order, angles stay inside a joint's range.
3. `apps/gallery/src/beasts.ts` (`?scene=beasts`): any registered animal, standing sheets (side, three-quarter, front, above; near and far; close and game size) and motion contact sheets (eight frames a cycle, side and three-quarter) for each gait and each resting pose; one line to register an animal. Prove all three on the **sheep**, then report (commit, and say so in a message) so the other animal tracks can build on it.

**Step two**:
4. **Sheep, cows, ponies remade**: real conformation (a sheep's deep body on fine legs under the fleece, a cow's hip bones, barrel and dewlap, a pony's shoulder, croup, arched neck and jaw), heads with a skull's planes (eye sockets, cheek, muzzle, nostrils), ears that can turn, tails that hang and switch, the three coats each. The harness stays on the cart pony.
5. **Motion**: walking in a true four-beat walk with planted feet, grazing with the neck down and the jaw working and a step forward now and then, looking up with the ears turning, lying down and getting up through a real sequence (not sinking), a tail flick, a head shake, weight shifted to three legs at rest; the cart's pony at a walk and a trot in time with the cart's speed, leaning into the collar.
6. Hens, if time: a body of their own where the static kits place them, a peck and a scratch if a layer draws them; otherwise leave them and say so.

**Budget**: far makes at most 1.4 times today's caps (sheep 360, cow 664, pony 620), near at most 4,200; at most two more instanced pools per animal kind in view at a level than today.

**Acceptance**: on the contact sheets each animal walks without sliding and reads as its kind in silhouette alone; close up each holds a long look; in a pasture at the play camera the flock looks alive (grazing, a step, a head up) and not a row of toys; typecheck, lint, tests.

### P11F: the wild ones (wave one, after P11H's step one; model: Opus)

**Owns**: `packages/art/src/kits/wildlife.ts`, `apps/client/src/render/layers/wildlife.ts`, their tests and their part of `figuresNear.test.ts`, their lines in the beasts page.

1. **The rabbit first** (the owner named it): a rabbit's shape from life: the long hind feet flat on the ground under a rounded haunch, short forelegs under the chest, an arched back, a head with cheeks, a blunt nose, a dark eye high on the side with a pale ring, long ears that stand, turn and lie back, a white scut, a paler belly and nape, a wild-rabbit coat with some variety (two or three coats by seed). Parts: body, head, ears, forelegs, hind legs, so it can **hop** (push, stretch, land on the forefeet, gather), **sit up** on its haunches with the forepaws tucked and the ears up, **wash** its face with its forepaws, **nibble** with the nose working, **freeze** with one ear turned, and **bolt** in long low bounds with the scut flashing. Near and far makes; at the play camera a rabbit must read as a rabbit by its ears and its hop.
2. **The deer**: a roe deer's fine legs with hocks, a neck and head that graze and lift, ears that flick, a tail, a buck with small antlers in season if cheap, a fawn's spots; the walk in four beats, the alert stand, the bound on the shared gait.
3. **The fox**: a head, a neck, a brush as their own parts on jointed legs; a trot with the brush trailing level, a pause to look with one forepaw raised, the pounce if cheap.
4. **The heron**: a neck that folds into its S and strikes, legs with a backward knee that stalk one slow step at a time, wings that fold and open with a hand and an arm part, the slow flight with the neck drawn in and legs trailing.
5. The starlings stay unless a shape pass is nearly free.

**Budget**: the wildlife layer at most 16 instanced draws when every kind is out (from 9); far makes under 800 triangles an animal, near under 4,500.

**Acceptance**: the owner's rabbit is no longer underwhelming: on its sheet and in the game it is plainly a rabbit doing rabbit things; the other three move like their kinds; `planWildlife` and its tests are untouched in behavior; typecheck, lint, tests.

### P11G: the dogs, the cat and the wolf (wave one, after P11H's step one; model: Opus)

**Owns**: the dog and the wolf in `packages/art/src/kits/animals.ts` (move them to a new `kits/dogs.ts` and re-export the same names), `apps/client/src/render/layers/pets.ts`, the wolf's pose in `layers/agents.ts`, the yard cat in `kits/yard.ts`, their tests, their lines in the beasts page.

1. **Four breeds that are those breeds** (terrier, collie, spaniel, hound, two coats each): a dog's skeleton under each (deep chest, tucked belly, the hind leg's stifle and hock, paws with toes), heads with a stop, a muzzle with a nose leather, lips and a jaw, eyes under a brow, the breed's ears as moving parts, the breed's coat (the collie's ruff and feathering, the spaniel's ears and skirts, the terrier's wire and beard, the hound's short coat and long ears) and tail.
2. **Motion** on the shared gait: a walk and a trot at heel with planted paws, a sit that folds the hind legs properly, a down, a curl asleep with slow breathing, a stretch and a shake on getting up, the head following its owner, ears pricking, a wag that is the tail's and the hips' at once, a sniff along the ground now and then, a scratch.
3. **The cat**: the yard cat's near make as a cat (sitting upright with the tail round its feet, loafing, curled), a tail tip that twitches and an ear that turns if the dressing layer can carry a moving part cheaply; otherwise the sculpt alone.
4. **The wolf** on the dog's skeleton, leaner and longer in the leg, with a loping trot.

**Budget**: far at most 600 triangles a dog, near at most 3,600; at most three more pools per dog variant in view at a level.

**Acceptance**: each breed is named at a glance from its silhouette; the dog at heel looks like a dog walking with someone; `dogOf`, `dogAtHome` and their tests untouched in behavior; typecheck, lint, tests.

## The master's rounds

After each wave: every diff read against its track and the hard rules, merged (P11H's step one first; P11A before P11B and P11C), then typecheck, lint, the unit tests and the build. After wave two: the bench, the full e2e with its reference shots retaken, the perf numbers on Medium in the grown village against `main` (draws, triangles, the agents, animals, pets and wildlife layers), and the player's chair: a street at 08:00, the market at noon, a bench, the tavern's tables, a festival ring, winter coats, rain, a pasture, a paddock, a cart, a dog at heel, the meadow's rabbits at dusk, the near level on a walk with a villager, each against its P9 or P6 shot from the same camera. Nothing here touches the sim, so the dead-end hunt is run once at the end to show it still passes. What each round found and fixed is recorded below.

### What the rounds found

(to be written)

## As built

(each track adds its section here)

### P11A: the figure and its rig

Branch `p11a-figure`. Everything below is in `packages/art/src/rig.ts` (`FIGURE`, the landmarks every pivot, form and shader literal is written from), `kits/residents.ts`, `materials.ts` and `walk.ts`.

**The measures as built** (read off the near level's geometry by `people.test.ts`, "P11A: the figure's measures", each within 3% of the table):

| Measure | Table | Built |
|---|---|---|
| Crown, chin, head | 0.2685, 0.227, 0.0415 high, 0.031 wide, 0.036 deep | as the table (a crop of hair adds up to 0.0025 behind) |
| Neck pivot | y 0.224 | (0, 0.224, 0.0005) |
| Shoulder joint | (±0.031, 0.214) | as the table; 0.08 across with the arms |
| Chest, waist | 0.062 across at 0.20, 0.05 at 0.165 | as the table |
| Hip joint, fork | (±0.017, 0.138), 0.128 | as the table |
| Elbow, wrist, fingertips | 0.172, 0.134, 0.106 | as the table; the arm hangs a little out, so the elbow is at x 0.0335 and the wrist at 0.0358 |
| Knee, ankle, foot | 0.074, 0.013, 0.038 long | as the table; the ankle joint lies 0.0015 behind the leg's line |
| Child, elder | 0.7 with a bigger head, 0.96 | 0.7 with the head at 1.3 (and 1.08 rounder across), 0.96 |
| Thinnest limb at full | 0.0086 | 0.0086 or more from the wrist and the hem up (the six-sided limbs are set out to their rounds' thickness) |

Two measures are tuned, both by eye: the arm's cap tops out at 0.2168, only 0.0028 above the joint, so the shoulders slope into it (a cap centered on the joint stood up like an epaulette); and the palm's middle is at (±0.0365, 0.1225).

**Triangles** (measured, the caps in brackets): the game's body 952 full and 4,256 near; the six heads 368 to 404 full and 1,900 to 2,100 near; the worst body and head 1,356 (1,400) and 6,356 (6,500); the stills' `residentGeometry` 1,238 to 1,308 and 5,848 to 6,138; simple 182 (186 with long hair) (200); dot 16 (16). **Attributes**: 15 slots in the busiest program, unchanged (`joints.test.ts` counts them). **Draws**: unchanged (no new mesh, pool or material).

**The rig.** Groups 17 and 18 are the feet (`RIG.shoeL`, `shoeR`), turning at the ankles. The pivots, all from `FIGURE`: shoulders (±0.031, 0.214, 0), hips (±0.017, 0.138, 0), elbows (±0.0335, 0.172, 0), knees (±0.017, 0.074, 0), ankles (±0.017, 0.013, -0.0015), neck (0, 0.224, 0.0005), hair behind the head (0, 0.2445, -0.0165), waist (0, 0.165, 0).

- **Graded joints, no new attribute.** A joint ring's `rig` value is its group plus its share of the bend less a half, held within ±0.45 (`ringValue`, `rigGroup`, `ringShare`, `jointShare`, `jointRing` in rig.ts); the shader reads the group as `floor(rig + 0.5)` and the share as the rest. The elbow grades over 0.02 of height (`ELBOW_BAND` 0.01 either way), the knee over 0.028. Anything that reads the `rig` attribute as a whole number must go through `rigGroup`.
- **The spine**: `qSpine` in the shader, a vec3 of radians: x a bow forward, y a lean to the figure's left, z a twist to its left, about `SPINE_PIVOT` (0, 0.16, -0.004). Arms, the head and what rides it take all of it, legs and feet none, and the trunk and what is worn on it a share by rest height through `SPINE_BAND` 0.145 to 0.19 (`spineShare`), so shirt and trousers stay one surface. It is applied last, after the limb's own turn and the head's. P11A sets only the walk's counter-twist (`WALK.twist` 0.07, `twistRun` 0.07 more at a run; the head turns back by the same). **P11C drives the rest**: set `qSpine` per motion in `qRigSetup` next to that line. The old whole-body leans (`wLean` with `qBody`) are still there for work and tasks and can move onto `qSpine.x`.
- **A scaled head under the spine.** The head and a hat ride the instance matrix (a child's head is scaled about its neck), so the shader has to know that scale to bow them with the body: `iFur` is now a vec4 (`FUR_SIZE` 4, still one slot), z the head's scale and w the hat's, packed by `packScale`. The client's `Pool` and the gallery write them. This was not in the brief.
- **Ankles**: `qFootRoll` (heel strike, flat stance, toe-off, from `walkFoot` in walk.ts) and `qFootHold` (a foot kept level under a bent leg: seated, kneeling, a hop).
- **Breath**: `qBreath`, 0 to 1, where a figure is still (standing, talking, seated, the end of a walk): the chest rises 0.0011 and swells 5.5% forward (`BREATH`), carrying the head.
- **The test pose**: `useRigTest(material)` (define `Q_RIG_TEST`, uniform `uRigTest`: elbow, knee, bow, twist in radians) is what the gallery's `?scene=people&sheet=rig&who=N` uses for the bend sheets. The game never sets it.

**The body.** One sculpt on forms (rows of rings laid on by `sculpt`), ten sides round the trunk and six round a limb at full, doubled at near. The thigh is cut at the fork: it meets the seat's edge at full size there and steps in above it, because a thigh that ran up inside the seat at full size broke through its walls in teeth (the seat's lower edge is one level line; when a leg eases the step shows as a small clean ledge). At near the nose is one loft; at full a wedge.

**The refit** (`refitWorn`, `refitTrunk`, `refitHead`, `refitProp` in residents.ts, `refitY` and `REFIT_HEIGHTS` in rig.ts). The wardrobe is still cut for P9E's body and moved onto this one in one place: each height of the old body goes to the height of the same landmark here; across and through, a point keeps its angle round the old trunk's ring and its distance off it (up to 0.004; beyond that it draws in to 62%) on the new ring; what rides the head is scaled about the hat's seat (0.6 across, 0.64 up, 0.655 deep). What a hand holds is built from the hand's own place and needs no refit.

**Outside the owned paths** (each small, each needed for the figure to hold together):

- `apps/client/src/render/layers/agents.ts`: the pool's fur attribute is 4 floats; the head's and hat's packed scale is written for heads and what rides them. `agentsLook.test.ts` follows.
- `apps/client/src/render/gait.ts`: `SEAT_DROP` 0.1 to 0.125 (the new hip).
- `packages/art/src/tasks.ts`: the left-hand poses of chop, hoe and scythe re-solved for the new arm so the two-handed grips in `tasks.test.ts` still close. Provisional: P11C owns them.
- `packages/art/src/kits/handProps.ts`, `instruments.ts`: the palm and the raised hand are the rig's; the mouth for a pipe and the fiddle's chin end moved to the new head.
- `packages/art/src/index.ts`: exports `FUR_SIZE`, `packScale`, `unpackScale`, `useRigTest`.
- `packages/art/src/kits.test.ts`, `hamlet.test.ts`, `figuresNear.test.ts`: the cycle's caps with the measured counts.
- `SAWHORSE.top` in residents.ts 0.042 to 0.063, so the saw's teeth still meet it.

**For P11B (the wardrobe).**

- Everything worn is the old cut moved by the refit, so it fits but is not tailored. Where it shows most (`p11a-near-right`, `p11a-near-turned-right`): the coat balloons over the hips and its sleeves are fat and stiff with puffed caps; kerchiefs and scarves sit high and wide and hide the neck; a blouse's sleeve caps stand out past the shoulder; nothing follows the new shoulder slope. Cut each on `TORSO` and the arm and leg forms and drop it from `refitWorn`; when the last is gone the P9E forms (`P9E_TORSO_ROWS`, `torsoAt`, `REFIT_HEIGHTS`) can go.
- In a deep bow (60 degrees) a kerchief's back tails and a skirt's waistband lift off the back, and a braid sticks out stiffly (it rides the head group). Hems and tails hang on the tail group and take the spine by rest height.
- Bundles look large on the slimmer body (`CARRY_SCALE`), and the carry hands cross a little past the middle on the narrower shoulders.
- A bob's open edge at the face shows thin dark lines up close.
- The child wears the grown-up's head meshes at 1.3: its face is not a child's (the brow reads adult).
- Hats are scaled by `REFIT_HEAD`: brims came out a little narrow and thin, and the bowler sits high.
- The beards are P11A's and still read blocky on the cheeks at the near level (`p11a-near-left`, the third figure): a finer edge is left undone.
- The broom's, the tools' and the instruments' literals were solved for the old arm; those built from a hand's place are right, the rest are near enough to hold but not exact.

**For P11C (motion with a spine).**

- `qSpine` is yours for every motion but the walk's twist; lean with the spine and take the old `wLean` body shift out where the spine replaces it. The client's `poseBody` still breathes the whole figure up and down; the shader's `qBreath` now does it in the chest, so one of them should go.
- The arm is shorter in reach and set closer (shoulder x 0.031, was 0.048): every two-handed pose, the carry, the fiddle, the read and the wave were solved for the old arm. Chop, hoe and scythe are re-solved (numerically, to pass the grip test) but not looked at as motion. The fiddle player's left hand is too low for a fiddle at the shoulder.
- Seated: `SEAT_DROP` 0.125 puts the soles on the ground on a bench; the ground seat and the kneel were not retuned.
- The feet roll on a walk and hold level elsewhere; a dance, a hop's landing and a sweep could use `qFootBend` too.

**Round two: the heads** (after the master's look at the near sheets; shots `p11a-r2-*.jpg`). The body's counts stand; the heads are now 396 (bob) to 432 (braid) at full and 1,878 to 2,152 at near, the worst body and head 1,384 (1,400) and 6,408 (6,500); still 15 attribute slots and no new draw.

1. **Beard**: a form on the skull's own vertices, cut through its faces along one line (`BEARD_LINE`): from the sideburn at the eyes' height before the ear, in a hollow curve across the cheek to the mouth's corner, and under the lower lip. It lies down onto the skin along that line and thickens toward the jaw, and ends in a blunt point under the chin. The mustache droops to the mouth's corners, where the beard meets it. There is no stubble kind; none was added.
2. **Eyes and brows** (near): the white is narrower and lower (0.0056 by 0.0028, was 0.006 by 0.0038) and duller, the iris smaller with the upper lid's line coming down over its top, and a hint of the lower lid; the brow is a tapering stroke that follows the brow bone and thins to nothing at its tail. At full the eye dots are a touch smaller and the brow thinner and lower.
3. **Mouth** (near): an upper lip with its bow, a fuller lower lip that catches the light, the line between them running a little past and up into the corners. Lips are the skin's paint a shade darker (a vertex's color only shades a tinted paint, so they cannot be redder than the skin).
4. **Hair**: the shell is cut through the skull's faces along a hairline per style (`HAIR[style].line`, a height every 15 degrees from the brow round to the nape, `right` for the other side), so the line curves round the brow, comes down as a sideburn before the ear, rises over it and follows the neck at the nape; `part` is swept from a parting. Hair that lies on the head thins onto the skin along the line (no rim, no points); the bob keeps its thickness and is closed from its edge in to the skin, so no look in under it finds its inside.
5. **The child's face**: no mesh of its own. The shader reshapes the grown head where the head's instance scale says it is a child's (`qChildFace` in materials.ts, by `iFur.z`): eyes 28% bigger and a little lower, finer brows, a smaller nose, rounder cheeks, the jaw 12% narrower and the chin up.
6. **The plait**: it stood off a child's back because the head's scale carried it out; below the nape it now keeps the body's own depth (`qPlait`, the same place in the shader), so at rest and in a bow it lies along the back.

Outside residents.ts for round two: `rig.ts` gains `FACE` (the face's landmarks, shared with the shader); `materials.ts` gains `qChildFace` and `qPlait` in the rig's own vertex code (`qRigPoint` and the spine's share block), not in any motion.

Left: a thinning crown still ends in steps at the sides (the crown's paint is switched by whole faces); a hat still sits on the hair it was fitted to (the hair's thickness at the crown is unchanged, so P11B's hats are not disturbed); the child's morph is tuned on two faces only.

**Shots** (`docs/build/screenshots/p11a-*.jpg`, each `p11a-before-*` from the same camera on `main`): `front`, `three-quarter`, `side`, `back`, `above` (the twelve, full level); `bare-front`, `bare-side`; `game-size`, `game-size-simple`, `game-size-dot` (the play camera); `near-left`, `near-mid`, `near-right`, `near-turned-left`, `near-turned-right` (near, at 300 px and more); `near-one`, `near-one-side`, `near-one-bare`; `near-face`, `near-face-turned`, `near-hands`, `near-feet`, `hips-near`; `child`, `elder`; `rig-bare`, `rig-dressed`, `rig-child` (rest, elbow and knee at 45, 90 and 130 degrees, a bow of 30 and of 60, a twist of 30); `bend-close`, `bow-close-dressed`, `child-bow`; `walk-side`, `walk-three-quarter`, `motion-walk-adult`, `motion-walk-adult-dressed`, `motion-run`, `motion-stand`, `motion-work`, `motion-seats`, `motion-doings`; `simple-front`.

### P11B: the wardrobe on the new body (branch `p11b-wardrobe`)

Everything below is in `packages/art/src/kits/residents.ts` (from the clothes on), `kits/handProps.ts`, `kits/instruments.ts` and `people.test.ts`.

**The refit is gone.** `refitWorn`, `refitTrunk`, `refitHead`, `refitProp`, the P9E torso (`P9E_TORSO_ROWS`, `torsoAt`, `onTorso`, `torsoNormal`) and the old pivots are deleted from residents.ts, and `refitY` and `REFIT_HEIGHTS` from rig.ts. Nothing uses them: every garment, hat, extra and prop is cut from `FIGURE`, `TORSO` and the hand's own place.

**What was cut, by family.**

- **Round the trunk** (`garment`, `trunkRow`, `overSkirt`): a lathe laid on `TORSO` with the trunk's own slices, so a garment follows the shoulder slope, the chest and the waist by construction. Folds (`folds`) are a radial ripple near only; at full, alternate slices are shaded (`foldShade`) so a skirt reads pleated from the play camera with no extra triangles.
- **Skirts** hang from a waistband just above the waist (0.168), flare from the hip to a hem 1.4 times the hip across, ripple most near the hem (`skirtFolds`), and turn in at the hem. **Coats** are the trunk to the waist and a skirt to the knee from `overSkirt`, parted in front below the waist (with a lining) so a stride does not push a knee through; a stand collar, lapels and buttons. **Overalls**: a bib with a pocket, a waistband and straps over the shoulder slope (`onShoulder`).
- **The apron**: a bib panel on the chest's normal, lifted clear of a winter coat's waist, a skirt over the hips with folds, ties to a bow at the back with tails, and a loop round the neck. It is no longer a flat board.
- **At the neck** (`NECK_FOOT`, `MANTLE`): the kerchief is a three-ring band low on the neck with its point down the back and a front point under a knot at the throat; scarves sit on the collarbone, not under the chin. The shawl and the cloak are cut from one mantle over the shoulders (the cloak to the calf, lined).
- **Across the body** (`overLeftShoulder`, `sash`): satchel, sling (with the baby's head on the chest), sack and lute straps run over the left shoulder and round under the right arm on the trunk.
- **Hats**: seated on the new head (`HAT_Y` 0.2565, 0.0162 across and 0.0192 deep at the band), with thick brims (an edge and an underside), a dented felt crown with its band and a feather, a smaller toque, a lower bowler, a bigger cap's peak. `HAT_ROOM` gives a bob, curls and a part a little more room (curls 1.17 across; `people.test.ts` now allows up to 1.2).
- **Sleeves**: the arm's cap drops to 0.2163 with two softer cap rings, so the step at the shoulder is gone; a rolled cuff is a soft roll with its own shade, not a hard ring.
- **Bundles**: `CARRY_SCALE` 0.85 to 0.74.
- **Props from the hand**: the plank, the paper and the laundry are built from `armPoint` in their poses (hold, read, reach); the seed bag from `SEEDBAG_TOP` (handProps.ts, its strap now with the clothes); shears and concertina ends from the palms; the held lute from two arm poses (`LUTE_LEFT`, `LUTE_RIGHT` in instruments.ts).

**Triangles** (full / near / simple, before and after; the cap 1,400 near a piece): apron 78/272/52 to 126/464/80; cloak 128/438/68 to 168/568/88; coat 168/702/114 to 270/894/138; kerchief 74/294/50 to 54/214/38; long scarf 84/264/60 to 104/344/72; overalls 96/236/88 to 100/280/92; sack 64/328/30 to 76/376/42; satchel 88/296/74 to 128/456/104; scarf 68/248/44 to 88/328/56; shawl 112/452/72 to 132/532/84; skirt 100/400/60 to 180/680/108; sling 134/608/46 to 204/888/106; lute 72/320/40 to 80/368/52. Hats: bowler 132/552 to 156/648, cap 76/360 to 84/408, felt 120/512 to 192/800, souwester and top 108/456 to 132/552, straw 132/552 to 156/648, wide 144/608 to 168/704; baker, beret, captain and knit unchanged. Props: the seed bag 80/368 to 120/528, the rest unchanged. The worst near piece is the coat at 894 (was 702); the worst full piece the coat at 270. The worst dressed figure at full (coat and felt hat) gains 174 triangles; a grown village draws its people mostly at full and simple, so even 150 such figures add about 26 k, inside the cycle's 0.25 M. **Draws, pools, attributes**: unchanged.

**Tests** (`people.test.ts`): nothing worn on the trunk (not riding the head, not held) sinks into it at rest by more than 0.0004, at full and near, from the fork to where the shoulder turns over (the straps over its crown have their own test); every piece within 1,400 near and 300 full, simple no more than full; the straps follow the new shoulder.

**Not done, or not right.**

- Trousers crease by shade (round two); the knee still bends by geometry.
- A woman's and a man's cut of the same garment would need new extra kinds; not done.
- The sheaf's literals and the fiddle's chin end were not re-solved; the carry hands still cross a little past the middle (P11C's pose; the bundle is smaller, so it shows less).
- Seated on a bench, an apron's skirt lets the thighs show through on the lap (it was so before).
- The rope of a sack bends sharply over the shoulder's crown; at near the inside of its bend dips under the shoulder (invisible, but the reason the test stops below the crown).
- The 45 and 60 degree bow sheets (`sheet=rig&who=7`, `who=1`, `who=8`) were checked: the kerchief's point and the skirt's band now lie on the back through a bow, as the spine shares them by rest height. Not checked in every outfit at 60 degrees.

**Outside the owned paths**: `packages/art/src/rig.ts` (the refit removed; `HEM_Y` and `HEM_FOLD` written as literals with the same values); the arm's cap rows and the cuff in residents.ts' body section (the brief's sleeve caps).

**Shots** (`docs/build/screenshots/p11b-before-*.jpg` from the branch's start, `p11b-after-*.jpg` the same cameras): `near-left`, `near-mid`, `near-right`, `near-turned-right`, `game-size`, `winter`, `rig-dressed`.

**Round two** (after the coordinator's notes, on P11A's round two heads):

- **Coat**: the fronts meet down to the waist and part below it as a narrow inverted V (`coatFronts`: two flaps a side, the wearer's left on top, overlapping at the top, lining showing only in the V at near), the hem level and shaded as a band. The skirt stands a little forward of the thighs so a stride stays inside it. Sleeves: the arm's cap is slimmer (`ARM_TOP` 0.2152, cap rings narrower) and `shoulderSlope` lays the cap's outer top down the shoulder, so the seam sits on the slope with no puff.
- **Trousers**: one cloth, one shade from waistband to hem. The band was lighting: the seat lathe and the thigh lathe met with different normals. A new optional `normal` hook on `LatheOptions` (rig.ts) lets the seat blend into each thigh's normal (`seatNormal`), and `crease` turns the normal a touch down the front of each leg for a soft crease line by shade alone.
- **Overalls**: the pocket is centered on the bib in the overalls' cloth a shade darker with a darker hem strip; the straps run to the bib's corners with a button each. What read as an offset lighter square was mostly the scarf's front end in a folk color near the shirt's; the scarf's front end is shorter.
- **Apron**: cut with twenty slices; the lower corners are rounded, the hem shaded, nine soft folds near that only stand outward (shade at full), and it stands a little forward from the hips down so it follows the skirt, and a winter coat, under it.
- **Cuffs**: the roll's relief is 0.0004 at most (was 0.0009) and its shade 0.92; it reads as a seam, not a bangle. Still four rows.
- **Skirt**: five broad folds (`SKIRT_FOLDS`), deeper from the hip down, with alternate slices shaded at near and full.
- **Counts** (full / near / simple): apron 190/720/80, coat 256/1062/138, overalls 104/292/96, scarf 88/328/56, skirt 180/680/108; the worst near piece is the coat at 1,062. Near body 4,256 (long and child the same), worst near head 2,152, together 6,408.
- **Still not right**: at the gallery's widest stride (`only=8&anim=walk&ph=0.3&turn=0.5`) the forward thigh grazes the inside of the coat's front near the top of the V; at an ordinary stride and through a 45 degree bow it stays inside. A scarf in nearly the shirt's color still blurs with the bib at a glance.
- **Shots**: the `p11b-after-*` set retaken (the round-one set may have been taken from another checkout's gallery), plus `p11b-r2-coat-walk`, `p11b-r2-coat-bow`, `p11b-r2-near-coat` and `p11b-r2-near-left`.

### P11H, step one: the shared limb and gait (branch `p11h-farm`)

- `packages/art/src/quadGait.ts` (pure): `quadLeg` (a leg from its two bones and standing angles, its pivot put at the height that stands it on y 0; a foreleg's knee bends forward, a hind leg's hock back; a foreleg's pivot slides 30% of its foot's travel inside the body, as a shoulder blade does, so a near-straight foreleg still sweeps a step), `quadGait(legs, gait, phase, stride)` for `walk` (lateral sequence, a foot down 65%), `trot` (diagonals, 42%), `canter` (three beats, left lead), `bound` (hind pair, fore pair) and `hop` (forefeet, then the hind feet together outside and ahead), `quadRest` for `stand` (breathing), `cock` (hind left on its toe, hip dropped) and `lie`, `quadStride` (stride from speed, within reach). Stance feet are solved by two-bone IK with the body lowered (`settle`) wherever a planted foot would be out of reach.
- `packages/art/src/kits/limbs.ts`: `quadLimbs` (upper fore, upper hind, a shared lower with a ball at each joint, a knob behind, a cloven or whole hoof or a paw with toes; `whole` one-piece standing leg for far away; far shares one upper) and `poseQuad` (pose to Matrix4s).
- The sheep has `AnimalArt.quad` (additive); the client layer still draws the old one-piece legs until step two. Triangles: sheep far jointed 478 (cap 504), near 3,336 (cap 4,200); legs far 288 (24 an upper, 48 a lower), near 1,856 (140 an upper, 324 a lower).
- Gallery: `?scene=beasts` (`apps/gallery/src/beasts.ts`), the sheets in `p11h-sheep-*.jpg`; `apps/client/e2e/p11h-beasts-shot.mjs` shoots it with its labels. Tests: `packages/art/src/quadGait.test.ts`, the farm part of `figuresNear.test.ts`.

### P11F: the wild ones (branch `p11f-wild`)

- `packages/art/src/kits/wildlife.ts` remade: every kind is now a set of parts (`WildArt.parts`) posed each frame, not one body with stick legs. Two shared geometries serve every kind, each one draw tinted per instance: the `stick` (a bone with a ball at its end: the rabbit's forelegs, shanks and scut, the fox's legs, the heron's neck, legs and toes, the buck's antlers, the fawn's spots) and the `ear` (rabbit and deer). The old `WildArt` fields stay.
- The rabbit: an arched back over a round haunch, long hind feet flat on the ground, short forelegs, a head with cheeks, a blunt nose, a high dark eye with a pale ring (near), long ears that stand, turn and lie back, a white scut, a paler belly and nape; three coats by seed (`RABBIT_COATS`). Motions (`packages/art/src/kits/wildMotion.ts`): the hop (push off the hind feet, flight, the forefeet land and the body vaults over them, the hind feet swing through and land ahead), sit, nibble, sit up tall, wash (paws to the face), freeze with one ear turned, and the bolt in long low bounds with the ears flat and the scut up. The planted feet stay put in the world (the hop reports `ahead`). In the client it is drawn 1.3 times life size (`RABBIT_SIZE`): true to size it sank into the meadow grass.
- The deer: P11H's jointed legs (`quadLimbs`, cloven hooves) on the shared gait, a walk at about 1.2 cycles a second, a trot, the bound when it flees; a neck that lowers the muzzle to the grass (`deerGraze`, the body tipped and the legs re-solved) and lifts to look; ears that flick; a white rump; a buck with short antlers outside winter (a third of the large ones), a spotted fawn in spring and summer, a grayer winter coat.
- The fox: head, brush and jointed legs (two sticks each, dark stockings) on the shared trot, the brush level; halfway across it stops to look with a forepaw raised (`foxPaw`) or pounces (`foxPounce`).
- The heron: a neck of three bones that folds into its S, stretches when alert and strikes; legs with the backward knee that stalk one slow step at a time; wings of an arm and a hand part (one panel, the hand slate) that open and beat slowly in flight, the neck drawn in and the legs trailing.
- Triangles, the most of each kind's poses (far / near): rabbit 708 / 4,192, deer 698 (a buck) / 4,492 (a spotted fawn), fox 608 / 3,428, heron 605 / 4,100 (wings out). Instanced draws with every kind out: 16 at the far make; 18 if every kind were at the near make (the deer's hind thigh is its own part there, and the spots and antlers use the far stick). Tests in `figuresNear.test.ts`, with the planted feet checked (`rabbitMiss`, `QuadPose.miss`).
- Client (`apps/client/src/render/layers/wildlife.ts`): pools keyed by geometry with a tint per instance (a local `WildPool`); the rabbit's hops counted along each move at its own cadence, its doings at rest a few seconds each by seed, a freeze when folk come within 1.8 times its shy distance; `wander` takes an optional share of time moving (the deer 0.55, the rest as before). `planWildlife` and its tests are untouched.
- Shared modules (additive): `quadSolve` in `quadGait.ts` (re-solves a hand-set pose); exports in `packages/art/src/index.ts`; the beasts page takes the four wild ones (`apps/gallery/src/wildBeasts.ts`). Shots: `p11f-before-*` and `p11f-after-*` (gallery sheets and the game, `apps/client/e2e/p11f-shots.mjs`).
- Round two, the sculpt (after the master's notes):
  - Limbs with mass: the shared stick is now full through its top third and tapers to a slim lower third and a small ball, so every leg built from it has a muscle. The rabbit's shank is thick at the knee, its hind foot a wide flat paw pale underneath, and its forepaws are the hind foot's shape made small. The fox has a shoulder and forearm, thighs, stockings dark from the wrist and hock down (its forearm fades into them), and a neat paw. The deer's uppers are thicker (`quadLimbs` shapes: fore top 0.024, hind top 0.032 at depth 1.55).
  - Bodies: the rabbit is shorter (its rear moved forward 0.01 to 0.013) with the thighs swelling the skin of the haunch (no seam, which also cleared the facets). The deer has a deep chest, a tucked belly, a rump higher than the withers, a haunch and shoulder in the skin, and a neck from the shoulders on a pivot moved to its base (0, 0.36, 0.075), so grazing no longer pokes a fin up from the withers. The fox is about 1.6 times its leg height from chest to rump, with a waist, a deep narrow chest and a ruff.
  - The rabbit in the game: sandy gray-buff (`0xcab393`, judged in the meadow by day), a strong pale belly, nape and scut, drawn at `RABBIT_SIZE` 1.5. The shared ear's back is built gray and its inside white, so a tint times `EAR_LIFT` puts the coat behind and a pale inside in front. The ears are a fifth longer and stay up while it nibbles.
  - Eyes: `wildEye`, a dark eye with a thin rim and a small catchlight up close (rabbit, deer, fox).
  - The heron's wing: the hand rounds to its tip, the primaries stepping out along the trailing edge, and the arm is the same panel drawn from the wrist inward, so it narrows into the body.
  - Triangles, the most of each kind's poses (far / near): rabbit 776 / 3,664, deer 710 / 4,424, fox 630 / 4,384, heron 629 / 4,396. Draws: still 16 far and 18 near; nothing new was added.
  - Shots: `p11f-after-*` re-taken; new close-ups in `p11f-after-rabbit-close.jpg`, `p11f-after-deer-close.jpg` and `p11f-after-fox-close.jpg`.

### P11G: the dogs, the cat and the wolf (branch `p11g-dogs`)

- `packages/art/src/kits/dogs.ts` (moved out of `kits/animals.ts`, the same names exported): one canine skeleton with each breed's measures. A barrel with a deep chest, a tucked belly and the withers its highest point; a neck into a skull with a stop, a muzzle with a nose leather, nostrils and a mouth line, eyes under a brow; the breed's ears as their own part at the near make (turned about `earRoot`, merged into the head at the far make); the breed's tail; a foreleg with an elbow and a hind leg with a thigh, a stifle and a hock on the shared bones, the shared pastern and paw with toes below. Terrier (small and square, wire coat, beard, button ears, carrot tail), collie (ruff, white collar and blaze, feathering, semi-prick ears, low brush), spaniel (domed head, marked stop, long feathered ears, skirts), hound (leggy, short coat, long low ears, sabre tail with a white tip), two coats each; the wolf on the same skeleton, leaner, longer in the leg, three coats. `poseDog` writes every part from a pose and a look; `wolfBody` is the far wolf's body, head and tail in one piece.
- `packages/art/src/dogMotion.ts` (pure): `DOG_GAITS` (a walk, a trot and a gallop on the shared gait), `dogStride` (the gait and a stride growing with speed, in leg heights: walk 1.0 to 1.7, trot 1.8 to 3.0, gallop 3.5 to 5.2), `dogRest` (stand, sit with the hind legs folded forward along the ground, down as a sphinx, flop and curl on its side with slow breathing, the play bow, scratch with the hind foot at the ear), `dogStretch`, `dogShake`, `dogLookFor` (the head, the ears, the tail's carriage and wag and the hips' sway per motion), `blendQuadPose`. Additive to `quadGait.ts`: `quadSolve` exported, and `quadGait` takes a gait definition as well as a name.
- Triangles (jointed legs, as drawn near): far 542 to 560 a dog (430 to 448 on one-piece legs), near 3,416 to 3,598; the wolf 542 far, 3,560 near. Caps 600 and 3,600 in `figuresNear.test.ts`.
- Pools per dog variant: near 7 (body, head, ears, tail, upper fore, upper hind, lower), far 6 (body, head, tail, one upper, lower, whole). The wolf 4 per variant (body, upper, lower, whole).
- `apps/client/src/render/layers/pets.ts`: the draw on the new parts. Gaits by speed with a blend at each change, a trot at heel and a gallop only to catch up; each gait's cadence capped (walk 1.9, trot 2.6, gallop 2.9 a second), past which the stride lengthens instead, so a small dog keeping up with the folk never scurries. Sitting, lying (flopped or down by the household's seed in the sun, curled asleep at night) eased in and out; a stretch and a shake on getting up from a lie of 6 seconds or more; a scratch now and then sitting, a sniff along the ground at a walk; the head turned on its owner and the ears pricked when it is watching them. Jointed legs within half the dogs' distance, one-piece legs to three quarters, none beyond. `dogOf` and `dogAtHome` untouched.
- `apps/client/src/render/layers/wolves.ts`: the wolf posed on its bones in a loping trot (cadence capped at 2.2 a second); `agents.ts` calls it in place of the old one-piece wolf (the wolf's lines only).
- `packages/art/src/kits/cats.ts`: the yard cat's near make sculpted: sitting up with its tail round its feet, loafed, or curled nose to tail, by the seed; ginger and gray tabbies, a black with a white bib, a cream; slit pupils. 292 to 466 triangles (its own cap 480 in `yard.test.ts`); the far make stays a box of the pose. The dressing layer draws pieces still, so no tail tip twitch or ear turn.
- Gallery: `?scene=beasts&beast=<terrier|collie|spaniel|hound|wolf>` and the coats' entries for the motion sheets; `?scene=animals&only=dogs` for the lineup and the cats. `apps/client/e2e/p11g-game-shots.mjs` for the game shots.
- Shots: `p11g-lineup-*.jpg` (before and after, side, three-quarter, game size, the cats), `p11g-sheet-<breed>.jpg` (each gait and pose), `p11g-game-*.jpg` (at heel and on the step, play camera and close).
- Left: the sniff and the scratch are looks over the rests, not their own leg work beyond the scratching foot; the far cat is still a box.
- Round two (the master's notes):
  - Size: the canines are drawn at their breed's scale beside the folk (`dogScale`, `WOLF_SCALE` in kits/dogs.ts; pets.ts, wolves.ts and the gallery's line-up apply it). At the withers a terrier stands 0.100 tiles, a spaniel 0.120, a collie 0.154, a hound 0.160 and the wolf 0.200, against a villager's 0.46; `pets.test.ts` holds the withers between 0.095 and 0.165.
  - The terrier remade square: 0.10 high and 0.096 long, an upright neck, a short boxy head with a strong square muzzle and a blunt end, a fuller beard, heavier brows, bigger folded ears and a rougher wire outline.
  - Heads: the mouth a thin dark line under the lip, the chin's light below it; the neck runs on into the back of the skull. Any coat share past the light is clamped (it was rendering black under the chest of the terrier and the wolf).
  - Paws: the near make's lower leg is the dogs' own now, a pastern into one paw shape with the toes as grooves (216 triangles a lower, from 320).
  - Gaits: `dogGaitFor` (dogMotion.ts) goes up a gait when a gait's cadence cap is reached (walk, trot, gallop) before the stride outruns the feet; the feet slide only past the gallop's own cap. Tested in `dogMotion.test.ts`.
  - The cat: its rounded forms lofted for smooth normals (the builder's ellipsoid is faceted), cheeks, ears with a pink inside, the legs and tail lofted along their curve: 729 (loaf) to 889 (sitting) triangles, the cap 890 in `yard.test.ts` (and the decor cap in `kits.test.ts` raised for the cat alone).
  - Triangles now: dogs far 560 to 572 jointed (448 to 460 on one-piece legs), near 3,076 to 3,202; the wolf 554 and 3,164.


### P11H, step two: the sheep, the cow and the pony remade, and how they move (branch `p11h-farm`)

- `kits/animals.ts`: one `farmArt` builds every farm animal (the body, the head, the jointed legs on their bones with one upper shared fore and hind at both makes, the tail baked into the body far and a part of its own near, `tailRoot`, and `graze`, the head's pitch that brings the muzzle to the grass). The sheep: a deep blocky fleece barrel on fine dark legs (the fleece ends at the body, no cuff), a Roman-nosed face, topknot, docked tail. The cow: a level back with the hook and pin bones in the body's own surface, a barrel, brisket, dewlap, udder, a long faced head with its planes, poll tuft and horns, a tail with its switch. The pony: short back, croup, shoulder (near), an arched crested neck, a wedge head with jowls, mane and forelock, the collar, hames and saddle pad kept. Three coats each. The pony has no `graze` (it never leaves its collar). The wolf, the dog and the shared helpers are untouched.
- Triangles (coat 0; caps far sheep 504, cow 930, pony 868, near 4,200), far: sheep 490 (body and tail 121, head 153, legs 216), cow 686 (158, 240, 288), pony 810 (242, 280, 288); near: sheep 3,688 (body 520, head 1,532, tail 132, legs 1,504), cow 3,960 (776, 1,570, 206, 1,408), pony 4,036 (1,060, 1,582, 210, 1,184). A leg's lower near is 184 to 264 (it was 324). Pools per kind at a level: near body, head, upper, lower, tail; far body, head, upper, lower and the one-piece legs past the jointed distance (today: body, head, leg), so two more.
- Walks at their own stride, feet planted: sheep 0.184 at 0.18 a second (0.98 cycles a second), cow 0.22 at 0.15 (0.68), pony 0.257 (walk) and up to 0.398 (trot). The sheep slowed from 0.2 to 0.18 and the cow from 0.16 to 0.15 a second, so none crosses a pen faster than before.
- `layers/animals.ts`: stand, walk (phase by ground covered, turning on the spot steps round), the weight on three legs while idle, grazing with the head down and the jaw working and a nibble step forward at under half pace, a look up with the head turning, a head shake, a tail flick, a rest by day; lying down goes stand, kneel (forelegs folded first), lie, and getting up runs it back (hind first). Legs jointed within the detail distance, one piece out to half as far again, none past that. Penmates keep a body length apart: a walk picks the roomiest of four places, and a beast standing in another moves off.
- `layers/carts.ts`: the pony on `quadPools`/`pushQuad` with its gaits from the new pure `packages/art/src/cartGait.ts`: a walk (stride 0.257) to 0.57 tiles a second, a trot (stride growing with speed to its reach, 0.398) to 1.19, where it would beat 3 a second (`CART_TROT_HZ`), then a road canter (`CART_CANTER`: the shared canter with each foot down 26% of the cycle in place of 34%, so a cycle reaches 0.643). At the road's 2.5 and 3.3 tiles a second it canters at 3.9 and 5.1 cycles a second (the trot there would have beaten 6.3 and 8.3); the legs cannot cover more without sliding. The gaits blend (the trot's weight eases at 3 a second, the canter's at 2), phase by distance, a stand at rest; leaning into the collar (body a touch nose down, head lower) while it pulls; legs jointed within the detail distance, one piece beyond. Harness, carter and blob as before. The beasts page shows the pony at 0.4, 1.1, 2.5 and 3.3 tiles a second (`p11h-pony-road.jpg`).
- Additive changes: `quadGait.ts` gains the `kneel` rest and `mixQuadPose(a, b, t, out?)` (`lie`'s leg fold factored out, unchanged); `limbs.ts` gains `LimbShape.seg`, `farSeg` and `knob`, `QuadLimbOptions { shareUpper }` as `quadLimbs`'s sixth argument, and `poseTail`. Defaults keep every earlier result.
- The kneeling head: lifted by a further 1.2 times the body's pitch past 0.1 (only the kneel tips that far), so the cow's muzzle clears the ground through the kneel.
- Not done: the hens (left as the farmstead kit draws them); ears that turn on their own (they are the head's, so they turn with it: a pool of their own would pass the budget).
- Sheets: `p11h-{sheep,cow,pony}-{stand,walk}.jpg` with `-before` twins from the same cameras (the C4E animals, rigid legs), `p11h-sheep-{trot,canter}.jpg`, `p11h-pony-road.jpg`; the game in `p11h-game-{pasture,pasture-close,paddock}.jpg` (grown fixture, the morning, medium quality). No cart came out in the grown fixture in two runs of a game morning, so the cart pony was judged on the beasts sheets (`p11h-pony-{walk,trot}.jpg`) and its code, not in the game.

### P11C: how they move, with a spine (branch `p11c-motion`)

- **The bow is shared**: every bow (the work's lean, a task's lean) is split, `BOW_HIPS` (0.55) at the hips (the client's lean, `qBody` and the legs, so the feet stay put) and the rest in the spine about `SPINE_PIVOT`; a task's turn likewise, `TURN_HIPS` (0.25) at the hips. The tools follow, since `drawn()` in `tasks.test.ts` now applies the same split (`spineTurn` in `walk.ts`, the TypeScript twin of the shader's spine).
- **The walk**: the client turns the hips forward with the swinging leg and drops them to its side (`walkPose`: roll and twist flipped); the rig's spine takes the shoulders back level and turned the other way (`WALK.pelvis`, `hipDrop`, `shoulders`), so the head rides steady and holds its facing. The arms hang close (a small `qAz`), swing a touch inward on the forward swing and pump at a run; a run bows forward (`WALK.bowRun`); a load leans the back against it (`WALK.carry`) and the client's lean goes back with it; a stoop from posture (`gPost` below 0: elders, the weary, the sleepy) bows the spine (`WALK.stoop`) and a tall carriage lifts the chest; the head bows a little less than the spine.
- **Standing**: the weight on one leg (`STAND_HIP`): the client tips the hips up over it, the rig shifts them over that foot (`qBody.x`) and turns that leg back so the sole stays put, and the spine leans back by the tilt so the shoulders stay level. The breath is the rig's (`qBreath`, in the chest, now also asleep); the client's whole-figure breath is gone. The idle acts: the look round turns the chest after the head, the hips' shift, the stretch arches the back, the glance at the sky lifts the chest; a talker sways a little from the waist.
- **Every motion**: a spine line each in `qRigSetup` (work twists with its stroke; the sit slouches 0.1, 0.16 on the ground, 0.05 reading; sleep curls 0.16 against the trunk; dance, clap, play, reach (-0.12, up), throw (twists with the wind-up), skip, rope, holding, hop).
- **Hands** (`armPoses.ts`, new): `HELD` is the table of every held pose the rig draws outside `TASKS`: the carry, the bench and the ground seats, the hat lift, the shade, the clap in and out, the fiddle and its bow, each with its anchor (`at`) and the spine it is drawn under. `armPoses.test.ts` holds each palm within 0.0015 of its anchor (through `armPoint` and `spineTurn`), out of the head and trunk, and the numbers in the shader. Every `TASKS` pose re-solved for the new arm (right hands that hold a tool near the middle keep their old reach; left hands on the tool's grip), and every task's hands are tested out of the body and not crossing past the middle (chop, hoe and the scythe cross on purpose).
- **Seats**: on a bench the thighs lie near level (dipping 0.06 to the knee), the shins near upright (`qAx` -1.51, knee 1.54), the feet flat; on the ground the knees come up (`qAx` -2.17, knee 1.56) with the feet drawn in; a seated skirt's hem folds over the thighs on a bench. `SEAT_DROP` kept at 0.125.
- **Anchors**: `CARRY_AT`, `HAND_UP`, `POLE_GRIP` and the read, hold and reach poses in `kits/residents.ts` are unchanged (the new carry hands land on `CARRY_AT`). New: `HELD.*.at`, `FIDDLE_CHIN`. The fiddle in `kits/handProps.ts` (P11B's) is still built from its old literal poses, so on this branch alone the fiddle's body sits off the new left hand: it should be built from `HELD.fiddle.pose` (side 1), `FIDDLE_CHIN` and `HELD.bow.pose`.
- **Cost**: no new attribute, draw, mesh or pool. The spine block is one branch per motion (uniform per instance) and a few mixes, so a vertex pays one short branch's arithmetic over P11A.
- **Gallery** (`?scene=motion`): `&views=` (`side`, `quarter`, `front`, `above`, `back`, comma-separated), `&zoom=`, and `&sheet=spine` (the mid-stroke frame of each staged motion, side and front, `&list=` to choose); ground seats drop as `GROUND_LIFT` does.
- Tests: `armPoses.test.ts` (new), `tasks.test.ts` (the split bow), `walk.test.ts` (the split work lean; the seated legs' shape read from the shader; the weight on one leg leaves the sole put), `gait.test.ts` (the walk's hips against its shoulders; the bow's share).
- **Shots** (`docs/build/screenshots/p11c-*.jpg`, each `p11c-before-*` from the same camera before P11C): `walk-adult`, `walk-child-elder`, `run`, `carry`, `unhappy`, `sleepy`, `stand`, `stops`, `seats`, `seats2`, `work`, `tasks1` to `tasks4`, `hands`, `play`, `misc`; and `spine-work`, `spine-rest` (the spine's part in each motion, new).
- **Round two**:
  - Presence at the play camera (`apps/client/src/render/presence.ts`, applied in `layers/agents.ts`): with the camera's distance to the figure, eased (smoothstep) from 14 tiles (or the preset's `figureNear`, if further) to 34, the body's x and z scale up to 1.14 and the head's scale (with what rides it, and the packed scale in `iFur.z` the spine reads, unpacked again so the two agree) up to 1.2 all round. CPU only; the feet, held things and seats scale about the figure's own origin.
  - A hem opens with the stride: below `HEM_LINE` the front of the tail group turns with the leg ahead and the back with the leg behind (`qLeg` for each), `WALK.hemShare` 0.5 of their angles, 0.45 less at a full run (`WALK.hemRun`); the old rigid trail cut to 0.01 (0.03 at a run).
  - The run: the ankles' lean is now 0.03 to 0.06 (it tipped about the feet and sank the planted foot ahead), the rest of the run's lean is the spine's (`WALK.bowRun` 0.2).
  - Arms at rest: the elbow at 0.33 standing and 0.3 at the walk's rest, the hands 0.07 forward of the seam; `STAND_HIP` up to shift 0.016, tilt 0.05.
  - Held things: `fiddle()` in `kits/handProps.ts` from `HELD.fiddle`, `FIDDLE_CHIN` and `HELD.bow`; `HELD.concertina` (at the belly, elbows bent, the hands drawing it 0.05 either way) with each end of the concertina on its forearm; `HELD.read` (the paper before the chest, elbows by the ribs). The paper itself is placed from `READ_POSE` in `kits/residents.ts`, which should become the right arm's `HELD.read` (`{ ax: -0.154, ay: -0.176, az: 0.06, elbow: 1.502 }`).
  - Seats looked at in the game: the bench, the tea party's stools, the picnic blanket, the harvest supper's benches and the festival ring; none float or sink.
  - Shots: `p11c-r2-presence-street`, `-close` (and `-before-` of each), `p11c-r2-walk-adult`, `-run`, `-carry`, `-stand`, `-play`, `-seats`, `-seats-tea-picnic`.
