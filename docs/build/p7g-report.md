# P7G report: wishes, more and rotating

Branch `cycle/p7g-wishes`. Newest section last.

## Before (task 1)

The audit's Village run played longer than its usual 44 days so that a whole year of a grown village is in it: hazel, 68 days (to the end of year 3; a Village from about day 30, 115 residents at the end). `AUDIT_ONLY=village AUDIT_VILLAGE_DAYS=68 npm run audit -w @qoti/bench` (the audit's wish table now counts offers by season; about 70 seconds).

```
template                      offered granted expired impossible
a-garden-plot                      41       6      31          0
a-well-closer                      15       7       5          0
flowers-on-the-lane                 3       2       1          0
fresh-fish                          6       3       3          0
lantern-on-my-way-home              9       3       5          0
quiet-please                        5       0       5          0
river-bench                         5       2       2          0
somewhere-to-sit                   20      18       2          0
tree-by-my-window                   5       3       2          0
```

```
template                      spring summer autumn winter
a-garden-plot                     12     10     11      8
a-well-closer                      3      4      3      5
flowers-on-the-lane                2      1      0      0
fresh-fish                         0      4      2      0
lantern-on-my-way-home             2      2      3      2
quiet-please                       2      2      0      1
river-bench                        0      1      1      3
somewhere-to-sit                   7      4      5      4
tree-by-my-window                  0      2      2      1
distinct templates                 6      9      7      7
```

- Nine of the thirteen were heard in 68 days. The garden plot was asked for 41 times (31 let go), somewhere to sit 20 times. Six to nine distinct templates a season.
- Never heard: a proper path, a second well, a bakery nearby, neighbors.
- 109 offered, 44 granted, 56 let go.

## Direction check (task 2)

### What is built so far

- **Ten new templates** (six Hearth, four Ledger; the rest even it out), each with `seasons` in data, and the two old checks moved to data: `neighbors` is `seasons: [spring, summer]`; `fresh-fish` is `seasons: [spring, summer, autumn]`.
- **The system** (`systems/hearth/wishes/index.ts`), all of the direction's rules in a first form:
  - A template is offered only in its seasons, and not with fewer than two days of them left. A seasonal wish's `expiresTick` is capped at its season's end, so the card counts down honestly.
  - A seasonal wish still open when its season is over leaves: `wish.expired` goes out as for any ended wish, but `stats.wishesExpired` does not count it, and there is no mood change (letting a wish go has none today either).
  - **Rest**: granted, let go or gone, the template rests town-wide for `rest` days (default 6). Orphans (the resident or the home went) do not start a rest.
  - **One open wish of a template at a time, town-wide** (it used to be one per home). This is the change that makes the repertoire turn; see the question below.
  - **Freshness**: the pick weight is the template's weight times 1 to 2, linear in days since it was last offered, double at two seasons or when it was never offered. Whole numbers throughout.
  - `state.wishMemory` is kept sorted by template id, rows made when a template is first offered.
- **Achievable**: a `shelfInReach` target (a good on a stall) is now offered only when the town holds the good or can make it (a maker stands or can be placed, or its trade could open). Honey waits for bees.
- **The audit**: the wish table by season, a `gone` column, and the audit's Hearth player answers the six new Hearth wishes (a small edit in `tools/bench/src/advisors/hearth.ts`, outside my paths but needed for the audit to meet them).

### The dry run (hazel, 68 days, same command)

```
template                      offered granted expired impossible gone
a-bird-table                        3       3       0          0    0
a-garden-plot                       9       8       1          0    0
a-lamp-at-the-well                  4       4       0          0    0
a-proper-path                       3       0       3          0    0
a-second-well                       3       2       1          0    0
a-swing                             5       4       0          0    1
a-well-closer                       7       7       0          0    0
blossom-by-the-door                 1       0       0          0    1
candles-for-the-dark                3       0       3          0    0
cider-for-the-evenings              3       2       0          0    1
flowers-on-the-lane                 2       2       0          0    0
fresh-fish                          4       1       3          0    0
honey-for-the-toast                 4       2       2          0    0
lantern-on-my-way-home              8       6       2          0    0
quiet-please                        4       0       3          0    0
river-bench                         5       1       3          0    0
shade-at-the-market                 1       1       0          0    0
skating-lantern                     3       3       0          0    0
somewhere-to-sit                    9       8       1          0    0
spring-greens                       2       2       0          0    0
tree-by-my-window                   2       1       1          0    0
```

