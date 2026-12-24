// What people leave at a place (docs/spec/23-two-at-the-table.md, 2): the first evening of a pair, a
// proposal, a wedding's tables, a first friend, a family's first evening, the last day of work, a wish.
//
// How a memory is written. It is what somebody in town would tell a stranger who sat down there: who it
// was, by name, and the season and the year, then one thing about it that nobody would make up. It never
// says how anyone felt, never explains its joke, and claims nothing the evening could not bear out. It is
// read again a hundred evenings on, when half of the people in it live by the sea, so it leaves nothing to
// be looked up. Then come the voices: a regular who saw it, and somebody who was in it, in the three
// tempers people have. Ids are in saves and never change.
import type { MemoryKindDef } from './keepsakeTypes';
import type { ChronicleTemplate, PlaceKind } from './types';

/** The first evening two people came out as a pair. {who} {other} */
export const firstEvening: MemoryKindDef = {
  kind: 'first-evening',
  weight: 5,
  rest: 3,
  keepsake: 'initials',
  leaves: 'two initials, cut in the wood',
  says: [
    '{who} and {other} spent their first evening as a pair here, in {when}. They talked about drains. It went very well.',
    'In {when} {who} and {other} sat down here together for the first time that counted. Everybody on the next seat had known for weeks.',
    'This is where {who} and {other} first came out together, in {when}. Each told the other it was only for the air.',
    '{who} and {other}, {when}: one seat would have done for the two of them, and nobody who came by had the heart to ask for the other.',
    'The first evening {who} and {other} walked out together, in {when}, they got as far as here. It was far enough.',
  ],
  tells: {
    gruff: 'I had to get up and walk about. There is only so much sighing a person can sit next to.',
    warm: 'I was two along. I made a great business of looking at the sky.',
    quiet: 'They thought nobody had seen. I have never said.',
  },
  mine: {
    gruff: 'It was the only seat left. That is my account of it, and I am keeping to it.',
    warm: 'We still sit the same way round. I always get the side with the draft.',
    quiet: 'Neither of us said very much. I remember all of it.',
  },
};

/** One of a pair asked the other. {who} asked {other} */
export const proposal: MemoryKindDef = {
  kind: 'proposal',
  weight: 7,
  rest: 3,
  keepsake: 'flower',
  leaves: 'a flower, pressed behind glass',
  chronicle: true,
  says: [
    '{who} asked {other} here, in {when}, and had to ask twice, because the first time it came out as a remark about the weather.',
    'In {when} {who} got down on one knee here. {other} asked what had been dropped.',
    '{who} had a speech ready. {other} said yes before the end of the first line. It was here, in {when}, and nobody has heard the rest of it.',
    'It was here that {other} said yes to {who}, in {when}. Then they both said it again, to check.',
    '{who} asked {other} here in {when}. There was a long quiet, and then it came out that {other} had been about to ask.',
  ],
  tells: {
    gruff: 'About time. Some of us had money on the spring.',
    warm: 'I cried. I told everybody it was the smoke.',
    quiet: 'I stopped reading at that point, and I was on the last page.',
  },
  mine: {
    gruff: 'One of us was slow about it. I will not say who. It was not me.',
    warm: 'I say good evening to this spot when I go by. You may laugh.',
    quiet: 'I knew what was coming. I would not have missed it for anything.',
  },
};

/** A wedding's tables stood here. {who} {other} */
export const weddingTables: MemoryKindDef = {
  kind: 'wedding',
  weight: 7,
  rest: 3,
  keepsake: 'ribbon',
  leaves: 'a ribbon, tied in a bow',
  says: [
    'When {who} married {other}, in {when}, the tables stood here. The cake was carried the last ten steps by four people, in silence.',
    '{who} and {other} had their wedding supper here, in {when}. It ran so late that it is held to have turned into breakfast.',
    'They put the tables out here for {who} and {other}, in {when}. One of the tablecloths was a curtain, and has gone back to being one.',
    'The wedding of {who} and {other}, {when}. There was dancing on this spot, and some of it was on purpose.',
  ],
  tells: {
    gruff: 'I carried the big table. Nobody else seems to remember who carried the big table.',
    warm: 'I have still got a bit of the ribbon. It is in with the good spoons.',
    quiet: 'I left early and sat on the step across the way. You could hear all of it from there.',
  },
  mine: {
    gruff: 'The shoes hurt. Everything else was all right.',
    warm: 'I can tell you who sat where, all the way round, if you have the evening.',
    quiet: 'There was a minute when everybody went to look at the cake, and we had the table to ourselves.',
  },
};

/** Somebody's first friend in town, some while after they came. {who} {other} {n} days */
export const firstFriend: MemoryKindDef = {
  kind: 'first-friend',
  weight: 3,
  rest: 12,
  keepsake: 'braid',
  leaves: 'a plaited cord, tied round the arm of a seat',
  says: [
    '{who} had been {n} days in town and knew nobody. Then {other} sat down here, in {when}, and asked about the boots.',
    '{other} was the first friend {who} made in this town. It was here, in {when}, over half a bun.',
    'In {when} {who} sat down here to be alone. {other} sat down here too. That was the end of that.',
    'This is where {who} and {other} got talking, in {when}. {who} had been saving it up for {n} days, and it took until the lamps were out.',
  ],
  tells: {
    gruff: 'They have not been quiet since. It is nice, I suppose.',
    warm: 'You could see it happen. One of them laughed, and then looked surprised.',
    quiet: 'I know what it is to sit here by yourself. I was glad.',
  },
  mine: {
    gruff: 'I wanted the seat. I got a friend as well.',
    warm: 'Fancy if one of us had stayed in.',
    quiet: 'I had nearly gone home.',
  },
};

