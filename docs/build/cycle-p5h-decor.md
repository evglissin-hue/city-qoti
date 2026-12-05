# P5H: Decor, more of it and earned

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Opus. **Branch**: `cycle/p5h-decor` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5A to P5G.

## Goal

The owner asked for more richness (2026-12-04) and picked this idea, which comes from their earlier playtest notes (`docs/spec/30-roadmap.md`, Ideas from playtests): "Decor that is cozy and varied from the start ... Start with a small set of basic pieces and combinations that are already charming, and unlock much more with ranks and achievements, with a bit of challenge in earning them."

When this track is done the decor picker offers a handful of charming pieces from the first day and a visible shelf of more to earn, each with a short, warm line on how, and earning one feels like a small reward; nothing about it is a wall of text.

## What exists

- Decor content: `packages/content/src/{decor,fineDecor,masterDecor,natureDecor,signatureDecor,villageDecor,festivals}.ts` (about fifty pieces), their types in `content/src/types.ts` (`DecorDef`: lane, radius, tags, art kit and params, `locked`, `festival`, `supply`), validated by `content/src/validate.test.ts`.
- Unlocking: a `locked` piece is placeable in a standard valley only once its id is in `hearth.unlocked` (`packages/sim/src/commands/decor.ts`); ids arrive from story rewards (`reward.unlock`), patterns, rank charters (`unlocks`) and achievements (`content/src/achievements.ts`, `seasonsAchievements.ts`). Sandbox valleys have everything.
- Art: `packages/art/src/kits/{decor,fineDecor,masterDecor,props,lamplight}.ts` and friends, budgets in `packages/art/src/kits.test.ts` (decor under 400 triangles).
- The picker: `DecorPicker` in `apps/client/src/ui/Toolbar.tsx` (variants as buttons, `variant-<id>` testids), wishes and the Pattern Book that point at decor.
- The dead-end hunt: `npm run audit -w @qoti/bench` (no unlock may be impossible to reach).

## Direction (the master's)

1. **A cozy starting set** that already composes well (check what is unlocked from day one and fill the gaps: a bench with a back, a planter, a lantern post, a low fence, a small well, a bird table), and **15 to 25 new pieces to earn** in the Painted Miniature's style (`17-presentation.md`), chosen for charm and variety of use: a sundial, a dovecote, a swing seat, a hammock between posts, a reading nook, a duck pond, a rose arbor, a gazebo, a bee skep stand, a scarecrow, a garden gnome's woodland cousin, a stone bridge ornament, a weather vane, a picnic blanket set, a cart of flowers, a small shrine, a statue of the founders; fit each to the animal-folk world and its eras.
2. **Earning them**: each locked piece arrives through the existing paths (a rank's charter, an achievement, a story's reward, a pattern), with a bit of challenge spread over the game (some early, most at Village, a few toward Town); add achievements where a piece has no natural home, as content, in the game's voice.
3. **The picker shows the shelf**: locked pieces visible but soft (a silhouette or a muted swatch), and on hover one short line on how to earn it ("Hold a festival with every stall full."), warm and dry; a small moment when one unlocks (a quiet note in the post pile or the feed, not a pop-up).

## You own

- New decor and achievement content (a new file, for example `packages/content/src/cozyDecor.ts`, with one registry line each where content is registered), unlock lines in charters, achievements or stories, their validation tests
- New kits for the pieces (a new `packages/art/src/kits/cozy.ts` or additions to the decor kits), budgets in `kits.test.ts`
- `DecorPicker` and its locked-piece hints in `apps/client/src/ui/Toolbar.tsx` (P5A owns the rest of the interface), the unlock note
- shots `docs/build/screenshots/p5h-*`

Contracts: content changes are additive only (`docs/spec/31-parallel-development.md`); no save change (`hearth.unlocked` holds ids already). If a piece needs sim support beyond `locked`, stop and propose it to the master. No audio.

## Tasks

1. **Before**: the decor picker on day one and at Village in a standard valley, both lenses; a yard and a green dressed with today's pieces; Medium.
2. Six new pieces drawn and placed in a yard and on a green (close and mid shots), the picker with locked pieces and hints; **direction check** to the master. Then the rest, the unlock paths and the note.
3. Tests: every new piece validates (content) and fits the art budget; every locked piece is reachable (an unlock path exists and the audit finds no dead end); the picker shows locked pieces with their hint.
4. **After**: the same shots (`p5h-after-*`), a sheet of the new pieces, the audit's result.

## Acceptance criteria

