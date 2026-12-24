// A ring in the grass (riddles.ts): somebody goes round and round in the dark, and comes home tired.
import type { RiddleDef } from './riddleTypes';

export const aRingInTheGrass: RiddleDef = {
  id: 'a-ring-in-the-grass',
  title: 'A ring in the grass',
  question: [
    'There is a ring worn in the grass {where}, as though somebody had walked round and round something that was not there.',
    'The ring in the grass {where} is deeper every morning. Somebody goes round it in the dark. It is just about wide enough for two.',
  ],
  about: 'the ring in the grass',
  thing: 'the ring',
  thanks: 'the dancing',
  stopped:
    'The ring in the grass has started to grow over. Nobody found out who made it. Children go and stand in the middle of it, and nothing happens, and they say that something did.',
  spot: 'the ring',
  deed: 'dance',
  needs: ['open-grass'],
  nights: [0, 1, 3, 4],
  at: [2, 40],
  stay: 160,
  numbers: ['steps', 'hour', 'roll', 'unrolled', 'visitors', 'arrived', 'cups'],
  sights: [
    'toward',
    'thread',
    'yawn',
    'unhurried',
    'window',
    'trait',
    'stick',
    'puddle',
    'quiet',
    'called',
    'toy',
  ],
  reasons: [
    {
      id: 'the-space',
      who: { paired: true },
      other: { partner: true },
      page: [
        '"You saw," says {who}. It is not an accusation. {Who} has been waiting for this.',
        '{Other} can dance. {Other} dances the way that other people breathe. {Who} can walk, quite well, and count to four. At the last dance everybody told {who} just to follow {other}, and {who} followed {other}, and stood on {other}, and {other} said not to worry, there was another one.',
        '"So I am learning," says {who}. "I have got as far as the turn. After the turn I fall over."',
        'And who teaches you, you ask.',
        '"I hum," says {who}. And then, because you have not said anything: "It is harder by yourself. You have to leave a space. I leave a very good space. I have been told that the space is most of it."',
        'You ask to see. {Who} dances it for you, humming, with one arm out round nobody. After the turn {who} falls over. It is a very good space.',
      ],
      told: 'It was {who}, learning to dance so as not to stand on {other}. {Other} was told at supper, and has asked for it to be kept up. There is a maypole in the middle of the ring now, and the ring has been left as it was, since it is the only one in town that is the right size for two.',
      kept: 'Every few nights {who} goes and dances with a space. {Other} is going to be very surprised. So, for that matter, is {who}.',
    },
    {
      id: 'both-legs',
      who: { traits: ['sporty', 'early-bird', 'curious', 'cheerful'] },
      page: [
        '"It is training," says {who}, who is stretching. "For the three-legged race."',
        'You did not know that there was a three-legged race, you say.',
        '"There is not one yet," says {who}. "I am going to start one. At the next festival. And I am going to win it. The trouble is that you cannot practice it on your own, so I have been practicing being both legs."',
        '{Who} shows you. It is very fast, and it is very wide, and you can see now why there is a ring, since the whole of {who} pulls slightly to the left.',
        '"All I need is a partner," says {who}. "Somebody about my height, who does not mind being tied to me for a bit and does not let go of things." {Who} looks at you for rather longer than is comfortable, and writes something down.',
      ],
      told: 'It was {who}, in training for a three-legged race that nobody else had heard of. {Town} has heard of it now. There are eleven names on the list, and {who} is still looking for a partner, and has been seen measuring people against the new maypole.',
      kept: '{Who} is still in training, and has asked you not to say a word about the three-legged race, because then everybody would start.',
    },
    {
      id: 'the-long-round',
      who: { stage: ['elder'] },
      page: [
        '"It is called the Long Round," says {who}. "You will not have heard of it. There were nine of us who knew it."',
        '{Who} says the nine on {who}\'s fingers, the way you would say the plates in a set. After the fifth or so {who} stops. "Well," says {who}. "They went to live by the sea, one after another. And then there was me."',
        'So now {who} goes out at night and dances it. All nine parts, one after the other, since there is nobody else to do the others. It takes a good hour. It wears a ring.',
        '"I am not teaching anybody," says {who}. "Nobody has asked. I am teaching it to the grass. So that there will be somebody who knows it, when I have gone to the sea as well."',
        'You ask to see it. It is slower than you would expect, and there is a place in it where everybody stops, and waits. {Who} says that the seventh one was always late.',
      ],
      told: 'It was {who}, dancing all nine parts of the Long Round because the other eight had gone to live by the sea. There are nine people learning it on the ring now, of an evening, round a maypole that is not in the dance. One of them always comes in late for the seventh part. {Who} says that it is a great relief.',
      kept: '{Who} dances the Long Round for the grass, all nine parts, and only you have seen it. There is a place in it where everybody stops and waits for somebody. You waited too.',
    },
  ],
  told: {
    piece: 'maypole',
    says: [
      'Somebody danced here in the dark until the grass gave up. It was {who}.',
      '{Who} went round and round here at three in the morning, for as long as the grass could stand it.',
    ],
  },
};