```
template                      spring summer autumn winter
a-bird-table                       0      0      0      3
a-garden-plot                      2      2      3      2
a-lamp-at-the-well                 0      0      3      1
a-proper-path                      2      0      1      0
a-second-well                      0      2      0      1
a-swing                            3      2      0      0
a-well-closer                      3      1      2      1
blossom-by-the-door                1      0      0      0
candles-for-the-dark               0      0      3      0
cider-for-the-evenings             0      0      3      0
flowers-on-the-lane                1      1      0      0
fresh-fish                         3      1      0      0
honey-for-the-toast                0      3      1      0
lantern-on-my-way-home             2      3      1      2
quiet-please                       1      0      2      1
river-bench                        2      0      2      1
shade-at-the-market                0      1      0      0
skating-lantern                    0      0      0      3
somewhere-to-sit                   2      2      3      2
spring-greens                      2      0      0      0
tree-by-my-window                  1      0      1      0
distinct templates                13     10     12     10
```

- 21 templates heard instead of 9; 10 to 13 distinct a season instead of 6 to 9; the garden plot 9 times instead of 41.
- 85 offered (109 before), 57 granted (44), 24 let go (56), 3 gone with their season. No dead-end flags.
- Every one of the ten was granted at least once but two: `candles-for-the-dark` (offered 3 times, the audit's Ledger kept no candles on a stall those weeks) and `blossom-by-the-door` (offered once on the fifth day of spring and left with it; the audit's Hearth reached it too late).

### The lines

Placeholders as today. Seasons as written in data.

**A Bird Table** (`a-bird-table`, hearth, winter)

- {name} has noticed the sparrows looking thin. A bird table near the {place}, for the lean months.
- {name} has been putting crumbs on the windowsill, and the windowsill is losing. A bird table, please.
- The robin has taken to staring in at {name} during breakfast. A bird table would settle the matter.
- Thanks:
  - The bird table opened at dawn and was fully booked by half past. Thank you.
  - A robin, two sparrows and something round I cannot name. Breakfast has never been so well attended.
  - The birds send their thanks. They sent them loudly, and at five in the morning, but they sent them.

**A Lamp at the Well** (`a-lamp-at-the-well`, hearth, autumn, winter)

- {name} fetches water after dark these days and has twice said good evening to the bucket. A lamp at the well, please.
- The evenings have drawn in. The well has not moved, but {name} cannot prove it. A light there would help.
- {name} would like a lantern by the well. Drawing water by guesswork is hard on the shins.
- Thanks:
  - I can see the well, the bucket and my own feet. An embarrassment of riches.
  - The lamp at the well is lit, and the evening queue has turned into a small party.
  - Thank you for the light. I have stopped apologizing to the bucket.

**A Swing** (`a-swing`, hearth, spring, summer)

- {name} thinks the long evenings want a swing. Somewhere near the {place}, for anyone under ninety.
- {name} has been eyeing a sturdy branch and a length of rope. A proper swing nearby would be safer.
- {name} holds that a village is not finished until something in it goes back and forth. A swing, please.
- Thanks:
  - I had one go on the swing to test it. Then eleven more, to be thorough.
  - The swing is up and there is already a queue. I am in it.
  - Thank you for the swing. I had forgotten my feet could leave the ground on purpose.

**Blossom by the Door** (`blossom-by-the-door`, hearth, spring)

- {name} hears the cherry is out everywhere but here. A blossom tree near the {place}, please.
- {name} would like something in blossom within sight of the door. Spring is only a rumor otherwise.
- {name} has opinions about spring, and most of them involve petals. A cherry tree nearby would do it.
- Thanks:
  - Petals on the doorstep this morning. I have not swept them and I do not intend to.
  - The tree is in flower and I have been standing under it like a fool. Thank you.
  - Blossom outside, and a bee already making inquiries. Spring has been confirmed.

**Candles for the Dark** (`candles-for-the-dark`, ledger, autumn, winter)

- {name} is down to the last stub and reading faster to make up for it. Candles at the market, please.
- It is dark by supper, and {name} has been eating by smell. Some candles on a stall within reach.
- {name} would like candles at the market. The evenings are long and the furniture has corners.
- Thanks:
  - Candles on the table, and I can see my supper. It is stew. I had guessed.
  - I read two chapters after dark and barked my shin on nothing. Thank you.
  - The window is lit of an evening now. People wave. I wave back, since they can see me.

