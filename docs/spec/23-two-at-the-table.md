# 23. Two at the table

Eight ideas for the evenings of a pair, accepted by the owner on 2026-12-23 ("love the new style, and ALL gameplay suggestions"). They stand on what is built: the evening round and its places (`19-evenings.md`), the two lenses (`16-coop.md`), the Chronicle (`12-hearth.md`), the seasons (`14-challenge.md`). Every number here is a starting value *(tune)* and lives in content. Status: being built in E1 (`docs/build/e1-wave-notes.md`).

**Why.** The town was good at growing and good at evenings. What it lacked was a reason for the two of you to turn to each other. A list per lane is played side by side; these eight are played together, and most of them ask you to talk.

**The shape of a session** (about one season, six days, some three quarters of an hour):

| When | What |
|---|---|
| The season's first morning | The season card, then **a hand of undertakings**: you draft the season's shape between you |
| Every morning at 06:00 | **The card on the table**: one thing for the Hearth, one for the Ledger, one for you both |
| Day 3, afternoon | **The town meeting**: two petitions, one seal |
| Through the season | **The season's riddle**, half its clues in each lens |
| Every evening from 17:00 | **The evening walk**, and what you noticed on it is tomorrow's card |
| Once in a valley's life, each | **Things that take two** |
| Autumn, then winter | **The valley takes a turn**: foretold, then done |
| Always | **Places remember** what happened at them |

**How they arrive.** Not all at once (P6). A Hamlet has the card, the memories and the walk from its first day. From Village rank on, the rest open one a season, in this order: the hand of undertakings on the first morning of the first whole season as a Village; the town meeting on that season's day 3; the riddle the season after; the valley's first turn is foretold in the first autumn that finds the town a Village. Things that take two wait for their own moment. A valley already past a step when it first opens on this version gets them with at least two days between one opening and the next (`TableState.opened`). Each is introduced by somebody in town in a letter of a few lines, never by a popup.

**Solo is first class.** A valley of one seat (`soloValley`) never reads "you both" or a partner's name. Where two hands are needed a resident lends the other, and it is somebody: the grown-up with the most hearts who is free, named, with something to say. The same stand-in serves a pair when one of them is away, so nobody ever waits on a partner who is asleep (P9), with one exception: a draft or a petition waits for an absent partner as long as its own clock allows, since those two are the pair's to settle.

**One rule for all of them.** Nothing here can be lost by not playing it (P5). A riddle unsolved stops by itself, a petition unheard comes back, a hand not drafted is played for you, a walk not taken is an evening at home.

---

## 1. The card on the table

> There are nineteen books and a good many lists. Put one card on the table: one thing for the Hearth, one for the Ledger, one for both of you, chosen from what the town is short of. Fold the rest behind it.

- **Dealt at 06:00**, by the sim, the same card on both screens (`TableState`, `systems/table`). Three lines at most: *hearth*, *ledger*, *both*. A line is one sentence that says what is wanted and a second that says what would do it ("Fourteen people walked Mill Lane in the dark last night. / A lantern anywhere on it."), with a count when there is one ("2 of 5").
- **Asks come from sources** (`systems/table/asks/`, one file and one registry line each), pure readers of the state that each offer candidates with a weight from 0 to 100. The first set: a larder or a firewood store that will not last; a festival with no plan by day 4; an open gap; the Charter's nearest open goal in each lane (and for *both*, the goal furthest behind); people who stood last evening for want of a seat; homes that wait on evenings, and homes that wait on land; a wish that can be granted today; a season's reserve under its mark after midsummer; a work day waiting to be called; a building idle for want of something the player can fix; a trade contract about to fall short; what you noticed on last evening's walk; the undertakings of the season; a petition waiting; a riddle with something new in it; something that takes two and is ready; what the valley has foretold.
- **Choosing**: the heaviest in each lane, with a hand on the scale for variety (a kind that lay on the table yesterday weighs 15 less) and none for fuss: a line stays until it is done or gone, unless something of 90 or more turns up (hunger, cold, a raid tonight, a flood tomorrow). `both` prefers what truly needs the two lanes.
- **Done** is read by the source every hour, never clicked. A done line is stamped on the spot, with the hour and the seat that did it, and *nothing takes its place until morning*. That is the point: when the three stamps are on, the card says you are done and the evening is yours. Three lines stamped in a day is a *clear table*; the season report counts them.
- **Not tonight**: `table.setAside { lane }` puts a line away for three days and deals the next. No penalty, no nagging.
- **On screen**: one card lies at the lower left of the screen, cream card on the valley, three lines each with its lane's ink. The left feed is the back of it: its foot says how many more things the town has thought of ("and nine more behind it"), and turning it over shows today's feed as it is now. Gap pins stand on the ground only for what is on the card, or while the back is open. Hovering a line lights what it is about on the ground; a click goes there or opens the right book on the right page. While the first days guide is open its tasks are the card and nothing else is dealt.
- **The Books shelf**: nineteen books stay on their shelf. Books with something in them that is on the card today stand a little out of the row; nothing else blinks.
- **Data**: `table: { day, lines, aside, opened, clear, stamped }`. **Event** `table.updated`.

