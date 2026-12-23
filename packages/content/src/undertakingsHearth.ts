// The deck's Hearth cards: places, folk, gardens and whatever comes out after dark. What the words may
// hold and what each field is for is in undertakings.ts.
import type { UndertakingDef } from './undertakings';

/** Fair evenings to the last, and the wells for a living room. */
export const drySummer: UndertakingDef = {
  id: 'dry-summer',
  name: 'A Dry Summer',
  lead: 'The Dry {Season}',
  tail: 'of the Three Wells',
  thing: 'the Wells',
  seasons: [1],
  lane: 'hearth',
  suits: ['drop', 'key'],
  says: 'Not a drop till autumn. Folk carry their chairs to the wells and stay there.',
  edge: 'Never a wet evening, and every well draws 12 more.',
  snag: 'Everything in the ground comes on a quarter slower.',
  ask: 'Keep three wells company on one evening: {folk} folk at each.',
  count: '{value} of {n} wells had {folk} round them at once',
  how: 'Seats, a lantern and something to look at, within a step or two of a well.',
  left: ['All three wells remember it'],
  leaves: [{ kind: 'memory', memory: 'dry-well' }],
  renown: 2,
  effects: [
    { key: 'draw', n: 12, where: { host: 'well' } },
    { key: 'crops', n: -25 },
  ],
  terms: ['no-rain'],
  n: { wells: 3, percent: 80, least: 8, most: 20 },
  kept: [
    'Three wells in {town} had company on the same evening of a summer with no rain in it. There was a good deal of news, and all of it was drawn up in buckets.',
    'The dry summer ended with three full wells: full of water, more or less, and full of people, quite definitely.',
  ],
  missed: [
    'The dry summer went by with one eye on the sky. Three wells never did have company on the same evening.',
    'It did not rain, and folk did sit by the wells, though never by three of them at once.',
  ],
  passed: [
    'No rain till autumn, and I have beans in. You have it.',
    'I like a well. I do not like what is said about me at one.',
  ],
  laid: 'My knees say it will be dry anyway. We may as well get something out of it.',
};

/** Notebooks out, axes up. */
export const hedges: UndertakingDef = {
  id: 'hedges',
  name: 'A Season in the Hedges',
  lead: 'The Wild {Season}',
  tail: 'in the Long Grass',
  thing: 'the Long Grass',
  seasons: [0, 1, 2],
  lane: 'hearth',
  suits: ['leaf', 'feather'],
  says: 'Walk softly, carry a notebook, and leave the brambles where they are.',
  edge: 'First sightings are half as likely again.',
  snag: 'The axes are hung up: a lodge plants trees, and fells none.',
  ask: 'Make a home for {n} animals that have none here yet, and write them up.',
  count: '{value} of {n} newcomers in the Field Guide',
  how: 'The Guide has a hint for each. Lay the pond, the hedge or the flowers it asks for, near homes.',
  left: [
    'An owl box, to hang where you like',
    'A reed bed for the shallows',
    'A stand of skeps for the bees',
    'Thirty coins, for the drawings',
  ],
  leaves: [
    { kind: 'piece', ids: ['owl-box', 'reed-bed', 'skep-stand'] },
    { kind: 'coins', n: 30 },
  ],
  renown: 2,
  effects: [{ key: 'wildlife', n: 50 }],
  terms: ['axes-hung-up'],
  n: { pages: 2, left: 4 },
  kept: [
    '{town} spent the season in the hedges and came out with {value} new neighbors and a great many burrs.',
    '{value} animals have moved to {town} this season and been written up for it. None of them was consulted.',
  ],
  missed: [
    'The season in the hedges ended with muddy knees and an unfinished page. Whatever was in there is in there still.',
    'Everybody looked. Something looked back, and declined to be written down.',
  ],
  passed: [
    'Somebody has to cut the timber, and I notice nobody asked the timber.',
    'I went into a hedge once. It took them until supper to get me out.',
  ],
  laid: 'There is something in the hedge behind my house. I should like it to have a name.',
};