**Cider for the Evenings** (`cider-for-the-evenings`, ledger, autumn)

- The apples are in, and {name} feels strongly that some of them should be cider by now. A jug at the market, please.
- {name} likes an autumn evening with a mug of something pressed. The stalls have nothing of the kind.
- {name} has the mug, the chair and the evening. The market is to supply the cider.
- Thanks:
  - Cider at the stall. The evening went by very pleasantly, as far as I recall.
  - I had one mug on the doorstep and watched the leaves come down. Thank you.
  - The cider is excellent. I have written this letter twice to be sure of the spelling.

**Honey for the Toast** (`honey-for-the-toast`, ledger, summer, autumn)

- {name} has toast, a spoon and a gap where the honey should be. A jar at the market, please.
- {name} can hear bees all day and would like to see some results. Honey on a stall within reach.
- {name} takes honey in tea, on bread and, when nobody is looking, off the spoon. The market has none.
- Thanks:
  - Honey at the stall. I bought one jar for the house and one for the walk home.
  - The jar is already half gone and I regret nothing. Thank you.
  - I have honey on my toast and a little on my sleeve. All is well.

**Shade at the Market** (`shade-at-the-market`, hearth, summer)

- The market at noon is a frying pan. {name} would like a couple of trees there, for standing under.
- {name} bought a candle at the stall and carried home a puddle. Some shade by the market, please.
- {name} has been haggling in full sun and losing. Two trees by the market would even things up.
- Thanks:
  - I stood in the shade by the stall for an hour and bought nothing. It was wonderful.
  - Shade at the market. The cheese and I are both holding together much better.
  - Two trees, and the whole market has slowed to a stroll. Thank you.

**A Light for the Skaters** (`skating-lantern`, hearth, winter)

- {name} means to skate after supper and would rather see the ice coming. A lantern on the bank, please.
- The river is good for skating and bad for seeing. {name} would like a light by the water.
- {name} has skates, nerve and no idea where the bank ends after dark. A lantern by the river would help.
- Thanks:
  - I skated until the lantern and I were the only ones left. It kept its feet better than I did.
  - A light on the bank. I can now see exactly where I fell over, which is progress.
  - Thank you for the lantern by the river. Under it the ice looks like a ballroom floor, and I skate like a cupboard.

**Spring Greens** (`spring-greens`, ledger, spring)

- {name} has eaten from the cellar all winter and would like something that was recently alive. Greens at the market, please.
- After a winter of roots, {name} dreams in green. Fresh vegetables on a stall within reach.
- {name} would like the first greens of the year at the market, and would like to get there before the neighbors.
- Thanks:
  - Something green on my plate at last. I ate it slowly, out of respect.
  - Fresh greens at the stall. My supper crunched and I nearly wept.
  - Thank you for the vegetables. The cellar turnips and I have parted on poor terms.


Farewell lines for the digest (staged in `wishes.ts` as `wishFarewells`, not yet read by anything; see question 1):

```
  ['a-bird-table', ['the sparrows saw themselves through to spring', 'the bird table wish flew with the frost']],
  ['a-lamp-at-the-well', ['the wish for a lamp at the well left as the evenings grew light']],
  ['a-swing', ['the swing wish went in with the long evenings']],
  ['blossom-by-the-door', ['the blossom wish fell with the petals']],
  ['candles-for-the-dark', ['the candle wish went out as the days grew long']],
  ['cider-for-the-evenings', ['the cider wish went the way of the last apples']],
  ['fresh-fish', ['the fish wish was put on ice with the river']],
  ['honey-for-the-toast', ['the honey wish closed up with the hives']],
  ['neighbors', ['the wish for neighbors will keep until the roads reopen']],
  ['shade-at-the-market', ['the wish for shade cooled off with the weather']],
  ['skating-lantern', ['the skating wish went out with the thaw']],
  ['spring-greens', ['the wish for spring greens went to seed']],
```

### Questions for the master

