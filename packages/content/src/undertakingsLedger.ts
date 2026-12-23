// The deck's Ledger cards: goods, wages, the valley road and whatever is being hammered. What the words
// may hold and what each field is for is in undertakings.ts.
import type { UndertakingDef } from './undertakings';

/** You can hear somebody's kettle from the bridge. */
export const noWheels: UndertakingDef = {
  id: 'no-wheels',
  name: 'No Wheels in the Old Streets',
  lead: 'The Slippered {Season}',
  tail: 'with No Wheels in It',
  thing: 'No Wheels',
  seasons: [0, 1, 2, 3],
  lane: 'ledger',
  suits: ['road', 'feather'],
  says: "Not a cart, not a barrow. You can hear somebody's kettle from the other end of town.",
  edge: 'Quiet as snow: noise down 8 by every road and workshop, and every place draws 4 more.',
  snag: 'It all goes in two arms: goods move two fifths slower, and the carts stay in.',
  ask: "Food and a treat on every counter at six o'clock, on {n} evenings.",
  count: '{value} of {n} evenings with every counter stocked',
  how: 'A storehouse close to each counter, and somebody making treats within a short walk of it.',
  left: [
    'A garden gate, for the quietest corner',
    'A hanging basket, where the barrows turned',
    'Forty coins, from people who slept',
  ],
  leaves: [
    { kind: 'piece', ids: ['garden-gate', 'hanging-basket'] },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [
    { key: 'noise', n: -8 },
    { key: 'draw', n: 4 },
    { key: 'carting', n: -40 },
  ],
  terms: ['no-wheels'],
  rough: true,
  n: { evenings: 4, hour: 18 },
  kept: [
    'On {value} evenings of a season with no wheels in it, every counter in {town} had supper on it by six. The porters would like it known that they have arms.',
    'Nothing rolled in {town} all season, and nothing ran out either. Several people have asked if it could always be like this, and the porters have asked them not to.',
  ],
  missed: [
    'It was very quiet. It was particularly quiet by the empty shelves.',
    'The old streets had their season without wheels, and one or two of them had it without supper.',
  ],
  passed: [
    'I carry things for a living. Look at my face while you read that one.',
    'Quiet, yes. I ask only who fetches the flour.',
  ],
  laid: 'I should like to hear what the town sounds like, once, before I am too deaf to.',
};

/** The cart comes up the road empty, on principle. */
export const nothingBoughtIn: UndertakingDef = {
  id: 'nothing-bought-in',
  name: 'Nothing Bought In',
  lead: 'The Homemade {Season}',
  tail: 'with Nothing Bought In',
  thing: 'the Empty Cart',
  seasons: [0, 1, 2],
  lane: 'ledger',
  suits: ['road', 'penny'],
  says: 'The cart comes up the valley road empty, on principle.',
  edge: 'And goes down it full: the neighbors pay a fifth more for whatever you send.',
  snag: 'What you are short of stays short. If the larder is down to a day, it is over.',
  ask: 'Get to the last evening without sending for anything, {n} days of it.',
  count: '{value} of {n} days, and {larder} days in the larder',
  how: 'Keep the food at home: sell wares and treats, not supper. Fish, gardens and dairies fill a gap soonest.',
  left: ['Forty timber from the neighbors, out of respect'],
  leaves: [{ kind: 'goods', good: 'timber', n: 40 }],
  renown: 3,
  effects: [],
  terms: ['empty-cart'],
  rough: true,
  n: { days: 5, pay: 20, larder: 100, bought: 6, start: 150 },
  kept: [
    '{town} went a whole season without sending for a thing. The carrier has taken it personally, and says so.',
    'Nothing came up the valley road but the carrier, who sat in the cart, looked at the hills and went home again with it full.',
  ],
  missed: [
    'In the end somebody sent for flour. It was the right thing to do, and it was done after dark.',
    '{town} very nearly did without. The carrier was kind about it, which was the worst part.',
  ],
  passed: [
    'I have looked in the storehouse. Have you looked in the storehouse?',
    'Pride goes before a shortage of soap.',
  ],
  laid: 'They charge for the string. I am not saying any more than that.',
};

/** They said it in front of people. */
export const wager: UndertakingDef = {
  id: 'wager',
  name: 'A Wager with Millhaven',
  lead: 'The Betting {Season}',
  tail: 'of the Wager',
  thing: 'the Wager',
  seasons: [0, 1, 2, 3],
  lane: 'ledger',
  suits: ['road', 'fiddle'],
  says: 'They say their festival will be better than yours. They said it in front of people.',
  edge: 'Everybody has been practicing: yours starts 8 points up.',
  snag: '{stake} coins on the table today. They come back double, or they do not come back.',
  ask: 'Theirs will be {theirs}. Make yours {n}.',
  count: 'Yours: {value}. Theirs: {theirs}.',
  how: 'A site with some charm, four kinds of festival piece, a full menu, music and a twist that holds.',
  left: ['{double} coins, and the hat off their mayor'],
  leaves: [{ kind: 'coins', n: 120 }],
  renown: 2,
  effects: [{ key: 'festival', n: 8 }],
  terms: [],
  rough: true,
  n: { stake: 60, floor: 90, least: 2, most: 4 },
  kept: [
    'Millhaven has paid up. {town} had the better festival, by general agreement and by {stars} to {theirs}, and the hat is on the pump.',
    '{stars} to {theirs}. The money came up the road in a very small bag carried by somebody who did not stay for supper.',
  ],
  missed: [
    'Millhaven won, and was gracious about it, at length.',
    'The stake stays in Millhaven. So does the hat.',
  ],
  passed: [
    'I have a cousin in Millhaven. I shall say no more than that they have a band.',
    'I do not bet. I did once, and I live with it.',
  ],
  laid: 'I may have said something to somebody at their market. It got away from me.',
};

/** The bell goes at four, and so does everybody. */
export const toolsDown: UndertakingDef = {
  id: 'tools-down',
  name: 'Tools Down at Four',
  lead: 'The Early {Season}',
  tail: 'of the Early Suppers',
  thing: 'Early Suppers',
  seasons: [0, 1, 2, 3],
  lane: 'ledger',
  suits: ['hammer', 'spoon'],
  says: 'The bell goes at four, and so does everybody.',
  edge: "Supper by daylight, and time to look at each other: everybody's mood is up 6.",
  snag: 'An hour less work from every pair of hands, and three hours less from builders and porters.',
  ask: 'And still end the season with more come in than gone out.',
  count: 'The season stands at {value} coins',
  how: 'Sell what is over, keep the counters in treats, and let the grand building plans wait a week.',
  left: ['A sundial, to settle arguments', 'Forty coins, found while tidying up'],
  leaves: [
    { kind: 'piece', ids: ['sundial'] },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [{ key: 'mood', n: 6 }],
  terms: ['tools-down'],
  n: { stop: 16, coins: 1 },
  kept: [
    '{town} stopped work at four every day and ended the season {value} coins up. The County has written to ask how, and then to ask why.',
    'Everybody was home by daylight and the books came out right. There is a suspicion that these things are connected.',
  ],
  missed: [
    'It was a lovely season of early suppers, and the books are the color of the sunsets.',
    'Tools down at four, and money down by six.',
  ],
  passed: [
    'By four I have only just found my other glove.',
    'It is a trap. You will be happy, and then somebody will add it all up.',
  ],
  laid: "Do you know what is on at four o'clock? The whole of the afternoon.",
};

/** By the weight of their own purse, and no haggling. */
export const honestPound: UndertakingDef = {
  id: 'honest-pound',
  name: 'The Honest Pound',
  lead: 'The Honest {Season}',
  tail: 'of the Honest Pound',
  thing: 'the Honest Pound',
  seasons: [0, 1, 2, 3],
  lane: 'ledger',
  suits: ['penny', 'key'],
  says: 'Everybody pays by the weight of their own purse, and there is no haggling.',
  edge: 'A light purse pays half at every counter, and prices swing half as far.',
  snag: 'A heavy one pays half again, and tells everybody about it: the well-off are 8 crosser.',
  ask: '{n} households with {coins} coins put by on the last evening.',
  count: '{value} of {n} households with {coins} coins put by',
  how: 'Wages and the income tax are set in the Purse. The less the hall takes, the more they keep.',
  left: ['A notice board, for the prices', 'Fifty coins nobody will admit to'],
  leaves: [
    { kind: 'piece', ids: ['notice-board'] },
    { kind: 'coins', n: 50 },
  ],
  renown: 3,
  effects: [{ key: 'prices', n: -50 }],
  terms: ['pay-by-purse'],
  n: { coins: 3, light: 200, heavy: 800, cross: -8, percent: 78, floor: 25 },
  kept: [
    '{value} households in {town} end the season with something in the jar. The jar has been moved to a better shelf.',
    'Everybody paid what they could and nobody had to say how much that was. {town} is a little prouder of itself than it lets on.',
  ],
  missed: [
    'Everyone paid by the weight of their purse. A good many purses are still very light.',
    'It was honest. It was not, in the end, quite enough.',
  ],
  passed: [
    'I have some savings, and I am extremely quiet about them.',
    "You would have to look in people's purses. I know what is in mine. It is a button.",
  ],
  laid: 'I have been poor at a counter with people behind me. I would not wish it on them.',
};

/** Thornbury has found a piece of paper. */
export const oldDebt: UndertakingDef = {
  id: 'old-debt',
  name: 'An Old Debt',
  lead: 'The Paid-Up {Season}',
  tail: 'of the Old Debt',
  thing: 'the Old Debt',
  seasons: [0, 1, 2, 3],
  lane: 'ledger',
  suits: ['penny', 'hammer'],
  says: "Thornbury has found a piece of paper, and it has your founders' names on it.",
  edge: 'They lend a hand while they wait: builders a quarter faster, workshops a tenth.',
  snag: 'Their hands have to be fed and paid: {daily} coins a day.',
  ask: 'Put {n} coins in the strongbox by the last evening.',
  count: '{value} of {n} coins in the strongbox',
  how: 'Put some by from this card, ten at a time. What goes into the box does not come out again.',
  left: [
    'The paper, stamped PAID, and a carved stone to put it under',
    'The paper, stamped PAID, and thirty stone',
  ],
  leaves: [
    { kind: 'piece', ids: ['carved-stone'] },
    { kind: 'goods', good: 'stone', n: 30 },
  ],
  renown: 3,
  effects: [
    { key: 'building', n: 25 },
    { key: 'making', n: 10 },
  ],
  terms: [],
  rough: true,
  n: { perHead: 60, least: 50, most: 160, daily: 6, step: 10, hand: 40 },
  kept: [
    'The old debt is paid. Thornbury sent a receipt, a cheese, and a small apology for having brought it up.',
    '{town} does not owe anybody anything tonight. People keep going to look at the piece of paper.',
  ],
  missed: [
    'The box was not full enough, so Thornbury took what was in it and has gone away to do some sums. It says there is no hurry. There never is.',
    'The old debt is a little smaller and still old.',
  ],
  passed: [
    'My name is not on that paper. I checked twice.',
    'I knew the founders. They would have meant to pay it.',
  ],
  laid: 'My grandmother witnessed it. She said it would come up one day, and to look surprised.',
};

/** Trestles as far as the bend. */
export const hillFair: UndertakingDef = {
  id: 'hill-fair',
  name: 'The Fair on the Hill Road',
  lead: 'The Fair {Season}',
  tail: 'of the Hill Fair',
  thing: 'the Hill Fair',
  seasons: [1, 2],
  lane: 'ledger',
  suits: ['road', 'fiddle'],
  says: 'Trestles as far as the bend, and somebody who will guess your weight for a penny.',
  edge: 'They pay double for the first of anything they have not had from you yet.',
  snag: 'Everybody goes to look: workshops make an eighth less, and prices at home jump about.',
  ask: 'Send {n} different things up the road to it.',
  count: '{value} of {n} different things sold up the road',
  how: 'On the trade page, put a new sort first, and lower its reserve until there is some to spare.',
  left: [
    'An awning, bought off the last stall',
    'A cafe table, bought off the last stall',
    'Forty coins, in the bottom of a hat',
  ],
  leaves: [
    { kind: 'piece', ids: ['awning', 'cafe-table'] },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [
    { key: 'making', n: -12 },
    { key: 'prices', n: 25 },
  ],
  terms: ['first-of-a-kind'],
  n: { more: 2, least: 5, most: 9, pay: 100 },
  kept: [
    '{value} different things from {town} were sold at the fair, and one of them won a ribbon. It was the cheese. It was always going to be the cheese.',
    "The fair has packed up its trestles. {town} sold it {value} sorts of thing and came home with somebody else's dog.",
  ],
  missed: [
    'The fair came and went. {town} sold it the usual things, and it was polite about them.',
    'Everybody went to the fair. Rather fewer remembered to take anything to sell.',
  ],
  passed: [
    'I had my weight guessed. We are not going back.',
    'All those people, and every one of them carrying something.',
  ],
  laid: 'There is a prize for marrows, a prize for jam and a prize for looking pleased. I am entering all three.',
};

/** They would like to be told what. */
export const raiseTheRoof: UndertakingDef = {
  id: 'raise-the-roof',
  name: 'Raise the Roof',
  lead: 'The Hammering {Season}',
  tail: 'of the Raised Roof',
  thing: 'the Raised Roof',
  seasons: [0, 1, 2],
  lane: 'ledger',
  suits: ['hammer', 'kite'],
  says: 'Everybody has decided to build something, and they would like to be told what.',
  edge: 'Builders are two fifths faster on everything.',
  snag: 'Half the workshops are holding the other end of a plank: they make a tenth less, and it is louder.',
  ask: 'See {n} stages of a village project done, between now and the last evening.',
  count: '{value} of {n} stages done',
  how: 'Choose one in the Projects book, get its goods on the ground, and call the work day the moment they are.',
  left: ['A heart from everybody who came to pull', 'Forty coins, left over from the nails'],
  leaves: [
    { kind: 'hearts', most: 10 },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [
    { key: 'building', n: 40 },
    { key: 'making', n: -10 },
    { key: 'noise', n: 3 },
  ],
  terms: [],
  n: { stages: 2 },
  kept: [
    '{value} stages went up in one season, and nobody was left holding the plank. {town} has gone to lie down.',
    'The roof is up, or a good deal of it is. Everybody has a splinter, and is showing it to everybody else.',
  ],
  missed: [
    'There is a great deal of timber lying about in {town}, all of it full of good intentions.',
    'Everybody wanted to build something. There was some discussion as to what, and then it was over.',
  ],
  passed: [
    'I own a hammer, and I should like that kept between ourselves.',
    'I have held the other end of a plank before. They forget you are there.',
  ],
  laid: 'I have been told I shout well. I should like to be given a rope and something to shout about.',
};

/** One pot, in the middle. */
export const soup: UndertakingDef = {
  id: 'soup',
  name: 'A Season of Soup',
  lead: 'The Thin {Season}',
  tail: 'of Soup',
  thing: 'a Great Deal of Soup',
  seasons: [2, 3],
  lane: 'ledger',
  suits: ['spoon', 'penny'],
  says: 'One pot, in the middle, and whatever you brought.',
  edge: 'It goes further: one mouth in four is fed straight from the pot.',
  snag: "It is soup. It was soup yesterday. Everybody's mood is down 5.",
  ask: 'Send {n} of food to Saltmarsh, whose barn went into the river.',
  count: '{value} of {n} sent to Saltmarsh',
  how: 'Send it from this card, ten at a time. The larder keeps a day and a half of it back.',
  left: ['Forty stone, out of what is left of the barn'],
  leaves: [{ kind: 'goods', good: 'stone', n: 40 }],
  renown: 4,
  effects: [{ key: 'mood', n: -5 }],
  terms: ['one-pot'],
  rough: true,
  n: { oneIn: 4, percent: 30, least: 30, most: 80, step: 10, keep: 150 },
  kept: [
    "Saltmarsh will eat this winter. {town} sent {value} of food down the river in other people's baskets, and has had soup every day to do it.",
    '{value} of food went to Saltmarsh. The baskets have come back, empty, scrubbed, and every one with something small in it.',
  ],
  missed: [
    'It was soup all season. Some of it got to Saltmarsh, who were grateful, and hungry.',
    '{town} meant to send more. The pot is still on.',
  ],
  passed: [
    'I like soup. I like it when it is not a policy.',
    'My mother could make a turnip last a week. You could taste the week.',
  ],
  laid: 'I was hungry in a hard winter once, and a town I had never heard of sent bread.',
};

/** Faster than anyone can find a bowl. */
export const lastApples: UndertakingDef = {
  id: 'last-apples',
  name: 'The Last of the Apples',
  lead: 'The Windfall {Season}',
  tail: 'of the Last Apples',
  thing: 'the Last Apples',
  seasons: [2],
  lane: 'ledger',
  suits: ['spoon', 'leaf'],
  says: 'They are coming down faster than anyone can find a bowl.',
  edge: 'Every orchard gives double.',
  snag: 'A quarter of the fruit still lying about at midnight goes to the wasps.',
  ask: 'Lose no more than {n} of it, first to last.',
  count: '{value} lost so far, of the {n} you can spare',
  how: 'Cider makers, a picnic, the festival table, or first on the trade page and gone by ten.',
  left: ['Sixteen cider, laid down for the winter'],
  leaves: [{ kind: 'goods', good: 'cider', n: 16 }],
  renown: 2,
  effects: [],
  terms: ['windfall'],
  fewer: true,
  n: { waste: 25, percent: 45, enough: 12 },
  kept: [
    'The last apple in {town} was picked up, looked at, and eaten on the spot. The wasps have been told there is nothing for them here.',
    'Hardly an apple went to waste this autumn. There is cider under several beds.',
  ],
  missed: [
    'The wasps of {town} have had the best autumn of their lives.',
    'There were too many apples. There are now rather too many wasps.',
  ],
  passed: [
    'I have had an apple every day since midsummer. I dream about cheese.',
    'You start with a bowl of them. Then it is the bath.',
  ],
  laid: 'I cannot walk past one on the ground. It takes me an hour to get home.',
};

/** Take the wheels off. */
export const sledgeRoad: UndertakingDef = {
  id: 'sledge-road',
  name: 'The Sledge Road',
  lead: 'The Swift {Season}',
  tail: 'on Runners',
  thing: 'the Sledges',
  seasons: [3],
  lane: 'ledger',
  suits: ['road', 'hammer'],
  says: 'Take the wheels off and put the runners on. The pass stays open while somebody is using it.',
  edge: 'The snow slows folk half as much, goods move a fifth faster, and the road never shuts.',
  snag: 'It is cold work, and everybody comes home to a bigger fire: a fifth more firewood.',
  ask: 'Something sold down the road on {n} different days.',
  count: '{value} of {n} days with a sale',
  how: 'Winter keeps its food and firewood back. Send treats, wares and stone, and whatever is over the marks.',
  left: ['Sixty coins, and the runners'],
  leaves: [{ kind: 'coins', n: 60 }],
  renown: 2,
  effects: [
    { key: 'snow', n: -50 },
    { key: 'carting', n: 20 },
    { key: 'firewood', n: 20 },
  ],
  terms: ['pass-open'],
  n: { days: 4 },
  kept: [
    'The sledge went down the hill on {value} days this winter and came back up it on the same number, which is the clever part.',
    '{town} kept the road open all winter by the simple method of using it. The carrier has frostbitten eyebrows and a full purse.',
  ],
  missed: [
    'The runners were put on, and admired. They did not go very far.',
    'The road was open. There was not always anything to put on it.',
  ],
  passed: [
    'I have been down that hill on a sledge. I did not steer it so much as witness it.',
    'Selling things in the snow. I have mittens. You cannot count money in mittens.',
  ],
  laid: 'Downhill all the way to the money. I do not know why we have not always done it.',
};

/** Lanterns on the barrows. */
export const nightMarket: UndertakingDef = {
  id: 'night-market',
  name: 'The Night Market',
  lead: 'The Moonlit {Season}',
  tail: 'of the Night Market',
  thing: 'the Night Market',
  seasons: [1, 2],
  lane: 'ledger',
  suits: ['moon', 'road'],
  says: 'Stalls after dark, a lantern on every barrow, and something hot in a twist of paper.',
  edge: 'Everybody wants something in their hand: half as many treats again.',
  snag: 'A third more candles, and it is louder by every door.',
  ask: 'Take {n} coins at the counters in a single evening.',
  count: 'Best evening yet: {value} of {n} coins',
  how: 'A counter with treats on it within three steps of every crowd, and enough made to last till nine.',
  left: [
    'A hanging lantern, off the last barrow',
    'A candle stand, off the last barrow',
    'An awning, off the last barrow',
    'Forty coins, sticky',
  ],
  leaves: [
    { kind: 'piece', ids: ['hanging-lantern', 'candle-stand', 'awning'] },
    { kind: 'coins', n: 40 },
  ],
  renown: 2,
  effects: [
    { key: 'treats', n: 50 },
    { key: 'candles', n: 33 },
    { key: 'noise', n: 3 },
  ],
  terms: [],
  n: { percent: 150, least: 40 },
  kept: [
    '{value} coins across the counters of {town} in one evening, most of them warm.',
    'The night market took {value} coins in an evening. Somebody has been selling hot chestnuts, and nobody knows where they get them.',
  ],
  missed: [
    'The night market was mostly night.',
    'There were lanterns and there was a crowd. There was not always something to put in its hands.',
  ],
  passed: [
    'I go to bed at nine. I am told it is all happening just after that.',
    'You buy things by lantern light and then in the morning you find out what they were.',
  ],
  laid: 'Things taste better in the dark, out of paper, standing up. I could not tell you why.',
};
