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

- **Dealt at 06:00**, by the sim, the same card on both screens (`TableState`, `systems/table`), and it lies until six the next morning. Three lines at most: *hearth*, *ledger*, *both*. A line is one sentence that says what is wanted and a second that says what would do it ("Fourteen people walked Mill Lane in the dark last night. / A lantern anywhere on it."), with a count when there is one ("2 of 5"). A valley's first card does not wait for a morning: it is dealt on the first hour it can be, or as a seat sits down, but never in the small hours. While the first days guide is open its tasks are the card and nothing else is dealt.
- **Asks come from sources** (`systems/table/asks/`, one file and one registry line each), pure readers of the state that each offer asks with a weight from 0 to 100, and say how a dealt one stands (*open*, *done*, *gone*). An ask is only made when somebody could do something about it today: there is a spot for it (`hasSpot`, a bounded look round the town), it is unlocked, and the town can pay. Every weight, threshold and wording is in `content/table.ts`. As built, by lane:

| Lane | Sources |
|---|---|
| Hearth | people who stood last evening for want of a seat; a street walked in the dark, a busy street with nothing kind on it; a page of the Pattern Book all but found |
| Ledger | food or firewood that will not last, the season's reserve; land the town would build on had anybody zoned it, and work for people with none; a building idle for want of something a player can fix; a contract about to fall short, one on the table, a season with no deal; the purse in the red, or a loan and wages it could now see to; goods piled up unsold; works the town is ready for, an idea in the notebook one building would set going |
| Both | a raid, a flood or a frost with a date on it; a festival with no plan; homes that wait on evenings; households with no well near; a work day to call, a project to choose; what a town this size has begun to miss (a tavern, a school, and on up); a commission to answer; a picnic or tea, seldom; a well-loved place with no name, more seldom |
| By what it is | the Charter's nearest goal in each lane and, for both, the one furthest behind, or the claim itself; a gap; a wish that can be granted today; a story character's letter |
| Built later in E1 | what you noticed on the evening walk; the undertakings; a petition; a riddle; something that takes two; what the valley has foretold (`walk`, `hand`, `meeting`, `riddle`, `duets`, `wilds`: registered and empty until their tracks fill them) |

- **Choosing**: the heaviest in each lane. A hand on the scale keeps days apart: a kind that lay in the lane yesterday weighs 15 less, two days ago 8, three days ago 4. No two lines of a card come from one source or are about one thing (`about`: food, light, evenings, a goal), but a lane that would lie empty may take a second line from a source that has one already, about another thing (a hamlet's first days are the Charter's, in both lanes). A lane that had nothing in the morning is looked at once more at noon, unless the table is clear by then. A line stays until it is done or gone, with two exceptions. Something of 90 or more (hunger, cold, a raid tonight, a flood tomorrow) turns a line out at any hour; and in the morning, never in the day, a line gives way to something that weighs 25 more. *(As built: the first plan had a line stay whatever came, and a sixty-day run of the bench villages showed a picnic lying on top of an empty larder.)* A line nobody gets to is let go after three mornings and stays away for six days, so nothing nags for a week.
- **Done** is read by the source every hour and after every command, never clicked. A done line is stamped on the spot, with the hour and the seat that did it (the seat whose command it came of, or whoever built, planted or granted what did it; no seat at all when the town saw to it by itself), and *nothing takes its place until morning*. That is the point: when the stamps are on, the card says you are done and the evening is yours. Every line stamped is a *clear table*, counted once a day; the season report counts them. A line that goes for reasons of its own (the house that wished has moved away) leaves room for another within the hour. A thing done is not asked for again for three days.
- **Not tonight**: `table.setAside { lane, key? }` puts a line away for three days and deals the next, never another of the same kind. No penalty, no nagging. (`key` says which line, for a morning with several in one lane.)
- **On screen** (`ui/table/`): a small printed card at the lower left, on cream stock by day and warmer by lamplight, 300 px at the widest and three lines tall, one size all day: each line a pictogram in its lane's ink, two rows of words at the most, and a count under the picture. (The count moves through the day and the words do not, so what may change before evening is said by the count alone.) Resting the pointer on a line says what would do it and lights what it is about on the ground: a pool of light with a chalk ring (`render/litGround.ts`), seen faintly through the houses in front of it. A click does as much of it as a click can: it goes there with the tool that would do it already in hand (`Ask.take`: a lantern for a dark street, a bench for a place where people stood), or takes out the tool alone, or opens the book on its page and brings the very row into view (`data-ask` on the row), and it switches the lens when the work is the other one's. The line stays in hand at the foot of the tray or book, and its ground stays lit, until it is done or the tool is put down. The upper right corner folds down: *Not tonight*. A stamp comes down in the right margin, in the seat's own color and clear of the words, with a thump (`stamp`, synthesized), once, whenever that seat first sees it. The line for both says on hover how far the Charter has come. A clear card shows its three stamps and one dry line.
- **The back** is the feed as it was, working as it did (`ui/panels/Alerts.tsx`): wants, news, dismissals. The foot of the card says how much is there ("and nine more behind it") and turns it; so does **T**, and arrow keys walk the lines. Gap pins stand on the ground only for a gap that is on the card, or for all of them while the back is up.
- **It gives way**: while a tray or a book is open the card is a strip of three marks (or the line in hand), clear of the tray; a click on its head folds it to the same strip for good, remembered by the browser. In a window too narrow to stand beside the toolbar it sits above it, folded to begin with.
- **Things on the table**: beside the card, half under its upper edge, lies a row of small objects, there only while what they belong to has something live (`ui/table/objects.ts`, one alphabetical line each: `id`, `title`, `shown`, `open`, `Picture`, and if wanted `news`, what is new about it, and `Slip`, a second thing to do with it). Four at most; one that has something this seat has not picked it up for wears a small mark, never a number. A feature puts itself here instead of adding a book to the shelf. The first is the **post**: letters, the evening edition and season pages, which used to be a pile of their own.
- **It introduces itself** in one letter, from whoever in town thinks best of you, which lies with the post. A seat that was away that morning gets the same letter from the Town Hall.
- **The Books shelf**: the books stay on their shelf. A book with something in it that is on the card stands a little out of the row with a slip of card in it; nothing else is counted or blinks.
- **To tune it**: `npm run card -w @qoti/bench` plays bench villages with a player who follows the card and only the card (`tools/bench/src/cardFollower.ts`), and prints what it said each morning and what became of the town. A long test holds what it must never do: ask for something nobody can do, say one thing twice in three days, leave a lane empty for long in a Village, or never let the table be clear.
- **Data**: `table: { day, lines, aside, lately, opened, stamped, clear, clearSeason, cleared }`. **Event** `table.updated`.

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
- **The first fourteen**: shutters at nine, or music till eleven; the old oak, or the wider lane; hens in the lanes, or hens behind fences; bread at one price for everybody, or bakers name their own; a night watchman's call, or let people sleep; washing across the street, or washing round the back; Sundays (day 6) closed, or the stalls open every day; swim where you like, or from the steps; carts keep to the edge, or carts take the middle; the bell on the hour, or only when it matters; a bench wherever two people ask, or benches where the town plans them; the orchard is everybody's, or the orchard is the orchardman's; strangers sleep at the inn, or strangers sleep where they are asked; snow is cleared by the hall, or each to their own step.
- **Data**: `meeting: { now, settled, heard }`. **Commands** `meeting.hand`.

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
