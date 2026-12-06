# P6: Quality, third round

**Iteration**: P6 (after P5, before I4). **Shape**: the master (session `session_01PQ4wXd1aytFYL8mkcGzKZk`) and seven track sessions. **Integration branch**: `claude/quirky-ramanujan-j4u3ow`; each track pushes its own `cycle/p6x-*` branch, started from it (with P5 in).

## The owner's words (2026-12-05)

Asked for more quality while P5 was being merged ("I still have a bunch of tokens I need to spend ... if you feel that there are any weak links, let's do it. Also feel free to think about the new things. Again just talking about the quality. If we need to increase the triangle budget a little bit, it's fine"), the owner picked from the master's list: calmer world icons ("agreed"), the land around the village ("yes, go for it"), a closer camera ("yes!"), "yes to water as well, wildlife too".

On 2026-12-06, with the closer camera under way: "when view is closer, we can increase volume of plants, grass on the ground, etc... feel free to generalise that. can add some details too. have tokens. pls make it nice and tasteful though, that;s most important", and "use fable for that" (P6F).

Later that day: "pls start another track, which is increasing quality/polygons of animals/villagers/etc... feel free to use fable, make it niceeee" (P6G).

## The tracks

| Track | What | Model | Branch | Brief | Session |
|---|---|---|---|---|---|
| P6A | Calmer world icons: the few that matter, the rest on hover or closer | Opus | `cycle/p6a-icons` | `cycle-p6a-icons.md` | `session_01PQ4wXbh3FSpRwWBuTjC9AX` |
| P6B | The land around the village: hedgerows, walls, wildflowers, tracks | Fable | `cycle/p6b-countryside` | `cycle-p6b-countryside.md` | `session_01PQ4wXbppom11bN9B5a5mnD` |
| P6C | A closer camera, down to street level | Opus | `cycle/p6c-camera` | `cycle-p6c-camera.md` | `session_01PQ4wXbvk1GgsVTGD8i2orf` |
| P6D | Water, second look: reflections, flow, foam | Fable | `cycle/p6d-water` | `cycle-p6d-water.md` | `session_01PQ4wXbW2TcDDCVMPaaz8iT` |
| P6E | Wildlife: deer, rabbits, a fox, a heron, starlings | Opus | `cycle/p6e-wildlife` | `cycle-p6e-wildlife.md` | `session_01PQ4wXexnNDc3GJDHudE8kF` |
| P6F | Near detail: grass, plants and small details grow richer as the camera comes in | Fable | `cycle/p6f-near-detail` | `cycle-p6f-near-detail.md` | `session_01PQ4wXeQEYR4FLyCrfqijVp` |
| P6G | Figures up close: the villagers, farm animals and the dog in finer make | Fable | `cycle/p6g-figures` | `cycle-p6g-figures.md` | `session_01PQ4wXehy93r1gPKSJJrw53` |

## Common rules

P5's Common rules hold (`docs/build/cycle-p5-richness.md`: start from the integration branch, no music or sound, looks shared through seeded hashes from the Mirror, the budgets and the still frame, shots before and after from the same cameras, the checks, the docs, the writing rules), with these changes:

- **Reports by file, never `send_message`**: in this environment each message from a track session to the master waits for the owner's click. Append each report (the direction check, then done; newest last) to `docs/build/p6x-report.md` on your branch, commit and push it, and carry on. The master reads the branches every 30 to 60 minutes and answers by message.
- **Lean on tokens**: the account has a 5-hour usage limit that eight parallel sessions used up in two hours. Render only the shots the report needs, prototype before going broad, and stop when the brief is done.
- **Budgets**: the owner allows a little more triangle budget where it pays for itself: on Medium up to 15% more than today at the same camera, inside 300 draws and 3 M triangles; **Low stays within 10% of today's** at the opening camera (CI runs the end-to-end suite on Low in a software renderer); at rest the still frame holds.
- **Measure against P5**: the integration branch now carries P5 (leaf-card trees, crops, doings, sky). Take your befores from it, not from `main`.

## Who owns what

- P6A: the signs over buildings (`render/signs.ts`, the signs' part of `render/layers/overlays.ts`, `render/icons.ts`) and the evening gap pins (`ui/GapTags.tsx`, `ui/gaps.ts`).
- P6B: a new countryside layer and its kit; it may place hedgerow and wall pieces and P5B's hedgerow kind, never the sim's own trees.
- P6C: the camera (`input/camera.ts` and its input), near detail and haze where the closer view needs them, depth of field at close range.
- P6D: the water (`render/layers/water.ts` and friends), ponds' surfaces in their kits, the wet edge of banks.
- P6E: the wildlife (a new layer or the critters' extension, `render/layers/critters.ts`), its kits in `packages/art`.
- P6F: the near-detail rule (a new pure module), the meadow carpet's near density and near look, the near ring of the nature scatter and the forest floor, a near-ground layer for small details, their kits. P6C keeps the camera, the residents', buildings' and trees' levels, haze and depth of field; P6B's ground paint drives the carpet.
- P6G: the figures' art (`kits/residents.ts`, `rig.ts`, `kits/animals.ts`) and their near level in the agents, animals, pets and carts layers, a near distance per preset. P6C keeps the camera and the other levels; P5E's and P5G's poses, doings and moments stay as they are; P6E's wildlife files pass to P6G for its last step (their near make), P6E having merged.
- Shared files (registries, `CHANGELOG.md`, `docs/spec/17-presentation.md`): one line or paragraph each; the master resolves at merge. The board is the master's.
