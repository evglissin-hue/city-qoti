# P7H: Two stories that need you both: the clockmaker and the beekeeper

**Iteration**: P7 (`cycle-p7-voice-and-village.md`, its Common rules). **Model**: Fable. **Branch**: `cycle/p7h-stories` from the integration branch after P7.0. **Wave**: two, alongside P7G, P7I and P7J.

## Goal

Five storybook characters walk into the valley today: the inventor (a mouse), the merchant (a fox), the musician (a rabbit), the herbalist (a hedgehog) and the stonemason (a badger). Each writes letters, asks for four to six things, teaches a corner of the game and leaves something behind. When this track is done, two more come once the valley is a Village, and every step of theirs is written for the two of you: one part for the Hearth and one for the Ledger, in the same step.

- **The clockmaker** is precise, punctual and quietly anxious about everyone else's timekeeping. Their story ends with the town hall's bell chiming the valley's whole tune (P7D's chime), not just its opening.
- **The beekeeper** is slow, sweet and gently philosophical, and talks to the bees. Their story runs through orchards, flowers and hives, and ends with honey at the market and a treat to go with it.

## What exists

- **Story arcs**: the inventor, merchant and musician in `packages/content/src/stories.ts`; the herbalist and the stonemason in their own files (`herbalist.ts`, `stonemason.ts`); the list in `content/src/index.ts`. A `StoryArc` has:
  - a character (name, species, traits, stage, bio) and an `arrival` Condition;
  - a hello letter and 4 to 6 steps, each a letter, a goal and its rewards;
  - a finale (a reward and a letter) and an optional `mastery` (R3B).
- **The system** (`packages/sim/src/systems/stories/`): a character arrives when the arrival holds and at least `STORY_VACANCIES` (1) home stands empty; then steps go one at a time, with letters through the post.
- **Species** (`packages/content/src/species.ts`): badger, fox, hedgehog, mouse, otter, rabbit and squirrel. The otter is Rook, the guide (`guide.ts`); no story uses the squirrel.
- **Bees and honey already exist**: the apiary (`seasonsBuildings.ts`, Hearth), the `hives` trade and its `keep-bees` step (`trades.ts`), `honey` as a good, the honeybee in the field guide (it needs a hive), and the Town Book's honey pages. Build on them; do not duplicate them.
- **The fingerprint** (`tools/bench/src/r1xEvents.test.ts`) compares a fixed run's events. A new unlock at the Charter goes in its `later` list, as the brazier and the dovecote did.
- **P7.0**: the stories pass gives each content arc without a row its row (step -1, `ensureStoryRows`), so your two arcs reach older valleys with no migration. **P7D**: the chime (`audio/bells.ts`) reads whether the clockmaker's story is finished. **P7E**: the town hall's clock hands keep time.

## Direction (the master's)

1. **Both lanes in every step.** Each step's goal is an `all` of a Hearth part and a Ledger part, both visible on the map. For example, the beekeeper asks for flowerbeds within a few tiles of the apiary (Hearth) and honey on a market stall (Ledger). Solo players do both parts, as with everything.
2. **The clockmaker.**
   - Their steps are about time kept well: a workshop and its metals, a market that opens on the hour, a sundial or a clock where folk gather, quiet hours. Use what exists and add decor only where a step needs a piece to see.
   - The finale: the chime plays the whole motif from then on, and something to keep, such as a street clock at the market (an unlock).
3. **The beekeeper.**
   - Their steps go through orchards, flowerbeds and a second apiary, honey made, and honey at the market.
   - The finale: a honey treat (a dish or specialty that already exists, or a new one through content) and an unlock. `mastery` of the hives trade, if R3B's rules allow it.
4. **Arrival.**
   - Both come at Village rank, staged so they do not crowd out the herbalist and the stonemason for the one empty home: for example, the beekeeper once there is an apiary, the clockmaker once a story has been finished.
   - The audit shows all seven arrive in a grown valley's run.
5. **Who they are.**
   - One is a squirrel.
   - The other is a new species, if the resident kit takes it cheaply and it reads at the far make (a mole with spectacles for the clockmaker, say). Otherwise, an existing species with a look of its own.
   - Their letters are in the house voice: warm, dry and witty, never babyish. The master reads every letter in place.

## You own