/** Three nights of dark, on purpose. */
export const lanternsOut: UndertakingDef = {
  id: 'lanterns-out',
  name: 'Lanterns Out',
  lead: 'The Dark {Season}',
  tail: 'of the Falling Stars',
  thing: 'the Falling Stars',
  seasons: [1, 2, 3],
  lane: 'hearth',
  suits: ['moon', 'feather'],
  says: 'The sky has something on, from the third evening to the fifth. Bring a blanket.',
  edge: 'On those three folk walk twice as far, and nowhere is as good as past the last house.',
  snag: 'No lamp is lit on those nights, and burglars like stars too: threat up two fifths.',
  ask: 'On one of the three, get {n} folk out past the last house.',
  count: '{value} of {n} out past the last house at once',
  how: 'Plenty of seats, with nothing built within {clear} steps. The more front doors within a walk, the better.',
  left: ['A moon bench, for next time', 'The best spot remembers it'],
  leaves: [
    { kind: 'piece', ids: ['moon-bench'] },
    { kind: 'memory', memory: 'falling-stars' },
  ],
  renown: 2,
  effects: [],
  terms: [],
  rough: true,
  n: {
    from: 3,
    to: 5,
    farther: 100,
    dark: 30,
    threat: 40,
    clear: 3,
    percent: 16,
    least: 10,
    most: 30,
    gain: 150,
  },
  kept: [
    '{value} of {town} lay on their backs past the last house and counted the stars that fell. Nobody agrees on the number.',
    'The lamps were out for three nights and {value} folk walked out into the dark to look up. Several of them made wishes, and are not saying.',
  ],
  missed: [
    'The stars fell over {town} for three nights. Most folk saw them from the doorstep, which also counts.',
    'It was very dark and very beautiful, and nearly everybody stayed near the houses.',
  ],
  passed: [
    'I have walked into the pump in broad daylight. Think what I could do with the lamps out.',
    'Stars are all very well, but they do not help you find the keyhole.',
  ],
  laid: 'You cannot see them from in here. You cannot see anything from in here.',
};

/** Six people nobody calls on. */
export const openDoors: UndertakingDef = {
  id: 'open-doors',
  name: 'Open Doors',
  lead: 'The Neighborly {Season}',
  tail: 'of the Open Doors',
  thing: 'the Open Doors',
  seasons: [0, 1, 2, 3],
  lane: 'hearth',
  suits: ['key', 'spoon'],
  says: 'Nobody latches anything. Walk in, sit down, and say you were passing.',
  edge: "A friend's kitchen is as good as the tavern. Friendships come two fifths faster.",
  snag: 'Whoever drops in gets fed: a quarter more treats. No locks: threat up a quarter.',
  ask: 'There are six people nobody calls on. Find {n} of them two friends each.',
  count: '{value} of {n} have found two friends',
  how: 'Send a basket round with a neighbor to carry it, one each a day. Still waiting: {names}.',
  left: ['A heart from each of them'],
  leaves: [{ kind: 'hearts', most: 6 }],
  renown: 1,
  effects: [
    { key: 'friendship', n: 40 },
    { key: 'treats', n: 25 },
    { key: 'threat', n: 25 },
  ],
  terms: ['latch-up'],
  n: { lonely: 6, friends: 5, each: 2, settled: 3, draw: 22, step: 5, warmth: 5, keep: 150, near: 14 },
  kept: [
    'The doors of {town} stood open all season, and people nobody called on have been called on. One of them is said to be exhausted by it.',
    'Six quiet people in {town} are now somewhat less quiet. It started with a kettle.',
  ],
  missed: [
    'The doors were open. Not everybody came through them, and the kettle says it will wait.',
    'Some people take more than a season. The doors can be opened again.',
  ],
  passed: [
    'My door sticks. It has always stuck. I have never once complained of it.',
    'If they all come in at once, who is it that washes up?',
  ],
  laid: 'I know who they are, the six. I ought to have knocked years ago.',
};

