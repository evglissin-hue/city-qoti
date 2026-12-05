# P6A report

## Direction check (2026-12-05)

Branch `cycle/p6a-icons`. A pure rule, `apps/client/src/render/calm.ts` (unit tested in `calm.test.ts`), now picks which signs and gap pins show:

- **Budget by distance**: at the opening camera (60 tiles and out) 4 groups of signs and 2 of gap pins, more each step in, every mark at 16 tiles and closer. Only marks inside the frame spend it.
- **Rank, then group**: blocking troubles first (no road, disrepair, no hands, an input missing), then the newest, then the nearest the view's middle. Gaps rank the Ledger's (goods short, nothing on the shelf) before the Hearth's, then the newest evening. Neighbors within 1.5 to 6 tiles (by distance) merge into one mark with a small count (a paper tab on the sign's shoulder, a badge on the pin).
- **Always shown**: any group near the view's middle. **Opens**: a group under the resting pointer (0.3 s over its area, or on its mark or pin).
- **Quiet**: marks fade in and out (signs 0.6 s and 0.5 s as before, pins 0.5 s); hidden pins take no clicks or tab stops. The Status overlay, photo mode and the tea break are untouched.

Counts of marks on screen over the grown village (`docs/build/screenshots/p6a-counts.md`; the before rows counted signs drawn off screen too, so the before sign column was corrected by eye from the shots):

| Camera | Before: signs + pins | After: signs (groups) + pins |
|---|---|---|
| 60 tiles | 7 + 17 = **24** | 4 (1) + 3 = **7** |
| 30 tiles | 3 + 11 = **14** | 3 + 6 = **9** |
| 12 tiles | 0 + 6 = **6** | 0 + 6 = **6** |

Shots (day; dusk alongside): `docs/build/screenshots/p6a-before-60-day.jpg` / `p6a-after-60-day.jpg`, `p6a-before-30-day.jpg` / `p6a-after-30-day.jpg`, `p6a-before-12-day.jpg` / `p6a-after-12-day.jpg`.

Edits outside my paths (small, additive): `app/session.ts` (a `hoverSpot` signal and the pointer passed to the renderer), `render/renderer.ts` (`setHover`, not added to the `RenderApi` contract), `ui/village.css` (the pin fade and count badge).

Next: the sheet, the e2e specs that read signs and pins (`r2d-evening`), perf on Low, docs (CHANGELOG, `17-presentation.md`, As built).
