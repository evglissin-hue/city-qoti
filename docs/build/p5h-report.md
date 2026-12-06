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

## 2. Done (2026-12-05)

Branch `cycle/p5h-decor`, on `15f45726`.

**Your four notes**

1. The reading nook is now open on four posts and reads from any side: a cushioned settle with a low back, a bookcase for one end wall with books facing both ways, a lamp hung from the ridge, a stack of books by the seat, and one book left open on the cushion.
2. Villagers sit on the new seats as they do on the bench: the log seat, moon bench, swing seat, reading nook and picnic blanket. This is a seat table by def in `render/layers/agents.ts`, replacing the bench-only rule; P5E's branch does not touch seating. The shots showed that the pieces folk go under or onto read small, so I grew them, with their radii: gazebo x1.25, nook x1.2, swing seat x1.2, picnic blanket x1.3, pond x1.25, hedgehog x1.6. Shot: `p5h-after-scale-close-18.5.jpg` (and `-mid-`).
3. Pieces composed in a cottage's yard (`p5h-after-yard-close-18.5.jpg`, `-mid-`) and on a green with folk (`p5h-after-green-close-18.5.jpg`, `-mid-`), at golden hour. They were laid out with a debug-only mirror showcase (`render/decorShowcase.ts`, `__qoti.decorShowcase(pieces, folk)`).
4. The gazebo, picnic blanket, duck pond and garden bridge carry the `floor` tag.

**Checks**

- Typecheck, lint and the build pass.
- Unit tests: 4573 passed, 3 skipped. The one failure is fixed: `tools/bench/src/r1xEvents.test.ts`'s carrier fingerprint now drops the Charter's new `dovecote` from `town.updated`'s unlocked ids, exactly as it already drops the brazier. Re-run passes.
- Golden test holds untouched.
- `npm run bench` passes. A first run had `r1 carrier` at 0.519 ms against its 0.5 ms budget; I don't touch the carrier, and the re-run reads 0.43 ms median, 0.50 worst, ok.
- The audit passes: no dead-end flags, no stuck commands; only the two usual wish warnings and the explained treats line.
- End to end (`coop`, `village`, with c4d-coop): 4 of 5 pass. The coop spec's 250 ms latency check fails here (1125 ms) and on the base `15f45726` in this container (1128 ms), as the brief expected.

**Perf**

Not run. The pieces add no layer and nothing continuous: they cost only where placed, and the opening and grown-village scenes have none.

**Pieces and art**

- Sheet of the nineteen pieces: `docs/build/screenshots/p5h-sheet.jpg`. All are under 400 triangles near.
- After shots: `p5h-after-picker-*` (day one and Village, both lenses, a locked piece hovered) and `p5h-after-green-near*/close/mid-*` (the showcase field: day, golden hour, night). Before shots are `p5h-before-*`.

**Edits outside my paths**

All are listed in the brief's As built section:
- `sim/systems/achievements` and its test: the line you approved.
- `content/types.ts`: `earn`, additive.
- Client: `session.ts`, `ui/alerts.ts`, `ui/state.ts` (`Letter.piece`), `input/copy.ts`, `input/catalog.ts`, `ui/hamlet.css`, `app/fixture.ts` (`unlock=decor`), `app/debug.ts` (one hook), `render/layers/agents.ts` (the seat table).
- `tools/bench/src/r1xEvents.test.ts`.

**Docs**

A `CHANGELOG.md` line, an As built paragraph in `docs/spec/17-presentation.md` (UI), and an As built section at the end of the brief.