/** The place with nothing to recommend it. */
export const ghost: UndertakingDef = {
  id: 'ghost',
  name: 'Somebody Saw Something',
  lead: 'The Haunted {Season}',
  tail: 'of the Ghost',
  thing: 'the Ghost',
  seasons: [2, 3],
  lane: 'hearth',
  suits: ['moon', 'key'],
  says: 'It was at {place}. It was about so high, and it sighed.',
  edge: 'Nobody walks home alone: friendships come on two fifths faster.',
  snag: 'That place draws 12 less. Everybody leaves a light on: two fifths more candles.',
  ask: 'Get {n} folk to sit up with it on one evening.',
  count: '{value} of {n} sat up with it',
  how: 'It is only a place with nothing to recommend it. Recommend it: seats, a light, something to eat.',
  left: ['The place remembers who it turned out to be'],
  leaves: [{ kind: 'memory', memory: 'ghost' }],
  renown: 2,
  effects: [
    { key: 'friendship', n: 40 },
    { key: 'candles', n: 40 },
  ],
  terms: [],
  n: { shun: -12, percent: 60, least: 7, most: 12, homes: 10 },
  kept: [
    '{value} folk sat up at {place} to meet the ghost of {town}. It was a loose shutter and a very old draft, and it was made welcome.',
    'The ghost at {place} has been sat with. Accounts differ, but everybody brought it something to eat.',
  ],
  missed: [
    'Nobody got up the nerve to sit with whatever it is at {place}. It has gone quiet, as if somebody had hurt its feelings.',
    'The ghost of {place} kept its evenings to itself.',
  ],
  passed: [
    'You will want the ghost story. I live within earshot of that place.',
    'I have nothing against ghosts. It is the sighing.',
  ],
  laid: 'It is only lonely. I heard it too, and I did not say so at the time.',
};

/** A seat or home. */
export const nobodyStands: UndertakingDef = {
  id: 'nobody-stands',
  name: 'Nobody Stands',
  lead: 'The Sitting {Season}',
  tail: 'of the Hundred Chairs',
  thing: 'the Hundred Chairs',
  seasons: [0, 1, 2, 3],
  lane: 'hearth',
  suits: ['feather', 'key'],
  says: 'The town has decided it is too old to stand about. It is a seat or it is home.',
  edge: 'Folk who sit get talking: friendships come on a third faster.',
  snag: 'There is no standing room anywhere, for anybody.',
  ask: 'Half the town out, and no more than {n} sent on for want of a seat.',
  count: 'Fewest sent on, on an evening with half the town out: {value}',
  how: 'Seats where the crowd is, rather than where the view is. The busiest places want them first.',
  left: [
    'A settle, high-backed and draft-proof',
    'An arbor to sit in',
    'A curved bench',
    'Each of the busiest places remembers it',
  ],
  leaves: [
    { kind: 'piece', ids: ['settle', 'arbor-seat', 'curved-bench'] },
    { kind: 'memory', memory: 'every-seat' },
  ],
  renown: 2,
  effects: [{ key: 'friendship', n: 35 }],
  terms: ['no-standing'],
  fewer: true,
  rough: true,
  n: { sent: 2, out: 50, none: 99 },
  kept: [
    'For one whole evening nobody in {town} was on their feet who did not want to be. Several people used the word civilization.',
    'Half of {town} was out and every one of them had something to sit on, which is more than can be said for the County Assembly.',
  ],
  missed: [
    'There was always somebody left without a chair. It was often the same somebody, who has mentioned it.',
    'The town meant to sit down, and mostly it did. Mostly.',
  ],
  passed: [
    'I stand at the tavern. I have stood there for eleven years. I know where everything is.',
    'Have you counted them? The seats? I have. You had better have this one.',
  ],
  laid: 'I should like, for one season, not to lean on anything.',
};

