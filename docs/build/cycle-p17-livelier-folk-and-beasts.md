# P17: Livelier folk and beasts

**Iteration**: polish, after P16, before I4. **Wave**: parallel (a master and four builders). **Branch**: `cycle/p17-livelier-folk-and-beasts`.
**Depends on**: P11 (the figure, its rig, the beasts), P15 (how folk walk), P16. No rule of the simulation, the content, the protocol, the server or a save changes.

## The owner's words

2026-12-26:

> can you pls spawn a new chat and make some improvements to how villagers look, and also their animation? It could be better. Thanks! Same goes for any animals

And before it: villagers should go "more realistic" (taller, slimmer, finer), not more stylized, and hold both at the play camera and close up; the rabbit was underwhelming; the look of the game is "pretty amazing", so it stays; "the normal animation of villagers moving sometimes is a bit awkward"; more "detailed, elaborate, and nice without necessarily requiring a super strong machine", and bold attempts are welcome.

## Goal

Folk and beasts that are plainly better made and plainly alive, at three distances: on the evening walk (a figure 300 pixels tall), in the middle, and at the play camera (30 to 60 pixels, from above at 45 to 60 degrees). A better silhouette and a better movement beat another small detail. Small tuning nobody would notice is not enough: P11 was careful work and the owner has seen it.

## What is wrong today (main at a7e726c1, looked at from the cameras below)

Folk: the sleeve is a capsule beside a box; everybody stands alike with arms like rods and hands like mitts; trousers are tubes, skirts cones, coats sacks; seated, the trunk ends in a square block; eyes stare and no face ever changes; the chest and the head hardly answer a stride, and all grown-ups walk alike; round the maypole 170 people dance inside each other with their arms straight out.

Beasts: every trunk was one stiff piece, so a back stayed level through a walk and a trot and a head hardly nodded; the legs are smooth cones with no knee, hock or fetlock; the near make has so few sides that every outline is a row of corners, and the far make (what the play camera sees) is a cut stone; coats looked like plastic; the sheep is a heap of pebbles; the rabbit is one potato in every frame of a hop, and huge beside a person.

## The look

The Painted Miniature: a painted storybook in flat warm light with pen lines. Realistic in proportion and anatomy, quiet in detail. Nothing uncanny, nothing busy, nothing photoreal, no toy. When in doubt a truer silhouette over another detail.

## The shared pieces (built first, on this branch)