- [ ] Day one offers a small, charming set; 15 to 25 new pieces are earned through ranks, achievements, stories or patterns; the picker shows what is locked and how to earn it in one warm line.
- [ ] The audit passes (no impossible unlock); content validation and the art budgets pass; no save change.
- [ ] Typecheck, lint, unit tests, `npm run bench` and the decor e2e specs (`coop`, `village`) pass (the coop spec's 250 ms latency check fails in a software container the same way on `main`: report both).

## As built

- **Content** (`packages/content/src/cozyDecor.ts`, one registry line each): nineteen pieces. Open from the first day: a bird table, a log seat (2 seats), a wishing well. Earned, each with an `earn` line (a new optional `DecorDef.earn`, additive): a sundial (Balanced Books), a scarecrow (Bread on the Table), a picnic blanket (Hearth and Home: the first page of the Pattern Book), a bee skep stand (Wishes Granted), a carved hedgehog in a toadstool cap (Every Door a Name), a pumpkin pile (Porridge No More), a dovecote (the Village Charter), a swing seat (Out of an Evening), a hammock (A Seat for Everyone), a reading nook (Made Together), a moon bench (The Long Walk Home), a duck pond (The River Runs Clean), a gazebo (Five Stars), a garden bridge (Field Notes), a topiary hare (Warm Hearths) and the founders' statue (The First Winter, the Charter's sealing). Every piece costs a little, coins and a good from the storehouse (timber, stone, cloth or vegetables). The gazebo, picnic blanket, duck pond and garden bridge carry a `floor` tag (the master has the meadow's grass skip those footprints at merge).
- **The sim line** (approved by the master): an achievement's `rewards` go into `hearth.unlocked` when it unlocks (`packages/sim/src/systems/achievements/index.ts`), deduplicated, as a story's unlocks do. No save change; no existing achievement had rewards, so the golden run holds.
- **Art** (`packages/art/src/kits/cozy.ts`): nineteen kits in the house style, 128 to 384 triangles near, each with a little life (a robin, two doves, two ducks, a crow, a book left open, bees); `kits.test.ts`'s decor budget and ground checks cover them. Sheet: `docs/build/screenshots/p5h-sheet.jpg`.
- **The picker** (`DecorPicker` in `ui/Toolbar.tsx`, `earnHow` and `shelfNews` in `input/catalog.ts`): a locked card is a muted swatch whose line names its path; hover or focus puts the warm line over the shelf (`earn-line`); a click toasts it. A piece newly off the shelf is a line in the Hearth's news (`session.ts` `checkShelf`, a `shelf` letter) that picks it up in the Decor tool.
- **Round two (the master's notes)**: the reading nook is open on four posts, readable from any side (a cushioned settle with a low back, a bookcase for an end wall with its books facing both ways, a lamp from the ridge, a stack of books by the seat); the gazebo (x1.25), nook (x1.2), swing seat (x1.2), picnic blanket (x1.3) and pond (x1.25) grew to the villagers' scale, their radii with them, and the hedgehog to garden-figure size (x1.6). Folk now sit on the log seat, moon bench, swing seat, reading nook and picnic blanket as they do on the bench (`render/layers/agents.ts`, a seat table by def in place of the bench's one; additive). Shots with folk at the seats (`p5h-after-scale-*`), in a cottage's yard (`p5h-after-yard-*`) and on a green (`p5h-after-green-*`), golden hour, close and mid, laid out with a debug-only mirror showcase (`render/decorShowcase.ts`, `__qoti.decorShowcase(pieces, folk)`).
- **Tests**: content (every reward names real decor and counts as an unlock path; the nineteen ids; every earned piece's line is short and has no em dash), sim (each feat's rewards open on unlock; a feat without rewards opens nothing), client (`earnHow` for every locked piece outside the festival shed has a real path; `shelfNews`; the picker's label, hover line and toast; the news line's action).
- **Debug**: `?debug&fixture=...&unlock=decor` opens every piece and stocks the purse and a storehouse, for shots (`apps/client/e2e/p5h-shots.mjs`).
- **Edits outside the brief's paths**: `packages/sim/src/systems/achievements/index.ts` and its test (the approved line); `packages/content/src/types.ts` (`earn`, additive); `apps/client/src/app/session.ts`, `ui/alerts.ts`, `ui/state.ts` (`Letter.piece`, additive), `input/copy.ts`, `input/catalog.ts` (the note and the earn words); `ui/hamlet.css` (the muted swatch and the line); `app/fixture.ts` (`unlock=decor`); `render/layers/agents.ts` (the seat table); `app/debug.ts` (one hook line, `decorShowcase`); `tools/bench/src/r1xEvents.test.ts` (the carrier fingerprint drops the Charter's new `dovecote` from `town.updated`'s unlocked ids, as it already drops the brazier).
