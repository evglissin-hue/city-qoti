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

Built on `cycle/i4a-town-charter` by one session as the build and review loop: the master built the Charter, the trial, the muster and the era; one executor built Merchants and the clinic from a brief, reviewed and merged. Two rounds of the player's chair, headless (the played tests below are what came of them).

**The Town Charter on the board.** `openSealedCharter` (`systems/charter/index.ts`) pins the next Charter up when the rank's Charter is sealed: the judge calls it at the seal, the hourly pass calls it for a valley sealed before the Town existed. One County letter (`charterPosted`, `charters.ts`), the goals counted at once. `systems/charter/board.ts` is a leaf (`boardWaiting`: `seal` while the claimed Charter's trial is owed, `top` when nothing follows) that the view and the system both read. The stand-in marker is gone.

**The claim** is as built (proclamation, mood lift, `rank.up`, the gathering) and now sets a trial whose season is "next" at once, so the season is counted from the day of the claim. No line of the claim's that I own says "together"; the County's "Present yourselves" letter is `lives.ts` (not this cycle's).

**The raid trial.** `TrialKind` gained `season: 'next'`, `morning`, `over`, `held` and `words` (the winter's row is untouched and plays tick for tick as before). `systems/trials/raid.ts` is the row; `systems/threats/trial.ts` books the raid (`TRIAL_RAID_DAY` 5, `TRIAL_RAIDERS` 7, x1.5 on Fierce, the side from the `threats` stream) from the one call in `threatDay`, before the pressure's own booking, so it is the season's one raid. Differences from the brief, each reversible:

- **Judged within the hour the raid is over**, not the next 00:08. In the played run the gang left after 01:00 on day 6; a daily judge sealed the Charter a day late, after the day 6 festival. The trials system ticks hourly at eight past: the day's step at 00:08, and otherwise one comparison unless a raid trial runs.
- **The booking catches up.** Day 1 is the rule; a valley whose dial left Peaceful later is booked on any morning before day 5, with the signs out at once (never later than the evening before).
- **The Peaceful dial is read once**, at 00:08 on day 5, and saved in `trial.measured` (`muster`), so both seats agree; a raid booked for that dusk is called off. The muster is real in the sim: a schedule override (`systems/trials/muster.ts`, one registry line in `residents/overrides.ts`, priority 45) stands the Watch in a row in front of the Town Hall from 17:00 to 20:00. It holds with no Watch at all.
- **A season with nothing to judge** (no raid could be telegraphed and no muster was called) sets the trial again for the next season with a letter, and counts nothing against the town. A trial set again mid-season waits for the next one when the season has no room for it (the raid day is here, or the season's raid has already come), so it is never judged from a raid that came before it was set.
- **Words**: the Chronicle lines are written under the existing `trial-passed` and `trial-failed` kinds with the raid's own lines (`raidTrial`, `seasonsChronicle.ts`), chosen by the day, so the storybook's reader of `trial-passed` keeps working and the seal rolls no dice. The trial's blurb no longer says "next season" (it is shown all through the trial).

**The seal and the era.** `systems/era/turn.ts`: `ERA_AT_SEAL` (town to steam), `turnEra` (once; the `era-began` Chronicle entry opens with the chapter's title; `era.changed` with `EraView`; the era's letter is the County's letter for the seal). After the Town's seal the board is bare with `CharterView.waiting: 'top'`.

**Merchants and the clinic** (the executor's piece). `checkTier` reads `near` (doors of built buildings, squared integer distance, worked out once a pass in `TierContext.doors`) and `watched` (`watchedDistance` against `WATCHED_TONIGHT`), aspiring and staying. The townhouse `upgradesTo` the Merchants' house (12 brick, 6 timber, 4 glass). `jobFits` lets Merchants and above take any job. `tierShortages` reads every open tier's wants (unchanged while `merchant` is locked). `wantedVariety` already read every open tier: no change, a test holds it. Words: "{tier} again", "{to}", a home line per tier, the clinic, school and watched lines. The clinic needed no code: a test holds its cover.

**The Charter view** (two additive contract members, their own commit): `CharterView.sealed` is now filled, `waiting` and `era` are new.

**Found in play, and ruled (Ruling 49).** As raids stood, seven raiders were not repelled by the Watch standing at the doors: a member walked out to intercept within 8 tiles, the gang ran past, and a raider at a door with no member beside it looted that tick. The master ruled that a posted Watch member holds its door, and this cycle made the change in `systems/raids/run.ts` (no one's in the wave): two members to each guard point (`POST_HOLDERS`), counted off among the members who crew no tower, meet a raider who comes within 2 tiles of the point (`POST_REACH`) and walk no farther; the rest intercept as before; a guard point set on a building means its door front. `TRIAL_RAIDERS` stays 7. Played on the test Village, the same runs before and after (units stolen, raiders captured):

| Raid | Before | After |
|---|---|---|
| Village raid of 6 on the threat fixture (Watch posted at storehouse A and a stall, palisade, tower, lanterns) | 40, 1, not repelled | 32, 2, not repelled (the two stores its posture does not cover are robbed) |
| The same with no posture set | 48, 0, not repelled | 32, 2, not repelled |
| Trial of 7: a Watch of 6 posted on the three richest doors, lanterns lit | 56, 0, failed | 0, 3, repelled, sealed |
| The same without the fixture's watchtower (all six at the doors) | 56, 0, failed | 0, 7, repelled, sealed |
| Trial of 7: a Watch of 6, no posture set, lanterns lit | 56, 0, failed | 24, 4, repelled, sealed |
| Trial of 7: a Watch of 18 posted, bell and lanterns | 56, 0, failed | 0, 7, repelled, sealed |
| Trial of 7: a watchtower beside each of the three doors, Watch of 10 | 8, 4, repelled, sealed | 0, 5, repelled, sealed |

The trade-off, recorded in the wave notes: with two holders to a point a small Watch has nobody left to intercept, so a held square (P12A) now turns back only raiders something else has already shaken; in the bench's holding raid the two raiders for the square's store are captured at the door (0 turned back, 2 captured, where 2 were turned back), with the same 32 goods taken and nothing lost from holding doors (it was 16). One holder to a point was measured and set aside: the trial's seven then take 24 from a Watch of 6, and the square still turns nobody back.

The trial's blurb and the County's letters say what holds a door (a Watch member posted at it, a watchtower beside it, lanterns lit). The 40 Craftsfolk goal was not measured here (I4H's readings).

**Handshakes for others.** I4G: after the Town claim the trial slot holds the Town's trial, so `ui/chapter.ts`'s `chapterDone` (it reads `trial.status` for the Village) goes false; read `CharterView.sealed`. The muster has no inspector on screen (a view-only walker would be the client's). `TRIAL_RAID_DAY` and `TRIAL_RAIDERS` are exported from the sim.

**Edits outside the owned paths**: `systems/residents/overrides.ts` (one registry line and its comment), `systems/threats/pressure.ts` (the one call), `contracts/views.ts` (two additive members), `packages/content/src/index.ts` (the `eraBegan` registry line and two exports), `packages/content/src/streetNames.ts` (`merchant-house` in `homeDefs`), `packages/sim/src/index.ts` (one export line), `packages/content/src/hearth.test.ts` (the `era-began` kind's params), `packages/sim/test/saves/version-13.test.ts` (it asserted the stand-in: a sealed valley now gets the Town Charter on its first pass), `packages/sim/test/carrier/inert.snapshot.json` (re-recorded for the same rule: with the board set back to bare the six hashes were the old ones), `systems/raids/run.ts` with `test/raids/post.test.ts` and one assertion in `test/threats/watch.test.ts` (Ruling 49), and `tools/bench/src/raids.bench.ts` (I4H's file, on the master's word: the holding raid signs its Watch on, and holds that the raiders sent for the square's store leave with nothing, turned back or captured, and that nothing is lost from holding doors).

**Checks**: see the pull request.