- **`packages/art/src/flex.ts`**: how a part bends. Every part is still one instanced mesh and one matrix; a part that bends also carries eight numbers an instance (`iFlex`, `iFlexAt`), read by the figures' material (`patchFlex`). Three ways: a **back** (arch, side bend, twist, stretch between the shoulders and the hips), a **joint** (everything past a pivot turns, eased over a band: a poll, a fetlock) and a **whip** (a curve that turns evenly along its length: a tail, a long ear). `flexPoint` and `flexMatrix` are the same sums on the CPU, for what hangs from a bent part.
- **`QuadPose`** (`quadGait.ts`) has `flex` (the back), `poll` (the head's turn on the poll) and `hoof` (each foot at its fetlock: `quadGait` lays it flat in stance and folds it in the air). `quadPivot` hangs the legs from the bent back, so planted feet stay put. A gait's definition has the waves `arch`, `side`, `twist`, `stretch`, `poll` and `fold`; only the shared walk has any yet. `bendBack(legs, pose, ...)` bends a pose by hand (call `quadSolve` after).
- **`poseQuad`** (`kits/limbs.ts`) writes `out.bend` (body, head, the four lowers) beside the matrices. The head's second joint is `AnimalArt.poll`, a lower's fetlock is `QuadLimbs.fetlock`, a tail's curve is `AnimalArt.tailWhip` with `setWhip`. All are optional and none of the arts sets them yet.
- **`FramePool.push(m, flex?)`** and the wildlife's pool carry the bends; the farm layer (`pushQuad`) and the wild frame (`WildFrame.bend`) already pass them on. Every mesh drawn with the figures' material must come from one of these pools (or `bendable` in `render/pool.ts`).
- **`coatPaint.ts`** paints a coat on the beast's own pixels, by a face's surface id (`COAT` in `surface.ts`): `hide` (short hair lying down: legs, faces), `hair` (short hair lying back: flanks), `fleece`, `feather`, `fur` (long), `warm` (bare: nose, hoof, horn, eye). With `Hide` (kits/coat.ts) call `.wear('hair')` before laying what wears it. It also frays the figure's ink line into hairs, tufts or feather tips. Tune its numbers if a coat reads wrong, but keep it quiet: strokes one has to look for, not stripes.
- **The rig** has `DANCE.ring`, `DANCE.ribbon` (`materials.ts`), their hands `HELD.ring`, `HELD.ringUp`, `HELD.ribbon` (`armPoses.ts`), and `StagedPose.raise`.

## Rules for every track

- Read `CLAUDE.md`, this file, and your track. Then the code you own. Nothing else unless your track names it.
- You work in your own worktree on your own branch, already made from this one with its dependencies installed. Commit in small steps with the attribution lines your session was given; do not push, do not open a pull request, do not touch another worktree. Do not run `npm ci` or `npm install`.
- **This machine has two cores and 8 GB, shared by five of us.** Put every heavy command (a browser, `tsc`, `vitest`, `eslint`, a build) behind the one lock: `flock /tmp/qoti.lock <command>`. One browser at a time, closed when the command ends. Never run the whole test suite, the bench or the e2e suite: the master does. Your gallery's dev server is the one thing that stays up; start it with `setsid nohup npx vite --host 127.0.0.1 --port <yours> --strictPort > /dev/null 2>&1 &` in `apps/gallery` and stop it by its own process id when you are done.
- **Look, often, with your own eyes.** Take the before pictures and clips first, from cameras you use again (main's gallery is always up at http://127.0.0.1:5191; do not stop it). Judge motion on clips and strips, looks on sheets, each at all three distances. After each change look again; a number passing is not the look passing. At least two full rounds: build, look, list what is still wrong as a stern art director would, fix it.
  - Sheets: `flock /tmp/qoti.lock node shots/sheet.mjs http://127.0.0.1:<port> <outdir> 'name=scene=beasts&beast=cow&sheet=stand' ...` (SIZE=1600x1000; `&cell=1&zoom=1.6` for one cell close). The options are listed at the top of `apps/gallery/src/beasts.ts`, `wildBeasts.ts`, `people.ts` and `figures.ts`.
  - Clips: `flock /tmp/qoti.lock node shots/clip.mjs http://127.0.0.1:<port> <out.mp4> 'scene=beasts&beast=cow&gaits=walk,trot&views=side,back&cols=2' 3 24`, or an out ending in `.jpg` for a strip of eight frames through the seconds (read that; you cannot watch an mp4).
  - The game, only when a thing cannot be seen in the gallery: `npm run build -w @qoti/client`, `cd apps/client && npx vite preview --host 127.0.0.1 --port <yours + 100> --strictPort`, then `BASE=http://127.0.0.1:<that> flock /tmp/qoti.lock node shots/many.mjs <jobs.mjs> <outdir>` (one boot, many stills and short clips; see the file's head and `shots/day-jobs.mjs`). Keep it to 960x540 and few frames: it draws about one a second.
- Art and drawing only. Nothing in `packages/sim`, `packages/content`, `packages/protocol`, `apps/server`; no behavior the tests hold (who goes where and when) changes.
- **Cost.** Medium's frame holds 300 draw calls and 3 million triangles, and an ordinary laptop must run it as it does today. No new draw calls beyond what your track allows. Triangles are cheap where few are near and dear where many are far: the caps in your track are for one animal. Vertex and fragment work stays behind the distance it can be seen at.
- Names say what a thing is, never when it was built; comments keep the why and no cycle ids; no em dashes anywhere; US spelling. Tests that hold a shape or a cap you mean to change are changed with the measured number in the comment; tests that hold behavior are not.
- Before you report: `npx prettier --write` on your files, `npx tsc -p packages/art --noEmit`, `npx tsc -p apps/client --noEmit`, `npx tsc -p apps/gallery --noEmit`, `npx eslint <your files> --max-warnings 0`, and `npx vitest run <the tests of what you touched>`, all passing.
- Report, short and factual: what you built with its numbers (triangles far and near, draws), what each round of looking found and fixed, edits outside your paths, what is left or doubtful, and the paths of your before and after pictures and clips.

## The tracks

### A: the farm's beasts (branch `p17-farm`, gallery port 5182)

**Owns**: `packages/art/src/kits/` `animals.ts`, `cattle.ts`, `sheep.ts`, `horses.ts`, `yardBeasts.ts`, the painted leg in `limbs.ts` (`paintedLimbs`), `packages/art/src/cartGait.ts`; `apps/client/src/render/layers/animals.ts`, `layers/carts.ts` (the ponies); the shared gaits in `quadGait.ts` (their waves; say so when you change one, track B's deer and badger use them) and their tests.

1. **The painted leg, for all of them** (`paintedLimbs`): a foreleg with a forearm's muscle, a flat broad knee, a fine cannon with its tendon, a fetlock's knob, a sloping pastern and a hoof with a toe; a hind leg with a gaskin, a hock whose point stands out behind, a cannon, a pastern. At the near make smooth (eight sides or more, rings where the shape turns); at the far make still a knee and a hock in silhouette. Hind and fore uppers of their own near (one more pool a kind is allowed). The fetlock joint set, so a hoof lies flat and folds back in the air.
2. **The cow**, then the calf: the near make smooth enough that no corner shows in its outline at 300 pixels (about 20 sides, rings where the form turns), hook and pin bones, a hollow flank, a brisket, the neck running into the shoulder with no ring where it meets; patches with a soft wandering edge and no saw teeth down the legs; a kinder eye with a lid and lashes, a wet nose, ears that hang and can flick if it costs no draw. The far make a cow and not a cut stone.
3. **The sheep** (and lambs, the shorn): not a heap of pebbles. One deep soft mass with a lumpy, tufted outline, wool in curls painted by the fleece coat, a clean face and fine legs; the far make as soft.
4. **The pony**: its muscle (shoulder, forearm, croup, gaskin), a neck that runs into the withers, the mane in locks that fall, a tail that swings as a whip; harness as it is. **The goat and the pig** to the same hand.
5. **How they move**: backs that sway, dip and twist with the walk, more for a cow's hips than a sheep's; the head nodding from the neck and the poll, down as the forefoot lands on a pony; a trot that springs; the canter's back bunching and stretching; grazing with a curved neck, the muzzle at the grass, the jaw and the ears at work, a step now and then; the weight shifting; lying down and getting up; a tail that curls as it swishes; a breath in the ribs. No foot slides.

**Caps**: far 900 triangles an animal (legs in), near 6,000. Draws: at most one pool more a kind and make than today.

### B: the wild ones (branch `p17-wild`, gallery port 5183)

**Owns**: `packages/art/src/kits/` `wildlife.ts`, `wildPaint.ts`, `wildMotion.ts`, `smallWild.ts`, `limbs.ts`' `quadLimbs`; `apps/client/src/render/layers/wildlife.ts`; their tests; `apps/gallery/src/wildBeasts.ts`.

1. **The rabbit first; the owner named it.** A rabbit from life: a rounded back over big haunches, a tucked belly, a deep soft chest, cheeks, a blunt nose, long ears that carry; thighs, hind feet and forelegs that belong to the body. **It bunches and stretches**: gathered, the back is a tight arch and the body short and high; in flight it is long, low and hollow (`setBack`: arch and stretch by the phase, the neck, the haunches and the scut carried with it); a landing gives and takes. Ears that lag and bounce (whips). Sitting up, washing, nibbling, freezing as now, on the bent back. Fur in the coat and in the outline.
2. **Its true size close by**: `RABBIT_SIZE` 1.5 is for the play camera. Near the eye it is its true size (about 1) and grows with distance, as `PRESENCE` in `apps/client/src/render/presence.ts` does for people; the same for the hare and the other small ones where they read too small or too large. Pure, with a test.
3. **The deer, the fox, the heron**, to the same hand: backs that work (the deer's bound and the fox's trot and pounce bunch and stretch), necks that curve, legs with real knees and hocks, a fox's brush as a whip, a heron's neck and slow wings; coats in hair, fur and feathers. **The hare, badger, hedgehog, otter, squirrel**: a shape and a movement worth stopping for, as far as their one or two pieces allow (the bends are cheap: a squirrel's tail, an otter's back).

**Caps**: far 900 triangles an animal, near 5,000. The layer's draws as today, plus two at most.

### C: dogs, cats, wolf and birds (branch `p17-pets`, gallery port 5184)

**Owns**: `packages/art/src/kits/` `dogs.ts`, `dogCoat.ts`, `cats.ts`, `fowl.ts`, `birds.ts`, `birdPaint.ts`, `packages/art/src/dogMotion.ts`; `apps/client/src/render/layers/` `pets.ts`, `wolves.ts`, `hens.ts`, `birds.ts`, `critters.ts`; their tests.

1. **The dogs** (terrier, collie, spaniel, hound) and the wolf: look first; then coats (wire, long, silky, short) in fur and hair with the outline to match, joints with an elbow, a stifle and a hock, no corner in the outline near, no cut stone far. **Movement**: a back that flexes in the gallop and springs in the trot, hips that swing in the walk, a wag that starts at the hips and runs down the tail as a whip, ears that bounce, a head carried by its breed, a sit, a stretch and a shake with the spine in them.
2. **The cats**: as fine as one or two still pieces can be; where the near make is a pool of its own (pets.ts) it may breathe, turn its head and curl its tail (whips and joints, no new draw beyond one).
3. **The birds**: hens, the cock, geese, ducks, songbirds, crows, whatever `fowl.ts` and `birds.ts` draw: a round plump body, feathers in rows, a tail and a wing that read, a head that goes in jerks while the body flows; a walk with the head thrust; wings that fold and beat with a bend in them. A crow that walks and hops like one.

**Caps**: far 800 triangles a dog, near 5,000; a bird near 900, far 200. Draws as today, plus one a dog variant at most.

### D: the festival, and the one who vanished (branch `p17-festival`, gallery port 5185)

**Owns**: `apps/client/src/render/` `festivalDance.ts`, `festivalPoses.ts`, `festivalGround.ts`, `layers/festival.ts`, `layers/festivalFx.ts` and their tests; for the second task it may read anything and edit `pace.ts`, `agentPlayback.ts`, `strollPath.ts`, `strollCompany.ts` and their tests (for `layers/agents.ts`, which the master is changing, propose the lines in the report).

1. **The dance**. Today everybody at the site (about 170 in the grown town) stands in two rings by a hash of their id, inside each other. Instead: a ring of as many as fit hand in hand, a second one inside it when there are more (children make their own, their hands lower and nearer), everybody else round the outside as a crowd in loose rows at a person's breadth, watching, clapping, some with an arm up or a word to their neighbor, nobody inside anybody, and whoever does not fit goes on about their evening. Hands meet: neighbors stand `2 * HELD.ring.at[0]` figure units apart (times the folk's scale, `FIGURE_SCALE` in layers/agents.ts, 1.7, and their own size), side by side. A figure danced as such rings are: so many beats round to the left, so many to the right, in to the middle with the hands going up (`StagedPose.raise`) and out again; on the beat the band keeps, a skip on each. Round a maypole, instead of or inside the hands-joined ring, some dance with a ribbon each from the pole's top to the hand (`DANCE.ribbon`; one instanced draw for all the ribbons, weaving in and out if it can be made to look right). The rings turn with the ground they have; places are kept (whoever arrives or leaves does not shuffle everybody), and it is the same for both players (from ids, the clock and the site, as now).
2. **The one who vanished.** While filming, one villager vanished in the open at the end of a path. Find out why (a doorway far from where a figure is drawn, a walk cut off, a level of detail, an evening walk's company), say how often it happens, and mend it so that whoever goes, goes in at a door, round a corner or fades with distance. Add the test for the whole class.

### E: the folk (the master; `packages/art/src/kits/residents.ts`, `rig.ts`, `materials.ts`, `walk.ts`, `armPoses.ts`, `tasks.ts`, `tailor.ts`, `kits/people.ts`, `apps/client/src/render/gait.ts`, `layers/agents.ts`, `layers/strollers.ts`, the gallery's `people.ts` and `figures.ts`)

1. One skin from the neck to the hands and the hem: shoulders that run into the sleeves, thighs that run into the seat, whatever the pose.
2. A man's, a woman's and an old person's build by the instance, in the body and in what is worn on it, at every level.
3. Hands with fingers that rest, hold and wave; wrists; trousers that break over a shoe; skirts that hang and swing in folds; coats with a waist.
4. Faces that rest, smile, talk, laugh, work and sleep.
5. Ways of walking and of standing, each their own: hands behind the back, in the pockets, folded, clasped; shoulders and head that answer the stride; elbows and wrists that follow through.

## Checks before the pull request (the master)

Typecheck, lint, both tiers of unit tests, build, end to end, bench; draws and triangles of the grown village on Medium against main (`tools/measure/`); clips and pictures at the three distances, before and after.

## What the rounds found

Every track looked at sheets and clips at the three distances, wrote down what was wrong as a stern art director would, mended it and looked again. The master then did the same with everything together, in the gallery and in the running game.

- **The farm.** One: open hooves and knees far off, scowling pigs, muzzles short of the grass, splayed legs lying down, a goat's hair like shingles, a lamb's tail loose. Two: feet that slid in a tight turn, a seam in the ham, dark ears far off, patches cut at the neck, horns that went forward when a cow grazed. Three: hooves that sank as a cow lay down.
- **The wild ones.** One: the rabbit's knee in the ground, a heron's neck like a hose, blunt fox ears. Two: a gathered rabbit longer than a stretched one, a heron's strike through its own breast. Three: all of them 1.5 to 1.7 times life beside a person, a black patch on the roe, a fawn's spots nobody could see.
- **Dogs, cats and birds.** One: every dog a borzoi, tufts like leaves. Two: shards of coat on the collie, a terrier's beard that read as a bib, a smeared owl. Three: ears like wires, a wolf's shoulder in patches, a cat's face buried in its fur, a hind leg that scratched through the ribs.
- **The festival.** One: guests who crossed the dancing floor, a hopscotch in the middle of it, a band sunk in its stage. Two: a ring that never closed, ribbons in nobody's hand. Three: an empty green in winter (a division by nought), babies dancing by themselves, watchers in the wheat and across the river.
- **Faces.** One: narrow eyes, a serrated mouth, angry brows. Two: women with men's faces, a hairline like a saw. Three: hair through caps, a smile like a V, gray faces from afar.
- **Together, one.** Women sat on the grass in a skirt with their legs through it, for the cloth was laid along thighs that lay to one side. Every hat's crown stayed on the trunk when its owner leaned back, so half the head came out at the front of it (it had done so on `main` too, a little). Winter had lost its knitted hats. A stocking came through its shoe. The pen drew blots in a skirt's folds, and rings round the folds in an armpit. A hood had no inside.
- **Together, two.** An apron lay under the skirt it is worn over once its wearer sat down. Hands in pockets showed at the seam on every other step. The seat was still square from behind, for a body sat on does not spread by itself. A rabbit's ear turned edge on was a stick.
- **An independent look.** Someone who had built none of it was given the pictures and clips of both builds, side by side. Better in every pair and nobody uncanny; weakest close up, where cloth and limbs meet things. On the picnic a child was sunk to the chest and every hand was under the blanket (it is laid a finger thick, and a child was let down as far as a grown-up). A bun was held at the eye. Hands clasped behind a back read as hands on hips. A smear at the top of a coat's vent, and a side of it that flashed at each step. Dogs had a wedge for a face, and a collie a black knob at the top of a white leg. A sheep's neck was a gray bib when it drank, for its shade began at the seam. A sow was as smooth as a balloon, with a blot for an eye. A hood was a bulb. Hens and geese stood in each other now and then, for only the four-legged had bodies to keep apart. All of these are mended.

## As built (2026-12-29)

**One skin** (`kits/figureBody.ts`, `figureHand.ts`, `oneSkin.ts`). A sleeve grows out of the shirt and a thigh out of the seat, each ring taking its share of the limb's turn (`limbValue`, `limbShare` in `rig.ts`: a limb's `rig` value carries it as a fraction), so nothing steps, tears or parts in any pose. Hands have fingers that close by degrees (`hands.ts`: the grip, the wrist and the forearm's turn), shoes have a heel and a block and come in six leathers, and a shoe's collar goes halfway between the foot and the shin. A figure costs what it did: the body 4,176 triangles near (it was 4,256) and 940 at the ordinary level (952).

**A build of one's own** (`figureShape.ts`). Shoulders, waist, hips, limbs, a bust and a belly, and what is worn below the waist, packed in the one instance number a body had to spare (`packShape`, `iFur.z` below nought). The same sums shape the body and everything on it at every level, in the shader and in TypeScript, and a test holds the one to the other. Sat on, hips spread.

**Clothes that hang** (`kits/wardrobe.ts`, `hem.ts`). A skirt is laid round the two legs as they are at that moment: the tightest smooth line round the cloth as it swings and each leg with room for it, so no leg can come through at any stride; along the lap on a bench; and spread over folded legs on the grass, its folds standing up, with an apron over it. Three lengths, stockings, uneven folds, a band or a quiet pattern in some. A coat is tailored, with lapels, a waist and a vent whose sides go with their own legs; shawls, cloaks and hoods are cut anew.

**Faces that mean it** (`expressions.ts`, `facePaint.ts`, `kits/headForm.ts`). Every motion has a mood with a course of its own (a talker's syllables, a listener's nod, a laugh, an effort, sleep), blinks and looks included; men, women, children and elders differ.

**Ways of walking** (`ways.ts`, `walk.ts`, `armPoses.ts`, the client's `gait.ts`). Ten one can name, from a march to a shuffle, chosen by who somebody is and packed beside the posture. Hips, chest and head answer the stride, elbows and wrists follow through, and arms are carried behind the back, in the pockets, folded, clasped or on a hip for a minute at a time. A talker's hands say one of seven things. Every motion is gone into by way of an ordinary stand and come out of by the same, so nobody is one thing in one picture and another in the next; `agentsFlow.long.test.ts` watches a street of the grown village for leaps.

**The beasts** (`flex.ts`, `quadGait.ts`, `coatPaint.ts`, `kits/form.ts`, `stock.ts`, `sculpt.ts`, `pelt.ts`, `birdForm.ts`). Every part is still one instanced mesh, and now one that bends: a back, a neck, a tail, a wing. (A neck's light turns after its shape does, so a grazing one is of one coat with its shoulders.) All of them are modeled anew (nine farm animals, nine wild ones, four breeds of dog, the wolf, the cats, the birds), with coats painted on their own pixels in hair, wool, fur and feathers. The cow's hips sway and her head nods, and she grazes with a curved neck; a rabbit gathers to 0.121 long and 0.112 tall and stretches to 0.169 by 0.080; a dog's wag starts at the hips. Wild ones are near their true size close by and grow with distance (`wildSize.ts`: the rabbit 0.8 to 2.05). Triangles, far and near: farm 692 to 886 and 4,198 to 5,986 (they were about 270 and 1,650), the rabbit, roe, fox and heron 832 to 876 and 4,236 to 4,868, dogs 634 to 797 and 4,192 to 4,717, birds under 200 and 900.

**Made ahead** (`packages/art/src/making.ts`, the client's `render/ahead.ts`). A near beast takes tens of milliseconds to make, so it is made a step at a time in the moments between frames, for the kinds the valley has; until then the far one is drawn. **No beast stands in another** (`render/herd.ts`): a tight pen stands in a row, and one that is in the way moves.

**The festival** is in `docs/spec/17-presentation.md`, At a person's pace. **The one who vanished**: the sim has its people indoors from the tile before the door, seats were dealt out afresh whenever a sitter got up, and scenes swapped people between places, so figures were gone in plain sight. In a day of the grown village 392 of the 412 who went indoors vanished in the open; now none does (0 of 402), and in the Town 11 of 1,181 (751 of 1,194). They walk in at the door, sitters keep their seats, and a test holds the whole class.

**What it costs** (Medium, 1600 by 900, the least and the most of twelve frames, for the shadows are drawn anew in some of them only; `main` at a7e726c1; the limits are 300 draws and 3 million triangles):

| | `main` | Now |
|---|---|---|
| The grown village from the play camera | 139 to 188 draws, 1.08 to 1.97 million triangles | 135 to 184, 1.09 to 1.98 million |
| The paddock and the fold, close | 135 to 183, 0.93 to 1.66 million | 139 to 186, 0.94 to 1.67 million |
| The Blossom Fair with some 170 at it | 173 to 228, 0.96 to 1.62 million | 176 to 226, 0.97 to 1.62 million |

The near beasts are made in idle moments, about 350 ms of them in all and 32 ms at the most at once. The first picture of the grown village comes after 7.8 seconds here (7.6 to 7.8 on `main`), and the scripts are 133 KB larger on the wire (3,283, from 3,150). In processor time, drawn in software by turns with `main` (`tools/measure/side-by-side.mjs`, the least of eight), a frame of a street takes 0.94 of what it did, one of the meadow 0.92, and opening the village the same; the noise is about a tenth.

**Decided along the way.** The town at work and the evening walk keep the sim's places; only how they are drawn changes. Nobody's skirt, build or way of walking is stored: each is worked out from who they are, so both players see the same.

**Left for another day.** The dancers' ring is an open chain until enough have come. Figures go through a closed door. A pony's breeching strap sits a little off. Lane hens take one draw more than they did. Ducks and geese share one make. Yard cats far off are plain. The pipe's hand covers its smoker's face. No frame times on a real graphics card: this was built on a machine without one.