/** Twice the wishes, half the patience. */
export const askNicely: UndertakingDef = {
  id: 'ask-nicely',
  name: 'Ask Nicely',
  lead: 'The Wishing {Season}',
  tail: 'of a Great Many Wishes',
  thing: 'a Great Many Wishes',
  seasons: [0, 1, 2, 3],
  lane: 'hearth',
  suits: ['key', 'kite'],
  says: 'Word has got about that you listen.',
  edge: 'Four wishes a morning, not two, and a granted one is worth a second heart.',
  snag: 'They keep for two days. One let go is a sulk the whole street hears about.',
  ask: 'Grant {n} of them.',
  count: '{value} of {n} granted',
  how: 'The small ones first: a bench, a tree, a lantern. The Wishes book says what each still wants.',
  left: ['A Pattern Book page nobody had a hint of', 'Thirty coins, folded small, and a thank you'],
  leaves: [{ kind: 'page' }, { kind: 'coins', n: 30 }],
  renown: 2,
  effects: [],
  terms: ['many-wishes'],
  n: { wishes: 7, morning: 4, days: 2, sulk: -6, sulkDays: 2, street: 6 },
  kept: [
    '{value} wishes were granted in {town} in one season. There is now a small queue, and it has brought a stool.',
    'Folk asked nicely and {town} said yes {value} times. It will be hard to go back to saying perhaps.',
  ],
  missed: [
    'A good many wishes were asked in {town} and rather fewer were granted. People were very nice about it, in a way that everyone noticed.',
    'It turned out to be easier to ask than to answer.',
  ],
  passed: [
    'You are good at saying yes. I say perhaps, and then I hide.',
    'Have you seen what they ask for? One of them wants a pond.',
  ],
  laid: 'I have one saved up. I thought I might as well make it easy for you.',
};

/** Told in installments, somewhere warm. */
export const longStory: UndertakingDef = {
  id: 'long-story',
  name: 'The Long Story',
  lead: "The Storyteller's {Season}",
  tail: 'of the Long Story',
  thing: 'the Long Story',
  seasons: [2, 3],
  lane: 'hearth',
  suits: ['moon', 'kite'],
  says: 'Somebody has started one, somewhere with a roof, and will not be hurried.',
  edge: 'The room it is told in draws 8 more, and 3 more each evening it goes on.',
  snag: 'Everywhere else draws 3 less. One thin house, and it starts again.',
  ask: 'Hear it out: {n} evenings running, {folk} folk in one sheltered room.',
  count: '{value} of {n} evenings told',
  how: 'It is told where most folk are under a roof or round a fire on the first evening. Then fill it again.',
  left: ['The room remembers how it ended'],
  leaves: [{ kind: 'memory', memory: 'long-story' }],
  renown: 3,
  effects: [{ key: 'draw', n: -3 }],
  terms: [],
  n: { evenings: 4, draw: 11, more: 3, percent: 105, least: 8, most: 40 },
  kept: [
    'The long story came to an end at {place}, on its {value}th evening. There was a silence, and then somebody asked what happened to the horse.',
    'It took {value} evenings to tell, at {place}, and nobody who was there will hear a word against it.',
  ],
  missed: [
    'The long story never did get to the end. The teller says it is better that way, in the tone of somebody who has forgotten it.',
    'There were too many empty chairs, and a story is not told to chairs.',
  ],
  passed: [
    'I know how it ends. I would only spoil it for you.',
    'Four evenings. I have been to weddings that were shorter, and marriages.',
  ],
  laid: 'It is my story, as it happens. I have been meaning to tell it.',
};

/** Eleven thousand guests, and where to lead them. */
export const swarm: UndertakingDef = {
  id: 'swarm',
  name: 'A Swarm in Town',
  lead: 'The Humming {Season}',
  tail: 'of the Swarm',
  thing: 'the Swarm',
  seasons: [0, 1],
  lane: 'hearth',
  suits: ['leaf', 'spoon'],
  says: 'They are by {place}, all eleven thousand. Every morning they move on.',
  edge: 'Where there are bees there is fruit: every crop comes on a fifth faster.',
  snag: 'Nobody will sit near them: anywhere within {near} steps draws 15 less.',
  ask: 'Lead them to {home}. They follow the thickest flowers within {reach} steps.',
  count: '{value} steps from {home}, of the {n} that will do',
  how: 'Plant ahead of them, and lift what is behind. As it stands, tomorrow leaves them {next} steps short.',
  left: ['A stand of skeps, and twenty honey', 'Twenty honey, in the comb'],
  leaves: [
    { kind: 'piece', ids: ['skep-stand'] },
    { kind: 'goods', good: 'honey', n: 20 },
  ],
  renown: 2,
  effects: [{ key: 'crops', n: 20 }],
  terms: [],
  fewer: true,
  n: { near: 4, sting: -15, reach: 9, close: 5, start: 22, drift: 3, honey: 20, far: 40 },
  kept: [
    'The swarm has been led out of {town}, flower by flower, to {home}. It took all season, and nobody was stung who did not deserve it.',
    'Eleven thousand bees left {town} by the pretty way and are now living by {home}, where they are said to be very busy.',
  ],
  missed: [
    'The swarm is still in {town} somewhere. By now it has a favorite bench.',
    'The bees went where they liked, in the end, which is how it is with bees.',
  ],
  passed: [
    'I was stung in the year of the big snow. I have not forgotten, and neither, I think, have they.',
    'Bees are the Hearth all over. Lovely, and I am going to stand over here.',
  ],
  laid: 'They were by my door this morning. I have been very polite to them all day.',
};