1. **The kind word in the digest needs a contract and the digest's machinery, neither mine.** `stats.digest` holds granted wishes only and `writeDigest` counts every row as a wish come true. What I would ask for, smallest first:
   - content: `WishTemplate.gone?: string[]` (I move `wishFarewells` into it);
   - sim state: a list beside `stats.digest` for the week's departed, say `stats.digestGone: [EntityId, string][]` (a saved-shape change, so a version bump, or folded into version 10 if P7.0 can still take it);
   - `writeDigest`: one more sentence when the list has rows ("Also, the skating wish went out with the thaw."), and the entry written even in a week with no grants.
   If you would rather not touch the save: I can instead send a quiet `notify` (kind `wish`) at the moment the wish leaves, with the same line, and nothing is stored. Say which, and I will do the wishes' side.
2. **One open wish of a template town-wide**: right for the goal (nine open wishes are nine different things), but it is a rule change the brief does not name. With it and the rest, a Hamlet with five eligible templates hears fewer wishes in its first weeks. I will measure the year runs (Charter day, wishes granted by day 24) with the full set and report; if the Hamlet slows I will give the staples a shorter `rest` in data.
3. **`fresh-fish` in data** is spring to autumn. Two edges differ from the frozen-river check: it is no longer asked on winter day 1 (the river freezes on day 2), and it can be asked on spring day 1 (the thaw comes that night). An open fish wish now leaves when winter begins. I updated the old tests to say so; tell me if you want the frozen check kept beside the season.
4. **Lanes**: the tavern, bath house and school are shared buildings. I plan to give the tavern wishes to the Hearth and the bath house, school and herbalist to the Ledger, to keep the halves even.

### Next (task 3 onward, not waiting)

About fifteen more templates: a winter fire (brazier), a dovecote, somewhere to hear the fiddle (tavern), a seat outside the tavern in summer, apples by the door, an apiary, a hedge, two lanterns by the door in winter; cloth, fruit, cheese, firewood and bread on the stalls; a hot bath, the school, the herbalist, a market nearer home. Then the tests, the docs and the After table.

## Done report (tasks 3 to 5)

### What is built

