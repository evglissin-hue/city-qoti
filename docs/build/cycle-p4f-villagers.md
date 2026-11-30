# P4F: Villagers

**Iteration**: P4 (`cycle-p4-quality-immersion.md`). **Wave**: parallel. **Branch**: `cycle/p4f-villagers` (its own session, started from `claude/quirky-ramanujan-j4u3ow`; push to `cycle/p4f-villagers`).
**Runs alongside**: P4A to P4E, P4G.

## Goal

The owner, 2026-11-29: "It will be maybe nice to visually improve how they look, because, for example, the buildings right now look just brilliant, but the villagers themselves, they still feel a little bit unprofessional, I guess. So adding a little bit more effort there would be great. And I mean it as a general comment with regards to villagers." When this track is done, the folk look as finished as the buildings: storybook figurines with soft, smooth shapes, good proportions, legs that step and hands at the ends of their arms, clothes that move with them, faces that read up close, and a crowd that reads as people (not beans) from the opening camera.

## What the master's trace found (2026-11-29)

- Seven species from one body (`packages/art/src/kits/residents.ts:42`): an 8 x 5 ellipsoid torso with a painted vest (`:283-296`), a 10 x 4 head about 44% of the figure's height (`:200-227`), black ellipsoid eyes with a catchlight nub and a flat blush quad (`:229-255`); no mouth, brows, neck, legs or hands; sausage arms and domed feet (`:257-281`); species ears, tails, spines (`:105-186, 298-460`); fur markings painted per facet, so their edges step. Full 312 to 374 triangles, simple 68 to 90 (no limbs, face or clothes, `:474-483`), dot 8.
- 29 rigid clothes (`:657-1052`, 16 to 108 triangles each), the outfit from the workplace (`:1217-1255`) and tier (`:1257`), seeded extras (`:1166`), 12 vest colors (`:1102`). Arms pass through aprons; a staff or lantern does not move with the hand.
- The rig is 7 rigid groups (`packages/art/src/rig.ts:16-28`) animated in the shader (`packages/art/src/materials.ts:184-259`): arms rotate at the shoulder, feet slide without turning, ears and tails wag. Bob, squash and lean in the instance matrix (`apps/client/src/render/layers/agents.ts:1013-1077`); carrying holds both arms out at -1.3 rad (`:1108`); every trade shares one 9 rad/s chopping motion (`materials.ts:232`); idle looks turn the whole body; talk, nod, wave and sit are client motions (`agents.ts:924-992`).
- Instanced per species and level plus one mesh per clothing kind (`agents.ts:215-314, 1178`). Full detail within 30, 60, 100, 140 tiles (Low to Ultra), simple to 2.5 times that, dots to 8 times, dots swelling up to 2.5 times with distance (`:791, 1011, 1080`); clothes only on full figures (`:1098`). The opening camera is 60 tiles out: on Medium much of the crowd is limbless, faceless, hatless beans, on Low all of it, and far dots swell into diamonds.
- Their own Lambert material (`materials.ts:120`) with the kit's patterns, lamplight and a night rim; no real shadows, a soft blob at 0.28 (`agents.ts:352, 1113`).
- Size: drawn at 1.4 times (`agents.ts:84`; the spec says 1.15): 0.37 to 0.55 tiles tall, against doors 0.28 x 0.62 (`render/layers/buildings.ts:562`) and a storey of 0.72.
- Tests: `packages/art/src/hamlet.test.ts:12-32` (full under 380, simple under 100, dot 16 or fewer, kit height 0.26 to 0.42), `village.test.ts:183-191`, `surface.test.ts:290-311`, `residentMaterial.test.ts`, `lamplight.test.ts`. No test for the agents layer.
- To look: the gallery (`npm run dev -w @qoti/gallery`, port 5174: `?scene=residents&anim=walk|carry|hop|work`, `?scene=folk`); the game with `?debug` (`__qoti.folkShowcase(x, z)` puts benches, chatting folk and walkers at a spot; `__qoti.look(x, z, dist, turn, tilt)`; `__qoti.setHour(h)`; `apps/client/e2e/c4p-shots.mjs`).

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: Visual direction (B, Painted Miniature), Residents on screen
- `docs/spec/11-residents.md` (species, life stages, looks) only as far as the looks need
- `docs/build/cycle-04p-polish.md` (As built: folk looks and motions)
- The files named above

## You own

- `packages/art/src/kits/residents.ts`, `packages/art/src/rig.ts`, the residents' part of `packages/art/src/materials.ts` (the resident material and its shader, not the kit material), `packages/art/src/kits/callings.ts` if outfits live there, `packages/art/src/{hamlet,residentMaterial}.test.ts` and the residents' lines of `village.test.ts`
- `apps/client/src/render/layers/agents.ts`, `render/agentPlayback.ts`, `render/folkShowcase.ts`, the portraits' look in `apps/client/src/ui/Portrait.tsx` only if the new faces need it
- the gallery's residents and folk scenes
- shots `docs/build/screenshots/p4f-*`

