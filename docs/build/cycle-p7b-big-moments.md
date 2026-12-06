# P7B: The big moments: the proclamation, the title theme, the fanfares

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Opus. **Branch**: `cycle/p7b-big-moments` from the integration branch after P7.0. **Wave**: one, alongside P7A and P7C to P7F.

## Goal

The game's peak moment is a card. When the Village Charter is claimed, a modal opens with bunting drawn on it, a synth chord plays, and the village itself does nothing (the fireworks come at 21:00 the evening after, and only with both seats in). The title screen is silent. When this track is done, claiming a Charter turns the village out: folk walk to the town hall, bunting goes up along the main street, the bell rings and the band plays a fanfare, and then the card opens. The title has its own theme, played by the same folk band, which hands over to the valley's music when you go in. The other big moments (a pattern found, a master arriving, a new season, a project finished, a rosette) each get a short fanfare.

## What exists

- **The rank-up**: `charter.claim` (`packages/sim/src/commands/charter.ts`) calls `celebrateRank` and emits `rank.up`; the mirror turns it into `change.rankUp` (`state/mirror.ts`), `session.ts` sets `ui.rankUp`, and `ui/panels/RankUp.tsx` shows the card (swaying bunting, the proclamation, "Now open to you both", "Hang the bunting"). The `rank-up` cue is a tuned synth chord run with a 3 s duck. The fireworks are a together moment (`systems/festivals/together.ts`, `render/layers/festivalFx.ts`) at 21:00 the evening after, both seats connected. A `rank-up` Chronicle entry carries the tick.
- **Staging tools**: pose providers (`render/poseProviders.ts`: festival, moments and doings, by priority), the festival's gathering and bunting (`render/festivalGround.ts`, `render/festivalPoses.ts`), P5G's moments for the pattern (`render/moments.ts`). Every hamlet has a town hall (`town-hall` in `START_BUILDINGS`), whose kit has a belfry and bell (`packages/art/src/kits/buildings.ts`).
- **The title** (`app/Title.tsx`, `app/title/*`): a painted valley, then a live backdrop (`backdrop.ts`: "no room, no tools, no audio"). Audio is installed only in a session (`session.ts`, `audio/install.ts`, which holds the first-gesture hook).
- **P7.0**: `stinger(id)` (`charter`, `pattern`, `master`, `season`, `project`, `rosette`), the duck stack, the `theme` and `stinger` kinds.

## Direction (the master's)

1. **The proclamation.** When `change.rankUp` arrives, the village turns out on the day itself, solo or together: residents within a walk of the town hall leave their doings and gather before it (a pose provider above doings, derived from the `rank-up` Chronicle entry's tick and seeded, so both seats see the same crowd); bunting runs from the town hall along its streets and stays through the next day; the town hall's bell rings (P7D's chime has the call; until it lands, the recorded `bell` shot, softly) and the `charter` stinger plays. The card opens as the fanfare ends, or at once on any click. The card gains "Go and look": the camera glides to the gathering. The evening-after fireworks stay as they are.
2. **The title theme.** About 90 s, the M1 band with the anchor as audio reference, grander and warmer than an everyday piece, ending on a clean chord. It starts on the title at the first gesture (the browser's autoplay rule), at the saved music volume, loops with a 20 s rest, and fades out over 3 s when a valley opens, so the valley's first piece or gap follows. Muted when the player has muted music.
3. **The fanfares.** Six stingers of 6 to 12 s by the same band: the Charter (the biggest), a pattern found, a master arrives, a new season, a project finished (P7I), a rosette (P7J). Each plays with its card or letter, through `stinger()`. The tuned synth cue stays for small feedback and as the fallback. A stinger never plays over the festival band.
4. **Text**: the card's lines stay warm and dry; "Go and look" or better.

## You own

- `ui/panels/RankUp.tsx` and its styles; a proclamation module (`render/proclamation.ts`) with its pose provider (one registry line) and bunting
- The title's music (`app/title/*`, a title path in `audio/install.ts` that does not start the session engine)
- The stinger calls where their moments happen (the pattern, master, season cards and letters), tests
- The prompts for the theme and the six stingers (in the report)

Not yours: the engine and the stinger player (the master's), the bell's chime (P7D), the fireworks' timing, the sim's rank-up.

## Tasks

1. **Before**: a Village Charter claim in the `grown` fixture or a debug claim, by day and at dusk; the title.
2. **Prompts** for the theme and stingers (report): the **direction check**, with a sketch of the proclamation (a shot or two). The master generates these first.
3. The proclamation, the card's timing and "Go and look"; the title's theme; the stinger calls.
4. Tests: the gathering is the same on both seats for one Chronicle tick; it clears by the evening round; bunting stays a day; the card waits for the fanfare but opens on a click; the theme starts only after a gesture and stops when a valley opens; no stinger over the band; the title path costs nothing when muted.
5. **After**: shots of the proclamation by day and dusk, a listening log of the title into a new hamlet, the cost of the gathering and bunting (Low and Medium).

## Acceptance criteria

- [ ] Claiming a Charter gathers the village at the town hall with bunting, bell and fanfare, both seats alike, then the card.
- [ ] The title plays its theme from the first gesture and hands over to the valley's music.
- [ ] Six stingers play on their moments, never over the festival band; the synth cue is the fallback.
- [ ] Medium and Low budgets hold; typecheck, lint, unit tests and the e2e specs for the title and the rank-up pass.
