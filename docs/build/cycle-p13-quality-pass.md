# P13: A broad quality pass

**Iteration**: after P12, before I4. **Wave**: serial (one master; the twelve items in order). **Branch**: `claude/inspiring-tesla-gf9j1y` (no pull request until the owner asks for one).
**Depends on**: P12 ([#87](https://github.com/evglissin-hue/city-qoti/pull/87)). **Runs alongside**: nothing.

## Goal

The owner asked for quality "in a very broad sense" and accepted twelve suggestions from a review of `main` at P12 (2026-12-19). When this pass is done the first frame shows the town, the system's words scan, there are fewer doors to hold, the town reads as a place at noon and at dusk, the title shows the game's own look, the repository is light and its tests are tiered, the code is organized by what it is, the CSS has a scale, a crash reaches the builders, the players can leave notes and frame times without a chore, and the docs tell the truth.

## Read

- `CLAUDE.md`
- `docs/spec/31-parallel-development.md` (Build and review loop)
- `docs/spec/22-quality.md` (budgets, Definition of done), `docs/spec/17-presentation.md` (the interface and the look) for items 1 to 5 and 9

## You own

Everything, for this pass, with these limits: no change to the sim's behavior or its contracts (items 3 and 8 are interface and organization only), protocol changes additive, a `SAVE_VERSION` bump only if saved state changes shape (none is planned).

## Tasks, in order

1. **Screenshots leave the tree** (item 6). Keep a curated set; a byte budget test; the rule in `CLAUDE.md`, the PR template and the definition of done.
2. **Two test tiers** (item 7). `npm test` fast; `npm run test:long` holds the simulated years; CI runs both in parallel; an e2e smoke set.
3. **A crash reaches the builders** (item 10). An error boundary, global handlers, a calm message, the report stored with the valley.
4. **Notes and frame times** (item 11). A note to the builders in two clicks, passive frame-time histograms with a Settings switch, `npm run notes`.
5. **The first frame shows the town** (item 1), **words that scan** (item 2), **the title in the game's own look** (item 5).
6. **The look** (item 4): an earthier roof range, soft smoke, a golden dusk. No frame time spent.
7. **Fewer doors** (item 3): merged books, one "what the town wants" list per lens, a badge for what is new.
8. **A type and color scale** (item 9) and **code organized by what it is** (item 8).
9. **Docs that tell the truth** (item 12): README, a changelog in releases, the board, "what is new" in the game.

## Acceptance criteria

- [ ] Each item's own check (listed in As built) passes.
- [ ] Typecheck, lint, both unit tiers, build, e2e and bench pass; the playability audit runs clean.
- [ ] Spec updated where behavior changed; `CHANGELOG.md` and the board row written.
- [ ] Definition of done in `docs/spec/22-quality.md`

## Out of scope

- Rewriting history to shrink the pack (the owner's call; As built says what it would save).
- New gameplay; anything in the sim beyond names and comments.

## As built

Filled in as each item lands.
