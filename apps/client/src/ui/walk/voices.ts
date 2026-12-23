// What people say to you in the street of an evening (docs/spec/23-two-at-the-table.md, 3): those who think
// well of you stop for a word, in the voice their traits give them. Nothing here tells of the town (what
// there is to notice does that, and is true); it is only good evening, said the way each of them would.

/** Good evening, from anybody. */
export const GREETINGS: readonly string[] = [
  'Evening. You have the good light.',
  'So this is how tall you are.',
  'I was only just saying something nice about you.',
  'Nice evening for it.',
  'You look well from down here.',
  'Off somewhere, or just off?',
  'That is a good scarf.',
  'Mind how you go. Slowly, I would say.',
  'I nearly did not know you without a street in your hand.',
];

/** And from people of a kind, by trait. */
export const BY_TRAIT: ReadonlyMap<string, readonly string[]> = new Map([
  ['artistic', ['Hold still. No, the light has gone. Carry on.', 'That is four different purples up there.']],
  [
    'bookish',
    ['I am on the last chapter. Do not tell me.', 'This is like the good bit before anything happens.'],
  ],
  [
    'cheerful',
    [
      'Best part of the day, this. I say so at every part.',
      'I have waved at everybody and got most of them back.',
    ],
  ],
  [
    'curious',
    [
      'What are you looking at? Can I look?',
      'Where does this go, do you know? I have lived on it for years.',
    ],
  ],
  [
    'early-bird',
    [
      'I am usually in bed by now. So this is what you get up to.',
      'Tomorrow starts at five, you know. Lovely, it is.',
    ],
  ],
  [
    'generous',
    ['There is a pie at ours, if you go by the window.', 'Take an apple. Take two, they are small.'],
  ],
  [
    'green-fingered',
    ['The beans are up. I thought you would want to know.', 'Smell that. That is the ground being pleased.'],
  ],
  ['grumpy', ['Hm. Evening.', 'It was a good evening before everybody came out for it.']],
  [
    'homebody',
    [
      'This is as far as I go. It is far enough.',
      'I can see my own door from here. That is the trick of it.',
    ],
  ],
  ['night-owl', ['You are up early.', 'It gets good after ten.']],
  [
    'practical',
    [
      'That lantern wants trimming. Otherwise, well done.',
      'Good boots. You will be glad of them further on.',
    ],
  ],
  [
    'reformed',
    ['I used to do this for a living, only quieter.', 'Evening. Nothing in my pockets but my hands.'],
  ],
  [
    'romantic',
    [
      'Look at that sky. Somebody ought to propose under it.',
      'It is the sort of evening people get married over.',
    ],
  ],
  ['shy', ['Oh. Evening.', 'I was going to say something, and now I have.']],
  ['sporty', ['I have been round twice already.', 'You call that a walk.']],
  [
    'sweet-tooth',
    ['If you smell buns, that was me.', 'I only came out to look at the bakery. I look at it most nights.'],
  ],
  [
    'thrifty',
    ['Walking is free. That is what I like about it.', 'Is that a whole candle? Well, it is your candle.'],
  ],
]);

/** What whoever came along says as you set off, when you notice something, and when you sit down. */
export const COMPANY = {
  off: [
    'I have my coat on. Lead the way, and I shall point.',
    'Good. I have been wanting to show somebody this street.',
    'After you. I will say if you miss anything.',
  ],
  noticed: [
    'Well spotted. I had stopped seeing that.',
    'I walk past that every day. Look at it.',
    'That wants doing, that does.',
    'Hm. You have your eyes in tonight.',
    'I was going to let you find that one.',
  ],
  sat: [
    'There. Budge up. That is tomorrow seen to.',
    'This is the best bit. You sit, and it goes on without you.',
    'I could stay here until nine. I think I will.',
  ],
} as const;

/** A whole number from some whole numbers, the same every time: which line somebody says tonight. */
export function pickBy(n: number, ...by: readonly number[]): number {
  let h = 2166136261;
  for (const b of by) h = Math.imul(h ^ b, 16777619) >>> 0;
  h ^= h >>> 13;
  return n <= 1 ? 0 : (h >>> 0) % n;
}

/** What somebody says to you in passing on a day: half the time in their own way, else as anybody would. */
export function greetingOf(r: { id: number; traits: readonly string[] }, day: number): string {
  const own = r.traits.flatMap((t) => BY_TRAIT.get(t) ?? []);
  if (own.length > 0 && pickBy(3, r.id, day, 1) > 0) return own[pickBy(own.length, r.id, day, 2)]!;
  return GREETINGS[pickBy(GREETINGS.length, r.id, day, 3)]!;
}
