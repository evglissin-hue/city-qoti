# I4G: The Town's interface

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4g-interface`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Fable. **Ports**: client 5277, relay 8887.
**Depends on**: I4.0. **Runs alongside**: I4A to I4F, I4H, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 9 to 14, 45 to 47).*

## Goal

Everything wave one adds can be seen, read and used from the screen, in both lenses and in a solo valley, as R3D was R3's interface. The Charter board shows the Town's goals and its trial; the era moment comes as a title card; the Ledger draws districts and sets their policies and the Hearth styles and restyles them; a contract is offered, taken on and followed; Port Amberly and contract loads show in the Balances; the new buildings explain themselves in their inspectors; guests and performances show on the place card and in the edition; smoke has an overlay; the pickers offer the era's pieces when the era arrives and keep the older ones; the Village chapter and the Town's live side by side in the books. Every new command has a sender and an undo.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Rulings 9 to 14 and 45 to 47; Panels and the views they read; File ownership I4G)
- `docs/spec/17-presentation.md`: The redesign's interface (books, the feed, cards that wait their turn and P4B's quiet news, the highlight's outline), UI
- `docs/spec/18-eras.md`: The era moment, Rules (older pieces stay buildable); `docs/spec/15-progression.md`: Ranks and Charters, the rank-up moment, The end of the Village chapter
- `docs/spec/13-ledger.md`: Districts, Levers, Reports; `docs/spec/12-hearth.md`: District styles; `docs/spec/16-coop.md` (guardrails, undo, lenses)
- `docs/spec/20-architecture.md`: I4 contracts

## You own

The I4G paths in the wave notes: `apps/client/src/ui/**`, `input/catalog.ts`, `input/tools/district.ts` and its registry line, `state/undo.ts`, `state/mirror.ts` beyond I4.0's four signals, the `app/` hooks (`session.ts` lines, `seasonsHook.ts`, `teaBreakHost.ts`), the smoke overlay (`ui/lenses.ts` lines, a new `render/overlaySmokeDraw.ts`, its builder, dispatch and refresh lines in `render/layers/overlays.ts`), `ui/icons.tsx`; e2e specs named for what they check; the Town's scenes in `tools/shots/shots.mjs` (`BOOKS` there too).

## You can rely on

- I4.0: the Mirror's `era`, `districts`, `agreements` and `tourism` signals; `EraView` and `era.changed`; `CharterView` with `sealed`; `DistrictView` and the district commands (owed to you); `AgreementView` and `agreement.accept`, `agreement.decline` (owed to you); `TourismView`, `PlaceView.guests`, `DrawParts.performance`; `BuildingView.era`, `district`, `smoke`; `WeatherView.wind`; `season.setPlan`'s `buildFirst: 'district:<id>'`; the content of the Town (Charter, buildings, pieces with `eras`, pages, feats, styles, policies). Real data as I4A to I4F land: merge the hub often; until then, mocks (a new mock file: `ui/mocks/town.ts` is already R3's Town Book mock).
- As built (the code is the reference; the draft's guesses are wrong in places):
  - Panels registry `ui/panels/index.ts` (`PanelDef`; orders and keys in use: book keys b c h j k l m n o p u are taken, x and y are free); tools registry `input/tools/index.ts` (one factory a line, sorted; `district` goes between `decor` and `erase`); `apps/client/src/registries.test.ts` pins the tool list and the order; `ui/toolbar.test.ts` holds seven named tools a lens at most (the Ledger has five).
  - The zone tool is hidden: zone brushes are the Zones shelf of the Ledger's Build picker (`Picker.tsx`, `input/catalog.ts`), and zone paint has no undo and no guardrail, so it is not a model for those. An inked edge is `render.highlight({ tiles, outline: true })`.
  - Pickers: `ui/Picker.tsx` is the Ledger's; the Hearth's Build and Decor pickers are in `ui/Toolbar.tsx`; listing, locks and teasers in `input/catalog.ts` (`lensOffering`, `buildingChoices`, `decorChoices`, `teasableLater`); the card `ui/pickerCards.tsx`.
  - Commissions on screen are the model for contracts: a Ledger feed line (`ui/seasonAlerts.ts`) and Take it on / Decline rows among the Balances trade page's orders (`balancesNeighbors.tsx`, mounted in `Balances.tsx`). Balances has three tabs (Trade first, Families, Neighbors, which renders any neighbor).
  - Cards (`ui/cards.ts`): since P4B only moments take the middle by themselves; a card needs a `UiState` signal, a `cardTitle` case, a `closeCard` case (`app/seasonsHook.ts`), a tea-break line (`app/teaBreakHost.ts`), an entry in `ui/quietNews.test.ts`'s Esc map, and an app hook (`app/projectsHook.ts` is the model).
  - The chapter and the storybook are Village-only today: `ui/chapter.ts` (`chapterDone` reads the current trial), `ui/storybook.ts` (`CHAPTERS` holds the Village; "Later Charters' chapters come with I4."), `ui/panels/Chapter.tsx` (the line "The Town Charter comes in a later update, and we would rather say so than invent a goal." asserted by `chapter.test.ts`), `GoalPill.tsx` and `Charter.tsx` (Village chapter branches only when `c.next` is empty), `Trial.tsx` (winter words).
  - Books shelf `ui/shelf.ts` (`shelfRules`, `BOOK_BLURB`, `BOOK_GROUPS`; door lists pinned in `shelf.test.ts`), `ui/bookMarks.ts`.
  - Overlays: P12's draw helpers in their own files (`render/overlayThreatDraw.ts`, `overlayFloodDraw.ts`) with a builder, a dispatch line in `rebuild()` and a refresh line in `update()` of `render/layers/overlays.ts`; the shared `ramp`; an overlay in both lenses is two lines in `ui/lenses.ts`; the glyph in `ui/icons.tsx`.
  - Words: inspector words in `ui/panels/{buildingWords,specializedWords,levelWords,cardWords}.ts`; the edition's lines are written by the sim (`EveningView.lines`), the client prints them; solo helpers (`RankUp.tsx`'s `openTo`, `Chapter.tsx`'s `chapterMade`, `copy.ts`'s `*Solo` strings); `folkLabel` (never a species); stylesheets beside their component or in `ui/styles/` with theme tokens only (`ui/stylesheets.test.ts`).
  - Undo (`state/undo.ts`: `capture()` and `inverseOf()`, `UndoEntry`, `groupNext`, `PLAN_KEYS` for a season-plan key); the guardrail helper `input/removal.ts` (`removeWithCare`).
  - The sender test (`test/every-command-has-a-sender.test.ts`) counts any `t: '<cmd>'` literal in client source, undo inverses included (`undo.ts` uses `cmd.t` to avoid that).

## Tasks

Where a task says how a thing looks, reads or is dismissed and no spec section says, the call is yours: say it in the pull request.

1. **The Town Charter and its trial**: the board's Town goals with their lane tags and meters (the master and pages among them), the claim, and the trial for a raid (the day, the side and band as the telegraph reveals them, what helps: walls, towers, lanterns, the Watch, held places, a turn-out), the result and what it sealed; the muster on Peaceful; the goal pill leads to the next step. The Village chapter survives the Town's trial: chapters read `CharterView.sealed`; the storybook gains the Town's chapter (it runs to the Town's seal); the chapter card's "later update" line goes, and the Village chapter card leads to the Town Charter once it is posted. Trial words for a raid (not "stock up"). Solo readings for "ideally together" and "nicer together".
2. **The era moment** (Ruling 14): a title card ("The Age of Steam") on every connected screen when `era.changed` arrives, a moment that takes the middle as the rank-up does, dismissed by each seat for itself and seen once by a seat that joins later (`ui/chapter.ts`'s seen-once memory is the model); the Chronicle's chapter title page; the Charter board's list of what the era opened in both lanes. V5B's fireworks, grade and music follow at that dusk: check the two meet in place.
3. **Districts** (Rulings 26 to 31, 46, 47): the district brush as a Ledger tool (paint, erase, a new district, rename through `ui.prompt`; the district's edge inked with the highlight outline while the tool is out; a colored wash of districts while it is out, gone with the tool); a Districts book in the town's own shape (`BOOK_GROUPS` with the Pattern Book and the Town Book, so no new door), listing each district with its policy (the Ledger's control), its style and era (the Hearth's control), the restyle under way (how far, what it waits on); policies and styles say what they do in one line each; either seat may use every control; undo for every district command; the guardrail when removing a district the partner drew; the season plan's "build first" offers districts.
4. **Contracts and Port Amberly** (Ruling 45): an offer is a Ledger feed line and a row among the trade page's orders (neighbor, good, amount, price, deadline, the fee if short, whether the town holds it now), taken on or declined there with undo while it waits; an accepted contract's progress there and in the post office's inspector; the result in the feed. Port Amberly in Neighbors; contract loads in the trade page.
5. **The new buildings and folk**: the steam mill (coal, smoke, the mill it drives, why it rests), the Glassworks, the Printing Press, the clinic's reach, the inn (rooms, tonight's guests), the theater and the bandstand (the next show or band night; the bandmaster), the library, the post office (offers); a building's era and style; the Merchants' house; the place card's guests and tonight's performance; the edition's guests line (the sim writes it: check it reads well in place). Each line short, warm and dry.
6. **The pickers by era** (Ruling 13): older pieces stay; later pieces appear when their era arrives (the sim's `meetsRequires` gate, mirrored in `input/catalog.ts`); a piece of the era carries a small mark; teasers for the Town's buildings read as "At Town rank".
7. **The smoke overlay**: on the Ledger's and the Hearth's overlays (two lines), smoke by tile drawn from the views (each works' smoke and the wind, mirroring `smokeAt`'s plume shape), with the wind's arrow; `render/overlaySmokeDraw.ts`.
8. **Senders and checks**: take every I4 command off `OWED_SENDERS`; no two feed lines read the same; cards never cover one another; the pinned lists move with reasons (tools, doors, the seven-tool limit, the Esc map, tool icons).
9. **e2e and pictures**: specs named for what they check (for example `town-charter.spec.ts`, `era-moment.spec.ts`, `districts.spec.ts`, `contracts.spec.ts`, `guests.spec.ts`, `smoke-overlay.spec.ts`), one or two tagged `@smoke`: the Town claimed and its trial card; the title card once on each of two seats; a district drawn, a policy set, a style set and a restyle under way, each undone; a contract taken on and kept; guests on a summer evening; the smoke overlay; both lenses, by day and lamplight, at 1250 px; solo where it differs. Pictures attached to the pull request (from specs or `npm run shots`), never committed.

## Acceptance criteria

- [ ] `OWED_SENDERS` holds no I4 command; each command has undo; words are warm, dry, US spelling, no em dashes; every new line has its solo reading where it names a partner.
- [ ] The e2e specs above pass with two browsers; the title card shows on each screen once; the pictures are in the pull request.
- [ ] Panels read the Mirror, never the sim; typecheck, lint, both unit tiers, build and e2e pass.

## Out of scope

The rules behind every line (I4A to I4F); every look, the era's grade, fireworks and music (V5A, V5B); advisors (I4H); the changelog and the what's-new note (give your lines in the pull request; I4X writes them).

## Notes

- Keep lines inside the inspector's 320 px column at 1250 px; selections draw an inked outline, never a filled block; nothing lights up unasked (P4D).
- Say in the pull request what the interface cost (draws, frame time for the overlay) and what you cut.
- Run it as the build and review loop: one or two rounds of quality check, dead-end hunt and player's chair (read every new line in place, in both lenses and solo) before the pull request.

## As built

Built on `cycle/i4g-interface` as the build and review loop: the master built the Charter, the trial, the chapters and the era moment, and six executors built the district brush, the overlays, the pickers, the inspector words, the Districts book and the contracts, each reviewed and corrected before it was merged. The hub was merged in as the wave landed on it (I4.0, I4B and I4D, the rename fix, I4C, I4A, I4E).

**What stands, task by task**

1. *The Town Charter and its trial.* `ui/chapter.ts` reads `CharterView.sealed` (with a passed trial as the fallback while a view does not carry it), so a chapter is done when the County sealed it and the Village chapter outlives the Town's trial. `ui/panels/Chapter.tsx`: the Village chapter's last page leads to the Town Charter ("It is longer.") with a button to the board; the "later update" line now belongs to the Town chapter alone (the Market Town Charter). `ui/storybook.ts` loops every sealed chapter. `ui/panels/trialWords.ts` words the raid trial (the day, the telegraph's side and band as they are revealed, what helps, the result and what it sealed) and the muster; `Trial.tsx`, `Charter.tsx` (the claim line, the trial ahead, the chapters, what the era opened), `GoalPill.tsx` and the ready alert read them, each with its solo reading.
2. *The era moment.* `ui/era.ts` (names, what an age opens to each lane, seen-once memory by valley and seat), `app/eraHook.ts` (queues the card once a session; the card marks itself seen when it is on screen), `ui/panels/EraCard.tsx` (a moment in `ui/cards.ts`, beside the rank-up and the raid's result), the Chronicle's chapter title page and the board's list.
3. *Districts.* `input/tools/district.ts` and `ui/DistrictShelf.tsx` (the brush, its chips, rename through `ui.prompt`, the inked edge and the wash while it is out); `ui/panels/Districts.tsx` with `districtWords.ts` and `ui/districtCare.ts` (the guardrail); `BOOK_GROUPS` puts the book behind the Pattern Book's door; `state/undo.ts` undoes all five district commands; `SeasonPlan.tsx` offers districts to build first.
4. *Contracts.* `ui/panels/balancesContracts.tsx` and `contractWords.ts` (the offer row, progress, the result), `postOfficeLetters.tsx` (the post office's inspector), `ui/seasonAlerts.ts` (the offer and the result in the feed), Port Amberly in Neighbors, contract loads on the trade page's rows, undo through `agreement.reopen` (`state/undoContracts.ts`).
5. *Buildings and folk.* `ui/panels/townBuildingWords.ts` and `TownBuildingLines.tsx`; the place card's guests and performance.
6. *Pickers by era.* `input/catalog.ts` (`eraReached`, `eraMark`), `ui/pickerCards.tsx` (`EraTag`).
7. *Smoke.* `render/overlaySmokeDraw.ts` and the `smoke` builder in `render/layers/overlays.ts`; one line a lens in `ui/lenses.ts`, shown from the Age of Steam.
8. *Senders and checks.* `OWED_SENDERS` holds no I4 command. The moments are now `era`, `raid`, `rankup` (`ui/quietNews.test.ts`, Ruling 45 the reason); the tools and doors lists moved with the district brush and the Districts book.
9. *e2e and pictures.* `apps/client/e2e/town-charter.spec.ts`, `era-moment.spec.ts` (with two seats), `districts.spec.ts`, `contracts.spec.ts`, `smoke-overlay.spec.ts`, `guests.spec.ts`, their shared `town.ts`, and the `town` scene of `npm run shots`. They stand on a debug fixture, `?fixture=grown&town=<stage>[,offer][,peaceful][,inn][,evening][,stopped]` (`app/townFixture.ts`). A day on screen takes a quarter of an hour where the picture is drawn in software, so the guests' spec has the fixture play the sim to the next evening in the page, as the picnic's fixture plays to its morning.

**Calls made here** (no spec section said)

- The era card marks itself seen when it has been on screen, not when it is queued, and the hook queues it once a session: a reload before the card's turn still shows it, and a browser that refuses storage is told once a session, not forever.
- A contract answered by mistake is taken back with undo, which needed one additive command, `agreement.reopen` (Ruling 47): while the wait runs and nothing has been sent. The undo button is its only sender.
- Undoing a district's first rename sends `''`, which the sim reads as "the generated name again".
- A style picked while a restyle is under way keeps the restyle going in the new style.
- A refused district or contract command says why in its own words (`rejectTextFor`).
- The fixture's options ride after commas: a plus is a space in a URL.

**Outside the owned paths** (each small and additive): `packages/sim` gained `agreement.reopen` (the contract line, the handler, its registry line, tests) and an export line for `ERA_ORDER` and `eraIndex`; `docs/spec/13-ledger.md` names the command; `render/api.ts` (`OverlayKind` gained `districts` and `smoke`); `state/mirror.ts` (`MirrorChange.districts`); `input/context.ts` (`UiApi.districtBrush`, `groupNext`); `app/session.ts`, `app/fixture.ts`; the pinned lists in `registries.test.ts`, `apps/client/src/contracts.test.ts` and `test/every-command-has-a-sender.test.ts`.

Nothing is read through a stand-in any more: the trial's day is the sim's `TRIAL_RAID_DAY`, the board's bare reason is `CharterView.waiting`, and a restyle's wait is `restyle.short`.

**What it costs** (the grown village as a sealed Town, the Low preset, 1250 px, drawn in software): the frame goes from 90 draws to 92 with the smoke overlay up (the wash and the wind's arrows) and to 95 with the district brush out and one district drawn (the wash, the inked edge and the brush's marks); the frame's median time went from 3.4 ms to 3.5 and 3.6. Neither overlay animates, so a resting view stays at rest.

**Found by the specs**: moving a valley online gave its first seat the era's title card a second time, over the invite (the valley's id is new); the seen-once memory for eras and chapters now crosses the move (`carryErasSeen`, `carryChaptersSeen`). The two-seat spec also left two live valleys drawing under every test after it until it closed its browsers.