Outside these paths: only small, necessary edits, listed in your report. P4G owns the festival: it fills `apps/client/src/render/festivalDance.ts` (a stub on the master's branch) and may add a few lines in `agents.ts` where a resident at a live festival takes its pose; keep that call site (the master merges).

## Direction (the master's)

A villager is a small painted figurine: soft, rounded, a clear silhouette, a little character in how they move. Keep the species, the outfits by trade and tier, the motions and the instancing; rebuild the body and its animation to this standard:

1. **Proportions and shapes.** Head about 36 to 38% of the figure's height (still endearing, less bobble-headed), a short neck, a torso that narrows at the waist and rounds at the shoulders, short legs with shoes, tapered arms with small mitten hands. Smooth normals everywhere (lathe or capsule shapes with enough segments that no facet shows at the closest zoom), no flat-shaded parts on the body. Species keep their ears, tails, snouts and spines, rebuilt smooth.
2. **Faces.** Eyes as today (round, a catchlight), brows as a small stroke that shows mood (raised, level, down), a muzzle or nose per species, a tiny mouth line; blush kept soft. They should read at the closest camera and disappear gracefully farther out.
3. **Fur and clothes as smooth color regions.** Markings (a lighter muzzle, belly or chest) as smooth vertex-color or object-space masks with soft edges, not stepped facets. Clothes fitted to the body and bound to the rig groups they cover (sleeves to arms, skirts and aprons to the torso with a flare, hats to the head, a carried staff or lantern to the hand), so nothing passes through anything while walking, carrying, sitting or working.
4. **Motion.** Legs step (each leg rotates at the hip and the foot lifts, in phase with the distance walked; no sliding), arms swing opposite to the legs, the body bobs twice a stride and sways a little; idle folk breathe and turn their head before their body; carrying holds the bundle against the chest; three or four work motions by trade instead of one (hammer, dig or rake, stir or knead, sweep); the talk, nod, wave and sit motions kept. Life stages keep their gait (children hop and hurry, elders slower).
5. **Distance.** The simple level keeps the figure's color blocks (head, body, clothes, a hat's silhouette) and legs as one shape, about 100 to 160 triangles, so the opening camera's crowd reads as people in clothes; dots become small, soft, constant-size marks (never swelling diamonds). Move the full-detail radius out if the frame allows (measure in the grown village).
6. **Scale.** Pick one scale that sits right against doors (a grown-up's head at about 75% of a door's height) and storeys, set it in one place, and update the spec's figure (1.15 or 1.4 today, disagreeing).
7. **Grounding.** A slightly firmer contact shadow under the feet (still a blob; no real shadows), softening with distance.

## Tasks

1. **Before**: shots at 1366 x 768 of the folk showcase up close (a walker, a carrier, a sitter, a chat, each species and life stage), a busy street at the default camera and halfway in, by day and at night (`p4f-before-*`), on Medium and High; triangle counts per level; the agents layer's frame cost in the grown village (`window.__qoti.layerCpu('agents')`).
2. Build the new body on one species first; shoot it up close in every motion and send the direction check (below). Then the other species, clothes, faces, the simple level and the dots.
3. Tests: budgets per level (raise `hamlet.test.ts`'s caps to what you need and justify them: about 700 full with clothes, 160 simple, 16 dot); smooth normals on the body (no two adjacent body faces meeting at more than about 35 degrees); every outfit stays inside its body's bounds in every motion's extreme poses; the scale against a door.
4. **After**: the same shots (`p4f-after-*`), a before and after sheet, counts and the agents layer's cost (it must not grow by more than 30% per frame in the grown village; say what it costs on Medium and High).

## Acceptance criteria

- [ ] Side by side with the befores, the folk read as finished figurines: smooth, proportioned, with legs that step and hands, clothes that move with them, faces with expression up close.
- [ ] The opening camera's crowd on Medium reads as people in clothes, not beans; dots never swell.
- [ ] Triangles: full under about 700 with clothes, simple under 160; Medium within 300 draws and 3 M triangles in the grown village; the agents layer's frame cost grows by no more than 30%.
- [ ] Typecheck, lint, unit tests pass; shots and numbers in the report.

## Notes

- Render and art only: no sim change; the animation states come from the sim as they do (`AgentAnim`), motions are the client's.
- Software rendering is slow: one scene a run, `quality=medium` (a few High shots); the gallery for quick looks.
- Ports for this checkout: client 5266, relay 8876, gallery 5176.
- Report to the master (session `session_01PQ4wXd1aytFYL8mkcGzKZk`) with `send_message` at two points: after the first species in every motion (the direction check), and when done (the branch pushed, shots, numbers).
