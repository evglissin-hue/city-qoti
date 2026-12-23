// The deck's cards that want both hands of the town: visitors, elections, holidays and contests. What the
// words may hold and what each field is for is in undertakings.ts.
import type { TownEffect } from './effects';
import type { UndertakingDef } from './undertakings';

/** Six of them, and a cart of painted trees. */
export const players: UndertakingDef = {
  id: 'players',
  name: 'The Players Are Coming',
  lead: "The Players' {Season}",
  tail: 'of the Traveling Players',
  thing: 'the Players',
  seasons: [0, 1, 2],
  lane: 'both',
  suits: ['road', 'fiddle'],
  says: 'Six of them, tomorrow, with a cart of painted trees and a great deal of luggage.',
  edge: 'Four evenings of a show. Each of them with a bed for the night draws 3 more to it.',
  snag: 'Six more mouths a day, and nobody within {near} steps of the stage is asleep before eleven.',
  ask: 'Two full houses: {folk} folk or more at the show.',
  count: '{value} of {n} full houses',
  how: 'They play where most folk went the night before: {place}. Beds found for them: {beds} of {players}.',
  left: ['One of them stays', 'They leave you their striped pole', 'Forty coins, out of the hat'],
  leaves: [{ kind: 'stays' }, { kind: 'piece', ids: ['festival-pole'] }, { kind: 'coins', n: 40 }],
  renown: 3,
  effects: [],
  terms: [],
  n: {
    shows: 2,
    players: 6,
    bed: 3,
    food: 6,
    near: 6,
    cross: -4,
    from: 2,
    to: 5,
    percent: 115,
    more: 3,
    least: 14,
    most: 40,
  },
  kept: [
    'The Players had two full houses in {town}. The villain was hissed, the heroine forgot her lines, and nobody has talked of anything else.',
    'Two full houses for the Players. By the second night {town} was saying the words along with them, and by the end was saying them first.',
  ],
  missed: [
    'The Players gave it everything, to a good many empty seats. They have written {town} down as "quiet".',
    'The show went on. It is in the nature of the thing. More of {town} might have come to look.',
  ],
  passed: [
    'I was a tree in one of theirs once. I was told I overdid it.',
    'Six of them, and I know which one of us would end up giving up a bed.',
  ],
  laid: 'I have seen it before. It has a storm in it, made with a tin tray. I would see it every night.',
};

/** Somebody is staying under another name. */
export const writer: UndertakingDef = {
  id: 'writer',
  name: 'The Writer from the City',
  lead: 'The Well-Read {Season}',
  tail: 'of the Writer from the City',
  thing: 'the Writer',
  seasons: [0, 1, 2],
  lane: 'both',
  suits: ['road', 'spoon'],
  says: 'Somebody is staying under another name, and asking how things are spelled.',
  edge: 'Word gets about: half as many families again come up the road to see for themselves.',
  snag: 'Everybody is on their best behavior: a third more treats, and a third more candles.',
  ask: '{n} kind words out of sixteen: four places, one an evening, and four things to like at each.',
  count: '{value} of {n} kind words',
  how: '{when}: {place}. It wants a seat for all, a light or a roof, a treat in the hand and {folk} to talk to.',
  left: ['The chapter, printed in the Chronicle, with the town spelled right'],
  leaves: [{ kind: 'memory', memory: 'in-the-book' }],
  renown: 3,
  effects: [
    { key: 'arrivals', n: 50 },
    { key: 'treats', n: 33 },
    { key: 'candles', n: 33 },
  ],
  terms: [],
  n: { words: 11, from: 2, to: 5, folk: 4 },
  kept: [
    'The Writer from the City has gone home with {value} kind words about {town}, and one of the spoons.',
    'There is a chapter about {town}. It is accurate, on the whole, and it has the best things in it that anybody said, credited to somebody else.',
  ],
  missed: [
    'The Writer from the City stayed all season and wrote down very little. What there was of it was about the weather.',
    '{town} is in the book. It is on page ninety, between two other places, and it is described as "handy".',
  ],
  passed: [
    'I would have to iron something.',
    'Somebody will tell them about the pump. Then it will be in print.',
  ],
  laid: 'I should like us to be in a book. I should like to see who we turn out to be.',
};

