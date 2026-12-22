# 18. Eras

As the town climbs the ranks it moves through three eras (P44): the Old Age, the Age of Steam and the Bright Age. Each era brings a look, its machines and new rules in both lanes, and the older eras stay standing beside the new. It stays cozy throughout: the Bright Age stops around the 1950s, and the valley never becomes a modern metropolis.

Agreed by the owner (2026-11-01) and Kat (2026-11-02), with P44, P45 and P50 amended to match (`01-principles.md`). Each era's look follows the visual direction in `17-presentation.md`. Era state and the Age of Steam land with I4 Town, the Bright Age with I5; V1 only reserves the data.

**The redesign (owner, 2026-11-10)**: an era brings decisions, never chains (`13-ledger.md`, The five rules). Where this doc says a production method, read a specialized building with a reach. The visual iterations were renumbered the same day: the Age of Steam kit is V5 (was V3) and the Bright Age kit V6 (was V4) (`30-roadmap.md`).

## The three eras

| Era | Ranks | Lands | Feels like | Look |
|---|---|---|---|---|
| Old Age | Hamlet, Village | today | a storybook late medieval market village | thatch, timber frames, plaster, wattle, dry stone, oil lanterns, wells, dirt lanes and the first cobbles |
| Age of Steam | Town, Market Town | I4 | a picture-book canal town of the 1800s | brick, slate, mansards, glass, ironwork, canals and barges, gas lamps, chimney stacks |
| Bright Age | City | I5 | storybook modern of the 1920s to 1950s (think *Kiki's Delivery Service*) | stucco in soft colors, art deco touches, electric street lights, tram wires, a railway station, cafes with awnings |

**Old Age**: what the game is today. Ledger: work by hand and by water (the Water Wheel), porters, carts and wheelbarrows. Hearth: wells, greens, kitchen gardens and lantern walks. Challenge: bandit gangs, winter wolves, the great owl (`14-challenge.md`).

**Age of Steam** [I4]:

- Ledger: steam as a production method beside hand and water (more output, needs coal, makes smoke); coal from a pit or by barge; canals, barges and the River Dock as the freight network; the horse tram; the Printing Press and Glassworks; factory rows with shifts. **Smoke** is a Charm cost that drifts downwind, so where industry goes is a real argument between the lanes (P2).
  - *From the redesign*: steam arrives as specialized buildings. A steam mill lets more workshops of one kind set up in its reach and works through a frozen winter; it burns coal, which joins Fuel as the one new raw good, from a pit on a deposit or by barge; and it makes smoke. Factory rows are a district policy (a mill quarter may work late). Smoke lowers charm downwind and with it the draw of every place there, so from R2 it costs evenings, which is a sharper argument than before.
  - *As built (I4B, wave one)*: the **steam mill** is an engine house that stands within 6 tiles of a windmill or sawmill (the `mill` site rule, refusal `NEEDS_MILL`) at Town rank once the **Steam Engine** is in (the Age of Steam and 20 brick fired by the Brickworks since the era turned, a notebook bar counting it, and brick counted as short until then, so the kilns always get hands). Engines in id order each drive the nearest mill no earlier engine took (ties by id): one mill an engine. It burns one coal a day of work (a six-hour stoking, at most one a day, only with a mill to drive); the next morning's settling (00:04, after the weather) turns that burn into the day's smoke (100 for a coal), and while it ran yesterday its mill has room for two more bakers or carpenters and a driven sawmill keeps its whole count through the freeze. Without coal it rests (the inspector says why: no mill, no coal, no hands, paused) and the mill falls back to its own count. Its two stokers are kept as a food workplace's first hand is, and its coal is carried before the shops' shelves and relayed from store to store ahead of other hauls (I4X: a Town always has more jobs than hands, and the engine was the first to go without). Coal comes by the cart from Port Amberly as an essential paid from coins in hand: enough for five days of every staffed engine, which outlasts a winter's closed pass (four days at most); households never buy it. **Smoke** drifts downwind from the stack with the day's wind: along the wind for 10 tiles at strength 2 (half that in still air, a quarter more in a gale), widening by 3 tiles a side and fading to nothing, 12 noise at the stack for smoke 100, nothing upwind. Charm adds it to the noise before the muffle, so hedges, walls and grown trees beside a tile screen part of it, and through charm alone a place under the plume draws less and a home there pulls less. The settling marks the charm chunks under yesterday's and today's plumes at the longest any wind blows them; taking a works down or moving it marks its plume too. Coal pits, barges and households burning coal wait for wave two. The **Glassworks** (Town, its innovation: the Age of Steam and a Brickworks standing) stands on the river bank and makes glass from firewood; it makes no smoke in the sim. The **Printing Press** (its innovation: the Age of Steam, a library and a Sawmill) has no method: one standing is what tourism reads.
- Hearth: patterns of the era, such as a Victorian Park with a bandstand, a Shopping Arcade, a Glasshouse, a Canal Promenade; brass band Sundays; a new festival theme per season *(tune)*; waistcoats, bonnets and boaters.
- Challenge: smugglers on the canal, river raiders, a factory fire (a mill catches; pumps and a fire crew from the Watch House).

**Bright Age** [I5]:

- Ledger: electric as a production method (clean, needs a power station and wires along streets); the electric tram replaces the horse tram on the same lines; the railway and its station; a department store; a few delivery vans as ambient life only.
  - *From the redesign*: the power station is a specialized building whose reach runs along wired streets; inside it steam works may go electric and lose their smoke.
- Hearth: patterns such as a Tram Stop Cafe, a Picture House, a Lido, a Rooftop Garden; radio evenings; jazz on the bandstand; cardigans, cloche hats and bicycles.
- Challenge: gentle, written in I5 planning. Candidates: storms, floods, a runaway tram; the Watch becomes a constabulary on bicycles, and bandits retire into legend (and the Chronicle).

**Music** [M1, then I4 and I5]: each era has its own recorded soundtrack, produced with ElevenLabs and played by time of day (`17-presentation.md`, Audio). The Old Age is storybook folk (fiddle, lute, recorder, whistle, harp, a frame drum) with a folk band at the festival and musicians heard around the town in the quiet between pieces (M1). The Age of Steam is parlour piano and a brass band, for "brass band Sundays" (with I4). The Bright Age is jazz and swing, for "radio evenings" and "jazz on the bandstand" (with I5). Until an era's set lands, its ranks keep the composed music; until I4 lands the valley's era, the rank decides it (Hamlet and Village are the Old Age).

**The cozy ceiling**: no skyscrapers, no highways, no car traffic simulation (the "Not doing" list in `01-principles.md`). Streets stay human-sized: four storeys at most outside landmarks *(tune)*. A City of 2,000 woodland folk is a small, lively town, and it should look like one.

## Rules

- **Eras layer, never replace.** A building keeps the era it was built in, through upgrades and repairs. New growth and newly placed pieces use the current era. A Town therefore has an Old Age core inside Steam-era rings, the way real towns grew.
- **Restyling** (`12-hearth.md`, District styles) is the opt-in way to modernize: a district's style names its era, and builders apply it over time for paint and materials. Choosing an older era's look on purpose (a revival) is allowed and costs the same.
  *As built (V5A)*: on screen a building is drawn in its own era (`BuildingView.era`, absent in the Old Age) and its style, by the same kit in every era; a restyle never changes a footprint (a mansard sits inside the walls it replaces), and no home stands taller than four floors. How each era draws is in `17-presentation.md`, Style kit, Eras.
- **Older pieces stay buildable.** Content defs list the eras they belong to; pieces from earlier eras remain in the pickers (an oil lantern in a gas-lit town is charming), pieces from later eras appear when their era arrives.
- **No time skip.** The calendar keeps counting and residents live through the change. The anachronism is storybook license, the way Toad's motor car shares the riverbank with picnic baskets in *The Wind in the Willows*.
- **The era opens the palette, innovations bring the machines** (P41). The morning after a new era, builders know brick and slate; the first steam mill still waits for its innovation. Candidates, rows written in I4 and I5 planning: Steam Engine (Town, a coal stock and a smithy), Electric Light (City, a power station), Electric Tram (Electric Light and a tram line).
- **Every era changes how you play** (P6). An era that is only a reskin is not done: each must add at least one system or constraint per lane.

## The era moment [I4]

When the Town Charter is sealed by its weathered trial, the valley enters the Age of Steam; the City Charter's opens the Bright Age. Village and Market Town stay in their era.

- A Chronicle chapter with a title page ("The Age of Steam"), a title card across both screens, and fireworks (C5E's rank-up fireworks).
- The music changes its band: acoustic for the Old Age, a brass band joining in the Age of Steam, jazz and a radio crackle in the Bright Age (`17-presentation.md`, Audio).
- Clothing follows over the next season, a few households a day, so the change ripples through the streets instead of snapping.
- The Charter board lists what the new era opens in both lanes.
- The town's light changes color: lamps of the new era burn gas, then electric, through V2's light map (`17-presentation.md`), district by district as they are restyled.

*As built (I4A)*: the seal of the Town Charter turns the era once (`systems/era/turn.ts`, `turnEra`): `WorldState.era` becomes `{ now: 'steam', since: <the day> }`, the Chronicle gains an `era-began` entry whose text opens with the chapter's title (the storybook's first page of the chapter), `era.changed` carries `EraView` (the era, the day, and what it opened by lane, from content `era.ts`), and the County's letter is the era's. Nothing standing changes; the next site laid out takes the era (`Building.era`). Which seal opens which era is `ERA_AT_SEAL` (the Town's the Age of Steam, the City's the Bright Age). The Charter view carries the same list (`CharterView.era`) for the board. The title card, the fireworks, the music and the clothes are the client's (I4G, V5B).

*As built (V5B)*: what the valley sees of the turn is the client's, drawn from the views alone (`render/eraMoment.ts`): the turn's tick is the `era-began` Chronicle entry's. Lamps take the new light at once when they are out (07:00 to 18:00), else at the next 07:00, so a seal in the small hours never recolors a lit street; that day is the moment's. At its dusk (17:00) the music turns (the Age of Steam plays the Old Age recordings until a Steam set is recorded) and the first households change clothes; from 17:00 to 23:45 the grade is warmer; at five past nine the fireworks go up on every screen, a solo valley's too, unless the evening already had a show. Clothing follows by household: each puts the era on at the dusk of its own day, one to six days after the moment (a hash of the household's id, so both seats agree): waistcoats, bonnets and boaters. A lamp burns the light of its place: its own era when the piece has one (a gas lamp burns gas anywhere), a styled district's era from the day the style is chosen (decided, 2026-12-22: the lamps do not wait for the restyle's last building), candles in an Old Town district whatever the valley burns, else the valley's. Street furniture follows the era of the building it fronts. A works' smoke is a plume from its stack, as thick as the day's smoke, leaning with the sim's wind (the client's one wind follows `WeatherView.wind`). On a band night the bandstand plays a second set from 19:00 to 22:00 under its own lanterns.

## Old Town [I4]

A Pattern Book pattern for a preserved older-era cluster *(rule written in I4 planning)*: about 6+ buildings of an earlier era than the valley's, close together and never restyled, around a gathering place (a square, a well, a fountain). Site bonus: Charm +6 *(tune)*, more visitors and tourism coins. Unlocks: heritage plaques and an old town lantern.

*As built (I4C)*: the detector (`detectors/oldTown.ts`) looks only once the era has turned. A gathering place is a well, the Market Square or a fountain; its site holds while six or more built buildings of an earlier era than the valley's stand within six tiles of it (defenses do not count) and no restyled building stands in that reach. The older buildings are the site's members, so one of seven may go and the site holds with six; a restyle of any building in reach ends it at once, and a later revival does not mend it. An old town district (`13-ledger.md`, Districts) is how a town keeps one while it grows: it grows in the Old Age and is never restyled. Guests read it as `state.hearth.sites.some((s) => s.pattern === 'old-town')`. On the evening round an Old Town is a walk past its buildings' doors, and the taverns and halls among them stay places of their own (I4X: as members of its site they were folded into one place, and the bench's grown Town had lost three taverns' rooms, names and customs to its eight Old Towns).

This is the P2 tension of the eras. The Ledger wants denser, newer rows (more homes per frontage, higher tiers, steam in the workshops); the Hearth wants to keep the old core. Redeveloping an Old Town building is always allowed, and it always breaks the site.

## Data

| What | Where | Lands |
|---|---|---|
| `Era` = `'old' \| 'steam' \| 'bright'` | `packages/content/src/types.ts` | V1.0 (reserved, additive) |
| `eras?: Era[]` on building, decor and road defs (absent means every era) | content types | V1.0 (reserved), filled in I4 |
| `StyleDef.era` | content styles | I4 |
| Valley `era`, set by the system that seals a Charter, with an `era.changed` event | sim state | I4 |
| `Building.era`, set when built from the valley's era, changed only by restyling | sim state | I4 |
| Art kits take `era` beside `style` | `packages/art` | V5 (Steam), V6 (Bright) |

The sim state lands with a `SAVE_VERSION` bump and a migration that sets every existing valley and building to `'old'`, with a test (`21-networking-and-saves.md`). The sim never reads an era for anything but rules; looks are the renderer's business.

## Iterations

- **V1**: reserves `Era` and `eras` in content types; the art kit's materials are built so an era is a new parameter set, not a rewrite.
- **I4 and V5**: era state, the Age of Steam kit and systems, the era moment, restyling across eras, Old Town, the Steam threats.
- **I5 and V6**: the Bright Age kit and systems, grand landmarks, the Bright threats.
