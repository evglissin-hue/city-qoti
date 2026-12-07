# P7B report: the big moments

Reports by file (the round brief's Common rules), newest last.

## Direction check (2026-12-07)

Branch `cycle/p7b-big-moments`, from the integration branch at `431d82e6` (P7.0 as built).

### Before

Shots from the grown fixture (summer, day 3), at the town hall (129, 92), the purple roof with the belfry: `docs/build/screenshots/p7b-before-*.jpg` (`apps/client/e2e/p7b-shots.mjs`, `QOTI_PREFIX=p7b-before`).

- `day-mid`, `day-close`, `dusk-mid`, `dusk-close`: the hall on the Charter's day looks like any other day. Nobody comes, nothing goes up.
- `day-card`: the card as it is (the County's line, the unlocks, "Hang the bunting"), opened at the claim with the synth chord.
- `title`: the painted title, silent.

### The prompts (for the master, first)

Every piece is Music v2.5, instrumental, with M1's anchor (`old-afternoon-bright`, node `gzLpEWn57iGmQUvYWWk9`) as the audio reference, one take each. Every prompt ends with M1's line: "Warm, intimate acoustic recording, natural and unpolished, no vocals, no modern drums or synths. Ends on a clean final chord that rings out, no fade-out."

The stingers share one key family (D major and its neighbors) and the same band, so a fanfare that lands over the end of another moment still sounds like the valley's players. None of them opens with silence: the band is already playing on the first beat (the engine cuts `lead` anyway, but a slow fade-in reads as late).

| id | kind | length asked | stands for | prompt (before the common ending) |
|---|---|---|---|---|
| `title-theme` | theme | 90 s | The title: the valley before you go in. Loops with a 20 s rest. | "A warm, stately folk overture for a storybook valley, played by a small village band. It opens with harp and a wooden recorder alone stating a simple, hummable melody, then fiddle takes the tune over lute and nylon guitar, plucked double bass and a brushed frame drum join, and the whole band plays it together a second time, broader and fuller, with hammered dulcimer sparkling above. 88 bpm in 4/4, in D major, with a short gentle bridge in B minor before the last statement. Grand but homely, like a whole village standing at its door on a fine morning." |
| `stinger-charter` | stinger | 12 s | The Village Charter claimed: the biggest. | "A short, proud village fanfare by a small folk band: a bright rising call on fiddle and tin whistle together, answered by the whole band (lute, nylon guitar, hammered dulcimer, plucked double bass), a bodhran roll and a big held final chord in D major. 96 bpm. Joyful and ceremonial, like bunting going up, over in twelve seconds." |
| `stinger-pattern` | stinger | 7 s | A pattern found: a small "aha". | "A short, delighted folk flourish: hammered dulcimer and harp playing a quick rising arpeggio, answered by a two-note wooden recorder phrase, landing on a warm major chord on lute, in G major. Curious and pleased, over in seven seconds." |
| `stinger-master` | stinger | 8 s | A master arrives: someone of note in town. | "A short, dignified folk welcome: a fiddle playing a stately four-note greeting over lute and plucked double bass, a light frame drum tap on the last beat, ending on a full A major chord. Respectful and warm, like a nod and a doffed cap, over in eight seconds." |
| `stinger-season` | stinger | 8 s | A new season turns. | "A short, gentle folk turn of the page: harp and wooden flute playing a lilting rising phrase in 6/8 over soft nylon guitar, settling on a bright D major chord. Fresh and hopeful, like a window opened on a new morning, over in eight seconds." |
| `stinger-project` | stinger | 9 s | A Village project finished (P7I). | "A short, hearty folk band cheer: fiddle and tin whistle playing a bouncy three-bar tune over strummed guitar, plucked double bass and a frame drum, ending with two stamped beats and a held final G major chord. Proud and a little rowdy, like the last nail going in, over in nine seconds." |
| `stinger-rosette` | stinger | 7 s | A rosette at the County Show (P7J). | "A short, cheerful folk prize flourish: tin whistle and fiddle playing a quick bright trill and a rising run over strummed lute, a tambourine shake, ending on a clean D major chord. Pleased as punch, over in seven seconds." |

About 1,350 credits for the theme and 765 for the six stingers (51 s), so about 2,100 and 2.35 min of music downloads, inside the brief's 2,200 and 2.5 min. The gates: P7.0's `theme` and `stinger` kinds (length, -17.7 LUFS, true peak, no clipping, a clean end).

Ids: `stinger-*` files under `/audio/music/old/`, each with its `stinger` field set to the moment (`charter`, `pattern`, `master`, `season`, `project`, `rosette`); `title-theme` under the same folder (era `old`), kind `theme`.

### What I will build

1. **The proclamation** (`render/proclamation.ts`, a pose provider at priority 5, between the festival and the moments; `render/layers/proclamation.ts` for the bunting). Planned from the latest `rank-up` Chronicle entry's tick, its id and the Mirror's tiles through `hash2`, so both seats plan the same crowd:
   - **Who**: residents (not babies) whose home is within 30 tiles of the town hall, up to 28 of them, picked by a hash of the entry. A crier (the eldest adult, ties by id) stands on the hall's step with the paper, reading; the rest stand in rows in an arc before the door, facing it, and clap, with a hop now and then for the first half hour.
   - **When**: from the claim for two game hours (40 s at 1x), and never past 21:00, the evening round's close. A claim between 21:00 and 06:00 is read out at 08:00 the next morning instead. Residents indoors come out of their own doors (extra figures); those outdoors walk from where they are. They walk a little brisker than a wedding guest.
   - **Bunting**: from the hall's front out along the roads that meet it, a breadth-first walk of the road tiles up to 16 tiles each way, strung post to post across the street every two tiles in a zigzag, at most 28 spans, plus a string across the hall's front. Up from the claim to the end of the next day. One merged mesh, rebuilt only when it comes or goes.
   - **Sound**: the bell from the hall (`cueAt('bell', ...)`, the recorded shot; P7D's chime replaces it when it lands) and `stinger('charter')`.
2. **The card's timing**: on `change.rankUp` the session plays the bell and the stinger and opens the card when `stinger()`'s seconds are up, or at once on any click or key. With no engine yet (no gesture) or the cue fallback, it opens at once, as today. The card gains "Go and look" (the camera glides to the gathering and the card closes); "Hang the bunting" stays.
3. **The title theme** (`app/title/theme.ts`, and a title path in `audio/install.ts` that shares one `AudioContext` with the valley): on the first gesture on the title, if music is audible, it fetches and plays `title-theme` at the saved music volume, with a 20 s rest between plays; when a valley opens it fades out over 3 s, and since the context is already running the valley's engine starts at once (no second gesture), so its first piece or gap follows. Muted music: nothing is fetched or decoded. No theme in the library yet: silence, as today.
4. **The stinger calls** (`app/stingersHook.ts`, called from the session's update): a pattern found (`pattern.discovered`), a master made (`life` kind `master`), a new season (the season card's arrival), a project finished (`projectsDone` grows), a rosette (a new `show` result with a rosette). The engine already falls back to the synth cue and keeps them off the band. Two lines in `audio/cues/index.ts` (the `pattern` and `rank-up` rules) come out, since `stinger()` plays those cues itself when there is no recording; otherwise the synth chord would play under the fanfare. P7I and P7J need not call `stinger()` themselves.

Needs from the master: the seven takes; and an OK for the two-line removal in `audio/cues/index.ts`.

A sketch shot of the gathering follows in the next entry once the prototype stands.

## Direction check, the sketch (2026-12-07)

The prototype stands (`render/proclamation.ts`, `render/layers/proclamation.ts`, the debug hook `__qoti.proclaim(ago)`): `docs/build/screenshots/p7b-sketch-day-close.jpg`, `p7b-sketch-day-mid.jpg` and `p7b-sketch-dusk-close.jpg`, the grown fixture 260 ticks after a claim.

- 25 of the 28 folk find a place in sight of the crier on the hall's narrow lane (rows in an arc of about 85 degrees each side, every spot with a clear line to the step); the crier, the eldest who came, reads the paper on the step, then looks up to say the last of it. The rest clap, with a hop or a wave now and then.
- Folk walk from their own doors (or from where they stood), each at a pace that brings them in within 16 s at 1x, the far ones hurrying; the gathering lasts 2.5 game hours (50 s at 1x), and at the end they walk home and go in.
- The bunting: 28 spans on poles in a zigzag across the four streets that meet the hall, with flags a little bigger than the festival's, so the street reads at the mid camera.

Changed from the first part: the gathering is 2.5 game hours, not 2 (the walk there and back fits); homes within 24 tiles, the nearer more likely to come.

## Done (2026-12-07)

Everything in the brief is built and on the branch; the recordings are the master's to make (the prompts are in the direction check above). Until they land, every stinger plays its synth cue and the title stays silent, exactly as before, and the card opens at once.

### What is built

- **The proclamation** (`render/proclamation.ts`, `render/layers/proclamation.ts`): the gathering and the bunting from the `rank-up` Chronicle entry, the same on both seats. See the As built section at the end of the brief for the numbers.
- **The card** (`ui/panels/RankUp.tsx`, `app/stingersHook.ts`): the hall's bell (the recorded `bell` shot from the hall, softly, until P7D's chime), the `charter` stinger, the card as its final chord lands (two seconds before its end, at most 10 s after the claim) or on any click or key, and "Go and look".
- **The stingers**: season, pattern, master, project and rosette (`app/stingersHook.ts`), never on a full load. The `pattern` and `rank-up` cue rules came out of `audio/cues/index.ts` (the fallback plays them), so the synth chord never sounds under a fanfare.
- **The title theme** (`app/title/theme.ts`, the title path in `audio/install.ts`).

### Checks

- `npm run typecheck`, `npm run lint`, `npm run build`: pass.
- Unit tests: the client project, 200 files and 1,799 tests, pass. New: `render/proclamation.test.ts` (11: the window, both seats alike in either arrival order, everyone in sight on open ground, poles on the road, the bunting through the next day, the gathering cleared by 21:00 and by its end, the provider's rank, a forced claim that comes and goes), `app/stingersHook.test.ts` (6: each moment once, none on a full load, a rosette from third place, the card waits for the fanfare, opens on a click, opens at once on the cue), `app/title/theme.test.ts` (7: only after a gesture, nothing woken or fetched while muted or with no theme listed, unmuting starts it, the 20 s rest, the 3 s fade and the engine told to wait, nothing after the title has gone). "No stinger over the band" is P7.0's `stingerWay` (its tests).
- End to end, one at a time: `p7b-proclamation` (new: a claim gathers the village with bunting, the card's "Go and look" glides the camera there and closes it) 1 of 1; `audio` 4 of 4 (it now keeps its "nothing until a gesture in the valley" check only while no theme is listed); `r1c-title` 1 of 1; `p3d-menu` 5 of 6 in a run with the others, its sixth ("Continue opens the most recent valley...") then passed alone in 48 s, a slow run, not this change.

### Cost of the gathering and the bunting

The grown fixture at the gathering's camera (14 tiles out), 260 ticks after a claim, against the same camera without one (`apps/client/e2e/p7b-perf.mjs`, swiftshader):

| | draws | triangles | agents layer | bunting |
|---|---|---|---|---|
| Low, before | 129 | 355,286 | 4,702 | 0 |
| Low, during | 141 (+9%) | 381,573 (+7%) | 26,273 | 4,396 |
| Medium, before | 193 | 1,063,143 | 4,738 | 0 |
| Medium, during | 207 (+7%) | 1,076,623 (+1%) | 27,313 | 4,396 |

The bunting is one draw and 4.4k triangles for its day and a half; the rest is 25 more figures on screen (the crowd) for the gathering's 50 s at 1x. Both inside P6's budgets (Low within 10%, Medium within 15%, far under 300 draws and 3 M triangles). The bunting rebuilds only when it goes up or comes down; the agents layer asks for frames only while folk move, as it does for any walker.

### Shots

`docs/build/screenshots/p7b-after-*.jpg`: by day (`day-mid`, `day-close`, `day-walk` 70 ticks in, `day-card` with "Go and look") and at dusk (`dusk-mid`, `dusk-close`); the `p7b-before-*` set from the same cameras.

### Listening log

Not possible yet: the theme and the stingers have no recordings. With them merged, the log to take is the title from the first click into a new hamlet (`__qoti.audio.playing()` before the click, after it, at the valley's opening, 3 s later), and a forced claim's stinger. I will take it when the master's takes land, if the master wants it from me.

### Left and notes for the master

- The seven takes (the prompts above). When the theme lands, `audio.spec.ts` takes its other branch (the title's click wakes the context, the valley's engine starts on its own after the fade); I have not been able to run that branch.
- P7D: the bell call is in `announceRankUp` (`app/stingersHook.ts`, one `cueAt('bell', ...)` line) for the chime to take.
- P7I and P7J: their moments play `project` and `rosette` from here, off `projectsDone` and `show`; they should not call `stinger()` themselves.
- A claim between 21:00 and 06:00 is read out at 08:00 the next morning: the card, the bell and the fanfare come at the claim, the crowd in the morning (the bunting is up from the claim).

## The master's answers, applied (2026-12-07)

- `stinger-charter`'s prompt drops "and a bell ringing" (the hall's own bell plays with it); the table above is updated.
- The card opens as the fanfare's final chord lands: two seconds before `stinger()`'s seconds are up, never more than 10 s after the claim (`cardWait` in `app/stingersHook.ts`, tested), at once on a click or key, and at once with the cue fallback.
- Built and tested against the cue fallback and a fake stinger (the unit tests' `stinger()` returning seconds); the listening log waits for the takes.