- `packages/content/src/clockmaker.ts` and `beekeeper.ts` (new files, as the herbalist's and the stonemason's are), one line each at the end of the `stories` list
- Any decor or dish their steps need (content, one line each), the new species if there is one (`species.ts` and its kit parameters), Condition codes the goals need (one line each, additive)
- Tests, the audit's story table, shots of their letters and the Storybook

Not yours: the contracts (P7.0), the chime (P7D reads the arc's state), the story system's core (an additive hook if you need one, listed in the report), the five existing arcs.

## Tasks

1. **Before**: the audit's arrivals and finishes for the five arcs (in days), and how long the one empty home is fought over.
2. The two characters, their hello letters and the first two steps of each: the **direction check**.
3. The remaining steps, the finales and the arrival staging; the looks.
4. Tests:
   - each step needs both lanes (one lane's part alone does not finish it);
   - both arcs arrive in the audit's grown village and can be finished;
   - the clockmaker's finished state is what P7D reads;
   - story state is the same for the same seed;
   - the fingerprint test passes.
5. **After**: the audit's story table again, and the letters and the Storybook in place (shots).

## Acceptance criteria

- [x] The clockmaker and the beekeeper, 4 to 6 steps each, every step needing both lanes.
- [x] Both arrive at Village rank without crowding out the others, and both can be finished (the audit shows the days).
- [x] The clockmaker's finale makes the bell chime the whole tune; the beekeeper's ends with honey at the market and a treat.
- [x] Typecheck, lint, unit tests, bench and the dead-end tests pass.

## As built (P7H, 2026-12-07)

- **The two arcs** (`packages/content/src/beekeeper.ts`, `clockmaker.ts`; two lines at the end of `stories`): Myrtle Applewhite, a squirrel, five steps, and Ansel Pendle, a mouse, four. Every goal is an `all` with a part for each lane, each a thing set down on the map, and the hint reads "The Hearth: ... The Ledger: ...". The steps are listed in `docs/spec/11-residents.md` (Story characters, As built).
- **No new species**: arrival waves weigh every entry of `content.species`, so one more changes who walks into every seeded valley. The two dress by arc instead (`storyOutfit(species, arc)`, the agents layer passes the arc from the Mirror's story views).
- **Arrivals**: the beekeeper at Village rank once bees are kept; the clockmaker at Village rank once one story is finished or the Market Square stands (the master's answer to the direction check). Each names the arcs it lets go first (`storySettled`), since the stories pass serves rows in arc id order.
- **Two rows with a tick each** (the master's answer to the direction check): `StoryStep.parts` in content (the goal stays the `all` of the parts' goals; `validate.test.ts` holds the two together), `StoryView.parts` with a done flag each, the event `story.updated` from the stories pass when a tick changes, and the Letters panel's rows.
- **Finales**: the Honey Stand and the Street Clock (decor, kits in `packages/art/src/kits/storyDecor.ts`); the clockmaker's finished row (`step >= steps` on the `clockmaker` story view) is what P7D's chime reads. Myrtle is a master beekeeper by title (`mastery: 'hives'`); an elder keeps no job, so the treat that goes with her honey is the second Treat her last step asks for, not mead of her own.
- **Condition codes**: `decorBy`, `fitted`, `storiesFinished`, `storySettled` (`systems/stories/predicates.ts`, one line each in `conditions/code.ts`).
- **The bench**: the audit prints a story table (`StoryLedger`), and its tuned runs play with a story advisor (`advisors/storyfolk.ts`, on only where a run asks: `storyfolk: true`), which reads an open step's parts and does each lane's, builds a counted building a letter asks for, and puts up a cottage for a character who has waited a day. The autoplayer's golden year (`packages/sim/test/golden/r1-year.json`) is recorded again, since two more arcs change the year it plays.
- **Tests**: `packages/sim/test/p7h/stories.test.ts` (each step waits for both lanes; arrivals staged; the finished row; the predicates; the same walk gives the same state), the content lists and the earn lines in `validate.test.ts`.
- **In the audit** (2026-12-07, four seeds for a year, hazel on through 44 days, each seed again as a newcomer pair): no dead-end flags, nothing stuck, 0 hours with two characters waiting for one home in every run. In hazel's Village run the beekeeper moves in on day 18 and finishes on day 28; the clockmaker moves in on day 16 (the merchant's story ends that day) and finishes on day 30.
