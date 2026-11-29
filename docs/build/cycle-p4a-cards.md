# P4A: The schematic cards

**Iteration**: P4 (`cycle-p4-quality-immersion.md`). **Wave**: parallel. **Branch**: `cycle/p4a-cards` (a worktree; first merge `claude/quirky-ramanujan-j4u3ow`).
**Runs alongside**: P4B to P4G.

## Goal

The owner, 2026-11-29: the building card "could be more schematic and a bit less wordy. We can use icons, we can use progress bars ... A lot of information can be available when hovering ... Also, the grass being clickable is just not great." When this track is done, a building's, a resident's and a place's card each read at a glance as shapes (glyphs, bars, pips, counts), with the words a hover or one click away; resting the pointer on a building or a resident shows a small peek card, so most questions need no click; and a click on bare ground opens nothing.

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: UI (the look: paper, ink, line-art glyphs, Alegreya), The redesign's interface
- `apps/client/src/ui/panels/{BuildingInspector,ResidentInspector,PlaceCard,Inspector,parts,Thread,masterLines,seasonParts,villageParts}.tsx`, `ui/icons.tsx`, `ui/goodIcons.tsx`, `input/tools/inspect.ts`, `input/hint.ts`

## You own

- `apps/client/src/ui/panels/{BuildingInspector,ResidentInspector,PlaceCard,Inspector,parts,Thread,masterLines,seasonParts,villageParts,Day}.tsx` and the CSS they use (`hamlet.css`, `village.css`, `place.css`, `thread.css`, `masters.css` and the inspector rules in `theme.css`), their tests
- `apps/client/src/ui/icons.tsx` (new glyphs, one sorted line each), a new `ui/Peek.tsx` (and its CSS), one line for it in `ui/panels/index.ts` (side `world`)
- `apps/client/src/input/tools/inspect.ts`
- the e2e specs these changes break (follow the new selectors; keep `data-testid`s where you can)

Outside these paths: only small, necessary edits, listed in your report. P4B owns the feed, the cards that queue (letters, edition, season pages) and `GameUI.tsx`; P4C owns the signs over buildings; P4D owns the toolbar.

## Design (decided)

**A card is a header, a status chip, then rows.**
- Header: the kind glyph, the name (a custom sign's title first), level pips where there are levels, close. The kicker ("Storage", "Meeting place") becomes the glyph's tooltip.
- Status chip: one glyph and at most three words ("Humming along", "No hands", "Needs flour", "Resting"), toned ok, quiet or trouble. Its full sentence (today's status words) is the chip's tooltip.
- Rows, each a glyph, a shape and a number, its words on hover:
  - Hands: a row of small person glyphs, filled for jobs filled, outlined for jobs open, a dot on those in now; "2 / 4". Hover lists the names; a click on a figure opens that resident.
  - Work: the production bar, with the cycle's hours in the tooltip; in and out as good chips with an arrow between them.
  - Store: a bar with "366 / 2,160" and the good chips.
  - Condition: a bar, only below 100.
  - Level: pips and a thin bar toward the next level (specialized buildings' climb, a business's level); `climbLine`, `todayLine` and `nextLevelLine` move to the bar's tooltip.
  - Home: the tier glyph and a bar toward the next tier, the family as small round portrait badges (`ui/Portrait.tsx`), names on hover.
  - Profit (Ledger): one signed number with a small up or down glyph; the lines on a click, as now.
  - Of an evening: a chip with the lantern glyph and the place's name.
  - The thread: a strip of small glyphs (where it came from, here, where it goes, homes) with counts, the route's words on hover. The route is no longer drawn on the roads when the card opens (`Thread` with `routeWhen="open"` drew orange dashes the moment a building was clicked); a small map glyph on the strip draws it, and a second click or closing the card clears it. The same for a good's card (`GoodCard.tsx`).
  - Construction: the stages as dots on a line, the progress bar, materials as chips "8 / 12", the rush switch as a glyph toggle.
- Actions: a row of glyph buttons with tooltips (pause, customize, remove; follow for a resident), not words.
- "More": a fold at the foot holding the prose that is not a tooltip (`doingLine`, the lot line, the built-by credit, master and season lines that have no row). Closed by default; it remembers the player's choice for the session.
- The resident card: portrait, name, species and age on hover; mood as a bar with its glyph; needs as small glyph meters; job and home as chips; the wish as a chip with its star; the story tab keeps its words (it is a story).
- The place card: visitors last evening as a bar against its seats, pieces as glyph counts, supplies as small bars, gaps as glyph chips.

**The peek card.** After the pointer rests 450 ms on a building or a resident (the inspect tool's hover), a small paper card by the pointer shows the header line, the status chip and two or three rows (hands, store or work, level), with no buttons. It goes when the pointer moves on, a key is pressed or a tool is chosen. It replaces the one-line hover text for buildings and residents. Open ground shows nothing on hover (a deposit says itself in the tools that care about soil already).

**Bare ground.** A click on open ground (no road, no place, no piece, no tree) closes the open card instead of opening a tile card. A road tile keeps the street card (names and the evening mark), a tile in a place opens the place's card, as now.

## Tasks

1. Before shots of the three cards in both lenses, day and lamplight, a fresh hamlet and the grown village (`?debug&fixture=grown`), at 1366 x 768 (`docs/build/screenshots/p4a-before-*`).
2. Build the parts first in `parts.tsx` (a `StatusChip`, a `GlyphRow`, `Pips`, `Hands`, a `More` fold, a tooltip helper that works by hover and by focus), then move the three cards onto them. Keep every line's words reachable.
3. The peek card and the bare-ground click in `inspect.ts`.
4. Read every card in place by day and by lamplight (the paper darkens at night), at 1250, 1366 and 1440 px, and at 120% interface size. Count words before and after on the granary, the tavern, a cottage, a site, a workshop with a trade, a resident and a place.
5. Tests: a card's prose stays reachable (walk the building defs in a grown fixture's Mirror: every string the old card showed is in the new card's text, its tooltips or its fold); the bare-ground click deselects; the peek shows for a building and hides on move.

## Acceptance criteria

- [ ] The granary, tavern, cottage, site and resident cards in the grown village show at least 50% fewer visible words at rest than before (counted in the PR), with nothing lost (the reachability test).
- [ ] The peek card shows on a 450 ms rest over a building or a resident and never over open ground; a bare-ground click opens nothing and closes the open card.
- [ ] Tooltips work by hover and keyboard focus; every glyph button has an accessible name.
- [ ] After shots `p4a-after-*` beside the befores; typecheck, lint, unit tests and the e2e specs you touched pass.

## Notes

- Keep the inspectors' data flow (`useInspect`, the Mirror reads) as it is: this is a change of presentation. No sim change, no new command.
- The paper look stays: ink outlines, Alegreya Sans with tabular numbers, the lens accents (sage Hearth, ochre Ledger), muted tones, no bright reds.
- Ports for this checkout: client 5261, relay 8871. Screenshots: `node` scripts in the style of `apps/client/e2e/r3x-chair.mjs` (SwiftShader, `quality=medium`).
