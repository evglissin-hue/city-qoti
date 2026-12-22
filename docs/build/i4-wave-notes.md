# I4 wave notes: how the tracks meet

**Final for wave one (the I4 master, 2026-12-20).** The R3X master drafted these notes on 2026-11-23; ten cycles (P4 to P13) merged after that draft, so the master traced every claim against the code on `cycle/i4x-integration` (P13's head) and rewrote them. Every design call is now a ruling with its date (Rulings, below). Where a ruling is a matter of the owner's taste rather than of the code, it says so; those wait for the owner's word at the playtest and are reversible.

Read this with your brief. I4.0 fixes the types and shapes (`docs/spec/20-architecture.md`, "I4 contracts", which I4.0 writes); these notes fix who owns which file, the stand-ins each cycle replaces, the runtime handshakes and the order of a day, so the pieces fit when I4X merges them. If something here is wrong for your track, do the sensible thing, keep it additive, and say so in your pull request and in a message to the master.

## The split: two waves

The owner confirmed the split on 2026-12-20 (through the coordinator): wave one, The Town, is built now; wave two, The wider valley, waits, and I4X writes its briefs.

**Wave one, The Town**: I4.0 (save version 14), then I4A to I4H with V5A and V5B, then I4X.

- The Town Charter and its bandit raid trial; the era state and the era moment; the Merchants tier; the clinic.
- The Age of Steam's Ledger: the steam mill, coal, smoke that costs charm and so evenings; the Steam Engine, Glassworks and Printing Press.
- Districts with policies and styles; restyling across eras; Old Town; the callings' style lean that R3C left for districts.
- Trade contracts (the post office); Port Amberly and the goods it trades (sea coal, tea, glass).
- The library, theater, inn and post office; band nights at the bandstand; guests at the inn who walk the evening round; Captain Wendell Rook; Juniper Reed's mastery.
- Seven new patterns and Old Town, each a place; the Town's feats.
- V5: the Age of Steam kit on buildings; the era's light, smoke, pieces and clothes; the era moment's look and its music wiring.

**Wave two, The wider valley** (briefs written by I4X; proposed ids I4.5, I4J onward, V5D, then I4Y; save version 15; the plan and its proposed rulings: `i4-wave-two-notes.md`): parcels and expansion with the worldgen rim; canals, locks and barges; levees and irrigation ditches; the great owl, river raiders and the bandit chief with Watch patrol routes; the block builder for landmarks; time-lapse; and the look of all of it.

## How the wave works

- **Branches.** `cycle/i4x-integration` is the hub. I4.0 is built on it by the master. Every wave cycle starts a cloud session on its own branch `cycle/<id>-<slug>` from the hub at or after I4.0, and opens its pull request into the hub, never into `main`. The master reviews and merges each pull request into the hub as it turns green; I4X then integrates and opens the one pull request into `main`.
- **The session start check warns about `main`.** `.claude/hooks/session-start.sh` compares your branch with `origin/main` and, if `main` has commits you lack, suggests `git checkout -B <branch> origin/main`. Never do that: your base is the hub, which holds I4.0 and P13. If it warns, run `git fetch origin main && git merge --no-edit FETCH_HEAD` on your branch, and tell the master.
- **Merge the hub often** (`git fetch origin cycle/i4x-integration && git merge --no-edit FETCH_HEAD`), always before opening the pull request and whenever the master says another cycle landed. Never merge another wave cycle's branch into yours.
- **Contracts are additive** (`31-parallel-development.md`, Contracts policy): new optional fields, new union members, new types. A new command or event goes in the contracts file in a commit of its own. Nothing is renamed or removed. A cycle that needs a breaking change stops that part, writes the proposal in its pull request and messages the master.
- **Saves are at version 14**, and 14 is I4.0's alone. No wave cycle bumps it. Every saved field the wave writes is declared by I4.0 (Handshakes, below), optional or empty until used. If you find you need another saved field, stop and message the master: I4X keeps one version for the merge.
- **Mark your stand-ins.** I4.0 marks each stand-in in code with `// I4 stand-in (I4B): what it does now` (the id names the cycle that replaces it). When you replace one, delete the comment. `test/stand-ins.test.ts` holds that every marker names one of I4A to I4H, V5A, V5B; I4X makes it hold that none is left.
- **Numbers live in content**, never a literal in a system: an optional field on the tuning type and its value in your content file, or a named exported constant at the top of the system that owns the rule. Every number below is *(tune)*.
- **Names say what code is** (`CLAUDE.md`): no file or folder named for a cycle (`test/names.test.ts`), no comment that opens with a cycle id. Sim tests go in `packages/sim/test/<system>/`; e2e specs are named for what they check (`districts.spec.ts`, never `i4g-*.spec.ts`).
- **Two test tiers** (`vitest.config.ts`): a test that plays a day or more, sweeps seeds, or takes about a second and a half goes in a `*.long.test.ts` file or is tagged `long` (the literal `tags: ['long']`), with its own timeout past 120 s.
- **Pictures never go in the tree** (`test/repo-images.test.ts`). Take them with `npm run shots -- <scene>` (`tools/shots/shots.mjs`; add your scene there) or from a spec (`apps/client/test-results/shots/`), and attach them to the pull request. Measuring scripts are in `tools/measure/` (`perf.mjs`, `rest.mjs`, `lamp-round.mjs`, `layer-cost.mjs`).
- **The changelog, the what's-new note and the board are I4X's.** Do not edit `CHANGELOG.md`, `apps/client/src/ui/whatsNew.ts` or `docs/build/README.md`: put your changelog sentence and your what's-new lines (Tobias's voice, at most 140 characters a line, no em dash, no cycle id or file name) in your pull request description, and I4X writes them, one entry for the wave.
- **Spec and As built.** Update the spec sections for your area where the build differs (an "As built" paragraph, as earlier cycles did), and fill your brief's As built section.
- **Solo is first class** (P12's rule). A solo valley never mentions a partner: any new line that names "your partner" or "both of you" needs its solo reading (`soloWords`, the `*Solo` strings in `copy.ts`). No new command is refused for the lens of the seat that sent it: either seat may do anything, so a solo founder is never stuck. "Both screens" means one screen in a solo valley.
- **Words.** No em dashes anywhere. In-game text is warm, dry and witty, never babyish; US spelling; no exclamation marks. Screen text names the folk, never the species (`folkLabel`; content's `folk.test.ts` fails "den", "hop", "creatures" and species words in content strings).
- **The machine.** Each cloud session has its own container: four cores, software rendering (a few frames a second), Chromium and Playwright preinstalled (never run `playwright install`; set `QOTI_CHROMIUM=/opt/pw-browsers/chromium` and pass `--trace off`). Timings: fast unit tier about 3 minutes, long tier about 13, full e2e about 1.3 hours, bench about 8 minutes, audit about 2.5. Two checks fail here on `main` too: the co-op latency check (`coop.spec.ts`, 250 ms budget, about 1,400 ms here) and `npm run bench` (over budget on several lines). Compare with the hub in the same container before chasing them, and let CI decide. The Cloudflare check "Workers Builds: city-qoti" fails on every branch but `main`: ignore it. Do not edit client, art or sim source while an e2e or shots run is going (the dev server reloads the page). A hand-started relay makes `old-online-valley` fail: let Playwright start its own servers.
- **Ports** (only matters when two runs share a machine): I4A 5271/8881, I4B 5272/8882, I4C 5273/8883, I4D 5274/8884, I4E 5275/8885, I4F 5276/8886, I4G 5277/8887, I4H 5278/8888, V5A 5279/8889, V5B 5280/8890, I4X 5281/8891. `QOTI_CLIENT_PORT`, `QOTI_RELAY_PORT` and `npm run shots -- --base http://localhost:<port>` move them.
- **Build and review loop** (`31-parallel-development.md`): each wave session runs its cycle as a master would, with Sonnet `executor` agents for well-scoped pieces (their worktrees start from `main`, so each executor first merges your branch), one or two rounds of quality check, the dead-end hunt and the player's chair before the pull request.
- **Push often.** Containers are reclaimed when idle: commit in small steps and push before ending any turn.

## Starting from today's code

What the R3X draft did not know, traced on 2026-12-20 (P13's head):

- **Saves are at 13** (P7.0 took 10, P8 11, P9I 12, P12.0 13); I4.0 takes 14 (`state/migrate14.ts`). Real fixtures: `packages/sim/test/golden/v6-hazel-day3.json` through `v12-hazel-day14.json`; I4.0 writes a version 13 Village fixture.
- **System slots**: every order from 60 to 100 is taken (P12 took 61 `marks`, 83 `scout`, 85 `watched`). I4's systems take districts 25, steam 31, agreements 47, tourism 101 (`packages/sim/test/turn.test.ts` pins them).
- **Already built**: the bandstand (P7I's Village project, a host with standing room for 8, its program P9H, and a band of three that plays in the afternoon on screen); `hasBandstand` (`systems/festivals/api.ts`, reads the `bandstand-green` unlock); a rank gate per neighbor (`NeighborDef.rank`, read by `neighborTrades`); former bandits with a bond (C5D's `bandit.decide`); `Era` and `eras?` on building, decor and road defs (V1.0, unread); `Water.canal`, `Deposit.sand` and `Deposit.coal` (wave two's names, already reserved); recorded Old Age music chosen by era, the era read from the rank (`apps/client/src/audio/tracks.ts`, `eraOf`); a client-side wind (`render/wind.ts`, the same westerly in every valley); watched ground (P12: `systems/threats/watched.ts`); day visitors as view-only walkers (P12H: `view/season/visitors.ts`); P12I's trade page, standing, the buyer's cart and named commissions.
- **Not built, though the draft relied on it**: a Town Charter (content holds the Village Charter only), any era state, a raid row in `TRIAL_KINDS`, a Merchants basket, a clinic, wind in the sim, any trade contract, Port Amberly, coal, glass, tea, districts, guests, the eight pages, Rook. I4.0 lays every contract below.
- **Numbers the wave starts from** (older readings; I4H takes fresh ones on the hub after I4.0): the tuned bench seeds claim the Village on days 13 (willow), 13 (hazel), 19 (oak) and 15 (birch); P12's towns at day 70 were about a sixth smaller than R3X's (337 folk over willow, hazel and oak against 405); Craftsfolk at day 70 were 5 to 33% of households at R3X (`npx tsx tools/bench/src/craftsfolk.ts <seed> [days]` reads it); debt per resident is the bench report's `owedPerResident` (`npm run report -w @qoti/bench`), last read at R3X (17.3 to 18.6 coins) before P12's money advisor changed; the Ledger's decisions were 139, 104, 128 and 82 in 70 days at P9 (limit 150).
- **Budgets at their edge** in a quiet container (P12): growth's night 1.86 to 2.03 ms of 2; evening planning 0.37 to 0.41 ms of 0.4; the carrier's day 0.47 or 0.65 ms of 0.5. Every I4 hook on these lines must return at once when it has nothing to do (no districts, no guests, no steam mill), and costs measured with something to do go in I4H's new lines, not in the old ones.

## Rulings

All dated 2026-12-20 unless marked. "Owner's taste" marks a call the master made on the owner's behalf that is a matter of taste, kept reversible, listed in the master's report.

### Settled before

- Two waves (the owner, through the coordinator, 2026-12-20).
- The worldgen rim is I4's, new valleys only, beside parcels (the owner, 2026-11-17): wave two.
- I4 adds no goods for the Ledger to wire (the redesign): coal and glass come from one specialized building each or by trade, tea by trade.
- Eras layer, never replace; restyling is opt-in; older pieces stay buildable; no time skip; the era opens the palette and innovations bring the machines; every era adds a system or constraint per lane (`18-eras.md`, Rules).
- The Town Charter adds a master and 2 Town Book pages (`15-progression.md`, from the redesign).

### Scope

1. **The library, theater, inn and post office open at Town rank** (the roadmap's I4 scope wins over `15-progression.md`'s Market Town row, whose Patrons later read buildings already standing). The Glassworks and Printing Press open with their innovations in the Age of Steam.
2. **The Town's trial is a Medium bandit gang raid** (`15-progression.md`'s table). The bandit chief is wave two's Large band and a candidate for Market Town's trial (I5 decides).
3. **Coal comes by the cart from Port Amberly**, the coast town ("sea coal"), from Town rank. The coal pit and seams come with parcels in wave two; coal by barge with canals.
4. **Rooftop Garden moves to the Bright Age** (I5), where `18-eras.md` already lists it: nothing in the game has a roof anyone stands on. I4's eight new pages are seven of `12-hearth.md`'s list and Old Town. *Owner's taste.*
5. **Gas lamps**: every lamp still burns R3's candles in I4; only its light and look change by era (the Gas Lamps innovation that needs no candles is I5's).
6. **Not in I4** (named in older docs, absent from the roadmap's I4 scope): the horse tram, the royal visit, road safety, smugglers, the factory fire, a festival theme per season, remappable keys, the chapel and guest house, a second calling choice at the Town Charter. Each waits for the owner.
7. **The brass band's recordings wait for the owner.** The Age of Steam's set is recorded with the owner's ElevenLabs account, whose credits are nearly spent until they reset on 29 December. V5B wires the music to the valley's era; until a Steam set exists the Age of Steam plays the Old Age recordings (so nothing a Town hears gets worse, and town musicians keep their tunes), and no session spends the owner's credits. *Owner's call.*

### The Town Charter, its trial and the era

8. **The goals** (content, *tune*): 120 residents including 40 Craftsfolk residents (`tierResidents`), 8 patterns discovered, a 3-star festival, Food of 5 flavors and Wares of 2 on the shelves, a Watch of 6 (a new count, `watchMembers`), a master in the town and 2 Town Book pages. I4H reads the claim day on every seed; I4X tunes the numbers (the 40 Craftsfolk is likely out of reach as R3 left the town). *Tuned (Rulings 50 and 51)*: 12 Craftsfolk residents, and a goal once met stays met.
9. **The next Charter waits for the seal.** When a Charter with a trial is claimed, the next Charter stays off the board until that trial is weathered; then it opens (a County letter). So the Village's First Winter keeps its board, pill and chapter exactly as today, and the Town Charter appears the morning after the Village is sealed. `CharterState.sealed` keeps every sealed Charter in order, so the Village chapter survives the Town's trial taking the one trial slot. I4.0 holds the Town Charter off the board (a stand-in); I4A opens it at the seal and for migrated valleys already sealed.
10. **The trial**: claimed, the Town's trial is announced for day 5 of the next season (a County letter). On day 1 of that season the trials pass books the season's raid itself as a Medium band of 7 *(tune)* (x1.5 on Fierce, as any raid, so it may come Large), so it is the season's one raid; it is telegraphed two days ahead as any raid, and P12's scout, held places, turn-outs and homes that stay in all apply. Repelled (C5D's meaning) seals the Charter; otherwise it returns next season and takes nothing beyond the raid's own losses. Judged once the raid is over, from its record. Renown: the raid's own and the trial's 3.
11. **On the Peaceful dial** the trial is a County muster: at dusk on day 5 the Watch turns out at the Town Hall before the County's inspector, and it always holds. The dial is read on the day. *Owner's taste.*
12. **The era turns at the seal.** `WorldState.era` (`{ now: 'old', since: 0 }` from founding; the migration adds it) becomes `steam`, with the day; `era.changed` carries `EraView` (what the era opens in both lanes); the Chronicle opens a chapter page "The Age of Steam"; the Charter board lists what it opened. From the next site created, new buildings are of the era (`Building.era`); nothing already standing changes. Village and Market Town keep their era.
13. **What opens when.** At the Town claim: Merchants, districts and their policies, trade contracts (with a post office), the clinic, the library, theater, inn and post office, Port Amberly, guests, the seven pages (looked for from Town rank), Rook's arrival. At the seal: the era's buildings in brick and slate, the two Steam district styles and restyling to them, the era's pieces (gas lamp, iron bench, iron railing), the Steam Engine, Glassworks and Printing Press innovations, Old Town, band nights, clothes following. A def with `eras` is placeable only once the valley's era reaches the earliest era it lists (I4.0 adds the gate to `meetsRequires`).
14. **The music and the moment.** The title card shows on every connected screen when `era.changed` arrives (each seat dismisses its own; a seat that joins later sees it once); the fireworks, the warmer grade and the music's turn wait for that dusk. The era moment's fireworks show in a solo valley too (V5B draws them from the era's Chronicle entry; the together moment's fireworks of the same evening are not doubled).

### Merchants and the clinic

15. **The Merchants basket** (content, *tune*): Food 1, Fuel 1 a household in winter, Wares 0.4, Treats 0.3; variety Food 5, Wares 3, Treats 3 over three days; evenings 65; savings 20 coins; a clinic within 16 tiles and a school within 14 of the door (`NeedsBasket.near`: buildings standing within reach, so a childless household is not failed by the school's children-only cover); Watch cover, read as the door within 6 tiles of ground watched tonight (`NeedsBasket.watched`, P12's `WATCHED_TONIGHT`, the reading P12B's homes that stay in already use). Up after three days running, down after four failing, as built for Craftsfolk.
16. **The Merchants' house**: the townhouse upgrades in place into a `merchant-house` (12 brick, 6 timber, 4 glass, brought as a home upgrade's materials are; the carrier buys glass from Port Amberly when the town makes none), three storeys.
17. **Merchants take any job.** `jobFits` lets a Merchants resident take a job of any tier (wages by the job), so no Merchants resident is ever jobless for want of a fitting job and a keeper can always be seated.
18. **The clinic** is a Town service: health cover (radius 16, capacity 120, *tune*) like the herbalist's, and the building the Merchants' `near` asks for. Mother Thornbury's letter about plans for a clinic stays as it is.

### Steam, coal and smoke

19. **The steam mill is an engine house beside a mill.** A specialized building with a tall stack (Town rank, the Steam Engine): it drives the nearest windmill or sawmill within 6 tiles (ties by id), giving it room for 2 more bakers or carpenters (`steamRoom`, added in `capacityOf`), and a driven sawmill keeps its full count when the river freezes. It burns coal (1 a day of work, *tune*; a burn-only method, as the Bath House burns firewood); without coal it rests and the mill falls back to its own count. One steam mill drives one mill. *Owner's taste* (the spec's "more workshops of one kind" read through the only reach-capped trades the town has).
20. **Coal** is the one new raw good, in the Fuel family, for the works only: households keep burning firewood (warmth burns firewood), never buy coal, and the Fuel line's cover and marks ignore it (it joins `INPUT_ONLY`, as wool does for Wares). The carrier buys a steam mill's coal as an essential (outside the budget, as a maker's raw good is) through `worksWants`, which I4.0 wires into the carrier's essentials. Port Amberly sells it.
21. **Smoke** is saved per works for the day (`Building.smoke`, settled in the weather's tick, after it, from the coal burned the day before) and drifts downwind: `smokeAt(state, tile)` is a pure function of the works' smoke and `windOf`, never a cached field. It enters charm in the noise category before the muffle, so hedges, walls and grown trees screen it (`15-progression.md`'s Mill Town: "the Hearth screens them with trees and hedges"), and through charm it lowers the draw of every place and the pull of every home downwind. Charm chunks under a plume are marked when a works' smoke or the wind changes.
22. **The wind** is the sim's: `windOf(state)` is one of eight compass directions (the way the wind blows) and a strength 0 to 3, a pure function of the seed (a prevailing wind per valley), the day (turned a step by hash) and today's weather. `WeatherView.wind` carries it; V5B makes the client's one wind ease toward it, so trees, chimney ribbons and the works' plumes agree.
23. **The Glassworks** stands on the river's edge (the river's sand; the `river` site rule, so it competes with the Sawmill and the Fishery for bank), once a Brickworks stands and the Glassworks innovation holds: it makes glass from firewood (one method). Glass is a Materials good for the Merchants' house and for restyles to the Steam styles; Port Amberly also sells it, so nothing waits on a Glassworks.
24. **The Printing Press** is the town paper: once one stands, guests come more (the inn's arrivals, read by tourism), and the evening edition carries the town's name as its masthead. It needs a library and a Sawmill standing and the Printing Press innovation. *Owner's taste.*
25. **The innovations** (content conditions, *tune*): the Steam Engine, the Age of Steam and a Brickworks that has fired 20 brick since the era turned (the smithy's stand-in); the Glassworks, the Age of Steam and a Brickworks standing; the Printing Press, the Age of Steam, a library and a Sawmill standing.

### Districts

26. **A district** is painted tiles in a `district` map layer (a byte a tile, 0 none, up to 15 districts) with a row each (id, name, policy, style, the restyle under way). A tile is in one district at most. Districts exist from Town rank. Either seat may paint, rename, remove, set a policy or set a style (the Districts book shows the Ledger's control and the Hearth's).
27. **The policies** (content `districts.ts`, one a district, *tune*), each with an effect a player can see:
    - **Market quarter**: every street and lane in it is an evening street from 17:00 to 21:00 by itself (carts keep off, walks are pleasant), and its Shops lots are taken first by growth.
    - **Mill quarter**: the workshops in it work late, to 19:00, and their hands plan the evening late as builders and porters already do (`keepsLongHours`, through I4.0's `worksLate` hook); the porters serve its workshops first (`deliveryFirst`, wired into logistics' order).
    - **Garden quarter**: no workshop grows there (the bars, calls and health readers leave its Workshops lots out), and its homes are more desirable.
    - **Old town**: new growth in it is built in the Old Age whatever the valley's era, and it is never restyled, so an old core can grow and keep its look.
    - *As built (I4C, 2026-12-21, accepted)*: the mill quarter's late shift rides on `keepsLongHours` (to 19:00 with the builders; `millLateHour` is held equal to it by a test). Over every workshop from day 20 (an extreme, `tools/measure/mill-quarter.ts`) it cost the worst fair evening 11 to 14 points on the four seeds, three towns ended smaller and only oak made more in all. That is the ruling's rule; its size is I4X's to tune with I4H's tables, so that a mill quarter pays somewhere (more made in all at an evening cost a player would choose).
28. **Styles**: a district's style sets the style of the buildings that grow in it, read when a building grows (`growLot`), not only when a lot is cut. With no style, a lot leans to the town's calling (`CallingDef.styleWeights`, unread until now), else C4B's pick. The four Old Age starters gain `era: 'old'`; two Steam styles are added, **Brick Terrace** (`terrace`: red brick, slate, sash windows, chimney stacks) and **Stucco Crescent** (`crescent`: cream stucco, iron balconies, slate mansards). Their ids avoid the art kit's substring matcher. *Owner's taste.* *As built (I4C, 2026-12-21, accepted)*: the calling's lean applies wherever a calling is earned, a Village included (styles only, read when a building grows; the golden year earns none and did not move), since the spec gives an earned calling "the district style lean" and P1 leaned a Village's lots the same way; a Steam style still waits for the era.
29. **Restyling** (`district.setStyle` with `restyle`): builders restyle one building a day per district (*tune*) as a builder's job (not a site: the building keeps working and housing), paying the style's materials from the town's stock at the start (brick and glass for a Steam style; stone, timber or plaster's materials for a revival, at the same cost) and paint in coins (booked as `construction`). Done, the building takes the style and its era (`Building.era`; a revival sets an older one) and `restyled`. Grown and hand-placed buildings alike; landmarks and the Town Hall keep theirs; a building's own custom choices win over the style's defaults. A restyle never changes a footprint. *As built (2026-12-21, I4C's proposal, approved)*: the jobs handed out and paid are saved on the row, `DistrictRow.restyle.jobs?: { building; work }[]` (sorted by building, absent when none is open), with `DistrictTuning.restyleWork`, so a seat joining mid-restyle reads the same job and progress; optional inside version 14's new slice, so no version bump. A paid job keeps its progress when its builder is called away; it goes, unrefunded, with its building.
30. **Old Town** (`18-eras.md`): six or more buildings of an earlier era than the valley's within 6 tiles of a gathering place (a well, the Market Square, a fountain), none restyled; site bonus charm +6 within 4 (*tune*); more guests (tourism reads it); unlocks the heritage plaque and the old town lantern. Before the era turns none can exist. A restyle or removal of a member breaks it.
31. **The season plan's district**: "where to build first" may name a district (`buildFirst: 'district:<id>'`), whose sites the builders take first.

### Trade contracts and Port Amberly

32. **Trade contracts are "agreements" in code** (`systems/agreements`, `AgreementsState`, `agreement.accept`), so they never read as the shared `contracts/` types folder; players read "contract". They are not commissions: a commission is "have this in stock, win a reward"; a contract is a sale at an agreed price over time, with a fee if short.
33. **Offers** come from Town rank once a post office stands: on days 1 and 4 of a season, two open at most, each from a trading neighbor, for a good the town made last season (never wool or coal), an amount sized to a share of last season's making, a price above the cart's and a deadline in the next season. Chosen by hash of the seed, the day and the neighbor; no RNG stream. An offer waits 3 days. *As built (I4D, 2026-12-21, accepted)*: an offer is also capped by what the town holds to spare now, above the family's reserve and its winter mark (the mark counted before it stands), since sized by making alone a scripted Town was offered the fish and cheese it eats and kept none of six. *Tuned (Ruling 54)*: half of it.
34. **Delivery**: an accepted contract's goods go first on the cart's room out each day (before put first and ordinary sales), taken only from stock above the family's reserve and winter mark, never what a festival has put by; each delivery is paid at the contract's price (booked as `exports`) and counts toward standing (`carrier.shipped`). At 23:54 on the deadline the rest is judged: kept, renown +2 and the count (`agreementsKept`); short, a fee for each unit missing (a new expense category, `forfeits`), paid from coins in hand only (what the treasury cannot pay is waived), renown -1.
35. **Port Amberly** is reached by the cart (not the boat, which stays Millhaven's), from Town rank (`rank: 'town'`), appended last in the neighbors' list (its content index seeds its drift, so the others keep theirs). It sells sea coal, tea and glass, and buys the masters' goods and the town's specialties at better prices than the valley's neighbors; it offers a season's deal like the others. *Owner's taste* (the route).
36. **Tea** is a Treats good, raw, sold only by Port Amberly: a Merchants household's third Treat can come by trade. Like the masters' goods, it does not show in a Treats line, and no basket asks for it, until a neighbor that sells it is reachable (as built: `GoodDef.rank: 'town'` on coal, glass and tea; Balances lists such a good and a basket asks for it only from that rank).

### The Town's evenings

37. **The new hosts** (content `eveningBuildings.ts`, *tune*): the **library** (Town; a quiet sheltered sitting place, seats 10; Bookish folk favor it, `HostDef.favoredBy`; Bookish residents may wish for one within 14 tiles of home); the **theater** (Town; sheltered, seats 24; two show nights a season, days 2 and 5, add to its draw); the **inn** (Town; a common room with seats 12, rooms 8, pours Treats from its own input as the tavern does); the **post office** (Town; sheltered meeting host, seats 4, standing 6; where contracts are offered, its inspector lists them; I4D reads it standing). The bandstand is P7I's: in the Age of Steam it holds a band night on day 3 of every season (the brass band Sundays), adding to its draw; P9H's afternoon band plays on. `hasBandstand` stays as it is.
38. **Guests** are saved rows (`TourismState`): from Town rank with an inn standing, guests arrive at the valley gate at 16:00 (how many from renown's level, rooms free, the season with summer most, an Old Town and a printing press standing; none while the pass is closed or on a raid's eve), each takes a room for one to three nights, plans its evening at 18:00 after every resident has planned (residents plan over the 17:00 hour), on the room the residents' plans leave (read through `plannedCounts`, which I4.0 exports), and leaves at 09:00. Guests are counted apart: they never take a resident's seat (residents' seats and standing room are counted for residents alone), the residents' evening tally, the lanes test, the evening goal and `PlaceState.visitors` (which watched ground, gaps and the buyer's cart read) stay the town's own folk; `PlaceState.guests` counts them for the place card and the edition. *As built (I4E, 2026-12-21, accepted)*: a guest's own inn needs no least score (it is downstairs, so a wet night still has an evening); the guests count the residents' plans themselves, only for places in reach of the inns (a whole City's `plannedCounts` afresh cost 0.24 to 0.36 ms, over the guests' 0.2 ms; tests hold the two counts equal); a raid's signs that come out after 18:00 send the guests back to the inn, nothing counted or bought. A full-house summer evening leaves every resident's round, the tally, the places' visitors and every household's savings as they are with no guests (a long test).
39. **Guests' money**: a guest buys a Treat at a stop that serves one, after the residents of that hour (the outlet's stock, booked as `visitors`, through `recordSale` with its guest flag, so the Town Book and the outlet's round sales count it and the residents' tally does not), and pays for the room (booked as `visitors`). `TourismState` keeps the season's guests and takings for the bench. No new ledger category. *As built (I4E, 2026-12-21, accepted)*: one Treat a guest an evening, at the first of their stops an outlet is in reach of. With one at every stop a full inn could buy 24 a night and willow stopped growing (177 residents at day 60 against 227 without guests; 228 with one Treat).
40. **Captain Wendell Rook** (`11-residents.md`): a story arc (id `captain`, appended last to the stories registry) for a Town: he arrives at Town rank and his steps ask for a Promenade by the Water, a mooring post, an inn within 6 tiles of the river (a river-only check) and an evening at it; his finale unlocks the Lighthouse, a landmark building raised by hand (`requires: { story: true }`, as Barnaby's Stone Bridge). Letters in his voice: warm, dry, a man who misses the water, distinct from Tobias's.
41. **Juniper Reed becomes the bandmaster**: her arc gains `mastery: 'bandstand'` (a `MasterDef` with no good, title bandmaster); once her arc is done and a bandstand stands she is its master, counts for "a master in the town" and Master of the House, and a band night with its bandmaster draws more. *Owner's taste.*

### Patterns and feats

42. **The seven pages** (rules written by the master, `cycle-i4f-patterns-feats.md`; ids `arcade-street`, `quiet-lane`, `festival-ground`, `allotments`, `riverside-steps`, `bandstand-on-green`, `old-tree-sanctuary`), looked for and hinted from Town rank, with Old Town (`old-town`, I4C's). From Town rank the Town's pages are hinted before older undiscovered pages, and a curious resident's letter only names a page of a rank the town has reached. *As built (I4F, and I4X 2026-12-22)*: hint order alone was not enough. The Book keeps three hints until they are found, so a Town that had left three old ones up never heard of a Town page (I4H's Town runs). `roomForTown` (`systems/hearth/patterns/engine.ts`) keeps at most one older hint up while the Town has pages of its own left; a Village's hints do not change.
43. **Old Tree Sanctuary and Old Friends need no new saved state**: the sanctuary asks for grown trees with nothing built near (the game keeps no tree age), and Old Friends asks for two residents friends at level 5 whose households have both lived in the town for two years (48 days). *Owner's taste.*
44. **The feats**: A Town Now (Town rank), The 15-Minute Town (every home within 10 road tiles of an outlet with Food, a workplace and a green, straight distances), Contract Kept (5 contracts kept), Reformed (a former bandit at bond 5), Old Friends. *As built (I4F, accepted)*: The 15-Minute Town, Reformed and Old Friends hold only from Town rank (a Hamlet has every home a few steps from everything, and a Village plays as it did).

### Interface

45. **Contracts follow commissions on screen**: a Ledger feed line and Take it on / Decline rows in the Balances trade page's orders, with undo while the offer waits; never a card that opens by itself (P4B). Only the era moment's title card takes the middle by itself, as the rank-up does.
46. **The Districts book** joins the town's own shape (`BOOK_GROUPS`: the Pattern Book and the Town Book), so it adds no door; the district brush is a Ledger tool (the Ledger has 5 named tools of 7).
47. **Undo** for every district command and for accepting or declining a contract offer. *As built (I4G's proposal, approved 2026-12-21)*: the sim had no way back from an answer, so `agreement.reopen { id }` (additive, the undo stack its only sender) returns a declined offer, or an accepted one nothing has been sent on, to 'offered' while the offer's wait has not run out; otherwise `NOT_FOUND`.

48. **The bench holds on a slow host** (2026-12-21, the coordinator's finding: CI's check job runs about 1.7 times `main`'s figures on a slow host, about one run in two; the client's wall-clock unit tests, meadow, surface, street, groundAo and audio spots, sit at their bounds on such hosts too, about one run in three). One calibration, `tools/measure/hostSpeed.ts` (a fixed workload sharing no code with the sim or client, best of several runs, a factor against an ordinary host's figure, clamped to 2.5 and printed with every reading), built by the coordinator for the unit tests and the bench's forty-odd budget checks alike (PR #89, one place in `tools/bench` where a reading meets its budget), merged before I4H starts: I4H adds a calibration line measured in the same run by a workload that shares no code with the sim, scales the budgets by it, keeps the raw numbers beside the scaled ones in `bench-report.json`, and writes the rule into `22-quality.md`; a seeded slowdown must still fail. In the wave, not deferred.

49. **A posted Watch member holds its door** (2026-12-21, I4A's finding in played runs: a Watch of 18 posted on the three richest stores, the bell rung and the lanterns lit, lost 56 units to the trial's seven with none captured, because a member whose door is approached walked out to intercept within 8 tiles and the raiders, at 60% of a walker's ticks, ran past to the open door; only a watchtower beside each door repelled it, which nothing told the player). A guard point is the player's promise that a door is watched: a member on one never walks more than 2 tiles from it while raiders are about, and meets the raider who comes to that door; the unposted members intercept. I4A makes the change in `systems/raids/run.ts` (no one's in the wave), measured on a standard Village raid and on the trial before and after, the golden year re-recorded with this rule named if its turns move, and the trial's letter and panel say what holds a door (a member posted at it, a watchtower beside it, lanterns lit). `TRIAL_RAIDERS` stays 7 unless a Watch of 6 posted at the doors with the lanterns lit still cannot repel it; then I4X tunes. *As built by I4A, its other calls*: the trial is judged within the hour its raid is over (the trials system ticks hourly at eight past; other hours return at once unless a raid trial runs); the Peaceful dial is read once, at 00:08 on day 5, into `trial.measured`, and a raid already booked for that dusk is called off; a season with neither a raid nor a muster judges nothing and sets the trial again, with a letter. `CharterView` gains `waiting` ('seal' while a claimed Charter's trial is owed, 'top' for a sealed Town with nothing after it) and `era`; I4G's chapters read `CharterView.sealed`, since the one trial slot moves to the Town's after its claim. *As built (I4A, 2026-12-21)*: two members to each guard point hold it (`POST_HOLDERS` 2, among members who crew no tower), meeting a raider within 2 tiles and going no farther; the rest intercept; a guard point on a building means its door front. The trial's seven against a Watch of 6 posted at the three richest doors with lanterns lit: 56 stolen and failed before, 0 stolen and 3 captured after, so `TRIAL_RAIDERS` stays 7; the golden year did not move. *The cost, ruled 2026-12-21*: with every free member holding a door, nobody shakes a raider on the road, so P12A's held squares turn back only raiders already shaken (by interceptors, towers or lanterns); in the bench's holding scenario both raiders for the square's store now cross the square and are captured at its posted door, and nothing is lost from holding doors (16 before). Kept: the rule a player reads is "posted members keep their door, the rest go out to meet them", and a Watch larger than its posts, a tower or lanterns still shake raiders for the squares. The bench's holding check (`tools/bench/src/raids.bench.ts`, edited in I4A's pull request with the rule named) now signs its Watch on, as a played town's is, and holds that the raiders sent for the square's store leave with nothing (turned back or captured) and that nothing is lost from holding doors. I4X watches in play whether squares still turn raiders back in played Towns, and tunes (`POST_HOLDERS` by the Watch's size, or the nerve) if they never do. One holder to a point was measured and refused: the square still turned back none, and the Town's seven against a Watch of 6 posted with the lanterns lit went from 0 stolen to 24 (a Watch of 4 posted lost 32 and failed).

### Tuning the Town (I4X, 2026-12-22)

Measured with I4H's tools on the six bench seeds. Rulings 50 to 63 left the first year alone (the golden year's turns and hash stood); Rulings 64 and 65 change every town's winters, so the golden year and the carrier's inert season were recorded again, each rule named beside the pin and shown, by undoing it, to be what moved it. Before any of it, in runs played on from day 30 to day 100, willow claimed its Town on day 74 and the other five not by day 100.

With all of them, played from founding to day 144 on the Standard dial (`npm run road -w @qoti/bench`, `ROAD_DAYS=144`; a year is 24 days, and the board goes up the morning after the winter that seals the Village, its first or its second):

| Seed | Tuned pair: board up, claimed | Last goal met | Newcomer pair: board up, claimed | Last goal met |
|---|---|---|---|---|
| willow | 25, 84 | Town Book pages | 49, 139 | a second kind of Wares |
| rowan | 25, 85 | patterns | 49, 66 | a second kind of Wares |
| hazel | 25, 46 | a second kind of Wares | 49, 90 | residents |
| oak | 49, 61 | residents | 49, 63 | Craftsfolk |
| ash | 25, 108 | residents | 49, 74 | residents |
| birch | 25, 42 | residents | 49, 77 | a second kind of Wares |

Every pair has its Town inside six years, the tuned ones between days 42 and 108 and the newcomers between days 63 and 139. The brief hoped for newcomers within a year of the tuned day. Three of the six are (oak's two days after, rowan's and ash's before their tuned pair); birch's takes 35 days more, hazel's 44 and willow's 55. Where a goal is waited for it is the residents, a second kind of Wares, the pages or the patterns; the twelfth Craftsfolk holds one pair back. What each home still wants (savings, evenings, a kind of Treat or Ware) is on its card, so a pair can do something about it where the autoplayer cannot.

What the Towns had made of themselves by day 144 (hungry mornings are counted from the claim, and a bad one is a tenth of the homes or more without breakfast):

| Seed, pair | Trial | First engine | Contracts kept, missed | Guests, most at once | Pages, feats | Folk, coins owed each | Home-mornings hungry; bad mornings |
|---|---|---|---|---|---|---|---|
| willow, tuned | seen off on day 89 | day 93 | 11, 0 | 25 | 4, 4 | 513, 19.5 | 3.8%; 2 |
| rowan, tuned | seen off on day 95 | none | 1, 0 | 26 | 3, 3 | 327, 19.2 | 2.3%; 3 |
| hazel, tuned | seen off on day 54 (16 taken) | day 60 | 12, 1 | 29 | 4, 4 | 476, 19.2 | 0.9%; 0 |
| oak, tuned | seen off on day 72 | day 77 | 7, 0 | 25 | 4, 4 | 355, 18.3 | 1.1%; 0 |
| ash, tuned | seen off on day 113 | none | 0, 0 | 0 | 2, 2 | 162, 19.8 | 0.6%; 0 |
| birch, tuned | seen off on day 47 | day 75 | 7, 0 | 26 | 5, 4 | 426, 18.9 | 1.2%; 1 |
| willow, newcomer | still to come | none | 0, 0 | 0 | 1, 3 | 481, 18.5 | 0.6%; 0 |
| rowan, newcomer | failed once (40 units taken), seen off on day 77 | day 79 | 3, 1 | 24 | 4, 3 | 344, 19.3 | 1.1%; 0 |
| hazel, newcomer | seen off on day 95 | none | 1, 1 | 23 | 4, 3 | 280, 15.2 | 0.5%; 0 |
| oak, newcomer | seen off on day 71 | none | 11, 0 | 25 | 4, 4 | 459, 18.0 | 5.6%; 9 |
| ash, newcomer | seen off on day 83 | none | 1, 0 | 24 | 5, 3 | 237, 19.8 | 3.4%; 0 |
| birch, newcomer | seen off on day 83 | day 85 | 1, 0 | 28 | 4, 3 | 281, 19.5 | 0.8%; 0 |

- **The trial.** All six tuned pairs see the gang off the first time, five of them with nothing lost, and so do four of the five newcomers tried so far; rowan's fails once and passes the next season. Before the last fix (Ruling 62) rowan's tuned pair had failed twice and birch's once.
- **The Age of Steam** begins between days 47 and 113, and six of the twelve have an engine by day 144, most within a week of the seal. All eleven Towns that have reached it keep an Old Town from its first day.
- **The Merchants are rare**: oak's newcomers have their first household on day 86, 23 days after the claim, and rowan's on day 108; three at most (Ruling 57).
- **Pages**: allotments, Old Town, Old Tree Sanctuary, Quiet Lane and Riverside Steps are found in play. Arcade Street, Bandstand on the Green and Festival Ground are not, by any pair; `test/hearth/town-pages.test.ts` makes each.
- **Debt**: 18.3 to 19.8 coins owed a resident on the tuned Towns and 15.2 to 19.8 on the newcomers', against 17.3 to 18.6 at the Village on `main`; every one of them borrows near its line, as a Village does.

What the wave's own trade brought them, in coins from the claim to day 144 (upkeep, wages and taxes are the closed loop they always were):

| Seed, pair | Days a Town | Contracts | Port Amberly, sold less bought | Guests | Coal | All, a day |
|---|---|---|---|---|---|---|
| willow, tuned | 61 | 950 | 109 | 671 | -79 | 27.1 |
| rowan, tuned | 60 | 39 | 214 | 273 | 0 | 8.8 |
| hazel, tuned | 99 | 1252 | 295 | 1079 | -145 | 25.1 |
| oak, tuned | 84 | 833 | 239 | 356 | -91 | 15.9 |
| ash, tuned | 37 | 0 | 70 | 0 | 0 | 1.9 |
| birch, tuned | 103 | 916 | 361 | 531 | -107 | 16.5 |
| willow, newcomer | 6 | 0 | 0 | 0 | 0 | 0.0 |
| rowan, newcomer | 79 | 157 | -79 | 543 | -114 | 6.4 |
| hazel, newcomer | 55 | 104 | -21 | 336 | 0 | 7.6 |
| oak, newcomer | 82 | 707 | -99 | 1045 | 0 | 20.2 |
| ash, newcomer | 71 | 33 | -210 | 1168 | 0 | 14.0 |
| birch, newcomer | 68 | 25 | -38 | 586 | -83 | 7.2 |

50. **The Town Charter ticks a goal off once.** `CharterDef.keeps` (additive): on a Charter that keeps its goals, one whose count has reached its target stays met though the count falls after (its saved `progress` stands at the target or over, so no new field). Nine counts, some of which swing with the seasons, never all held in the same hour on hazel, oak, birch or rowan in a hundred days of the runs before this round, even read with the Craftsfolk goal at 12 (willow and ash had them all on day 69); kept, the last one met opens the claim. The Village Charter asks for every goal in the same hour, as it always has. The Clerk's letter says so ("I tick each line off the day you meet it, and I do not own an eraser").
51. **Twelve Craftsfolk residents, not forty** (Ruling 8's own warning). A town of 120 that is still growing holds 5 to 25 of them in a good week and fewer in winter. At 12 the goal is met about when the residents, the pages and the Watch are, but on oak (the table above); at 16 or more it is the only one left on half the seeds, for some 25 days with nothing else to do.
52. **A Lodge's woods are the ground it plants and fells** (a dead end in every valley, `main`'s too). The rule that a Lodge plants rather than fells while its woods hold under 12 trees counted 8 tiles whatever the Lodge's level, and levels had since stretched its reach to 10 and 12: saplings landed past the eight, the count stood at 9 to 11, and the crew planted for ever with 10 to 69 grown trees in reach and no word on the building. Read at days 30, 50, 70 and 90, five of the six bench seeds had a Lodge caught: birch's only one from day 50 and willow's by day 90, both of oak's, one of two on hazel and on ash, and never rowan's. It was much of the Town's timber shortage and its cold second winters. Counted over the Lodge's own reach now; the inspector says "Planting its woods back before it fells any more", and where the crew's random throws all miss it plants one of the tiles that are left. A thin wood with no ground to plant rests and says why ("Too few trees within 12 tiles to fell, and no ground to plant more"): at first it felled what stood, and the review of this round showed it taking its last tree, after which no ground the town gave it ever brought the wood back. The hunt gets a kind for the class, `works-in-vain`: hands at work for five days that made nothing, with no status to say why.
53. **What a sealed Village pays for a building is its folk's pay.** Coins for a building used to leave the valley. From the Village's seal, a finished building's coins go to the households in even shares, less the income tax, as upkeep has since the Village (`shareOut`, `systems/economy/money.ts`); an unfinished site's are refunded as before, so nothing can be paid twice. With the Lodges mended the towns grew past 200 residents on four hundred coins in all, treasury and purses together, and no home could put by the six a Craftsfolk household needs; over the last ten days of a hundred this left a home with more coins on all six seeds (oak 10.3 against 4.3, hazel 4.2 against 2.7, the other four up by 0.6 to 0.9). Debt a resident fell on hazel (15.4 against 18.0), willow and oak and rose on birch (23.0 against 21.3), rowan and ash, so it is a help to the folk and not a cure for the debt. Roads, decor and paint are still bought from outside. The Clerk's letter says it.
54. **A contract asks for half of what the town can spare** (`sparePermille` 500; Ruling 33 capped it at all of it). The homes buy from the same shelves while the cart waits for its mornings: asked for everything it could spare, I4H's willow kept one contract of five. What is promised already comes off first, on contracts under way and on offers still open, the same morning's among them: two neighbors writing at once each asked for half of one larder.
55. **Brick is wanted until the Steam Engine is learned.** `shortages` counts brick as short while an innovation still counts the brick fired (`brickTeaches`): a Town short of hands sent none to a Brickworks with twenty on the shelf, and rowan learned its engine 68 days after the seal. The innovation's card says an engine wants a windmill or a sawmill.
56. **The bench's Ledger and Hearth play for the Town from the day its Charter goes up** (the autoplayer, not the game). They waited for the rank, and the last thing a Village's Ledger did was stop zoning: households stood at 38 on hazel and rowan from day 40 with sixty jobs open and the Homes bar full. Now the land advisor answers the bar as a Town's does and looks further round for a quarry's or a Lodge's ground, the Hearth composes evenings on the day's coins whatever the Ledger owes, and spare coins go into wages while purses are thin. What the later rounds added, each a pair's ordinary sense whose lack the tables had blamed on the game: the income tax turns five points at a time (in threes it was turned eight times in seventy days), no second fishery goes up while the first has places open, a contract is signed once the town holds its goods once over (Ruling 61), the Watch stands at the day's own three doors on the trial's day (Ruling 62), a full food door is given a granary its porters can reach, and a Farmland bar that says "too far from any storehouse" is answered with a storehouse before more farmland (birch went on painting fields nobody could haul from).
57. **The Merchants ask what a town can have** (Ruling 15's basket). Wares of 2 kinds (was 3), savings of 10 coins (was 20) and a school within 16 tiles (was 14; the clinic's reach is 16). Food of 5, Treats of 3, evenings of 65 and the watched street stand. A town's own Wares are three kinds in all, so three of them meant every one of them on the shelf at once, and no household on any bench seed moved up in a hundred days. The third Treat stays: it is what Port Amberly's tea is for. In a trial with Treats at 2 and evenings at 60 as well, willow had its first Merchants 33 days after the claim. The bench's Hearth spends a poor Town's coins on planters before the clinic and the school, so it says little of what a pair will do: ask the playtest.
58. **No Treat pairs with a Town page in wave one.** I4F asked for five (Quiet Lane with tea, Bandstand on the Green with cordial, Festival Ground with pies, Allotments with jam, Riverside Steps with cider). Each is a content line or two and each could be earned, but a bench Town has found one Town page at most by day 70, and a pair also makes the page's sites call that trade to the lots near them, which would want a round of measuring of its own. They wait for wave two.
59. **A stretch of town leaves its buildings their own evenings** (V5B's find, and what stood behind it). A pattern site took in every host among its members, so a bandstand that earned Bandstand on the Green lost its band night, and on the Town fixture (day 156) the eight Old Towns the Age of Steam makes of a grown Town held three taverns, the Market Square, its stalls and the post office, counted twice. Arcade Street, Old Town and Quiet Lane now take in only their pieces (`PLACES.streetPatterns`) and are walks; a site that is one host's own (the green, a corner cafe) keeps what the host brings (`Place.hosts`): its nights, the Bookish at a library, a guest's own inn. What is asked of a host is asked of every place that holds it: the captain's evening at the inn and the tavern's custom both read the building's own row alone, so an inn or a tavern on a corner cafe could never have met them (the review's find), and a guest's own inn is worth the stairs on a corner cafe and not along a street that passes its door. No Village is changed by the three patterns, which are the Town's; a Village's tavern on a corner cafe can now keep its night.
60. **An engine keeps its fire in.** A Town always has more jobs than hands (half to two thirds of them filled, on every seed), so a building runs on what it cannot lose. The two stokers ranked with the vendors, and each new farm's first hand came out of the boiler room; one stoker alone needs twelve hours for a day's coal. The coal waited behind the shops' shelves, and coal in a storehouse out of the engine's reach waited for a porter with nothing else to do, which a Town in spring does not have (nine days in store on the Town fixture, the boiler cold). Now both stokers rank as a food workplace's first hand (`ENGINE_HANDS` 0.5), the coal is carried before the shelves, and a relay of it goes ahead of other hauls, never out of a storehouse whose own porters reach the engine (with two such stores the review had a porter take the same two coal from one to the other and back all day). Saved Towns played on for 24 days with nobody at the controls had steam on 20 days where they had 7 (the fixture), and on 23, 20 and 19 where they had 17; two more, their purses hundreds below zero, stayed cold for most of it (2 days before and after, and 6 against 11), since the carrier brings no coal on credit. Nobody went hungrier. Nothing before the Age of Steam moves.
61. **A contract's goods come off the shelves too.** The offers and the "town holds" on the page counted all a town had of a good, the shops' shelves and the homes' pantries with it, and the cart loaded only from the makers' doors and the storehouses. A Town that uses a good keeps it on the shelves: rowan signed for fifteen cloth with forty to spare, and the cart went by them eight mornings running and paid the fee. It is the trap R3X found for the lanterns' candles. Now a contract is filled from the makers and the storehouses first and the shelves last, the fullest first, never under the family's reserve, its winter mark or what places want tonight; the pantries are the homes' own; and the offers, the page and the cart read one count (`systems/carrier/loads.ts`), a master's good at its maker's door in it (the page saw eight coats there and the cart none), less what the older contracts of the family take first. The hunt gets a kind for the class, `contract-unsent`. Rowan played on for two years from its trial kept one contract of five before and missed one; now it is offered seven, signs five and keeps four with the fifth on its way. The bench's Ledger signs when the town holds the goods once over; it asked for them three times over, and with an offer at half of what is spare it turned nearly all of them down.
62. **What a prepared pair does for the trial adds up.** Ruling 49 made two at a door hold it, and on the test Village that was the trial. In a grown Town the same preparation lost: oak failed ten seasons running, rowan three, and I4H's prepared scene lost 40 goods on the new fixture. Followed raid by raid, four things undid each other. A watchtower takes its crew first, so each tower the County's letter asked for took a member from a door, and one alone at a door never holds it (two hold it against three raiders from either side with nothing lost). The Watch mustered at 17:00 by one count and was posted at 18:00 by another, so members had the town to cross as the bell shut the gates, and stood outside their own palisade all night. The turn-out kept the richest door, where the Watch was posted too, and left the third open. And nothing told a player which three of a dozen stores the gang wanted. Now the doors have their two before a tower has anyone; the muster gives the stations the raid will; a member out in a raid has the key to the gates; the turn-out keeps the richest door the Watch has not taken; the Watch board and the trial card name the three doors (`ThreatView.doors`), through the raid's day and as the stores then stand; and the letters say two to a door. The bench had a fault of its own: its advisor compared the trial's year, counted from 0, with the calendar's, counted from 1, so what it does on the day (the posts moved to that day's richest doors, the tower, the turn-out) had never run. The advisor now asks the sim's own `raidTrialNow`. *The last round* (the final road had rowan fail its trial twice and birch once with two of the Watch at every door the gang wanted): a posted member met a raider up to two tiles from the door, and a door is kept only by a guard on it or beside it, so the raider walked past the pair who had come to meet him; where two doors stood four tiles apart both pairs met in the gap for the same man, and five of the seven walked in. The reach is one tile now (`POST_REACH`), and the golden year does not move. The three lost raids played again lose nothing, nothing and 16 units (a door the bench had left open), and all three are seen off. The bench now posts at the doors the board names, as a pair who reads it would, and leaves the turn-out's door to the turn-out.
63. **An empty home says why nobody has moved in.** The Homes bar went quiet with a dozen homes standing empty, and the Ledger zoned more: the bar counts free lots, and what keeps families away (a larder that could not see them to the thaw, hunger, a raid's fright, cold homes) was said nowhere. `arrivalsHeld` in the sim is the one rule both read: an empty home's card, the Homes bar's reason (`emptyHomes`) and the feed name what holds the families, and the audit reads the same bar, takes a working engine's two stokers for what they are, and weighs a queue at a bare shelf by what each home in it lacks.
64. **A Town eats what it grows.** The Town was tuned to claims, trials and coins, and no table read a breakfast. On the wave's hub oak, rowan and willow went hungry at the end of every winter, 18, 8 and 3% of their home-mornings from day 30 with a tenth of the homes without breakfast on 40, 18 and 7 mornings, where `main` with a third of the folk has none. The fields had done their part each time; the food stood at makers' doors, golden in the fields or in a granary a town away from the shelves. Nine rules changed, each in the spec (`13-ledger.md`, Labor and Logistics): a full door says that no granary is in reach; porters come before fishers in a hungry town; a farm keeps its first hand in autumn; four hands an hour move to a short autumn's harvest; the harvest comes in through winter; Farmland asks after its own hands; homes no longer take both of every night's starts; the fields count the winter in; and porters cross the town to a shelf nobody near can fill. The road's table and the outcomes now read breakfasts, and the hunt has `food-uncollected`. Tried and left out: R1's harvest buffer of 30 (rowan's Town came forward from day 54 to 38, and every pace is tuned on 10), a Town whose families wait for three days of food (it grew slower and went as hungry), one that puts by from Summer day 4 (no better), and fishers let go when the river freezes (it wants signs, words and the masters' leave).

Home-mornings without breakfast and bad mornings, tuned pairs from day 30 (the wave's hub and the rules now to day 132, `main` to day 120, where its pairs stop growing at the Village; the last row was read just before the last change to the raids):

| Rules | oak | rowan | willow |
|---|---|---|---|
| `main` | 0.4%, 0 bad, 120 folk | 0.1%, 0 bad, 118 folk | 0.1%, 0 bad, 152 folk |
| the wave's hub before | 18.0%, 40 bad, 292 folk | 7.8%, 18 bad, 316 folk | 2.9%, 7 bad, 260 folk |
| now | 0.7%, 0 bad, 407 folk | 1.2%, 1 bad, 316 folk | 2.7%, 5 bad, 446 folk |

What is left is a town outgrowing its fields: willow went from 330 to 401 folk in its fifth year, into a winter with 3.7 days of food and no farm lot free, with its Farmland bar lit and saying so, and one spring morning found 45% of its homes with an empty table.

65. **One fire a winter day** (`main`'s fault as well). The spec, the content's own note, the reserve, the woodpile's mark and the season card all say one firewood a home a winter day. From the Village on it was two: the warmth pass burned one at 07:30, and the evening's basket pass bought a second and booked it as used. A pair that put by exactly what the card asked ran out a day before the thaw, which is how oak failed its winter trial year after year and never saw the Town Charter. Now the warmth pass is the whole of it: it buys, burns, tells the price what the day asked for and remembers how it went for the basket's score.

## Lessons carried over (read first)

- **Some content moves every valley at once.** The sim derives a few figures from the whole of content at load: the charm reach (`CHARM_REACH`, from every def's largest charm radius, now 6: a radius past 5 widens every recompute), the decor reach, the clearance. I4.0's lighthouse had a radius of 6 and changed which charm chunks every valley queues from its third day. Keep new radii within today's largest, or say in your pull request that you mean to move them. The golden year (`r1-year.json`, the long tier) is the check: the autoplayer must send the same turns in a Village.
- **Stand-in content notes from I4.0** (each owner decides): the Merchants' house is sandbox-only for now (`modes: ['sandbox']`, no `grows`), so I4A makes it the townhouse's upgrade for Merchants in standard valleys (Ruling 16); the steam mill is a specialized building with only a road site rule and a 4-hour burn for 2 hands (the Bath House's shape), so I4B gives it Ruling 19's site and 1 coal a day of work; the inn carries the `tavern` tag and the tavern's pouring method, and the lighthouse is story-gated with no story naming it yet (`every-goal-is-achievable` skips it until the captain's arc does), both I4E's; every new building borrows an existing kit (`params.kit` names it), V5A's to replace (the Merchants' house is the townhouse kit at three storeys: 4,169 triangles near, over the home budget of 4,060 in `packages/art/src/levels.test.ts`, so its own look must come in under it).
- **A number read from the Mirror is up to an in-game hour old** (the stocks are the sim's last hourly report): never do exact arithmetic on it against a running town in an e2e spec; stop the clock (`state.time.desired = [0, 0]` in a fixture) or read the sim. Under Playwright in a cloud container the game clock runs at about 1.7 ticks a wall second, so a wall-clock wait is not a game-time wait: wait on `__qoti.clock().tick`.
- Write tests that hold when every system runs beside yours; isolate with `withoutSystems([...])` but never assume another system is absent.
- **Derived means a pure function of saved state when read.** Smoke at a tile, a district's policy at a lot, tonight's performance, a guest's plan (saved), a household's era look (derived on the client): work them out from saved state each time, or cache only against a key that covers every input. A seat joining from a snapshot must read what its partner reads.
- **Derived caches need a writer list** (R2X): the place index's counter is only as safe as the writers that bump it. The new hosts are buildings, already structural; a performance is a moving part of the draw.
- **One kind of choice, one source of order**: settle by priority, distance, days and id; choose offers and guests by hash; no new RNG stream. If you find you need dice, message the master first.
- **A rule that counts a run resets on one bad day**: count whole unless the design says running.
- **Content a Charter, innovation, master or calling unlocks needs care for valleys already past it** (`packages/sim/test/saves/version-8-unlocks.test.ts` checks the class). The Town Charter's own list is new.
- **Every hook on a hot path costs every resident**: a schedule override or a taste hook is called on every resident's every decision; return at once for anyone it is not about.
- **The money invariant** (`treasury + savings - external`) holds through everything: contracts, Port Amberly, guests, coal, paint and fees move money with `pay()` or `book()`.
- **A Village's money is a closed loop**: any new outside income or sink is measured as debt per resident (`npm run report -w @qoti/bench`, `owedPerResident`), seed by seed, against a fresh baseline taken on the hub after I4.0.
- **The bench plays two profiles**, tuned and newcomer; the lanes test plays the tuned one.
- **Never re-baseline a hash unless a rule changed, and say which rule** in the commit. The golden year (`packages/sim/test/golden/r1-year.json`, checked in the long tier) is re-recorded with `npm run golden:year -w @qoti/bench` when the autoplayer or a rule changes; the carrier's inert snapshot (`packages/sim/test/carrier/inert.snapshot.json`) and the worldgen pins likewise.
- No cycle edits another's file to make its own test pass: ask the master, or use the cross-track API below.

## File ownership

Each path has one owner in the wave. Outside your paths: small, necessary edits only (a registry line, an export, an additive contract member, a pinned count in a test), listed in your pull request. Contract files (`packages/sim/src/contracts/**`, `packages/content/src/types.ts`, `packages/protocol/src/messages.ts`, `apps/client/src/render/api.ts`, `apps/client/src/worker/messages.ts`, `packages/art/src/kits/types.ts`) are shared: additive members in their own commits.

### I4A, the Town Charter, its trial, Merchants and the era

- `packages/sim/src/systems/charter/**`, `systems/trials/**`, `commands/charter.ts`, the trial raid in `systems/threats/` (a new `systems/threats/trial.ts` with `scheduleTrialRaid`, and the one call into it from `pressure.ts`'s booking; the rest of threats is no one's in the wave), `systems/tiers/**`, `systems/services/**` (the clinic), `systems/era/**` (beyond I4.0's `valleyEra`), `view/era.ts`, the Town lines of `view/village.ts`'s Charter view.
- Content: the Town Charter in `charters.ts`, `era.ts`, the Merchants row in `baskets.ts`, `townBuildings.ts` (the clinic and the Merchants' house), the townhouse's `upgradesTo` line in `villageBuildings.ts`, the trial's words in `seasonsChronicle.ts`.
- Tests: `packages/sim/test/{charter,trials,tiers,services,era}/`.

### I4B, steam, coal and smoke

- `systems/steam/**` (the bodies of `smokeAt`, `steamRoom`, `worksWants`, the smoke settling), `systems/production/**`, `systems/specialized/**`, `systems/innovations/**`, `view/steam.ts`.
- Content: `steam.ts`, `steamBuildings.ts`, the numbers of coal and glass in `goods.ts`, the three rows in `innovations.ts`.
- Tests: `packages/sim/test/{steam,production,specialized,innovations}/`.

### I4C, districts, policies and styles

- `systems/districts/**` (the policies' and styles' bodies, district names, the restyle pass), `systems/zoning/**`, `systems/growth/**`, `systems/construction/**` (restyle jobs, the season plan's district), `systems/traffic/**`, `systems/hearth/patterns/detectors/oldTown.ts` and its registry line, `view/districts.ts`.
- Content: `districts.ts`, `styles.ts` (each style's `era`, the two Steam styles), `oldTown.ts` (Old Town's pattern def and its two pieces), the `styleWeights` reading of `callings.ts`.
- Tests: `packages/sim/test/{districts,zoning,growth,construction,traffic}/`.

### I4D, trade contracts and Port Amberly

- `systems/agreements/**`, `systems/carrier/**`, `systems/trade/**`, `systems/dock/**`, `view/agreements.ts`, the I4 lines of `view/balances.ts` and `view/tradePage.ts`.
- Content: `agreements.ts`, `neighbors.ts` (Port Amberly), the numbers of tea in `goods.ts`.
- Tests: `packages/sim/test/{agreements,carrier,trade}/`.

### I4E, the Town's evenings

- `systems/tourism/**` (guests, rooms, plans, purchases, performances), `systems/stories/**`, `view/tourism.ts` (`writeGuestRows` and the view), the guests' line of `view/evening.ts` (the edition's `extra`).
- Content: `eveningBuildings.ts` (library, theater, inn, post office, the Lighthouse), `tourism.ts`, Rook's arc in a new `captain.ts` and its registry line, Juniper's `mastery` in `stories.ts` and her `MasterDef` line in `masters.ts`, Bookish's library wish in `wishes.ts`.
- Tests: `packages/sim/test/{tourism,stories}/`.

### I4F, the seven pages and the feats

- `systems/hearth/patterns/detectors/{arcadeStreet,quietLane,festivalGround,allotments,riversideSteps,bandstandOnGreen,oldTreeSanctuary}.ts` and their registry lines, the Town pages' hint order in `systems/hearth/patterns/engine.ts`, their closest attempts in `systems/hearth/patterns/progress.ts`, the hint leak's one line in `systems/hearth/wishes/index.ts`, the bodies of the feats' predicates in `conditions/feats.ts`.
- Content: `townPatterns.ts`, `townDecor.ts` (the pages' unlock pieces), `townAchievements.ts`.
- Tests: `packages/sim/test/{hearth,achievements}/`.

### I4G, the Town's interface

- In the client: `ui/**` (the panels, books, words, cards, feed, pickers, shelf, chapter and storybook), `input/catalog.ts` (the picker by era), `input/tools/district.ts` and its registry line, `state/undo.ts`, `state/mirror.ts` (beyond I4.0's signals), `app/` hooks (`session.ts` lines, `seasonsHook.ts`, `teaBreakHost.ts`), the smoke overlay (`ui/lenses.ts` lines, `render/overlaySmokeDraw.ts`, its builder and dispatch lines in `render/layers/overlays.ts`), `ui/icons.tsx`; e2e specs named for what they check; scenes for the Town in `tools/shots/shots.mjs`.
- Senders owed: every I4 command (`OWED_SENDERS` names I4G).

### I4H, the bench

- `tools/bench/**` (advisors, `lanes.ts`, `outcomes.ts`, `targets*`, `audit.ts`, `autoplay.ts`, `debt.ts`, `benchReport.ts`, a new `townSystems.bench.ts` and `townOutcomes.ts`), `packages/sim/src/view/health.ts` and `healthContent.ts` (the I4 kinds; other cycles name theirs in their pull requests), `apps/client/scripts/grow-fixture.mjs` and a Town fixture (`apps/client/src/app/fixtures/town.qoti`, the `town` kind's line in `apps/client/src/app/fixture.ts`), the golden year when the advisors change.
- Tests: `tools/bench/src/**/*.test.ts`, `packages/sim/test/health/`.

### V5A, the Steam kit on buildings

- In `packages/art/src`: `kits/{parts,roofs,details,style,district,grown,rows,buildings,business,workplaces,workshops,services,specialized,village,modules,construction}.ts`, the new buildings' kits, `surface.ts` and `patterns.ts` (new surfaces), `materials.ts` values, `palette.ts` by append (shared with V5B).
- In the client: `render/layers/buildings.ts`, `render/kitGeometry.ts`, `render/defs.ts`, `render/lots.ts` (rows across eras), the debug era switch for kits; the gallery's Steam section (`apps/gallery`); the `steam` scene in `tools/shots/shots.mjs`.

### V5B, the era's light, smoke, pieces, clothes and moment

- In the client: `render/{lightMap,lighting,look,material,wind,bandstand,lookInput}.ts`, `render/layers/{lights,effects,street,festivalFx,agents,decor,dressing,musicians,bandstand}.ts`, `apps/client/src/audio/**` (the music by the valley's era; the brass band's slots); its own scenes in `tools/shots/shots.mjs`.
- In `packages/art/src/kits`: `residents.ts` and the wardrobe files it draws from (`people.ts`; new hats), `decor.ts`, `fineDecor.ts`, `garden.ts`, `festival.ts`, `props.ts`, `lamplight.ts` (the gas lamp, the iron bench and railing, the heritage plaque and old town lantern, the pages' unlock pieces), `palette.ts` by append (shared with V5A).

### Shared, by turn

- One sorted line each: `packages/sim/src/index.ts` (exports), `systems/index.ts`, `commands/index.ts`, `packages/content/src/index.ts` (but the goods, stories and neighbors lists are append-only, so their new rows go last), the detectors registry, `apps/client/src/ui/panels/index.ts`, `input/tools/index.ts`, `ui/lenses.ts`, `render/layers/index.ts`, `packages/art/src/kits/index.ts`.
- `packages/content/src/goods.ts`: I4.0 appends coal, glass and tea; each owner tunes only its own goods' numbers.
- `packages/sim/src/conditions/**`: I4.0 wires the new counts and predicates to their owners' stubs; bodies live in the owners' files.
- Wired by I4.0 and no one's in the wave: `systems/residents/**` (I4.0 exports `plannedCounts`, wires `worksLate` into `keepsLongHours` and the hosts' `favoredBy` into the taste), `systems/places/**` (I4.0 wires `performanceAt` into the draw and the guest flag into `recordSale`), `systems/hearth/charm/**` (I4.0 wires `smokeAt`), `systems/logistics/**` (I4.0 wires `deliveryFirst`), `systems/market/**` (I4.0 adds coal to `INPUT_ONLY` and hides tea until it can be had), `view/agents.ts` (I4.0 wires `writeGuestRows`), `view/index.ts` and `view/seasons.ts` (I4.0 adds the building and weather fields), `state/**` (I4.0's saves).
- Tests that pin counts (`content/validate.test.ts`'s numbers of patterns, feats and specialized buildings, `registries.test.ts`'s tool list, `shelf.test.ts`'s doors): update the number in the commit that adds the thing, and say so.

## Stand-ins (each replaced by its cycle)

Every stand-in keeps today's game: nothing a player meets changes before the Town Charter goes on the board, which the stand-in holds off.

| Stand-in | Where | What it does now | Replaced by |
|---|---|---|---|
| The Town Charter on the board | `systems/charter` (the next Charter at the seal) | stays off the board after the Village seal | I4A |
| The Town claim and trial | `systems/trials` (`TRIAL_KINDS` has no `raid` row), `systems/threats/trial.ts` (`scheduleTrialRaid`) | no trial raid; never sealed | I4A |
| The era turning | `systems/trials` (the seal) | the era stays the Old Age | I4A |
| Merchants | `systems/tiers` (`near`, `watched`, `jobFits`) | the basket is in content, but `merchant` is never unlocked | I4A |
| The clinic | `systems/services` | a building with health cover and nothing more | I4A |
| Smoke | `systems/steam/api.ts` (`smokeAt`, the settling) | no smoke anywhere | I4B |
| A steam mill's room and coal | `systems/steam/api.ts` (`steamRoom`, `worksWants`) | 0, nothing bought | I4B |
| The three innovations | `systems/innovations/measures.ts` | never met (the era never turns) | I4B |
| Policies | `systems/districts/api.ts` (`policyAllows` true, `policyDesirability` 0, `worksLate` false, `deliveryFirst` false, `eveningStreetAt` false, `growsInEra` the valley's) | no policy does anything | I4C |
| A district's style and name | `systems/districts/api.ts` (`styleFor`, `districtName`) | the lot's own style; "District N" | I4C |
| Restyling | `systems/districts/index.ts` | nothing restyles | I4C |
| Old Town | `systems/hearth/patterns/detectors/oldTown.ts` | never found | I4C |
| Contracts | `systems/agreements/index.ts` | none offered | I4D |
| Contracts kept | `systems/agreements/api.ts` (`agreementsKept`) | 0 | I4D |
| Guests | `systems/tourism/index.ts`, `view/tourism.ts` (`writeGuestRows`) | none | I4E |
| Performances | `systems/tourism/api.ts` (`performanceAt`) | 0 | I4E |
| The seven pages | content `townPatterns.ts` (detectors not yet registered) | never found | I4F |
| The feats' predicates | `conditions/feats.ts` (`fifteenMinuteTown`, `reformedAtBond`, `oldFriends`) | false | I4F |
| Era looks | `apps/client/src/render/kitGeometry.ts` passes `params.era`; the kits ignore it | every building draws Old Age | V5A |
| Gas light, plumes, the moment, clothes | `render/layers/{lights,effects}.ts`, `render/look.ts`, `festivalFx.ts`, `render/lookInput.ts` | the old lamp color, no plume, no grade, Old Age clothes | V5B |

Not stand-ins (real from I4.0): the contracts and their helpers, `valleyEra`, `Building.era` set at a site's creation, `CharterState.sealed`, `windOf`, `districtAt`, the district and agreement commands (validate and store), the new hosts on the round with their seats and shelter, `plannedCounts`, the hosts' `favoredBy` in the taste, the era gate in `meetsRequires`, the migration, the views and the Mirror's new signals.

## Handshakes

### Who writes what

| State | Written by | Read by |
|---|---|---|
| `WorldState.era` (`EraState`: the era, since which day) | I4A (the seal) | `valleyEra`, construction (`Building.era`), `meetsRequires` (the era gate), the innovations (I4B), I4C (restyle, Old Town), I4E (band nights), `EraView` (V5A, V5B, I4G) |
| `CharterState.sealed` | the judge (I4.0 real; I4A's seal) | `trialPassed`, the Charter view, I4G's chapters |
| `Building.era`, `restyled` | construction at a site's creation (I4.0 real); I4C (restyle, old town growth) | V5A (the kit's era), Old Town, I4H |
| `Building.smoke`, `rt.burned` | I4B (the day's settling; the engine's burn) | `smokeAt` (charm, so draw and desirability), `BuildingView.smoke` (V5B's plume, I4G's overlay), I4H |
| `map.district`, `districts` rows | the district commands (I4.0 validates and stores; I4G sends); I4C (names, the restyle under way) | I4C's readers, V5A (style and era per building), V5B (lamp color, street furniture), I4G, I4H |
| `agreements` (offers, accepted, results, kept) | I4D | I4G, `agreementsKept` (Contract Kept, I4F), renown, I4H |
| `tourism` (guests with their rooms and stops; the season's tally) | I4E | the edition, the place card, `PlaceState.guests`, I4G, I4H |
| `PlaceState.guests` | I4E | I4G (place card), the edition |
| `Household.tier` `merchant` | I4A | baskets, storeys, V5A (floors by tier), I4G |
| `trial` (the Town's raid trial) | I4A | I4G, I4H |
| Pattern sites | I4F, I4C (Old Town) | places (every site is a place), the Pattern Book, charm, tourism (Old Town) |
| Story state (Rook, Juniper) | I4E | letters, masters |

### Cross-track API (signatures fixed by I4.0)

| API | File | Body by | Readers wired by I4.0 |
|---|---|---|---|
| `valleyEra(state)`, `buildingEra(b)` | `systems/era/api.ts` | I4.0 (real) | construction, `meetsRequires`, views |
| `windOf(state)` | `systems/weather/wind.ts` | I4.0 (real) | `smokeAt`, `WeatherView.wind` |
| `smokeAt(state, x, z)` | `systems/steam/api.ts` | I4B | charm's compute (noise, before the muffle) |
| `steamRoom(state, sp)` | same | I4B | `capacityOf` (`specialized/api.ts`) |
| `worksWants(state)` | same | I4B | the carrier's essentials |
| `districtAt(state, tile)` | `systems/districts/api.ts` | I4.0 (real) | everything that asks |
| `policyAllows(state, lot, trade)`, `policyDesirability(state, lot)`, `styleFor(state, lot)`, `growsInEra(state, lot)` | same | I4C | growth and zoning (I4C's own files) |
| `worksLate(state, r)` | same | I4C | `keepsLongHours` (`residents/schedule.ts`) |
| `deliveryFirst(state, b)` | same | I4C | the porters' job order (`logistics`) |
| `eveningStreetAt(state, tile)` | same | I4C | traffic's evening check (I4C's own) |
| `agreementsKept(state)` | `systems/agreements/api.ts` | I4D | conditions (`agreementsKept`) |
| `postOfficeStands(state)` | same | I4D | the offers (I4D's own) |
| `performanceAt(state, place)` | `systems/tourism/api.ts` | I4E | the draw (`DrawParts.performance`, `places/draw.ts`) |
| `writeGuestRows(state, out, n, grow)` | `view/tourism.ts` | I4E | the agent frame (`view/agents.ts`), after the day visitors and raiders |
| `plannedCounts(state)` | `systems/residents/round.ts` | I4.0 (real, exported) | tourism |
| `fifteenMinuteTown`, `reformedAtBond`, `oldFriends` | `conditions/feats.ts` | I4F | conditions (code predicates) |
| `innByRiver` | `systems/tourism/api.ts` | I4E | conditions (Rook's step) |

As built in I4.0 (beyond the table): `eraOpen(state, eras)` (`systems/era/api.ts`) is the era gate both `meetsRequires` and `decor.place` use; `InsertOptions.era` lets growth raise a building in another era than the valley's (I4C's `growsInEra`); `stylesOpen(state)` (`systems/growth/desirability.ts`) is the styles the growth pass may pick, those of the eras reached; a building's district is read from the `district` layer (`districtAt`; the client has the layer), so `BuildingView` carries no district; the views are `view/era.ts` (I4A), `view/districts.ts` (I4C), `view/agreements.ts` (I4D) and `view/tourism.ts` (I4E), each a real view its owner extends (the stand-in parts are marked).

### The order of a day (I4 systems: districts 25, steam 31, agreements 47, tourism 101)

| Time | System (order) | I4 work |
|---|---|---|
| 00:04 | weather (14), then steam (31) in the same tick | the day's weather and `windOf`; each works' smoke for the day from yesterday's burn and today's wind; charm chunks under the plumes marked (I4B) |
| 00:08 | trials (95) | the Town's trial announced, run and judged; the seal turns the era and opens the next Charter (I4A) |
| 00:40 | threats (80) | pressure as before; on day 1 of the trial season the trial raid is the season's raid (I4A) |
| 01:00, 09:00 to 16:00 | growth (26) | policies in the trade choice and desirability, styles at `growLot`, old town growth (I4C) |
| 06:10 | districts (25) | the day's restyle jobs to the builders (I4C) |
| 09:00 | tourism (101) | guests leave by the gate (I4E) |
| 09:54 | agreements (47, hourly at 54 past) | offers on days 1 and 4 of a season (I4D) |
| 10:00 | carrier (65) | contract loads first in the room out; coal for the works as an essential; Port Amberly's goods (I4D, I4B's `worksWants`) |
| 16:00 | tourism (101) | guests arrive at the valley gate and take rooms (I4E) |
| 17:00 to 18:00 | residents (50) | residents plan the round over the hour (as built); a mill quarter's hands plan at 19:00 (I4C, through `keepsLongHours`) |
| 18:00 | tourism (101) | guests plan their stops on the room the residents left (I4E) |
| 18:00 to 21:00 | market (62), places (73), tourism (101) | residents buy at stops; guests buy after them; a show or band night adds to its host's draw (I4E) |
| 19:00 | residents (50) | a mill quarter's workshops end their late shift (I4C) |
| 23:54 | agreements (47) | deadlines judged: kept or short (I4D) |

### Events

| Event | Emitted by |
|---|---|
| `era.changed` (`EraView`) | I4A, at the seal |
| `districts.updated` (`DistrictView[]`) | the district commands (I4.0); I4C when a restyle moves on |
| `agreements.updated` (`AgreementView[]`) | I4D: an offer, an acceptance, a delivery, a result |
| `tourism.updated` (`TourismView`) | I4E: arrivals, departures, tonight's plans |
| `charter.updated`, `trial.updated` | as before; I4A for the Town's goals, claim and trial |
| `building.updated` | as before; I4B when a works' smoke changes, I4C when a restyle finishes |

### Panels and the views they read (I4G)

| Panel | Reads |
|---|---|
| The Charter board and the goal pill | `CharterView` (the Town's goals, `sealed`, what the era opened), `TrialView` (the raid trial) |
| The trial card | `TrialView` and `ThreatView` (the raid's telegraph), as the Village's trial and C5D's raid card |
| The era moment's title card | `era.changed`, `EraView` |
| The Districts book and the district brush | `DistrictView` (name, policy, style, era, the restyle under way); sends the district commands |
| Contracts (feed line, the trade page's orders, the post office's inspector) | `AgreementView`; sends `agreement.accept`, `agreement.decline` |
| Balances | Port Amberly in Neighbors (generic), contract loads in the trade page |
| The building inspector | `BuildingDetail` for the steam mill (coal, smoke, the mill it drives), the Glassworks, the Printing Press, the clinic, the inn (rooms, tonight's guests), the theater and bandstand (the next show or band night), the library, the post office (offers), a building's era and style |
| The home inspector | the Next tier line for Merchants (generic since R1) |
| The place card and the evening edition | `PlaceView.guests`, `DrawParts.performance`, `TourismView`, the edition's lines (sim-written) |
| The smoke overlay | `BuildingView.smoke`, `WeatherView.wind` |

V5A reads `BuildingView.era`, `style` and `district` (and `params.era` in the kit key). V5B reads `DistrictView`, `BuildingView.smoke`, `WeatherView.wind`, `EraView` and `era.changed`, the households' ids and the era's day (for clothes, derived on the client), and the bandstand's band nights (from `PlaceView`).

## What waits for wave two (shapes already reserved)

| Item | Reserved | Wave two designs |
|---|---|---|
| Parcels and expansion | the `parcel` layer and `parcelUnlocked` (every parcel open) | the unlock state, purchase, bridges, camps and dens, Watch expeditions, what a migrated valley keeps |
| The worldgen rim | nothing (worldgen changes only new valleys) | the rim's slope, the horizon meeting it |
| Canals, barges, locks | `Water.canal` 4 | digging, the walk grid, barges as carriers, locks |
| Levees, irrigation, the moat | names only (`DefenseDef`, the floodplain overlay) | the flood's and drought's rules with them |
| Great owl, river raiders, bandit chief | none yet (wave two's contracts add the ids) | approach, targets, counters, patrol routes |
| The block builder | none | blocks, plots, adapting pieces, the Lighthouse rebuilt by blocks |
| Time-lapse | nothing in the sim | stored periodic snapshots and the player |
| Coal seams and sand deposits | `Deposit.sand` 3, `Deposit.coal` 4 | seams with parcels, the coal pit |