/** A family's first evening out. {who} of the {thing} family */
export const newcomers: MemoryKindDef = {
  kind: 'newcomers',
  weight: 2,
  rest: 9,
  keepsake: 'pebble',
  leaves: 'a painted pebble, from wherever they were before',
  says: [
    'The first evening the {thing} family had in this town they spent here, in {when}, with the trunks still on the doorstep.',
    "{who} came out here on the family's first evening, in {when}, and asked if it was always like this. Nobody knew what was meant, so they said yes.",
    '{who} sat here on a first evening in town, in {when}, and was told four ways to get to the well, one of them right.',
    'In {when} the {thing} family were as new as paint. {who} sat down on this spot, looked about, and sent for the rest of the furniture.',
  ],
  tells: {
    gruff: 'New people. They put a trunk on my foot.',
    warm: 'I gave them the good seat. You only get one first evening.',
    quiet: 'They kept looking back down the road. After a while they stopped.',
  },
  mine: {
    gruff: 'I thought we would stay a fortnight.',
    warm: 'Somebody brought us soup that night. I still have the bowl.',
    quiet: 'I counted the lit windows. One of them was ours.',
  },
};

/** The evening of somebody's last day of work. {who} from {thing} ("the sawmill") */
export const lastDayOfWork: MemoryKindDef = {
  kind: 'last-day-of-work',
  weight: 4,
  rest: 12,
  keepsake: 'cap',
  leaves: 'a working cap, left on a peg',
  says: [
    '{who} came here from {thing} on the last day of work, in {when}, and was asked what came next. "Supper," said {who}.',
    'The last working day {who} had at {thing} ended here, in {when}, with both boots off.',
    'In {when} {who} came here from {thing} for the last time. Nobody said anything about it. They moved up, and that was that.',
    '{who} stopped work in {when}, and sat here that evening, and by ten the next morning had ideas about how {thing} should be run.',
  ],
  tells: {
    gruff: 'First to come and last to go. Then it was the other way about.',
    warm: 'We had a whip-round. It came to a cushion.',
    quiet: 'Those hands did not know where to put themselves. Mine would not either.',
  },
  mine: {
    gruff: 'I told them I would not miss it. I went back the next day for my cup.',
    warm: 'They clapped. I looked round to see who it was for.',
    quiet: 'I had the key in my pocket all evening. I gave it back in the morning.',
  },
};

/** A wish granted, and this is it. {who} asked for {thing} ("somewhere to sit") */
export const wishGranted: MemoryKindDef = {
  kind: 'wish',
  weight: 3,
  rest: 9,
  keepsake: 'paper',
  leaves: 'a letter of thanks, folded very small',
  says: [
    '{who} asked for {thing}, and in {when} here it was. {who} still takes the credit, and is owed some.',
    'There was nothing here until {who} wished for {thing}. That was {when}. The letter of thanks ran to two pages.',
    'All {who} wanted was {thing}. It was here in {when}, and {who} was out to look at it before breakfast, and again after.',
    'In {when} {who} wrote down one wish, which was {thing}. This is what comes of writing things down.',
  ],
  tells: {
    gruff: 'If I had known you only had to ask.',
    warm: 'It is not the thing itself. It is that somebody read the letter.',
    quiet: 'I had wanted one too. I never wrote.',
  },
  mine: {
    gruff: 'I have asked for one thing in all my years here, and I got it. I shall leave it at that.',
    warm: 'I tell everybody it was my idea. It was, as well.',
    quiet: 'I did not think anybody would read it.',
  },
};

/** A wish that somewhere to be can grant, what a memory calls it, and what that place has to have. */
export interface MemorableWish {
  wish: string;
  thing: string;
  kind?: PlaceKind;
  water?: true;
  warm?: true;
}

/** A wish for bread or for quiet leaves nothing to sit on, and is not here. */
export const memorableWishes: readonly MemorableWish[] = [
  { wish: 'a-bench-by-the-pond', thing: 'a bench by the pond', kind: 'sit', water: true },
  { wish: 'a-swing', thing: 'a swing', kind: 'play' },
  { wish: 'a-winter-fire', thing: 'a fire to stand at in winter', warm: true },
  { wish: 'river-bench', thing: 'a bench by the river', kind: 'sit', water: true },
  { wish: 'somewhere-to-sit', thing: 'somewhere to sit', kind: 'sit' },
];

/** The Chronicle's line for a memory that gets one: `{what}` is the memory as it was written. */
export const remembered: ChronicleTemplate = {
  kind: 'remembered',
  text: ['At {place}: {what}', 'It was at {place}. {what}', '{what} That was at {place}.'],
};
