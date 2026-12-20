# I4A: The Town Charter, its trial, Merchants and the era

**Iteration**: I4 Town, wave one. **Wave**: parallel. **Branch**: `cycle/i4a-town-charter`, from `cycle/i4x-integration` after I4.0; pull request into `cycle/i4x-integration`. **Model**: Fable. **Ports**: client 5271, relay 8881.
**Depends on**: I4.0. **Runs alongside**: I4B to I4H, V5A, V5B.
*Rewritten 2026-12-20 against the code at P13's head; the rulings are in `docs/build/i4-wave-notes.md` (Rulings 8 to 18).*

## Goal

The morning after a Village is sealed, the Town Charter goes up on the board. When its goals hold, the town claims it, and the County sends a bandit gang to test it at dusk on day 5 of the next season, telegraphed like any raid (on the Peaceful dial, a County muster that always holds). Repelled, the Charter is sealed and the valley enters the Age of Steam: the Chronicle opens a chapter titled for it, `era.changed` reaches every seat, the Charter board lists what the era opened in both lanes, and from the next site new buildings are of the era. Failed, the trial comes round next season and costs nothing beyond the raid's own losses. Households with the means move up to Merchants, who ask for more variety, a clinic and a school in reach, Watch cover and better evenings, and live in a Merchants' house.

## Read

