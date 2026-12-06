# P5A: The interface, second pass

**Iteration**: P5 (`cycle-p5-richness.md`, read its Common rules). **Model**: Opus. **Branch**: `cycle/p5a-interface` from `claude/quirky-ramanujan-j4u3ow`. **Runs alongside**: P5B to P5H.

## Goal

The owner, 2026-12-04, after P4: "the UI here could be improved further, there's empty unutilised space in the top panel middle for example etc... cider maker one is a bit TOO heavy on symbols/signs - we don't have to cut every single word (as a general principle)." Their shots: `docs/build/screenshots/p5-owner-01-topbar.jpg` (the bar at 2000 px: both rows empty in the middle) and `p5-owner-02-cider-card.jpg` (a card of glyphs with almost no words).

When this track is done the top bar uses its width with something worth looking at, and every card reads at a glance in plain words where a glyph alone is a riddle: schematic still (P4A's rows, bars and pips stay), but never cryptic.

## What exists

- The top bar: `apps/client/src/ui/TopBar.tsx` (R1C: one calm row of town, coins, rank and goal; the lens strip; clock, speed, menu), `ui/topbar/{Clock,Strips,Menu}.tsx`, `strip.ts`, `families.ts`, `topbar.css`. The second row is the lens strip (Folk, Food, Fuel, Timber, Stone, Brick, Wares, Treats, warmth; the zoning bars Homes, Shops, Workshops, Farmland on the right).
- The cards (P4A): `ui/panels/{BuildingInspector,ResidentInspector,PlaceCard,parts}.tsx`, `cardWords.ts`, `cards.css`, the peek (`ui/Peek.tsx`, `peekState.ts`); P4A's counts in `docs/build/screenshots/p4a-before-counts.txt` (visible words at rest: granary 109 to 12, a resident 125 to 12, a place 104 to 25); tests `cardsSchematic.test.ts`, `inspectors.test.ts`, `place.test.ts`.
- End to end: `apps/client/e2e/p2-topbar.spec.ts` (the bar at 1250, 1280, 1366 and 1440 wide, both lenses), `r3d-thread.spec.ts`, `r1c-books.spec.ts`, `village.spec.ts`.

## Direction (the master's)

1. **The top bar's middle: a sky dial.** A small painted dial at the center of the first row: an arc the sun travels by day and the moon by night with the clock's hour, the weather's glyph, and the date and time under or beside it ("Autumn, day 1 · 02:30" in the bar's own type, never an em dash). The season, the time and the weather move out of the right cluster into it, so the right keeps only the speed and the menu. It should feel like a brass and paper instrument on the bar, quiet, and change smoothly (no tick-by-tick jumps of the sun). Clicking it does what the weather chip did (the season's card).
2. **The second row spread and labeled.** The lens strip fills the width evenly; each figure keeps its label and gains a tiny trend mark where it has one; the zoning bars read as one labeled group ("Wanted: Homes, Shops, Workshops, Farmland" or the like, in the bar's voice) instead of four loose bars at the edge. Both lenses, every width from 1250 to 2000, nothing wraps or clips.
3. **Cards: words where a glyph alone is a riddle.** The rule for the whole interface: a glyph, two or three words, then the number or bar. For the Cider maker: "Workers 2 of 2", "This batch" with its bar and what remains ("about 3 hours"), "In store: 2 apples", "+55 this season" (whatever the figure is, said plainly), the thread strip naming its ends ("From the orchard, to 3 homes"). The status chip says why ("Resting: no apples to press"). Action buttons keep their glyphs; give the most used ones short words where the card has room. The long prose stays under More. Apply to buildings, residents, places and the peek alike. Aim for roughly double P4A's visible words at rest (a granary near 25, not back to 109) and count them again (`p5a-counts.txt`).
4. **A consistency pass** over the bar and the cards: type sizes, spacing, alignment of glyphs and numbers in rows, the paper look in day and lamplight.

## You own

- `apps/client/src/ui/TopBar.tsx`, `ui/topbar/**`, `ui/panels/{BuildingInspector,ResidentInspector,PlaceCard,parts,cardWords,buildingWords,levelWords,specializedWords,villageParts,seasonParts,masterLines}.tsx|ts`, `ui/panels/{cards,place}.css`, `ui/Peek.tsx`, `ui/peekState.ts`, their tests, the e2e specs above as far as the bar and the cards go
- shots `docs/build/screenshots/p5a-*`

Not yours: `ui/Toolbar.tsx` (P5H owns the decor picker in it), the post pile and the cards queue (P4B's, unchanged), anything under `render/` or `audio/`.

## Tasks

1. **Before**: the bar at 1250, 1366, 1440 and 2000 wide in both lenses, by day and lamplight; the cards of a granary, the cider maker, a tavern, a cottage, a site, a resident and a place in the grown village (`?debug&fixture=grown`); word counts.
2. The sky dial and the spread second row; shots at every width; then the cards; shots; then the consistency pass.
3. Tests: the bar at each width (nothing clips: the e2e's checks and a unit test of the layout rules where there are any), the dial's sun and moon positions by hour (pure function, unit tested), word counts within the new band, every line a card used to show still findable (P4A's test that walks every building def).
4. **After**: the same shots (`p5a-after-*`), a before and after sheet, the counts.

## Acceptance criteria

- [ ] The bar's middle holds the sky dial at every width from 1250 to 2000, in both lenses, day and lamplight; the right cluster is speed and menu; nothing wraps or clips.
- [ ] Each card row reads as words plus a number or bar; the Cider maker card reads without hovering; visible words at rest about double P4A's, nowhere near before.
- [ ] `p2-topbar`, `r3d-thread`, `r1c-books` and `village` e2e specs pass (updated where the bar or a card moved); typecheck, lint, unit tests pass.

## Notes

- Interface only: no sim, content, render or audio change.
- Keep the testids the e2e suite uses, or update the specs in the same commit.

## As built

- **One row** (the owner, on the two-row bar: "UI just takes a crazy amount of space"): the bar is one 52 px row at 1250 to 2000 in both lenses: town over valley, coins, the rank badge, the goal; the lens strip composed in the middle between dashed rules; the sky dial, one segmented speed control, the menu. The width ladder (`ui/topbar/ladder.ts`, tested in `ladder.test.ts`; the header carries a `show-*` class per rung) gives up words in this order as the bar narrows: the goal's line (shown from 2000 px, the widest and least read), the zoning words (1900, letters below) and flavor pips (1800), good icons and the valley's name (1700), the rank's name and days of cover (1600), the date and weather under the time (1440), the word "jobs" (1366). The thresholds were measured on the grown village with `p5a-shots.mjs measure` (room against need for the strip at each width and lens). The panels below move up with the bar (the two-row offsets are gone).
- **The sky dial** (`ui/topbar/Clock.tsx`, `skyDial.ts`, tested in `skyDial.test.ts`): a brass rimmed half window of sky. The sun crosses from 06:00 to 20:00, the moon the rest of the night, placed to the minute (a test walks a day minute by minute), tinted for dawn, day, dusk and night with stars after dark. It shows the time over the date and the weather; tomorrow's weather is in the tooltip. A click opens the season's card (the testid `weather` moved onto the dial). `__qoti.setHour` moves the dial too (`pinnedSkyHour`).
- **The strip**: label-over-figure items in capped columns (stores at most 8rem, Hearth chips 10rem) composed as one centered group, a trend mark per store (`coverTrend`), and the zoning bars as four slim bars under "Wanted".
- **Cards**: `GlyphRow` takes a `label` and labels sit in one column, so bars and figures line up. `Count` reads "a of b" with an optional unit. `GoodTally` can name its goods. `GlyphButton` can carry a word. The chip says the state and why, in a clause of at most seven words (`chipWords`), and a bare "Resting" gets its reason from the hour (`restReason`: "Shut for the night", "Hands out on errands"). A batch says what is left (`batchLeft`). The Thread names its ends (`threadEnds`). The resident's evening row and "Evenings out" (`Day.tsx`) are labeled too. Missing `hearth` glyph ids (the place card's header, a thread stop, a sit stop) now use `lantern` and `people`.
- **Counts** (`docs/build/screenshots/p5a-counts.txt`, Hearth lens, grown fixture, P4A's count then P5A's): granary 12 to 33, cider maker 9 to 28, tavern 16 to 40, cottage 12 to 19, site 9 to 21, workshop 5 to 20, resident 12 to 33, place 25 to 37.
- **Shots**: `p5a-before-*` and `p5a-after-*` (the bar at 1250, 1366, 1440 and 2000 wide, both lenses, by day and lamplight; the cider maker by day and lamplight, granary, tavern, cottage, site, resident, place). Sheets: `p5a-sheet-bar.jpg` (the two-row bar, `p5a-tworow-bar-*`, against the one-row bar, `p5a-after-bar-*`, at the four widths in both lenses) and `p5a-sheet-cards.jpg`, and the script is `apps/client/e2e/p5a-shots.mjs`.
- **Tests**: `p2-topbar` runs at 1250, 1366, 1440, 1728 and 2000 in both lenses and checks one row (every part centered on the bar's line, the bar at most 60 px, the parts in order without overlap, the strip within its room), nothing clipped, the goal's words whole where the ladder shows them, and nothing under the bar. The unit tests are updated for the new chip clauses and "a of b".
- **Edits outside the owned paths**: `apps/client/src/app/debug.ts` (one import and one line: `setHour` sets `pinnedSkyHour`); `ui/panels/Thread.tsx` (`threadEnds` and its line; a `lantern` fallback glyph); `ui/panels/Day.tsx` (row labels, stop words, glyph fallbacks); the tests `businesses.test.ts` and `inspectors.test.ts` (the new words); `CHANGELOG.md`; `docs/spec/17-presentation.md`.
- **Performance**: interface only, with no render layer touched. The dial re-renders with the clock component, which already re-rendered each tick. While paused the tick does not move, so the still frame holds.
