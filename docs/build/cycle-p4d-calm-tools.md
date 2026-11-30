# P4D: Calm tools and places

**Iteration**: P4 (`cycle-p4-quality-immersion.md`). **Wave**: parallel. **Branch**: `cycle/p4d-calm-tools` (a worktree; first merge `claude/quirky-ramanujan-j4u3ow`).
**Runs alongside**: P4A to P4G.

## Goal

The owner, 2026-11-29: "Sometimes when places are created ... it automatically starts highlighting them in some bit of a strange way, which again breaks the immersion a little bit." And: "The option of plan ... I don't think it has a very good use ... It takes up space." When this track is done, no outline, fill or overlay appears on the valley unless the player asked for it, a card never turns into another card by itself, the overlays a tool brings out go away with the tool, and the bottom bar has no Plans button while nothing that plans did is stranded.

## What the master's trace found (2026-11-29)

Places are found by the sim on its own every game hour at half past (`packages/sim/src/systems/places/index.ts:152-170`, `build.ts`): a bench, a lone fire, a porch, the tavern, a level 2 shop's tables, the ice, the festival site. Then, in order of likelihood:

1. **A card turns into the place card and outlines it.** If a bench or a ground tile is selected and the new place covers it, the inspector switches itself to the place card (`ui/panels/Inspector.tsx:27, 46-55, 71-73`), which outlines the place on the ground (`PlaceCard.tsx:387-396`, drawn by `render/overlayTownDraw.ts:226-254`): a thin terracotta line (#c7604a toward brown) round blocky 3 x 3 tile squares, crossing roads and vanishing under roofs, breathing between 0.48 and 0.76 opacity every 4 s (`render/layers/overlays.ts:1235-1238`). A stale card is common: a click on grass selects the tile and picking up a tool never clears the selection (`input/manager.ts:52-75, 147-157`).
2. **The Town overlay's place fill** (pale mint squares with gaps, 0.32 alpha; outlets glinting every 6 s; `overlayTownDraw.ts:48-58, 92-104`, `overlays.ts:1173-1184, 1230-1233`) pops new squares in at half past. It turns on by itself with the Ledger's Evening streets tool (`input/tools/evening.ts:73`, `ui/Toolbar.tsx:45-51`) and stays on across lens switches.
3. **A selected resident's round** appears by itself when they plan their evening (17:00 to 18:00): terracotta L-shaped paths through houses and water, breathing (`ui/panels/Day.tsx:59-98`, `overlays.ts:1074-1110`).
4. **A dropped place comes back**: when a place goes its selection is kept, and if a place with the same id forms again (the ice, the festival site, a porch) its card and outline return (`app/session.ts:482-490`).
5. The Ledger lens opens with "Soil and stone" on (`ui/Toolbar.tsx:42-44`).

## Read

- `CLAUDE.md`
- `docs/spec/17-presentation.md`: UI (the View button and overlays), `docs/spec/19-evenings.md`: Places
- The files named above, `ui/toolGroups.ts`, `ui/Toolbar.tsx`, `input/tools/{layout,note,plan}.ts`, `ui/PingMenu.tsx`, `ui/pingBus.ts`, `ui/copy.ts`, `ui/groundHighlight.ts`

## You own

- `apps/client/src/ui/{toolGroups.ts,Toolbar.tsx,PingMenu.tsx,pingBus.ts,groundHighlight.ts,lenses.ts}`, `input/tools/{layout,note,plan,evening}.ts`, `input/manager.ts` (selection on tool changes), `app/session.ts` (the dropped-selection rule only), `render/overlayTownDraw.ts`, the highlight and town parts of `render/layers/overlays.ts` (not the status signs, which are P4C's), `ui/panels/Day.tsx` (when the round draws), the selection switch in `ui/panels/Inspector.tsx` (lines 27 to 73 only; P4A owns the card's look), the ping and settings words in `ui/copy.ts`, their tests and the e2e specs they break

Outside these paths: only small, necessary edits, listed in your report. P4A owns how cards look and `input/tools/inspect.ts` (a click on bare ground already closes cards there); P4C owns the status signs in `overlays.ts`, so keep your edits to the highlight and town functions and expect a merge.

## Design (decided)

- **A card stays what the player opened.** The inspector never switches itself to the place card: a selected bench, seat or fire shows its own card, with a chip "Of an evening: the Well Gathering Place" that opens the place card on a click (as a building's card already links its place). A tile inside a place still opens the place card when the player clicks it (that is asking).
- **The place outline is quiet.** Drawn only while the place card is open, as a soft ink line at about 0.35 opacity in the lens's accent (sage or ochre), with no breathing and no fill, its corners rounded and its run following the place's own tiles; it ducks under roofs as today but never strobes.
- **Overlays come and go with the hand that asked.** An overlay a tool brings out (Evening streets brings Town; Build brings soil or a deposit; Fields brings fields) goes away when that tool is put away and does not survive a lens switch; an overlay the player picks from View stays until they put it away. The Ledger opens on the plain valley, with no overlay (Soil and stone stays one click away under View). The Town fill's mint squares join into one soft wash per place, and the outlets stop glinting (a still mark).
- **A resident's round is shown when asked**: the card's Day tab draws it on a click ("Show the round"), not by itself as the evening is planned; it is drawn in the lens accent, not terracotta, and it does not breathe.
- **A selection that is gone is dropped**: when the selected place, building, resident or piece leaves the Mirror, the selection clears, so it cannot come back on its own.
- **Plans leave the bar.** The `plans` group goes from `ui/toolGroups.ts`. The Plan tool and the sketch bar leave the interface (the tool stays registered for its tests; it is not shown in any lens). A note is pinned from the Alt+click menu ("Leave a note" beside Look here, Help and Build here), reusing the Note tool's prompt and `note.pin`. Lay it out keeps appearing while a Pattern Book layout is chosen, but a click now builds the layout's pieces at once: it submits each placed piece's own command (`layoutPieces(...).cmd`), skipping blocked ones, as one undo step if the undo stack can hold a group (otherwise one step a piece, and say so in the report); its toast says how many pieces went down. The Plans book stays registered (hidden) so a co-op partner's old plans can still be approved from the feed's plan line.

## Tasks

1. Reproduce each of the five finds in the grown village (`?debug&fixture=grown`, `__qoti.select`, `__qoti.setLens`, `__qoti.selectTool`) and shoot them (`p4d-before-*`).
2. Fix them as designed, each with a test: no card switches kind on a places update; the outline has no time term and no fill; the tool's overlay leaves with the tool and across a lens switch; the Ledger opens with no overlay; the round draws only on request; a vanished selection clears.
3. Plans out of the bar; the note in the Alt+click menu; Lay it out builds directly. Update the registry walk test from P3B (every tool reachable) for the retired Plan tool and the Note moved to the ping menu, and the dead-end check that every command has a sender (`plan.*` keep a sender in the Plans book, `note.pin` in the ping menu).
4. After shots (`p4d-after-*`) of the same five moments.

## Acceptance criteria

- [ ] Over two scripted game days in the grown village with a bench card left open, the ground highlight never changes without a player's action (a test on `setGroundLayer` calls, and shots).
- [ ] No Plans button; Note from the Alt+click menu; Lay it out builds a layout in one click; every command keeps a sender.
- [ ] Overlays brought by a tool leave with it; the Ledger opens with no overlay.
- [ ] Typecheck, lint, unit tests and the e2e specs you touched pass.

## Notes

- No sim change. The places rules stay as they are (places forming on their own is a feature the owner likes).
- Ports for this checkout: client 5264, relay 8874.