- **Twenty-six new templates, thirty-nine in all**, fourteen for the Hearth and twelve for the Ledger. Seasonal: spring 6, summer 6, autumn 11, winter 10 (a template in two seasons counts in both); four for any season (a dovecote, a bit of hedge, cheese on the stall, a market nearer home). The sixteen since the direction check: A Dovecote, A Bit of Hedge, A Hot Bath, A Rain Barrel, A Seat Outside the Tavern, A Winter Fire, A Full Woodpile, Apples by the Door, Bees for the Garden, Cheese on the Stall, Cloth for Winter, Fruit in Season, A Market Nearer Home, Something for the Cough, Somewhere to Hear the Fiddle, A School in Walking Distance. All lines are in `packages/content/src/wishes.ts`, in id order, with the farewells in `wishFarewells` at the end of the file.
- **The rules** as in the direction check, with three changes since:
  - **The staples rest half a season** (`rest: 3` on a garden plot, flowers, somewhere to sit, a tree, and the two well wishes). With a whole season's rest for everything, the oak Village run ended at 75 residents instead of 89 and failed its growth test: a young Hamlet has little else to ask for. With three days it ends at 124.
  - **The farewell is a quiet notice** for now: when a seasonal wish leaves, a `notify` of kind `wish` at the home says its line ("The skating wish went out with the thaw."). No state, no roll spent (the phrase is picked by the wish's id). This is the fallback of question 1; the digest sentence still needs the master's contract and the digest's machinery, and `wishFarewells` is written to finish that sentence too.
  - **The Village building wishes last nine days** (a tavern, a bath house, a school, a herbalist, an apiary), and the school is asked for in autumn and winter: six days was shorter than raising one.
- **A Full Woodpile** asks for firewood put by at the wisher's own home (a new code, `pantryHolds`, one line in `conditions/code.ts`), while the town's pile is under 12. Firewood never sits on a market shelf, so the first form of this wish (firewood at the market) was a dead end and is gone.
- **The Wishes book** says what each new wish still wants in words ("a bird table within 3 steps of the home", "a well within 12 steps of the home (with a lantern within 2 steps of it)", "4 firewood put by at the home").
- **Docs**: `docs/spec/12-hearth.md` (As built, P7G), `CHANGELOG.md`, the brief's As built.

### After (task 5): hazel, 68 days, same command as Before

```
template                      offered granted expired impossible gone
a-bird-table                        3       3       0          0    0
a-dovecote                          6       5       1          0    0
a-garden-plot                       7       2       4          0    0
a-hedge                             5       0       5          0    0
a-hot-bath                          2       0       1          0    0
a-lamp-at-the-well                  3       3       0          0    0
a-proper-path                       1       1       0          0    0
a-rain-barrel                       6       3       0          0    3
a-seat-at-the-tavern                2       2       0          0    0
a-swing                             4       2       1          0    1
a-well-closer                       8       8       0          0    0
a-winter-fire                       1       1       0          0    0
apples-by-the-door                  3       2       0          0    1
bakery-nearby                       3       0       3          0    0
bees-for-the-garden                 2       0       2          0    0
blossom-by-the-door                 1       0       0          0    1
candles-for-the-dark                3       0       2          0    0
cheese-on-the-stall                 2       0       1          0    0
cloth-for-winter                    3       0       3          0    0
flowers-on-the-lane                 3       3       0          0    0
fresh-fish                          3       0       2          0    1
fruit-in-season                     2       2       0          0    0
honey-for-the-toast                 3       1       2          0    0
lantern-on-my-way-home              5       4       1          0    0
market-nearer-home                  5       1       4          0    0
quiet-please                        3       0       3          0    0
river-bench                         5       5       0          0    0
shade-at-the-market                 1       1       0          0    0
skating-lantern                     1       1       0          0    0
something-for-the-cough             3       0       1          0    1
somewhere-to-sit                   11       8       3          0    0
spring-greens                       2       2       0          0    0
the-fiddle                          2       1       0          0    0
the-school-bell                     3       0       1          0    1
tree-by-my-window                   4       2       2          0    0
```

```
template                      spring summer autumn winter
a-bird-table                       0      0      0      3
a-dovecote                         2      0      2      2
a-garden-plot                      2      1      3      1
a-hedge                            1      2      0      2
a-hot-bath                         0      0      2      0
a-lamp-at-the-well                 0      0      2      1
a-proper-path                      0      1      0      0
a-rain-barrel                      3      0      3      0
a-seat-at-the-tavern               0      2      0      0
a-swing                            2      2      0      0
a-well-closer                      3      2      2      1
a-winter-fire                      0      0      0      1
apples-by-the-door                 0      0      3      0
bakery-nearby                      0      1      0      2
bees-for-the-garden                2      0      0      0
blossom-by-the-door                1      0      0      0
candles-for-the-dark               0      0      3      0
cheese-on-the-stall                1      0      1      0
cloth-for-winter                   0      0      3      0
flowers-on-the-lane                1      1      1      0
fresh-fish                         2      0      1      0
fruit-in-season                    0      2      0      0
honey-for-the-toast                0      3      0      0
lantern-on-my-way-home             2      2      0      1
market-nearer-home                 1      2      1      1
quiet-please                       1      0      1      1
river-bench                        1      2      0      2
shade-at-the-market                0      1      0      0
skating-lantern                    0      0      0      1
something-for-the-cough            1      0      0      2
somewhere-to-sit                   3      4      1      3
spring-greens                      2      0      0      0
the-fiddle                         0      0      0      2
the-school-bell                    0      0      2      1
tree-by-my-window                  1      2      1      0
distinct templates                19     16     17     17
```

- 35 templates heard (9 before); 16 to 19 distinct a season (6 to 9 before). The garden plot 7 times (41 before).
- 121 offered, 63 granted, 42 let go, 9 gone with their season (109, 44, 56 and none before). The rest were still open at the end or dropped with a household.
- The runs differ a great deal from one change to the next (this one ends at 217 residents; the Before run at 115): the autoplayer is chaotic, so read the table for the spread of templates, not the totals.

The full audit (`npm run audit -w @qoti/bench`: four seeds for a year, the Village run of 44 days, four newcomer years), all runs summed:

```
template                      offered granted expired impossible gone
a-bird-table                       10      10       0          0    0
a-dovecote                          8       6       0          0    0
a-garden-plot                      24      18       2          0    0
a-hedge                            14       5       7          0    0
a-hot-bath                          5       0       1          0    0
a-lamp-at-the-well                  3       3       0          0    0
a-proper-path                       1       1       0          0    0
a-rain-barrel                      14      10       0          0    4
a-seat-at-the-tavern                1       1       0          0    0
a-swing                            10       8       0          0    2
a-well-closer                      14      10       3          0    0
a-winter-fire                       5       5       0          0    0
apples-by-the-door                  7       4       0          0    3
bakery-nearby                       3       0       1          0    0
bees-for-the-garden                 1       0       1          0    0
blossom-by-the-door                 2       2       0          0    0
candles-for-the-dark                9       0       8          0    0
cheese-on-the-stall                 9       3       4          0    0
cider-for-the-evenings              3       2       0          0    1
cloth-for-winter                   10       0       8          0    0
flowers-on-the-lane                14      14       0          0    0
fresh-fish                          2       0       2          0    0
fruit-in-season                     5       2       0          0    3
honey-for-the-toast                 8       2       5          0    1
lantern-on-my-way-home              9       6       2          0    0
market-nearer-home                  8       3       5          0    0
neighbors                           4       2       1          0    1
quiet-please                        7       0       3          0    0
river-bench                         7       7       0          0    0
shade-at-the-market                 3       3       0          0    0
skating-lantern                     3       3       0          0    0
something-for-the-cough             5       0       0          0    1
somewhere-to-sit                   31      28       1          0    0
spring-greens                       3       1       0          0    2
the-fiddle                          4       4       0          0    0
the-school-bell                     8       0       0          0    1
tree-by-my-window                  17      11       6          0    0
```

### Never granted in the audit, and why

Every template is wished for and then granted in a unit test (`test/hearth/wishes.test.ts`, one case each). In the audit's runs these new ones were not met:

- **Cloth for Winter** (0 of 10 in the full audit): the audit's Ledger had no cloth on a stall. A weaver could open (so the wish is achievable), but the autoplayer's towns rarely have wool and a weaver together by autumn. A player answers it by getting sheep and a weaver going.
- **Candles for the Dark** (0 of 9): candles were on a market shelf on 31 of 50 sampled days of a hazel run, but not on a stall that reaches the wisher's home in the weeks it was asked. I did not trace it further; worth a look in the player's chair.
- **A School in Walking Distance** (0 of 8), **Something for the Cough** (0 of 5), **A Hot Bath** (0 of 5), **Bees for the Garden** (0 of 1): the autoplayer builds one of each where its own advisors want it, often more than a walk from the home that asked. Its Hearth now proposes one near the home (`buildNear`), but only with the materials in store and fewer than two sites open, which a busy Village seldom has. Earlier dry runs granted the bath, the herbalist and the bees once each.
- **A Full Woodpile**: never offered in any run. It is asked only while the town holds under 12 firewood in autumn, and I take it the audit's towns never ran that low (not checked run by run). It is a wish for towns that let the pile run down.
- Of the old thirteen, `quiet-please` and `bakery-nearby` were never granted before either.

### Checks

- Typecheck: pass. Unit tests: 5116 passed, 3 skipped (the whole suite, `npm test`). Lint: pass. Build: pass. Bench: fails in this container on timing budgets, see below.
- **Bench (`npm run bench`) exits 1 here, on budgets no wish code runs in.** Two runs on this branch: `r1 carrier day` 0.66 and 0.68 ms (budget 0.5), `r3 specialized day` 0.80 and 0.84 ms (budget 0.5), `lots after a stroke` 8.8 and 7.4 ms (budget 6). One run of the integration branch before my changes (431d82e6), same container: the carrier 0.70 ms and the specialized day 0.78 ms over budget as well, the lots stroke 4.5 ms and within it. The lots bench times the lot planner alone (`lots.bench.ts`), so I read its two misses as the shared machine (the other sessions' load), but that is a reading, not a measurement: it wants one run on a quiet machine. No bench times the wishes system itself; the morning pick now walks 39 templates instead of 13 for each resident it tries.
- New tests: `packages/sim/test/p7g/wishes.test.ts` (the repertoire's shape, seasons in data, never out of season, the two-day rule and the capped expiry, leaving without a penalty, the rest and its return, no rest for an orphan, the memory sorted, the freshness weight as written and as picked, the Village wishes held until the Charter, every target achievable in a Village, goods on a stall only when makeable, the same seed the same wishes). The two moved checks are in `test/p1/wish-dead-ends.test.ts`.
- `packages/sim/test/golden/r1-year.json` is recorded again (`npm run golden:year -w @qoti/bench`): the autoplayer's year changed with the pick rules.
- **Not passing: `npm run audit -w @qoti/bench` exits 1 on one flag.** hazel/village, 44 days: `treats-unsold: market-square #493 has had Treats on the shelf and visitors at 2 places in reach for 6 evenings and sold none`. On the integration branch before my changes the same run raises the same kind on `tavern #316`, which `EXPLAINED` covers by name (the thin Treats want, R3X). The town is on a different path now (133 residents at day 44, 108 before) and the outlet that shows it is the Market Square. I have not traced it through `tradePass`, so I did not add it to `EXPLAINED` (not my list): it needs either that trace or the master's call. No wish dead end, stuck command or stalled Hearth site in any run.

### Edits outside my paths

- `tools/bench/src/advisors/hearth.ts`: the audit's Hearth answers the new Hearth wishes (decor, and `buildNear` for the Village buildings), and holds the new ones while the treasury is below zero (willow's Village run went into lean times on day 40 when it bought extras in the red).
- `tools/bench/src/audit.ts`: the wish table by season, the `gone` column, `AUDIT_ONLY=village`.
- `packages/sim/src/conditions/code.ts`: one line, `pantryHolds`.
- `packages/content/src/index.ts`: the registry lines and the `wishFarewells` export. `packages/content/src/validate.test.ts`: the count (39).
- `packages/sim/test/golden/r1-year.json`: recorded again.

### Still open, for the master

1. The digest sentence (question 1 of the direction check). The notice stands in until you say.
2. The `treats-unsold` flag above, and a bench run on a quiet machine.
3. One open wish of a template town-wide, and `fresh-fish` leaving at winter (questions 2 and 3), if you want either otherwise.
4. Reading the lines in place: thirty-nine templates' worth is in `wishes.ts`; the ten of the direction check are quoted above as they stand (one farewell changed a word: the bird table wish "flew off with the frost").

## After the master's answers (01:45 UTC)

1. **The kind word is in the digest now**, and the notice is gone. The pieces, each as asked:
   - content `types.ts`: `WishTemplate.gone?: string[]` (additive). `wishFarewells` is moved into it (one `gone` list on each of the 24 seasonal templates) and its export removed.
   - content `chronicle.ts`: two phrase tables in `chroniclePhrases`, `digestGone` (the sentence after a week's granted wishes: "Meanwhile, {gone}.", "Elsewhere, {gone}.", "And, for the record, {gone}.") and `digestGoneOnly` (the whole entry in a week with no grants: "A quiet week for wishes in {town}. For the record, {gone}." and two more). New lines for you to read in place.
   - sim contracts `hamlet.ts`: `TownStats.digestGone: [EntityId, string][]`. A new game starts it empty (`state/hamlet.ts`); `migrate9to10` adds it empty to the stats where absent and reads no system code or content.
   - `packages/sim/test/p7-0/saves.test.ts`: the real version 9 valley has no `digestGone`, lands with it empty, and nothing else changes.
   - `systems/chronicle/api.ts`: two additive `ChronicleParams` fields, `lines` (variants to use instead of the kind's own) and `after` (a finished sentence set after the text). I needed them to keep the entry's kind `wishes-digest`, so the client's Chronicle labels it as it does today with no client change.
   - `systems/chronicle/index.ts`, `writeDigest`: names up to three departed wishes (one word for two of the same template), written even with no grants, and empties the list.
   - Tests in `test/p7g/wishes.test.ts` (the kind word in the digest, three cases).
   - Saved shape: version 10 still, as you said. A version 10 save written before this commit (only on the integration branch) has no `digestGone`; `migrate9to10` does not run on it, so `writeDigest` would throw on such a save. Say if you want a guard.
2. One open wish town-wide: kept. The staples rest three days (the oak Village run, above). The year runs after the change, from the full audit: willow 83 residents at day 24, hazel 73, oak 46, birch 48, all at Village rank. I did not record the Charter day or wishes granted by day 24 for each seed against the baseline; the autoplayer's year tests (Charter by day 37, growth, no lean times) pass for all four.
3. Fresh Fish: as is.
4. Lanes: as you say; that is how they stand.

Checks after this change: typecheck and lint pass; the sim and content suites pass (2260 tests); the golden year replays unchanged (so the autoplayer's runs are as they were, and I did not rerun the long bench tests, the audit or the build); the audit's own test passes. The two items not passing above (the `treats-unsold` flag, bench's timing budgets here) stand as they were.