/** Ladders against everything. */
export const wetPaint: UndertakingDef = {
  id: 'wet-paint',
  name: 'Wet Paint',
  lead: 'The Painted {Season}',
  tail: 'of the Painted Street',
  thing: 'Wet Paint',
  seasons: [0, 1],
  lane: 'hearth',
  suits: ['kite', 'hammer'],
  says: 'There are ladders against everything, and everybody has a view about yellow.',
  edge: 'A painted front is something to walk past: every place draws 4 more.',
  snag: 'The builders are up the ladders: sites and repairs a quarter slower.',
  ask: '{n} homes side by side with walls you painted, and no two neighbors alike.',
  count: '{value} of {n} side by side',
  how: "Pick a street, open each home's paint pots and choose its walls, door by door.",
  left: [
    'A flower cart, freshly painted',
    'Hanging baskets, for the street',
    'The street, which stays painted',
  ],
  leaves: [{ kind: 'piece', ids: ['flower-cart', 'hanging-basket'] }],
  renown: 2,
  effects: [
    { key: 'draw', n: 4 },
    { key: 'building', n: -25 },
  ],
  terms: [],
  n: { homes: 8, gap: 3 },
  kept: [
    'There is a street in {town} now with {value} homes in a row and no two alike. Folk have started giving directions by it.',
    '{value} homes side by side, every one a different color from its neighbor. The argument about the yellow one will outlive us all.',
  ],
  missed: [
    'The paint is dry. The street is mostly the color it was, with some very good patches.',
    'Everybody agreed the street should be painted. They are still agreeing about it.',
  ],
  passed: [
    'If you give people paint they will ask you what you think.',
    'My house is the color it is because that is the color it is.',
  ],
  laid: 'I have wanted a blue door since I was seven. There. Now you know.',
};

/** Nobody can be found after four. */
export const riversTurn: UndertakingDef = {
  id: 'rivers-turn',
  name: "The River's Turn",
  lead: "The River's {Season}",
  tail: 'by the Water',
  thing: 'the River',
  seasons: [0, 1],
  lane: 'hearth',
  suits: ['drop', 'leaf'],
  says: 'The water is warm, or at any rate wet, and nobody can be found after four.',
  edge: 'Anywhere by the water draws 12 more, and nets come up half as full again.',
  snag: 'Everywhere dry draws 3 less, and workshops make a tenth less.',
  ask: '{n} visits to the water on one evening.',
  count: '{value} of {n} by the water on the best evening yet',
  how: 'Seats within three steps of the river or a pond, near enough to homes to be worth the walk.',
  left: ['A mooring post', 'A rowing boat, not very leaky', 'A reed bed', 'The bank remembers it'],
  leaves: [
    { kind: 'piece', ids: ['mooring-post', 'rowing-boat', 'reed-bed'] },
    { kind: 'memory', memory: 'rivers-turn' },
  ],
  renown: 2,
  effects: [
    { key: 'draw', n: -3 },
    { key: 'draw', n: 15, where: { by: 'water' } },
    { key: 'making', n: -10 },
  ],
  terms: ['good-fishing'],
  n: { fish: 50, percent: 24, least: 14, most: 60, gain: 85 },
  kept: [
    '{value} visits to the water in one evening, and only two of them by falling in. The river has had its turn.',
    'The whole of {town} seemed to be on the bank tonight. The ducks left, and then came back to see what there was to eat.',
  ],
  missed: [
    'The river had its season. It was admired, chiefly from a distance.',
    'Folk meant to spend the season by the water. The benches were somewhere else.',
  ],
  passed: [
    'I live by the river. It does not need encouraging.',
    'Everybody will smell of it. They will say they do not, and they will.',
  ],
  laid: 'I should like to put my feet in something that is moving.',
};

