# P4B: Quiet news

**Iteration**: P4 (`cycle-p4-quality-immersion.md`). **Wave**: parallel. **Branch**: `cycle/p4b-quiet-news` (a worktree; first merge `claude/quirky-ramanujan-j4u3ow`).
**Runs alongside**: P4A to P4G.

## Goal

The owner, 2026-11-29: "There were frequently moments in the game where I would have a bunch of pop-ups open, and it will take a lot of clicking to click them ... There's a lot of text notifications that are coming right now, which is again a bit overwhelming, and it breaks the immersion." When this track is done, nothing interrupts play but the two moments that matter (a rank-up and a raid); everything else that arrives (the evening edition, season pages, a festival's result, story letters, the chapter card, the away letter) waits as quiet post in one corner pile the player opens when they like; the left feed is a few short lines with glyphs that rest folded when nothing is new; and the evening gaps on the map are small glyph pins with their words on hover instead of paper slips of text.

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: UI, The redesign's interface (cards wait their turn, the feed, paper by lamplight)
- `docs/spec/19-evenings.md`: Gaps
- `apps/client/src/ui/{cards.ts,GameUI.tsx,GapTags.tsx,gaps.ts,alerts.ts,eveningFeed.ts,settings.ts,state.ts}`, `ui/panels/{Alerts,AwayLetter,Chapter,Edition,Festival,RankUp,SeasonCard,StoryLetter,Raid}.tsx`, `app/seasonsHook.ts`, `app/session.ts` (`toast`)

## You own

- `apps/client/src/ui/{cards.ts,GameUI.tsx,GapTags.tsx,gaps.ts,alerts.ts,eveningFeed.ts,seasonAlerts.ts,specializedAlerts.ts,settings.ts}`, a new `ui/Post.tsx` (and its CSS), `ui/panels/Alerts.tsx`, and how the overlay cards arrive and close in `ui/panels/{AwayLetter,Chapter,Edition,Festival,RankUp,SeasonCard,StoryLetter}.tsx` (not their insides), `app/seasonsHook.ts`, the CSS for these (`theme.css` feed and card rules, `seasons.css`, `edition.css`), their tests
- the e2e specs these changes break

Outside these paths: only small, necessary edits, listed in your report. P4A owns the inspectors and the peek card; P4C owns the signs drawn over buildings (render); P4D owns the toolbar.

## Design (decided)

**The post.** A card in `CARDS` (`ui/cards.ts`) is either a *moment* or *post*:
- Moments keep today's behavior, front and center, one at a time: `rankup`, `raid` (it owns its turn).
- Post never opens by itself. It arrives in a small pile in the bottom left corner above the toolbar (where "1 more waiting" sits today): the newest piece's glyph and a few words ("The evening edition", "Morning after: Winter Hearth Feast", "A letter from Tobias", "Summer begins") and a count when more wait. A click opens that piece as today's card, centered; closing it brings nothing else up by itself. A small "file all" puts every piece away. The pile fades in, never shakes, and steps back in photo mode and a tea break as the rest of the interface does.
- Post kinds: `away`, `chapter`, `edition`, `festival-result`, `season-card`, `story-letter`.
- The evening edition replaces the one before it in the pile (never two), and files itself when the next morning's work begins (06:00). Filed post is still readable where it lives today (letters in Letters, the season pages in the Chronicle, the edition's lines in the feed's hover), so nothing is lost; check each.
- A festival result with a piece to keep keeps its choice: the card offers it when opened from the pile, and filing it away without choosing keeps nothing, as closing it does today.
- Esc closes the open card; a click on the backdrop closes it (all of them, not only some); the guide's letter still steps aside while any card is open.

**The feed.** The left feed shows at most three lines at rest, each one line: a glyph and at most eight words, the rest of the sentence and the hint line (today's italic second line) in the tooltip. It rests folded (its title and count) when nothing in it is new, as P3B built, and the player's fold wins. Lines that are about one building's own trouble (no hands, an input missing, no road, a site waiting for materials or builders, disrepair, full shelves, no trees or fields) leave the feed: P4C draws them as signs over the building. When three or more buildings share one trouble, one town line stays ("4 workshops want hands"), with a click that goes to the first. Wishes, letters, plans, requests, the Charter, stores running short and the gaps stay as town lines.

**Gap pins.** Each open gap on the map is a small round paper pin with a glyph for its kind (no treats on the shelf, nobody walks this way, running short, nothing to sell, no seats), tinted by lane as today, the full words and what would close it on hover, a click centers the camera as today. Pins hide beyond the default camera's distance, step aside when they would overlap (P3's `slipStack`), and never carry text at rest. The feed folds the evening's gaps into one line ("5 gaps this evening") that opens the evening's book.

**Toasts** stay for rejections and the few things that answer a player's own action. The Field Guide's sighting becomes a toast only while the Hearth lens is out; otherwise it is a quiet line.

## Tasks

1. Before: play a grown valley (`?debug&fixture=grown`) from 17:00 for two game days at speed 3 and count the modal cards, toasts and feed lines that appear, by kind (`p4b-before-count.md`); shots `p4b-before-*`.
2. The post: the `moment` or `post` mark on each card kind, the pile (`ui/Post.tsx`, mounted from `GameUI.tsx`), opening and filing, the edition rule, Esc and backdrop clicks, the guide stepping aside.
3. The feed: one-line rows with tooltips, the building lines dropped and folded into town lines, the gaps folded.
4. Gap pins in `GapTags.tsx` with glyphs (add any missing glyph to `ui/icons.tsx`, one sorted line each, coordinating with P4A by keeping to new names).
5. After: the same two days, the same count (`p4b-after-count.md`), shots `p4b-after-*`, by day and by lamplight, at 1250, 1366 and 1440 px.
6. Tests: no post card opens by itself (drive `seasonsAfterUpdate` and the festival result through a Mirror change); the edition replaces; filed post stays readable in its book; Esc and backdrop close every card; per-building lines are absent from the feed and the town line appears at three; the pins have no visible text.

## Acceptance criteria

- [ ] In the two-day run no card opens by itself except rank-up and the raid; the pile never holds two editions; every post kind opens from the pile and files away.
- [ ] The feed shows at most three one-line rows at rest; no row wraps at 1366 px; building lines are gone from the feed and stand as P4C's signs.
- [ ] Gap pins carry no text at rest and show their words on hover and focus.
- [ ] Counts before and after in the PR; typecheck, lint, unit tests and the e2e specs you touched pass.

## Notes

- No sim change: every card and line is derived from the Mirror as today. Keep `editionInFeed` working (the setting now means "no card at all, a line in the feed").
- The writing rules hold for every new line (no em dashes, warm and dry, US spelling).
- Ports for this checkout: client 5262, relay 8872.
