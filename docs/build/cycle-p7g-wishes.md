# P7G: More wishes, and wishes that come and go with the seasons

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Fable. **Branch**: `cycle/p7g-wishes` from the integration branch after P7.0. **Wave**: two, alongside P7H to P7J.

## Goal

Wishes are the Hearth's daily conversation with the town, and there are thirteen. A grown village hears the same few again and again: somewhere to sit, a tree by the window, a bench by the river. Only two of them notice the season, through checks written into their conditions. When this track is done, the village wants about three times as many things, each in its own season: skates before the river freezes, a table outside the tavern on summer nights, somewhere to hear the fiddle, shade in the square in August, a lamp at the well for the dark evenings. A wish that has been granted or let go rests for a while before anyone asks for it again, so the whole repertoire comes round. A seasonal wish still open when its season ends leaves quietly, with a kind word in the digest.

## What exists

- **Wishes** (`packages/content/src/wishes.ts`, 13 templates, listed in `content/src/index.ts`). A `WishTemplate` has a lane, text variants, a `when` and a `target` Condition, a reward, an optional expiry (default 6 days, one season), thanks, a weight and digest phrases.
- **The system** (`packages/sim/src/systems/hearth/wishes/`):
  - At 07:00 (`WISH_HOUR`) it makes up to `WISHES_PER_DAY` (2) wishes, with at most `wishCap` (`min(12, 2 + floor(pop / 15))`) open at once.
  - It picks a resident by weight (a lower mood weighs more), then a template by weight among those whose `when` holds, whose `target` does not yet hold, and whose target the town can achieve (`achievable.ts`, playtest item 4).
  - Targets are checked hourly. A granted wish gives mood for 3 days, bond, and sometimes an unlock or a hint; an unmet one expires.
- **Season checks today**: `neighbors` is offered only in spring and summer, through `{ code: 'seasonIs' }` in its `when`; `fresh-fish` is not offered while the river is frozen (`riverFrozen`). Condition codes live in `packages/sim/src/conditions/code.ts`.
- **P7.0** adds `WishTemplate.seasons?` and `rest?`, and the town's wish memory in saved state (for each template: when it was last offered and until when it rests).
- **Elsewhere**: the weekly digest (C3B), the thanks letters, the audit (`npm run audit -w @qoti/bench`) and the dead-end tests.

## Direction (the master's)

1. **More wishes.** Add 20 to 25 new templates, about half for each lane, in the voice of the thirteen: small, specific and a little funny. Each asks for something the town can do and the players can see.
   - Every target uses what exists: buildings, decor, goods at the market, places, pets, charm, the river. Check the content before writing one; the apiary, the bath house, the dovecote and the tavern are there to be wished for.
   - Spread them over the year: at least four for each season, plus some for any season.
2. **Seasons.** A seasonal template names its seasons in data (`seasons`). The two checks written into conditions today move to data and behave as before. A seasonal wish still open when its season ends leaves without a mood penalty, with a digest line in the template's voice ("the skating wish went out with the thaw").
3. **Rest and freshness.**
   - A template that is granted or let go rests town-wide (`rest`, default one season), so it does not come back the next morning from another house.
   - At the 07:00 pick, a template not offered for a long while weighs more, gently (for example double after two seasons), so a grown village hears its whole repertoire.
   - The memory is saved state, changed only by the system; iterate arrays, never object keys.
4. **Gating.** As today: `when`, `achievable` and rank. A wish that needs a Village building waits for the Charter, and no wish asks for what the town cannot do yet.
5. **Text.** Two to four text variants, two or three thanks letters and the digest phrases for each template. The master reads every line in place before merge.

## You own

- `packages/content/src/wishes.ts` (the templates) and their lines in `content/src/index.ts`
- `packages/sim/src/systems/hearth/wishes/**`: the seasons, the rest, the freshness weight, leaving with the season
- New Condition codes the templates need (`conditions/code.ts`, one line each, additive), tests, the audit's wish table

Not yours: the contracts (P7.0 adds the fields and the memory), the digest's machinery, the letters' UI.

## Tasks

1. **Before**: the audit's year for a grown village. Which wishes were offered, how often and in which season (a table in the report).
2. Ten new templates and the `seasons` field in use: the **direction check** (the lines, and a dry run of a year).
3. The remaining templates; the rest, freshness and the season's end.
4. Tests:
   - a seasonal wish is never offered out of season, and leaves at the season's end without a penalty;
   - a granted or lapsed template rests town-wide;
   - freshness weighs as written;
   - every new target is achievable in a reachable town;
   - the two moved checks behave as before;
   - the same seed gives the same wishes.
5. **After**: the audit's year again: templates offered by season, granted, let go, and gone with the season.

## Acceptance criteria

- [ ] At least 20 new templates across both lanes; each is met at least once in the audit's year, or the report says why not.
- [ ] A grown village sees about 8 or more distinct templates in each season, and no template returns within its rest.
- [ ] Seasonal wishes keep to their seasons and leave kindly; the season checks are data.
- [ ] The dead-end tests pass (no wish for what cannot be done); typecheck, lint, unit tests and bench pass.

## As built (P7G)

- **Templates**: twenty-six new (thirty-nine in all), fourteen for the Hearth and twelve for the Ledger, in `packages/content/src/wishes.ts` in id order; spring 6, summer 6, autumn 11, winter 10 seasonal, four for any season. `gone` on each seasonal template holds its kind word.
- **Seasons**: `WishTemplate.seasons` is the only season check (Neighbors spring and summer, Fresh Fish spring to autumn). Offered in season with at least two days of it left; the expiry is capped at the season's end; a wish open past its season leaves with `wish.expired`, no count in `stats.wishesExpired`, no mood change, and a row in `stats.digestGone`; the weekly digest says its `gone` phrase in a sentence after the granted wishes ("Meanwhile, the skating wish went out with the thaw."), or as the whole entry in a week with no grants (`writeDigest`, `chroniclePhrases.digestGone` and `digestGoneOnly`). The master allowed the pieces: `WishTemplate.gone`, `stats.digestGone` (in version 10, defaulted by `migrate9to10`), and two additive `ChronicleParams` fields (`lines`, `after`).
- **Rest and freshness**: one open wish of a template town-wide; a rest of `rest` days (default 6; the staples 3) once granted, let go or gone; a pick weight of the template's own times 1 to 2 by days since last offered (double at 12 days or never). `state.wishMemory` is sorted by template id and written only by the wishes system.
- **Gating**: `achievable` now also holds a `shelfInReach` wish until the town holds the good or can make it (`goodAvailable`). The Village building wishes wait for the Charter through `placeableNow`, the brazier and dovecote through their unlocks.
- **New Condition code**: `pantryHolds` (A Full Woodpile).
- **The audit**: the wish table by season and the `gone` column; `AUDIT_ONLY=village AUDIT_VILLAGE_DAYS=68` is the wishes' year. Before and After, and the templates the audit's player never met, are in `docs/build/p7g-report.md`.
- **Differs from the brief**: the staples rest half a season, not one (the oak Village run); one wish for a table outside the tavern became a seat outside it (the cafe table is not a piece the town is sure to have); skates became a lantern on the bank for the skaters (skating exists; skates are not a good).

