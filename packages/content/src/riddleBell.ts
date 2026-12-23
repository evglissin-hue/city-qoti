// Four in the morning (riddles.ts): the hall's bell, once, when nobody ought to be near it.
import type { RiddleDef } from './riddleTypes';

export const fourInTheMorning: RiddleDef = {
  id: 'four-in-the-morning',
  title: 'Four in the morning',
  question: [
    'The bell rang at four this morning, once. The clock says that it did not, and the clock was there.',
    'The bell rings at four in the morning, once, every night. The clock has started to take it personally.',
  ],
  about: 'the bell',
  thing: 'the bell',
  thanks: 'the bell',
  stopped:
    'The bell does not ring at four any more. Nobody found out who it was. A good many people wake at four now, all the same, and lie there, and wait for it.',
  spot: 'the bell',
  deed: 'bell',
  needs: ['town-hall'],
  nights: [0, 1, 2, 3, 4, 5],
  at: [4, 0],
  stay: 20,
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
      id: 'for-the-bakers',
      who: { stage: ['elder'] },
      page: [
        '"Somebody has to," says {who}.',
        'Where {who} was young, the bell rang at four for the bakers and at five for the boats, and it was {who} who rang it, for years and years, with one hand in a pocket. When {who} stopped, they gave {who} a clock.',
        '"There is a clock here," says {who}. "It is a very good clock. But nobody ever got out of bed for a clock. You look at it, and it tells you that you have been asleep. A bell tells you that somebody else is not."',
        'You ask about five.',
        '"Five is for the boats," says {who}. "There are no boats here." And then, after a while, in quite a different voice: "I could do five."',
      ],
      told: 'It was {who}, who rang the bell for the bakers in another town, a long time ago, and had never quite stopped. {Town} has asked {who} to go on. There is a bench by the hall for anybody who gets up to listen. There have been two so far, and one of them was asleep.',
      kept: '{Who} still rings the bell at four, and nobody but you knows who it is for. You have slept through it every night since.',
    },
    {
      id: 'already-up',
      who: {
        traits: ['night-owl', 'cheerful', 'artistic', 'romantic', 'sweet-tooth', 'curious', 'bookish'],
        commute: 14,
      },
      page: [
        '"Promise not to laugh," says {who}.',
        '{Who} works at {work}, and is late for it. Not every day. Most days. {Who} has tried a clock, and two clocks, and a cockerel, which gave up, and a neighbor with a broom handle, who gave up as well.',
        '"So I thought, there is one thing in this town that would wake me," says {who}. "So I go and ring it."',
        'But then you are already up, you say.',
        '"Yes," says {who}. "That is where it goes wrong."',
        "It is {steps} steps from {who}'s door to the bell, and {who} is awake for every one of them. And then {who} rings it, since it would be silly to have come all that way and not, and goes home, and sits down on the bed to take off a boot. And that is where it goes wrong again.",
      ],
      told: 'It was {who}, who is late for work, and was ringing the bell to wake up. {Town} offered to ring it instead. {Who} says that it would not work, because it is the walk that does it. There is a bench by the hall now, for the way back. {Who} sits down on it for a minute. It is usually an hour.',
      kept: 'The bell still rings at four, and {who} is still late. You have not said anything, which {who} says is the kindest thing that anybody has done about it so far.',
    },
    {
      id: 'one-for-all-well',
      who: {},
      other: { friend: 1, far: 16 },
      page: [
        '"It is for {other}," says {who}. "It is not a secret. It is only that nobody asked."',
        '{Who} and {other} live a long way apart, for {town}. You can walk it, but you would have to want to. When they first found that they were friends, {other} said, how will I know that you are all right, over there. And {who} said, I suppose if I am all right I will not do anything. And {other} said that nothing was not good enough.',
        'So they made an arrangement. One ring at four means that all is well. Two means come over.',
        '"And what does {other} do," you ask.',
        '"{Other} lights a lamp," says {who}. "If {other} is awake. {Other} is never awake. {Other} has never once heard it."',
        'You think about this.',
        '"It has never been two," says {who}. "Not in all this time. That is the whole point of it. It is not supposed to be two."',
      ],
      told: 'One ring at four means that {who} is all right. The whole of {town} knows that now, and lies in bed, and counts to one, and goes back to sleep. There is a bench by the hall that looks at the moon, in case it is ever two.',
      kept: 'One ring, at four, for {other}, who has never heard it. You hear it. It has never been two.',
    },
  ],
  told: {
    piece: 'moon-bench',
    says: [
      'The bell rang at four, once, every night for a season. It was {who} at the other end of the rope.',
      '{Who} stood here at four in the morning with a rope in one hand and the other hand in a pocket.',
    ],
  },
};
