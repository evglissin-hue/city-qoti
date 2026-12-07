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
