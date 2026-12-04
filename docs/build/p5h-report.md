# P5H reports to the master

Newest last.

## 1. Direction check (2026-12-04)

Branch `cycle/p5h-decor`, from `15f45726`.

- 19 pieces with their own kits (`packages/art/src/kits/cozy.ts`, all under 400 triangles). Open from the first day: bird table, log seat, wishing well. Earned: sundial, scarecrow, picnic blanket, bee skep stand, carved hedgehog (the gnome's woodland cousin, in a toadstool cap), pumpkin pile, dovecote, swing seat, hammock, reading nook, duck pond, gazebo, garden bridge, topiary hare, moon bench, founders' statue (`packages/content/src/cozyDecor.ts`).
- Earned through the approved sim line (a feat's `rewards` go into `hearth.unlocked`) on 15 existing achievements, from the first loaf (scarecrow) and the first Pattern Book page (picnic blanket) through Village feats (swing seat, hammock, gazebo, duck pond, garden bridge) to the first winter (founders' statue); the Village Charter brings the dovecote. No new achievements were needed. No save change.
- The picker: each locked card names its path ("A feat: Five Stars", "With the Village Charter", "In the Pattern Book", "With a master", "With a calling"); hovering or focusing one puts a single warm line over the shelf ("Hold a five-star festival. The band will want somewhere to stand."); a click toasts the same line; locked thumbs are muted. A piece newly off the shelf arrives as a quiet line in the Hearth's news ("New on the decor shelf: Sundial. Somewhere nice, perhaps."), and clicking it picks the piece up in the Decor tool.
- Shots: `docs/build/screenshots/p5h-dc-picker-hamlet-hearth-seats.jpg` (the hover line), `p5h-dc-green-near1-11.jpg`, `near2-11`, `near1-18.5`, `near2-22`, `mid-11`, `mid-22`; before: `p5h-before-*`.
- Known then: the pond and rill water looked sandy at golden hour (fixed before the push: plain surface, as the birdbath). Grass through the gazebo floor: per your note, the gazebo, picnic blanket, duck pond and garden bridge now carry a `floor` tag for the meadow to skip at merge.
- Next: polish from your notes, the remaining checks (bench, audit, e2e, perf), after shots and a sheet of the pieces, docs.