## 2. Places that remember

> The bench where two people met. The well where the gang was stopped. A place keeps up to five things that really happened there, its regulars tell them, and each makes it draw people a little more. Move it and they are gone.

- **A memory** is written when something happens at a place (`remember`, `systems/keepsakes/api.ts`): its kind, the day, who was in it, and one sentence written then and kept as it was written, because people move away and sentences should not. Kinds are content rows (`content/keepsakes.ts`), each with a weight.
- **What counts**: a couple's first evening together; somebody's first friend in town; a proposal; a wedding party's tables; a raid turned back here, a captive taken here; a picnic or a tea party that went well; four stars or more at a festival; a wish granted here; a first sighting; the evening a newcomer first came out; a retirement's last working evening; a riddle solved here; a petition heard here; something that took two; a walk that ended here with everything put right; the water's highest mark. Ordinary things (another friendship, another cider) are not memories.
- **Five at most.** A sixth pushes out the lightest, and of equals the oldest. One of a kind a season for a place, so no bench is all proposals.
- **What it is worth**: 3 points of draw each (`DrawParts.memories`), so a place with five draws 15 more, as much as a custom on its day. A place keeps count of its **regulars** (the residents who came most this year, three at most shown); of an evening a regular sitting beside somebody who is not a friend yet *tells one*, and the two gain friendship points as if they had met twice.
- **Where it stands is what it is.** A memory belongs to a spot. Move the bench more than two tiles, take it down, build or pave over it, and its memories go. A place taken down by mistake has until 06:00: anything to sit at or gather round within two tiles of the spot takes them on (so undo loses nothing).
- **The guardrail**: any tool that would do it (move, erase, a road or a building over it, a plan's approval) asks first, once, with the memories written out: "This bench keeps three things that happened here. Move it and they are gone." The answers are *Leave it be* and *Move it anyway*.
- **On screen**: each memory leaves a keepsake on the place, small and real: two initials cut in the bench, a horseshoe over the well, a ribbon on the tree, a paper star, a pressed flower in the lantern's glass. The place card has a page, *What happened here*, told by its regulars in their own voices. The endpaper map marks them.
- **Data**: `PlaceState.memories?`, `.regulars?`, `.spot?`; `keepsakes: { orphans }` for places taken down since 06:00.

## 3. The evening walk

> At five the clock already slows and the light is at its best. One key, and both cameras come down to the street side by side, along a route you draw together. Each of you may notice three things on the way. What you noticed is tomorrow's work, and nothing else is on the list.

- **The way**: from 16:00 either seat may lay a way: `walk.point { tile }` puts down a point (up to eight, either of you, each in its owner's color), and the sim finds the way between them along roads and paths, up to 140 tiles. *The usual way* proposes last time's, or the round's busiest streets the first time. A way may end at a place with a seat, and then so does the walk.
- **Setting off** (`walk.setOff`) from 17:00 to 20:30. The other seat gets a card at the door ("Kat has her coat on") and one key to come along, then or at any point on the way. Whoever stays home stays home.
- **You are people now.** The two of you walk the street as two figures with a lantern each, a scarf in your seat's color, at a stroll (a tile every four ticks), side by side where the street allows. While a walk is on the clock runs at 1x at most, whoever asks. People you know raise a hand; those with four hearts and more stop you with a word; children and dogs fall in behind for a bit. In a solo valley, or with your partner away, a resident with hearts for you comes along and does some of the noticing.
- **The camera** comes down to a tile or so behind and above your own shoulder, looks where you are going, and turns with the pointer as a head turns. Passing a place that remembers, its best line rises off it in handwriting. Escape, or the key again, goes home.
- **Noticing**: along the way the sim knows what is there to be seen (`sightsAlong`): it is really there, in the state. As you come within six tiles a sight shows as the faintest catch of light; look at it and press, and you have noticed it. Three each. The kinds (`content/sights.ts`): a dark corner people walked through; a couple with nowhere to sit; a shop shut early for want of anything to sell; a place nobody came to; a stretch with nothing kind to look at; a workshop loud at suppertime; a cold door in winter; a home with nobody in it; a building standing idle; somebody alone; a trodden shortcut that wants a path; a view with nowhere to look at it from. Each has a lane, a sentence, and a test for when it is put right.
- **The end**: at the last place there is a seat you sit down side by side, the camera turns to what they are looking at, and stays until you get up or it is 21:00. The evening edition says where you went.
- **Tomorrow**: next morning's card holds only what you noticed (up to six lines, by lane) and nothing else is dealt until they are put right or three days have gone. The seat that puts one right is credited in the edition, and whoever it was about says so. When all of them are put right before the next walk the next walk is a *lap of honor*: the street comes out for it, each person helped gains a heart, and the place it ends at remembers it.
- **Data**: `walk: { now, last, noticed, nextId, walks, putRight }`. **Commands** `walk.point`, `walk.unpoint`, `walk.setOff`, `walk.join`, `walk.leave`, `walk.notice`.

## 4. The season's riddle

> Something true and slightly odd is going on in the simulation. The Ledger's view shows half the clues and the Hearth's the other half, so you have to talk. It ends in a choice, tell the town or keep the secret, and somebody remembers which.

- **It is really happening.** On day 1 of a season (from the second as a Village) the sim picks a riddle whose needs the town meets and a resident to be behind it (`systems/riddle`). From then on, on the nights the riddle says, that resident gets up and does it: walks to the well with flowers and home again, takes one candle from the storehouse, mends a fence that was broken, rings the bell once at four. The candle leaves the store. The posy stands by the well in the morning. A player who follows the right person at the right hour sees it happen, and that is a way to solve it.
- **Clues** (`RiddleClue`): six to eight a riddle, dealt over days 1 to 4, half of them *numbers* and half of them *sights*. Numbers are found in the books: a line of the Balances with one unaccounted for, a till a coin over, a store's inspector, the hour a door was last used. Sights are found on the ground and in people: the posy and what it is made of, footprints in the dew, a lit window at two, a remark. A clue is true, checked against the state when it is dealt.
- **Half each.** When a riddle opens each seat takes the half of its lens and keeps it till the end. Your board shows your clues, and for the other half only how many there are: "Kat has three of these." Flipping the lens does not help. In a solo valley both halves are yours.
- **It is fair.** Six people could have done it. The number clues together leave two or three of them; so do the sights; together they leave one. The generator proves it before the riddle opens (a test holds it for every riddle on many towns), and picks another resident or another riddle if it cannot.
- **Naming**: `riddle.name { who }` once a day, by either seat. Wrong, and the person is good about it, tells you where they were, and that is another clue. Right, and they tell you why: a page long, true to who they are.
- **The choice**: *Tell the town* or *Keep it between us*; both seats lay a hand on the same answer (as the meeting's seal). Told: the town takes it up (a small lasting thing that depends on the riddle: a custom, a piece, a place's memory), and the person is a little shy about it for a season. Kept: the person gains a heart and *remembers*; some seasons later, when it is useful or when it is only kind, they pay it back, and say what for. Both are good ends; neither is hinted at as the right one.
- **Unsolved** by the end of day 6 it stops, and the Chronicle says that whoever it was has stopped.
- **The first eight** (`content/riddles.ts`): *Flowers at the well*; *Every third night* (the lamp oil); *The loaf that walks*; *Four in the morning* (the bell); *A ring in the grass* (somebody is learning to dance); *Mended by morning*; *A coin too many*; *A light in the empty house*.
- **Data**: `riddle: { now, past, owed }`. **Commands** `riddle.find`, `riddle.name`, `riddle.settle`.

## 5. The town meeting

> Once a season two residents you know bring opposite petitions. Each of you is dealt one to argue for, not the one you would pick. You settle it with one shared seal, and it becomes a custom for good, with something gained and something given up.

- **Posted** on day 1, on the board by the Town Hall: two names, two sentences. **Heard** from 14:00 on day 3 to the end of day 5, whenever you sit down to it; people gather outside the hall while it is open.
- **The two sides** (`content/petitions.ts`, a petition a row): what each asks, who brings it (somebody whose trait, trade or street makes it theirs, with two hearts or more: people you know), what it *gives* and what it *costs*, both real and both written on it before anybody chooses, and what you will see change.
- **Dealt crosswise**: the seat in the Ledger's lens argues the side that warms the Hearth, and the other way about. With both in one lens the deal alternates by season. Your brief holds three facts drawn from the town itself, with today's numbers in them ("Eleven people went home by the lane after ten last night, and nine of them were singing"), and only you see it. The arguing is yours: the game brings the facts and keeps out of it.
- **One seal**: each seat lays a hand on a side (`meeting.hand { side }`); when both lie on the same side the seal comes down on the spot. No vote, no timer, no majority. In a solo valley your hand alone seals it, after both petitioners have had their say.
- **For good.** The custom goes in the Town Book under *Settled at the meeting*, with the date, both names and yours, and on the board outside. The one who lost is put out for three days and then gets on with it. A petition never comes twice; one not settled by the end of day 5 comes back next season, and the hall says so.
- **The petitions** (sixteen): shutters at nine, or music till eleven; the old oak, or the wider lane; hens in the lanes, or hens behind fences; bread at one price for everybody, or bakers name their own; a night watchman's call, or let people sleep; washing across the street, or washing round the back; Sundays (day 6) closed, or the stalls open every day; swim where you like, or from the steps; carts keep to the edge, or carts take the middle; the bell on the hour, or only when it matters; a bench wherever two people ask, or benches where the town plans them; the orchard is everybody's, or the orchard is the orchardman's; strangers sleep at the inn, or strangers sleep where they are asked; snow is cleared by the hall, or each to their own step; the lamps lit all night, or out at midnight; the gate stood open, or a penny at it.
- **Data**: `meeting: { now, settled, heard, back, last? }`. **Commands** `meeting.hand`.

*As built*, where the rules above needed a call:

- **Of a weight.** Every side gives something a town will feel and asks for something it will feel, and no side is the better bargain: `content/petitionWeights.test.ts` weighs each effect against one percent more from every workshop, says why each is worth what it is, and holds the two sides of a petition within two and a half points of each other. Each pair also pulls at least one same thing opposite ways, so there is no having both.
- **Who brings it, and how they talk.** A side lists the people who would ask for it (a trait, a trade, an age, a household), and the town's own best match with two hearts does, preferring two who stand to each other somehow: married, a couple, friends, at work together, neighbors a few steps apart. The board says how ("They are married to each other. Supper has been quiet."). What somebody asks is written three ways, for the gruff, the warm and the quiet, and their traits say which they are; so is how they take losing.
- **A brief** is three facts of the six to eight a side has, picked from the five strongest that have something to say that morning. A fact is a reader of the state (`systems/meeting/facts.ts`), three wordings, and silence when its number is dull. The numbers are the morning's and stay as they were counted.
- **Which petition.** One put off comes first, brought by the same two about the same tree while all of them stand. The first a town ever hears is one of four that every town understands. After that it is a roll of the season among those the town can hear (no hens without a farm, no swimming in winter), and one with too little to argue about gives way to one with more. Opened late in a season, it goes up at once and is heard that day; from the fifth day it waits for the next.
- **A partner long away.** A hand laid keeps until the other is back, for as long as the petition is up, and one put off comes round again. The second time round, when the partner has not been seen since it first went up, somebody of the town's lends the second hand (`standIn.ts`), and the page says whose it was. A petition waits for somebody, and never for good.
- **A bench where two ask** is a real one. In a town that has settled on it a bench goes up on the second morning of every season, beside a road and half way between the doors of two friends who live apart: the first for the one who asked at the meeting and whoever they had in mind (`systems/meeting/benches.ts`).
- **The room** (`ui/meeting/`). The petition on the table beside the card opens it, and so do the hall's word in the news and a click on the board outside. It is a room, not a panel: the board with its two papers, a wall with the hour and the season in its window and both your coats on the pegs, and a table with weight. Your brief lies on your side with your ribbon round it and is read by taking it up; your partner's lies across the table face down, and what is in it is nowhere on your screen. Each side has two places worn into the wood, and each of you a hand. When both lie on one side the name is written on the page, the stamp is lifted and comes down, the hall bell answers from outside, whoever asked says thank you, and only then does the other paper let go of a nail. Everything on both papers and in the brief fits without scrolling from 1024 by 700 up. The sealed petition stays on the table until the next goes up (`meeting.last`), so a seat that was away sees the stamp come down too, once.
- **In the street.** The board stands outside the hall from the first petition on, with the season's papers on it, and ten or so people stand about before it while the hall is open, the two who brought it at either end. Every custom leaves one thing to see (`render/customs.ts` plans them from the Mirror; a test holds every custom to it): new things are `layers/customs.ts`, `layers/hens.ts` and, for the people in them, `customPoses.ts`; what a custom bends that was there already is asked for by its own module through `state/settled.ts` (the bell, the watchman, the shutters, the lamps, the carts). Everybody in a scene is a resident the sim has indoors, under their own name.

## 6. A hand of undertakings

> Before each season you are each dealt a hand. Keep one, pass the rest across, three times round, then turn them over together. Every season gets a shape, and no two valleys play alike.

- **The draft** opens on the first morning of a season. Each is dealt four cards. Keep one, pass the rest; keep one, pass the rest; keep one, the last goes back in the drawer. Then each lays one of their three face down, and they are turned over together. Two undertakings, one season.
- **A card** (`content/undertakings.ts`) is a season's terms, never a chore list: *how it bends the season* (a real change to a rule, with a good edge and an awkward one), *what is undertaken* (one thing to bring off by the last evening, with a number to watch) and *what it leaves behind* if you do (a piece, a pattern's hint, a heart, renown, a memory). "A dry summer: every well is a meeting place, gardens sulk, and the town will talk about whoever kept three wells company." "The players are coming: six of them, on day 2, and they want beds." "No carts in the old streets: quiet as snow, and everything arrives by hand."
- **Two that belong together** (a shared tag) make a *pairing*: the season gets a name of its own ("The Dry Summer of the Traveling Players") and both rewards count half as much again. You cannot see what your partner lays. You can talk.
- **What the season is called** is made from the two cards either way, and stands on the season card, in the Chronicle and in the season report.
- **Kept or not**: judged on the last evening, after the festival. Not brought off costs nothing.
- **Nobody waits long**: the draft stays open until 06:00 on day 2. What is not chosen by then is chosen by the stand-in, who also plays the other hand for a solo founder and says why they passed what they passed.
- **The deal is fair**: only cards whose needs the town meets, that fit the season and have not been played in the last four seasons; each hand holds at least one card for either lane.
- **Data**: `hand: { draft, season, past }`. **Commands** `hand.keep`, `hand.lay`.

## 7. The valley takes a turn

> The river, the wood and the hill each remember how they were treated, and every winter each makes one move, always foretold. A third player at the table, neither enemy nor friend.

- **Regard**: each of the three keeps a number from -100 to 100, moved by what the town really did since last winter and written down as it happens (`content/wilds.ts`, the deeds). *The river* minds straight hard banks, buildings with their feet in it, fish taken faster than they come, and likes reeds, willows, water meadows, a footbridge instead of three. *The wood* minds felling without planting and hedges grubbed up, and likes old trees left standing, thickets, hives, a path that goes round. *The hill* minds quarrying and leveling, and likes sheep, terraces, a cairn, somebody walking up it. The number shows only as a word ("The wood is sulking").
- **Foretold in autumn**: on day 2 of autumn each decides on one move from its hand that its regard and the ground allow, and says so where it will happen: stakes of ice-pale light in the river's margin, deer tracks along one field, a crack in the turf. The page *The valley's turn* (in the Field Guide) shows the ground marked, says what is coming, and says what would change its mind, always one thing you could do by winter.
- **Done at midwinter**, the night before day 4: the ground changes, for good. Never a building, never a road that would cut anyone off, never more than a dozen tiles, and never a loss without something in it. A piece standing on taken ground is carried up the bank and laid by, and can be put down again free.
- **The moves**: *the river* leaves a gravel island with a willow on it; lays silt on a field; opens a backwater; takes a strip of bank; moves its shoal so the stepping stones stand somewhere else. *The wood* sends deer to winter at the edge; seeds a meadow with saplings; gives up a fallen giant (timber, and mushrooms after); takes back a corner of a field; closes a path nobody walked. *The hill* opens a spring; bares a ledge of good stone; gives up a standing stone nobody remembers putting there; lets a slope slip across a path; lays a drift that stays till May.
- **It is not a reward chart.** A river on good terms still takes a bank now and then, somewhere it does least harm, and a wood you have wronged can still send deer. Regard leans the choice, it does not make it, and every take leaves something (the slip is good stone for the asking, the taken field is a hazel copse in two years).
- **The first winter** of a valley it only gives.
- **Data**: `wilds: { regard, deeds, moves, past }`. No commands: you answer it with what you do.

## 8. Things that take two

> A handful of acts in the whole game need both of you at the same moment. Once each, with a plaque and a date.

- **Five acts** (`content/duets.ts`), each once in a valley's life, each when its moment has come:
  - *Raise the frame*: the first Village project (or the Town Hall's own new wing) has its timber on the ground. Two ropes. The foreman calls, you haul together, eight heaves, and the frame goes up as you do it.
  - *Light the walk from either end*: an evening with a Lantern Walk standing. Each starts at one end with a taper, and lights lamp after lamp till you meet in the middle.
  - *Ring them in*: the bell tower's first evening. One rings a phrase of up to five notes, the other rings it back, three times.
  - *Plant the green's oak*: one holds it straight, one fills. It is the tree everybody will know, and it is a sapling now.
  - *Open the bridge*: the first stone bridge. You walk out from either bank at the same moment and meet on the crown with half a ribbon each.
- **Together means together**: hands on the same beat, within a second and a bit (the relay is not a metronome); a miss costs a laugh and another heave, never the thing itself. It works at a distance of an ocean, and a pause holds it.
- **The other hand**: a solo founder, or one whose partner is away, is offered somebody by name. A pair may also wait for each other; it keeps.
- **Afterward** a plaque stands there with the act, the date and the two names (or yours and theirs), the place remembers it, and the Chronicle takes a picture.
- **Data**: `duets: { now, done, ready }`. **Commands** `duet.begin`, `duet.join`, `duet.act`, `duet.stop`.

---

## Shared machinery

- **Town effects** (`content/effects.ts`, `systems/effects/api.ts`): what a custom settled at the meeting, a season's undertaking or the valley's turn bends. One list of keys, one reader a key, one function (`townEffect(state, key)`) that adds up what is in force. A system reads its key in one place; nothing reads a petition or a card by name. Percent keys are clamped to 50 either way and point keys to 15, whatever is stacked. As built there are twenty: sixteen in percent (arrivals, building, candles, carting, crops, firewood, friendship, guests, making, prices, snow, threat, treats, trees, upkeep, wildlife) and four in points (draw, festival, mood, noise). `bend(state, key, n)` is for an amount big enough to round, `bendSmall(state, key, n, a, b, c)` for one that is not (a point of friendship, a family at the gate, a tile's growth: the part of one left over comes by a roll of the seed, never a stream). A source (`systems/effects/sources.ts`) answers the same list for as long as nothing changes, and whatever puts something in force or takes it out calls `effectsChanged(state, moved)`, with what moved, so the places draw by it at once and a change of noise is heard over the whole map.
- **Asks** (`systems/table/asks/`): how any feature gets a line on the card.
- **Remember** (`systems/keepsakes/api.ts`): how any feature leaves a memory at a place.
- **The other hand** (`systems/table/standIn.ts`): who stands in, chosen once a day by hearts, then id, among grown-ups who are free, never the same person two days running if there is another.
- **Two hands on one thing** (the meeting's seal, the riddle's choice): a hand per seat in the state, settled in the command that brings them together, so it works while the clock is stopped.

## Acceptance

- Every feature is playable from a new valley and from a valley saved before this version, as a pair, as a pair with one away, and solo, with no dead end (the audit has a check for each: an ask nobody can meet, a riddle that cannot be solved, a card that cannot be brought off, a petition with no petitioner, a move that cuts somebody off).
- The bench's tables with nobody playing any of it stay within a tenth of what they were: these are for the two of you, not a tax on the town.
- Hashes match over a year in Node and in a browser worker, and for two browsers online with all of it going on.
- Every line of text has been read in place, in both kinds of valley.
