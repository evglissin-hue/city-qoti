// Mended by morning (riddles.ts): a rail that is down at supper and up by breakfast, and good nails in it.
import type { RiddleDef } from './riddleTypes';

export const mendedByMorning: RiddleDef = {
  id: 'mended-by-morning',
  title: 'Mended by morning',
  question: [
    'The rail {where} was down at supper last night, and at breakfast it was up again, with a new nail in it.',
    'The rail {where} comes down of an evening and is up again by morning. The nails are very good nails. Nobody has bought any.',
  ],
  about: 'the fence',
  thing: 'the rail',
  thanks: 'the fence',
  stopped:
    'The rail {where} came down on the last evening of the season, and in the morning it was still down. Somebody has propped it up with a stick. It is not the same.',
  spot: 'the fence',
  deed: 'mend',
  needs: ['fence'],
  nights: [0, 1, 3, 4],
  at: [2, 20],
  stay: 70,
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
      id: 'it-knocks',
      who: { traits: ['homebody', 'grumpy', 'practical', 'bookish', 'early-bird'], within: 16 },
      page: [
        '"It knocks," says {who}.',
        'That is all that {who} says for quite a while. Then {who} goes on, since you have plainly not understood.',
        '"The rail. When the wind gets round to it. Knock. And you lie there, and you wait for the next one. And there is never a next one, for as long as you are waiting for it. And then you stop waiting."',
        '{Who} knocks on the table, once, to show you. You sit there together and wait. It is unbearable.',
        '"Knock," says {who}.',
        'So every time it comes down {who} gets up, and finds a nail, and mends it, and goes back to bed. "I would not want anybody to think that I was being good," says {who}. "I am asleep by ten past."',
      ],
      told: 'It was {who}, who could hear the rail from bed, and got up and mended it every time, and for no better reason than that. {Town} has oiled everything it owns. There is a rack of tools by the fence now, for whoever hears it first. {Who} says that it is too quiet, and cannot sleep.',
      kept: '{Who} still gets up when something knocks. You have noticed how quiet the nights are, and you have not said why, and {who} has noticed that as well.',
    },
    {
      id: 'the-short-way',
      who: { traits: ['night-owl', 'cheerful', 'curious', 'sporty', 'sweet-tooth', 'artistic'] },
      page: [
        '"Ah," says {who}. "Well. The thing is that I break it."',
        '{Who} goes home the short way, of an evening, and the short way is over the fence. The fence has an opinion about that. There is a sort of crack, and then {who} is on the other side of it, holding a rail.',
        '"And I think, I will see to that in the morning," says {who}. "And then I think, somebody will see me see to it in the morning. So I go home and wait until everybody is asleep, and I come back with a hammer. And then it is mended, and I am on the wrong side of it again. So I climb over."',
        'You ask why {who} does not go round by the gate.',
        '{Who} looks at you for some time.',
        '"There is a gate," says {who}.',
      ],
      told: 'The rail was mended by {who}, who had broken it, climbing over. {Who} has been shown the gate. {Who} says that the gate is further. There is a rack of tools by the fence now, and next to it, very nearly, a gate.',
      kept: '{Who} still goes over the fence, and still breaks it, and still mends it, and has asked you not to tell anybody about the gate.',
    },
    {
      id: 'nobody-notices',
      who: { stage: ['young'] },
      page: [
        '"You are not going to tell them," says {who}, and goes pink from the collar up.',
        '{Who} wants to be a carpenter. Nobody has said no. They have all said how nice, and had {who} thought about something with more sitting down in it. So {who} goes out at night, and mends whatever has come apart since breakfast, and in the morning goes and leans on a wall, and watches people walk past it.',
        '"That is how you know," says {who}. "If they notice, it is not right yet. If nobody notices it, then it is."',
        'You look at the rail. You have walked past it twice today.',
        '"See," says {who}, and looks happier than you have ever seen anybody look about a fence.',
      ],
      told: "It was {who}, who wants to be a carpenter, and turns out to be one. There is a rack of tools by the fence now with {who}'s name on it, and people have started to stop and admire their own gates. {Who} finds this very upsetting.",
      kept: '{Who} mends things in the dark, and nobody notices. You notice. You have not told {who}, who would only want to know what was wrong with them.',
    },
  ],
  told: {
    piece: 'tool-rack',
    says: [
      'A rail came down here every evening, and somebody put it up again every night. It was {who}.',
      '{Who} knelt here in the dark with a mouth full of nails.',
    ],
  },
};