/** Three people have been across it on a tray. */
export const earlyIce: UndertakingDef = {
  id: 'early-ice',
  name: 'Early Ice',
  lead: 'The Skating {Season}',
  tail: 'on the Ice',
  thing: 'the Ice',
  seasons: [3],
  lane: 'hearth',
  suits: ['drop', 'kite'],
  says: 'The river froze overnight. Three people have been across it on a tray.',
  edge: 'Skating from the first evening, and anywhere on the ice draws 14 more.',
  snag: 'No fish for it, and a great many wrists: workshops make a tenth less.',
  ask: '{n} turns on the ice on one evening.',
  count: '{value} of {n} turns on the ice, on the best evening yet',
  how: 'Lanterns and flowers on the bank warm the ice too. A bench or a brazier by it gives folk a reason to stop.',
  left: ['A gazebo, for the bank', 'The ice does not remember. The bank does'],
  leaves: [
    { kind: 'piece', ids: ['gazebo'] },
    { kind: 'memory', memory: 'early-ice' },
  ],
  renown: 2,
  effects: [
    { key: 'making', n: -10 },
    { key: 'friendship', n: 15 },
  ],
  terms: [],
  n: { draw: 14, percent: 22, least: 12, most: 40, homes: 4 },
  kept: [
    '{value} turns on the ice in one evening. The herbalist has run out of bandages and is not sorry.',
    'Half of {town} went round and round on the river tonight, and the other half held the coats.',
  ],
  missed: [
    'The ice came early and most of {town} looked at it, thought about their hips, and went in.',
    'It was very good ice. It had it nearly to itself.',
  ],
  passed: ['I have broken that wrist twice, both times in company.', 'Ice is only the river lying in wait.'],
  laid: 'I used to be good at it. I used to be extremely good at it. Clear a space.',
};

/** Said again, properly, with cake. */
export const wedding: UndertakingDef = {
  id: 'wedding',
  name: "Everybody's Wedding",
  lead: 'The Wedding {Season}',
  tail: "of Everybody's Wedding",
  thing: "Everybody's Wedding",
  seasons: [0, 1, 2],
  lane: 'hearth',
  suits: ['fiddle', 'spoon'],
  says: 'Everyone who married elsewhere does it again here, properly, at the festival.',
  edge: 'Friendships come on a third faster, and courtships with them.',
  snag: 'There has to be a tasting, and then another: a third more treats.',
  ask: 'Get {n} couples to the festival to say it again.',
  count: '{value} of {n} couples said it again',
  how: 'Plan the festival where most homes can walk to it, and keep folk happy enough to come.',
  left: ['A heart from everybody who said it'],
  leaves: [{ kind: 'hearts', most: 12 }],
  renown: 2,
  effects: [
    { key: 'friendship', n: 35 },
    { key: 'treats', n: 35 },
  ],
  terms: ['wedding-season'],
  n: { couples: 8, percent: 60 },
  kept: [
    '{value} couples stood up at the festival in {town} and said it again. Two of them corrected each other on the wording.',
    'Everybody was married tonight, most of them for the second time and to the same person. There was cake until midnight.',
  ],
  missed: [
    'There was to have been one great wedding. There was, instead, a good deal of cake to finish.',
    'Not everyone got to say it again. Several have said it at home since, over the washing up.',
  ],
  passed: [
    "I did it once, in the rain, in somebody else's shoes. It took.",
    'Think of the speeches. Then think of all of them, one after another.',
  ],
  laid: 'Nobody threw anything at ours. I have always felt we were owed some rice.',
};