/** It has not said whether it accepts. */
export const goose: UndertakingDef = {
  id: 'goose',
  name: 'The Goose Is Mayor',
  lead: "The Goose's {Season}",
  tail: 'under the Goose',
  thing: 'the Goose',
  seasons: [0, 1, 2],
  lane: 'both',
  suits: ['leaf', 'kite'],
  says: 'It was elected by a clear majority. It has not said whether it accepts.',
  edge: 'The Town Hall is shut for nesting: upkeep is down a third. Where the Goose sits draws 12 more.',
  snag: 'Every plan has to be shown to it first: builders are a fifth slower.',
  ask: '{n} proper audiences: {folk} folk, wherever it sat down that morning.',
  count: '{value} of {n} audiences',
  how: 'Today it has sat down at {place}. You have until dark: seats, a light, and something it can steal.',
  left: ['A duck pond, by order of the Goose', 'Forty coins, found in the nest'],
  leaves: [
    { kind: 'piece', ids: ['duck-pond'] },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [
    { key: 'upkeep', n: -33 },
    { key: 'building', n: -20 },
  ],
  terms: [],
  n: { audiences: 3, draw: 12, percent: 65, least: 7, most: 14, homes: 6 },
  kept: [
    'The Goose held {value} audiences this season. It granted nothing, promised nothing, and is the most popular mayor {town} has ever had.',
    'The Goose has stood down, or at any rate stood up. {town} turned out for it {value} times, and it was seen to nod.',
  ],
  missed: [
    'The Goose has gone down to the river. It is felt in {town} that not enough people called.',
    'The Goose served out its term, mostly alone, and bit the Secretary.',
  ],
  passed: [
    'I voted for the other one. I am not saying who. It was a duck.',
    'It looked at me. You have it, please.',
  ],
  laid: 'I counted the votes. I counted them twice, because of what they said.',
};

/** Since anyone can remember. */
export const homeAtTen: UndertakingDef = {
  id: 'home-at-ten',
  name: 'Home at Ten',
  lead: 'The Late {Season}',
  tail: 'of the Late Nights',
  thing: 'Late Nights',
  seasons: [0, 1, 2],
  lane: 'both',
  suits: ['fiddle', 'moon'],
  says: 'Nobody has gone home at nine since anyone can remember.',
  edge: 'Evenings run an hour longer: one more stop, one more song, one more friend.',
  snag: 'Nobody is at work before nine in the morning, and the lamps burn a quarter more candles.',
  ask: '{n} places with {folk} folk at each, all on one evening.',
  count: '{value} of {n} places, on the best evening yet',
  how: 'Folk go on from one good place to another, if there is another within {step} steps of it.',
  left: ['A hammock, for the mornings', 'Forty coins, under the tables'],
  leaves: [
    { kind: 'piece', ids: ['hammock'] },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [{ key: 'candles', n: 25 }],
  terms: ['late-nights'],
  n: { places: 3, percent: 70, least: 8, most: 18, more: 1 },
  kept: [
    'On one evening this season {value} places in {town} were full at once, and it was after nine at every one of them.',
    'Nobody in {town} knows what time they got home. It was a very good evening, and there were {value} of it going on.',
  ],
  missed: [
    'Everybody stayed up. They did not always find anywhere to do it.',
    'It was a late season and a yawning one. {town} is going to bed.',
  ],
  passed: [
    'I am asleep at nine. I am asleep now, in all the ways that count.',
    'Somebody has to open the bakery. Look at my hands. Look at the flour.',
  ],
  laid: 'All the best things anyone ever told me were told after ten.',
};

/** It has had two hats already. */
export const strongWind: UndertakingDef = {
  id: 'strong-wind',
  name: 'A Good Strong Wind',
  lead: 'The Windy {Season}',
  tail: 'of the Big Wind',
  thing: 'the Big Wind',
  seasons: [0, 2],
  lane: 'both',
  suits: ['leaf', 'hammer'],
  says: 'It has had two hats and a tablecloth already, and it is still hungry.',
  edge: 'The mills love it, and it dries the washing: workshops make an eighth more.',
  snag: 'A seat in the open draws 10 less, unless there is a hedge, a wall or a roof to put your back to.',
  ask: '{n} places out of the wind, with {folk} folk at each, on one evening.',
  count: '{value} of {n} places, on the best evening yet',
  how: '{pieces} pieces of hedge, wall or fence within {near} steps of the seats, and the wind goes round. {out} so far.',
  left: ['A planter wall', 'A garden gate that does not bang', 'Thirty timber, blown down'],
  leaves: [
    { kind: 'piece', ids: ['planter-wall', 'garden-gate'] },
    { kind: 'goods', good: 'timber', n: 30 },
  ],
  renown: 2,
  effects: [
    { key: 'making', n: 12 },
    { key: 'draw', n: -10 },
  ],
  terms: ['gale'],
  rough: true,
  n: { places: 3, shelter: 10, pieces: 4, near: 2, percent: 60, least: 7, most: 14, strength: 3 },
  kept: [
    'It blew all season, and in {value} places in {town} you would hardly have known. Hats were worn, and stayed on.',
    'The big wind went round {town} rather than through it. A good deal of hedge had something to do with that.',
  ],
  missed: [
    'The wind had the best of it. Several chairs are in the river, and one is on the roof.',
    'It blew, and {town} went indoors, and said what it thought from there.',
  ],
  passed: [
    'It has had my hat. I am not in a mood to be fair about it.',
    'I hung out a sheet. I have a very good idea where Thornbury is keeping it.',
  ],
  laid: 'There is nothing like sitting behind a wall and listening to it try.',
};

/** Everyone has a spade. */
export const bigPlant: UndertakingDef = {
  id: 'big-plant',
  name: 'The Big Plant',
  lead: 'The Green {Season}',
  tail: 'of the Avenue',
  thing: 'the Avenue',
  seasons: [0, 2],
  lane: 'both',
  suits: ['leaf', 'road'],
  says: 'Everyone has a spade and nobody has a plan. That is where you come in.',
  edge: 'Whatever you plant comes up half as fast again, and there is nothing better for the spirits: mood up 3.',
  snag: 'Every barrow in town is full of earth: goods move a quarter slower.',
  ask: 'An avenue: {n} steps of road with trees taller than you down both sides, and no gaps.',
  count: 'The longest so far is {value} of {n} steps',
  how: 'Plant within {near} steps of the road, on both sides. A sapling is taller than you on its third day.',
  left: [
    'A pear tree, to finish it with',
    'An ornamental tree, to finish it with',
    'The avenue, which will outlast us',
  ],
  leaves: [{ kind: 'piece', ids: ['pear-tree', 'ornamental-tree'] }],
  renown: 2,
  effects: [
    { key: 'trees', n: 50 },
    { key: 'mood', n: 3 },
    { key: 'carting', n: -25 },
  ],
  terms: [],
  n: { least: 14, more: 8, near: 2 },
  kept: [
    'There is an avenue in {town}, {value} steps of it, with a tree on either hand all the way. In twenty years it will be magnificent. It is quite good now.',
    '{town} planted {value} steps of road down both sides without a gap. People walk along it slowly, to show that it is theirs.',
  ],
  missed: [
    'A great many holes were dug in {town} this season, and some of them have trees in.',
    'There is very nearly an avenue. There is a gap in it, and everybody has a theory about the gap.',
  ],
  passed: [
    'I have a bad back and a good spade. I would lend you the spade.',
    'You plant a tree and then you have to be patient at it. I know my limits.',
  ],
  laid: 'My grandfather planted the one outside my window. I should like to return the favor to somebody.',
};

/** Which end of town has the better evenings. */
export const twoEnds: UndertakingDef = {
  id: 'two-ends',
  name: 'The Top End and the Bottom End',
  lead: 'The Rival {Season}',
  tail: 'of the Two Ends',
  thing: 'the Two Ends',
  seasons: [0, 1, 2, 3],
  lane: 'both',
  suits: ['fiddle', 'key'],
  says: 'Somebody has asked, out loud, which end of town has the better evenings.',
  edge: 'Both ends are trying very hard: every place draws 5 more.',
  snag: 'Whichever end had the thinner evening sulks about it all the next day.',
  ask: 'Let nobody win: finish with the two ends no more than {n} visits apart.',
  count: '{value} visits apart, and {n} will do',
  how: 'It is the {behind} that is behind. A new bench there tonight is worth three anywhere else.',
  left: ['A fountain, for the middle', 'A notice board, for the middle', 'Forty coins, from the wagers'],
  leaves: [
    { kind: 'piece', ids: ['fountain', 'notice-board'] },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [{ key: 'draw', n: 5 }],
  terms: [],
  fewer: true,
  n: { percent: 5, least: 8, sulk: -5, apart: 4, starts: 200 },
  kept: [
    'The Top End and the Bottom End have finished level, near enough. Each has said, generously, that it was winning.',
    'It was a draw. {town} is relieved, and slightly disappointed, and already talking about next year.',
  ],
  missed: [
    'The {ahead} has won, and has not been heard to stop saying so.',
    'One end of {town} had the better season, and the other end has a list of reasons.',
  ],
  passed: [
    'I live exactly in the middle. Both ends have been round.',
    'No good will come of it. Which end are you?',
  ],
  laid: 'I only asked. I was making conversation, and then somebody took their coat off.',
};

/** The size of a dog, and only the first day. */
export const marrow: UndertakingDef = {
  id: 'marrow',
  name: 'The Marrow',
  lead: 'The Marrow {Season}',
  tail: 'of the Marrow',
  thing: 'the Marrow',
  seasons: [1, 2],
  lane: 'both',
  suits: ['drop', 'spoon'],
  says: 'It is in the {family} garden, it is the size of a cat, and it is only the first day.',
  edge: 'Folk walk over to see how it is getting on: anywhere within {near} steps of it draws 12 more.',
  snag: 'It drinks the lot: everything else in the ground comes on a sixth slower.',
  ask: '{n} pounds, by the last evening.',
  count: '{value} pounds, and {n} wanted',
  how: 'It likes a contented gardener, company of an evening and no noise. Last night it put on {gain}: {lack}.',
  left: ['A pumpkin pile, for the runners-up', 'Twenty pies'],
  leaves: [
    { kind: 'piece', ids: ['pumpkin-pile'] },
    { kind: 'goods', good: 'pies', n: 20 },
  ],
  renown: 2,
  effects: [{ key: 'crops', n: -16 }],
  terms: [],
  n: {
    pounds: 100,
    start: 12,
    draw: 12,
    near: 6,
    base: 5,
    happy: 6,
    mood: 72,
    folk: 2,
    folkMost: 10,
    loud: -4,
    noise: 3,
  },
  kept: [
    'The marrow came to {value} pounds. It took four people and a door to carry it, and it has been given a name.',
    '{value} pounds. The {family} household has not slept properly since it was the size of a cat, and says it was worth it.',
  ],
  missed: [
    'The marrow stopped at {value} pounds. It is a very good marrow. Everybody has said so, a little too quickly.',
    'It did not get to {n} pounds. It got to {value}, and then it got to the kitchen.',
  ],
  passed: [
    'I grew one, the year of the frost. I do not care to discuss it.',
    'You have to talk to them. I would not know what to say after good morning.',
  ],
  laid: 'It has put on two pounds since you sat down. I can hear it.',
};

/** What would happen if nobody did anything. */
export const dayOff: UndertakingDef = {
  id: 'day-off',
  name: 'A Day Off in the Middle',
  lead: 'The Idle {Season}',
  tail: 'with a Day Off in the Middle',
  thing: 'a Day Off',
  seasons: [0, 1, 2],
  lane: 'both',
  suits: ['spoon', 'kite'],
  says: 'Somebody asked what would happen if nobody did anything, and everyone went very quiet.',
  edge: "On {day} the whole town is free from breakfast on, and everybody's mood is up 10.",
  snag: 'Nothing is baked, carried, mended or sold until the day after.',
  ask: 'Make a day of it: a picnic at noon, tea at three, and two in three out by dark.',
  count: '{value} of {n}: the picnic, the tea, the evening',
  how: 'Set out the picnic and the tea the evening before, and have supper on the counters by then.',
  left: ['A pair of deck chairs', 'A picnic blanket', 'A heart from everybody at the picnic'],
  leaves: [
    { kind: 'piece', ids: ['deck-chairs', 'picnic-blanket'] },
    { kind: 'hearts', most: 8 },
  ],
  renown: 2,
  effects: [],
  terms: [],
  n: { parts: 3, day: 4, summerDay: 3, last: 5, mood: 10, out: 66 },
  kept: [
    'Nobody in {town} did anything at all on {day}. It was done extremely well.',
    'There was a picnic, there was tea, and by dark two in three of {town} were out with nothing to show for it. It has been proposed as an annual event.',
  ],
  missed: [
    '{town} had a day off and did not quite know where to put its hands.',
    'The day off was spent, by a good many people, looking for something to do.',
  ],
  passed: [
    'A day off from what? If I stop, the pump stops.',
    'I had a day off once. I tidied a drawer. I would not call it a success.',
  ],
  laid: 'I have not sat down before supper since I was nine. I should like to see what it looks like.',
};

/** A law of the Children's Parliament, and what a day of it does. */
export interface Law {
  id: string;
  /** As the Speaker reads it out. */
  says: string;
  effects: readonly TownEffect[];
}

/** What gets passed when the under-tens have a bell. One a morning, never the same twice in a season. */
export const laws: readonly Law[] = [
  {
    id: 'bedtime',
    says: 'There is no bedtime.',
    effects: [
      { key: 'draw', n: 6 },
      { key: 'noise', n: 4 },
    ],
  },
  {
    id: 'buttons',
    says: 'Buttons are money.',
    effects: [
      { key: 'prices', n: 40 },
      { key: 'mood', n: 3 },
    ],
  },
  {
    id: 'cabbage',
    says: 'Nobody has to have cabbage.',
    effects: [
      { key: 'crops', n: -20 },
      { key: 'mood', n: 4 },
    ],
  },
  {
    id: 'carts',
    says: 'Carts may only turn left.',
    effects: [
      { key: 'carting', n: -30 },
      { key: 'noise', n: -4 },
    ],
  },
  {
    id: 'castle',
    says: 'Every well is a castle.',
    effects: [
      { key: 'draw', n: 14, where: { host: 'well' } },
      { key: 'noise', n: 2 },
    ],
  },
  {
    id: 'good-morning',
    says: 'Everybody says good morning to everybody, by name.',
    effects: [
      { key: 'friendship', n: 50 },
      { key: 'making', n: -12 },
    ],
  },
  {
    id: 'lamps',
    says: 'Every lamp is to be given a name.',
    effects: [
      { key: 'draw', n: 4 },
      { key: 'candles', n: 40 },
    ],
  },
  {
    id: 'pudding',
    says: 'Pudding comes first.',
    effects: [
      { key: 'treats', n: 50 },
      { key: 'mood', n: 3 },
    ],
  },
  {
    id: 'river',
    says: 'The river belongs to us.',
    effects: [
      { key: 'draw', n: 12, where: { by: 'water' } },
      { key: 'draw', n: -3 },
    ],
  },
  {
    id: 'skipping',
    says: 'Grown-ups are to skip to work.',
    effects: [
      { key: 'mood', n: 5 },
      { key: 'building', n: -25 },
    ],
  },
  {
    id: 'song',
    says: 'Everybody learns the whole song.',
    effects: [
      { key: 'friendship', n: 30 },
      { key: 'noise', n: 4 },
    ],
  },
  {
    id: 'thinking',
    says: 'Quiet from one until three, for thinking.',
    effects: [
      { key: 'noise', n: -8 },
      { key: 'making', n: -12 },
    ],
  },
];

/** There is no appeal. */
export const parliament: UndertakingDef = {
  id: 'parliament',
  name: "The Children's Parliament",
  lead: "The Children's {Season}",
  tail: "of the Children's Parliament",
  thing: 'the Parliament',
  seasons: [0, 1, 2, 3],
  lane: 'both',
  suits: ['kite', 'fiddle'],
  says: 'They have a bell, a chair and a list. There is no appeal.',
  edge: "The whole town is rather proud of them: everybody's mood is up 3.",
  snag: 'A new law every morning, and it is the law. Today: {law}',
  ask: "Somewhere to play within {steps} steps of every child's door.",
  count: '{value} of {n} children have somewhere to play',
  how: 'A swing or a see-saw, on open ground. Still too far from one: {names}.',
  left: ['A see-saw, by unanimous vote', 'A carved hedgehog, for the Speaker', 'A heart from every member'],
  leaves: [
    { kind: 'piece', ids: ['see-saw', 'carved-hedgehog'] },
    { kind: 'hearts', most: 10 },
  ],
  renown: 2,
  effects: [{ key: 'mood', n: 3 }],
  terms: [],
  n: { steps: 6, children: 6, wanting: 4 },
  kept: [
    "The Children's Parliament has risen for the holidays. It has somewhere to play outside every door, and has left the grown-ups a list.",
    'Every child in {town} can be on a swing before breakfast. The Parliament considers the matter closed and has moved on to dragons.',
  ],
  missed: [
    "The Children's Parliament has risen. It wishes it noted that swings were promised.",
    'The Speaker rang the bell for the last time and read out the names of those with nowhere to play. It was very effective.',
  ],
  passed: [
    'I was fined a biscuit this morning. I have not been told what for.',
    'They made me stand on one leg. It was in the rules. I read the rules.',
  ],
  laid: 'They asked me to put it down for them. They were extremely organized about it.',
};

/** Gone to a sister by the sea. */
export const lamplightersHoliday: UndertakingDef = {
  id: 'lamplighters-holiday',
  name: "The Lamplighter's Holiday",
  lead: 'The Candle {Season}',
  tail: "of the Lamplighter's Holiday",
  thing: "the Lamplighter's Holiday",
  seasons: [0, 1, 2, 3],
  lane: 'both',
  suits: ['moon', 'penny'],
  says: 'Gone to a sister by the sea. Everybody has promised to do the one by their own door.',
  edge: 'Half the candles, all season.',
  snag: "A lamp more than {near} steps from anybody's door stays dark.",
  ask: '{n} lit places, with {folk} folk at each, on one evening.',
  count: '{value} of {n} lit places, on the best evening yet',
  how: 'Folk go where there is a light. Put lanterns by doors, and seats by those. {dark} lamps stood dark last night.',
  left: [
    'A lamp post, from the sea front',
    'A hanging lantern, from the sea front',
    'Forty candles, from the sister',
  ],
  leaves: [
    { kind: 'piece', ids: ['lamp-post', 'hanging-lantern'] },
    { kind: 'goods', good: 'candles', n: 40 },
  ],
  renown: 2,
  effects: [{ key: 'candles', n: -50 }],
  terms: ['own-lamps'],
  rough: true,
  n: { places: 4, near: 3, percent: 60, least: 7, most: 14 },
  kept: [
    'The lamplighter came home brown, and found {value} places lit and full. There was a short, wounded silence, and then a present for everybody.',
    '{town} did its own lamps for a season and did them rather well. The lamplighter has inspected the wicks and said nothing.',
  ],
  missed: [
    'The lamplighter came home to a good many dark corners, and was not at all upset to be needed.',
    'Everybody promised to do the one by their own door. It turns out that some doors are on the other side.',
  ],
  passed: [
    'I have been up a ladder with a match. The lamp was the only thing that stayed out.',
    "I promised to do mine. I also promised to do next door's. I am already behind.",
  ],
  laid: 'Forty years without a day off. Somebody ought to put it on the table, so I have.',
};

/** Very bad luck to miss your turn. */
export const onePudding: UndertakingDef = {
  id: 'one-pudding',
  name: 'One Pudding Between Us',
  lead: 'The Pudding {Season}',
  tail: 'of the One Pudding',
  thing: 'the Pudding',
  seasons: [3],
  lane: 'both',
  suits: ['spoon', 'key'],
  says: 'It takes a whole town to stir it, and it is very bad luck to miss your turn.',
  edge: 'Wherever the pudding stands that night draws 14 more.',
  snag: 'Every raisin in town has gone into it: folk want a third fewer treats from the counters.',
  ask: 'Give {n} different people a stir of it.',
  count: '{value} of {n} have stirred it',
  how: 'It is carried somewhere new every morning. Tonight it stands at {place}: seats, and a way to keep warm.',
  left: ['A candle stand, found in the middle of it', 'Two dozen jars of jam'],
  leaves: [
    { kind: 'piece', ids: ['candle-stand'] },
    { kind: 'goods', good: 'jam', n: 24 },
  ],
  renown: 2,
  effects: [{ key: 'treats', n: -33 }],
  terms: [],
  n: { draw: 14, percent: 45, least: 20, homes: 5 },
  kept: [
    '{value} people had a stir of the pudding. It was eaten at the festival, and there is a coin in it that nobody has owned up to swallowing.',
    'The pudding has been stirred by {value} people, in every corner of {town}, and tastes of all of them.',
  ],
  missed: [
    'The pudding was a little lumpy. It wanted more stirring, and more people to do it.',
    'Too many of {town} missed their turn. The pudding was eaten in thoughtful silence.',
  ],
  passed: [
    "I know what went into last year's. I was there. I held the lid.",
    'One pudding. Among all of us. I have seen us near a plate of buns.',
  ],
  laid: 'I have a wish ready for it. I have had it ready since about March.',
};

/** Everybody sleeps at home and lives in the warm. */
export const oneRoof: UndertakingDef = {
  id: 'one-roof',
  name: 'One Roof This Winter',
  lead: 'The Crowded {Season}',
  tail: 'Under One Roof',
  thing: 'One Roof',
  seasons: [3],
  lane: 'both',
  suits: ['key', 'penny'],
  says: 'Everybody sleeps at home and lives in the warm. It is cheaper, and a good deal louder.',
  edge: 'Homes burn two fifths less firewood, and anywhere with a roof or a fire draws 12 more.',
  snag: "Home is only a cold bed: everybody's mood is down 4.",
  ask: 'On {n} evenings, {folk} folk in the warm.',
  count: '{value} of {n} evenings with {folk} in the warm',
  how: 'Taverns, halls, shelters and braziers. The warm holds {room} at a time: more seats in it, or more of it.',
  left: ["A settle, with everybody's name on it", 'A brazier, to keep', 'Forty firewood that nobody burned'],
  leaves: [
    { kind: 'piece', ids: ['settle', 'brazier'] },
    { kind: 'goods', good: 'firewood', n: 40 },
  ],
  renown: 2,
  effects: [
    { key: 'firewood', n: -40 },
    { key: 'mood', n: -4 },
  ],
  terms: [],
  rough: true,
  n: { evenings: 3, draw: 12, percent: 45, least: 16, gain: 125 },
  kept: [
    "{town} spent the winter in each other's pockets, and on {value} evenings there was hardly room to put a cup down. The woodpile has never looked better.",
    'One roof did for most of {town} this winter. There were words about the window. There were also a good many songs.',
  ],
  missed: [
    'It was meant to be one roof. A good many people looked in, saw that there was nowhere to sit, and went home to be cold in private.',
    'The winter was got through, one cold bed at a time.',
  ],
  passed: [
    'I know what they are like in the summer, with the windows open.',
    'Somebody will bring an accordion. There is always somebody.',
  ],
  laid: 'It is only wood, and it is only company. I know which of them I would rather be short of.',
};

/** BACK IN SPRING. */
export const passClosed: UndertakingDef = {
  id: 'pass-closed',
  name: 'The Pass, Closed by Choice',
  lead: 'The Snowed-In {Season}',
  tail: 'Behind the Pass',
  thing: 'the Closed Pass',
  seasons: [3],
  lane: 'both',
  suits: ['road', 'feather'],
  says: 'Put the bar across tonight, and write BACK IN SPRING on it.',
  edge: 'No burglars, no bad news, and only each other to talk to: friendships come on half as fast again.',
  snag: 'From tonight nothing is bought, nothing is sold, and nobody new comes till spring.',
  ask: 'Nobody cold, nobody hungry, and a feast of {stars} stars at the end of it.',
  count: '{value} of {n}: five days fed and warm, and the feast',
  how: 'In store: {larder} days of food and {wood} of firewood. The carrier comes at ten, for the last time.',
  left: ['A heart from everybody who saw it through'],
  leaves: [{ kind: 'hearts', most: 12 }],
  renown: 3,
  effects: [
    { key: 'threat', n: -50 },
    { key: 'friendship', n: 50 },
  ],
  terms: ['pass-shut'],
  rough: true,
  n: { parts: 6, stars: 3, larder: 220, wood: 220, cold: 3, hungry: 3, bare: 50 },
  kept: [
    'The bar comes off the pass in the morning, and nobody is in a hurry to be first through it. {town} was fed and warm all winter, on its own, on purpose.',
    'A whole winter with the road shut, and a feast at the end of it. {town} has learned everything there is to know about itself, including the songs.',
  ],
  missed: [
    'The pass opens in the morning, and a number of people will be very glad to see the carrier.',
    'It was a long winter behind the bar. {town} got through it, and has gone off the sound of its own voice.',
  ],
  passed: [
    'Shut in with everybody till spring. I love them. I have said I love them.',
    'And if there is no more tea by the third day? I only ask. I only ask about the tea.',
  ],
  laid: 'One winter with nobody coming to tell us anything. I should be quite well by the end of it.',
};