- `CLAUDE.md`; `docs/build/i4-wave-notes.md` (How the wave works; Rulings 8 to 18; File ownership I4A; Stand-ins; Handshakes)
- `docs/spec/15-progression.md`: Ranks and Charters (Town and the redesign's rows, Eras, the rank-up moment, As built C5A trials, Trials, The end of the Village chapter)
- `docs/spec/18-eras.md`: Rules, The era moment, Data
- `docs/spec/14-challenge.md`: Telegraphing, Raid resolution, As built (C5D), One valley (P12), Difficulty dials
- `docs/spec/13-ledger.md`: Households, Population tiers; `docs/spec/20-architecture.md`: I4 contracts

## You own

The I4A paths in the wave notes: `packages/sim/src/systems/charter/**`, `systems/trials/**`, `commands/charter.ts`, a new `systems/threats/trial.ts` (and the one call into it from `threats/pressure.ts`'s booking), `systems/tiers/**`, `systems/services/**`, `systems/era/**` beyond I4.0's API, `view/era.ts`, the Town lines of the Charter view (`view/village.ts`), the wanted-variety function in `systems/market/balances.ts` (for the Merchants' wants); content: the Town Charter in `charters.ts`, `era.ts`, the Merchants row in `baskets.ts`, `townBuildings.ts`, the townhouse's `upgradesTo` in `villageBuildings.ts`, the trial's words in `seasonsChronicle.ts` and `villageText.ts`'s tier lines; tests in `packages/sim/test/{charter,trials,tiers,services,era}/`.

## You can rely on

- I4.0: `WorldState.era` and `valleyEra`; `Building.era` set at a site's creation from the valley's era; `CharterState.sealed` (the judge appends), `trialPassed` reading it; the claim of a Charter with a trial leaving the next Charter off the board (the stand-in also holds it off after the seal); `EraView` and `era.changed`; the Town Charter, the Merchants basket (with `near` and `watched`), the clinic and the Merchants' house in content; the counts the goals read (`watchMembers` new); the era gate in `meetsRequires`.
- As built: the trials machinery (`systems/trials/index.ts`: `TRIAL_KINDS`, `openTrial`, `stepTrial`, `judge`; `TrialKind` is your interface, not a contract); the raid booking (`systems/threats/pressure.ts`: `threatDay`, `raidersFor`, `bandFor`, `pickSide(state, rng)`; `ScheduledRaid` in `contracts/seasons.ts`); raids (`systems/raids/run.ts`: repelled, held, the `RaidRecord` in `threats.history`, pressure reset); P12's scout (`threats/scout.ts`, which can cut a band by two at 20:30), held places, turn-outs, homes that stay in and marks, all of which a trial raid meets as any raid; the claim and board (`commands/charter.ts`, `systems/charter/index.ts`, `countOf`), `celebrateRank` and P7B's crier; tiers (`systems/tiers/api.ts`: `nextTier` needs the basket and `merchant` in `hearth.unlocked`; `homeRoute`, `startUpgrade`, `finishUpgrade`, `checkTier`, `jobFits`, `tierShortages`, `tierProgress`); service cover (`systems/services/coverage.ts`); watched ground (`watchedDistance(state, tile, WATCHED_TONIGHT, limit)`).

## Tasks

1. **The Town Charter on the board**: the morning after the Village Charter is sealed, the next Charter opens (a County letter), and a migrated valley already sealed gets it on its first hourly pass. Remove I4.0's stand-in.
2. **The claim**: as built when every goal holds (proclamation, mood lift, `rank.up`, P7B's gathering); the lines that say "ideally together" get their solo readings where they are yours.
3. **The raid trial** (Rulings 10 and 11): a `raid` row in `TRIAL_KINDS` whose season is the one after the claim; `scheduleTrialRaid` books it on day 1 of that season for day 5 as the season's one raid (Medium, 7 raiders *tune*, x1.5 on Fierce, the side from the `threats` stream); the trial measures the raid's record once the raid is over and is judged from it; repelled seals; failed returns next season. On Peaceful (the dial read on the day), the County muster at dusk on day 5 (the Watch at the Town Hall), always weathered. The trial's letters and Chronicle lines are a winter's today: give the raid its own (the Trial panel's strings are I4G's).
4. **The seal and the era** (Ruling 12): `era` turns to `steam` with the day; `era.changed` with `EraView` (what it opened, from `era.ts`); a Chronicle entry for the chapter page ("The Age of Steam") that R3G's storybook can read; the County letter; the trial's renown as built. Nothing standing changes; the next site created is of the era. After the Town seal there is no next Charter in content (Market Town is I5): the board's state for a sealed Town is a view field I4G reads.
5. **Merchants** (Rulings 15 to 17): the tier opens at the claim; `checkTier` reads `near` (buildings standing within reach of the door) and `watched` (the door within reach of ground watched tonight); up after three days, down after four, as built; the Merchants' house as the townhouse's upgrade (brick, timber, glass; the carrier's essentials bring a home upgrade's Materials); `jobFits` lets Merchants take any job; `tierShortages` and the wanted variety read the Merchants' wants too; the missing words and the slide-back lines name Merchants (`villageText.ts` hard-codes "Settlers again").
6. **The clinic**: health cover as the herbalist's (content), and the `near` target; nothing else.
7. **The Charter view's Town lines**: the goals, `sealed`, the trial, what the era opened (for I4G).
8. **Tests**: the Town Charter goes up only after the Village seal (and for a migrated sealed valley); the claim opens only with every goal met; the trial raid is booked for day 5 of the next season as the season's one raid, telegraphed, and seals the Charter when repelled; a failed trial returns and takes nothing else; the muster seals on Peaceful; the era turns once, on the seal, and sites created after it are of the era while every older building keeps its own; a Merchants household moves up and slides back as specified, and a Merchants resident who loses a job finds another; a seat joining mid-trial reads its partner's trial and raid; a year with a sealed Town hashes the same twice (a long test).

## Acceptance criteria

- [ ] No `I4 stand-in (I4A)` marker is left.
- [ ] A headless Town (scripted from a grown Village, or I4H's fixture once it lands) claims, meets its raid on day 5 of the next season, seals on a repelled raid and turns the era once; with no Watch and no walls the trial fails and returns; on Peaceful the muster seals it.
- [ ] Merchants appear in a town that meets their wants and slide back when it stops; the home's line names what is missing.
- [ ] Every number is in content or a named constant; a year hashes the same in Node and a browser worker; the lanes test passes; typecheck, lint, both unit tiers and build pass.

## Out of scope

Drawing the era (V5A, V5B), the title card, the trial card and the Charter board on screen (I4G), steam (I4B), restyling (I4C), the advisors that prepare for the trial (I4H), the bandit chief and the other threats (wave two).

## Notes

- The 40 Craftsfolk residents may be beyond what R3's tuning reaches; measure the claim day with I4H's readings and report it. Tuning the goals is I4X's.
- `content/folk.test.ts` fails "hop", "den" and species words in content strings; `defaultSettings` puts the threat dial on Peaceful, so a test town sets `threat: 'standard'` (`test/fixtures/threat.ts`).
- The trial raid draws its side from the `threats` stream like any raid; nothing else in I4A rolls dice.
- Merchants already wear a bowler and coat on screen; the era's clothes are V5B's.
- Run it as the build and review loop, one or two rounds before the pull request.

## As built

Filled in by the cycle.
