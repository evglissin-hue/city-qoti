import type { ChronicleTemplate } from './types';

// Chronicle kinds for the seasons and the weather. Params by kind:
//   first-winter     (none)
//   first-frost      (none)
//   flood            {place}
//   cold-snap        (none)
//   circus           {place}
//   trial-passed     {trial} {charter}
//   trial-failed     {trial}
// The Town's trial is a raid, so it brings its own lines for those two kinds (`raidTrial`, below).

export const coldSnap: ChronicleTemplate = {
  kind: 'cold-snap',
  text: [
    'A cold snap came down from the hills. Every chimney in {town} smoked twice as hard, and the cats claimed the hearths.',
    'Frost on the inside of the windows this morning. {town} burned its firewood like it meant it.',
    'The cold snap arrived on schedule, which is more than can be said for the post. Woodpiles shrank all day.',
  ],
  notable: true,
};

export const circus: ChronicleTemplate = {
  kind: 'circus',
  text: [
    'A traveling circus pitched on {place} for an evening. There were jugglers, a dancing goat and a great deal of popcorn on the green afterward.',
    'The circus came to {town} and set up on {place}. Children are still walking on their hands. Parents are still asking them to stop.',
    'Lanterns, a striped tent and a strongman on {place}. The circus left at dawn, the town left a little richer.',
  ],
  notable: true,
};

export const firstFrost: ChronicleTemplate = {
  kind: 'first-frost',
  text: [
    'An early frost silvered the fields before the harvest was in. What was still standing took the worst of it.',
    'Frost came early to {town} this year, and it did not knock. The grain still in the fields is the poorer for it.',
    'White fields at dawn, weeks too soon. The farmers said a few words about it that the Chronicle will not print.',
  ],
  notable: true,
};

export const firstWinter: ChronicleTemplate = {
  kind: 'first-winter',
  text: [
    'The first winter came to {town}. The river will freeze by tomorrow, the woodpiles are what they are, and everyone has found out where their thickest socks went.',
    'Winter, for the first time in {town}. Chimneys smoking, breath showing, and a general agreement that soup is the answer.',
    'The first snow of {town} settled on every roof at once, as if it had been planning it. The town put the kettle on.',
  ],
  notable: true,
};

export const flood: ChronicleTemplate = {
  kind: 'flood',
  text: [
    'The river came over its banks by {place}. The low ground took a soaking, and so did a few cellars. Nobody was hurt, and the ducks were delighted.',
    'High water in {town}: the floodplain by {place} spent the day as part of the river. It will dry out. So, eventually, will the boots.',
    'The river took a stroll across {place} and stayed for the day. Mops were found, sandbags were wished for.',
  ],
  notable: true,
};

export const trialFailed: ChronicleTemplate = {
  kind: 'trial-failed',
  text: [
    '{trial} did not go our way this year. Some hearths went cold. The County Clerk wrote kindly, and the Charter waits for next winter.',
    'Not this time. {trial} found {town} a little short, and the Charter stays unsealed until the next one. The woodpiles will be bigger.',
    '{trial} was a hard one, and {town} came out of it cold in places. Nothing is lost that a better autumn cannot mend. The Charter can wait a year.',
  ],
  notable: true,
};

export const trialPassed: ChronicleTemplate = {
  kind: 'trial-passed',
  text: [
    '{town} came through {trial} fed and warm. The County has sealed the {charter} Charter, and a plaque went up in the Town Hall to prove it.',
    '{trial}: weathered. The {charter} Charter is sealed, the County is impressed, and {town} would like a nap.',
    'Every hearth lit, every belly full: {town} saw {trial} through. The {charter} Charter has its seal, and the Town Hall has a new plaque to dust.',
  ],
  notable: true,
};

/**
 * The Town's trial in words (docs/build/i4-wave-notes.md, Rulings 10 and 11): a bandit raid at dusk,
 * or on the Peaceful dial a muster of the Watch before the County's inspector. The winter's lines
 * above talk of hearths and larders, so the raid brings its own. The Chronicle lines are written
 * under the `trial-passed` and `trial-failed` kinds (the storybook and the gazette read those) and
 * take {trial}, {charter} and {town}; the letters take {trial}, {charter} and {when} ("next season",
 * "this season"). The letters that announce a raid say plainly what holds a door (Ruling 49), as the
 * trial's blurb does.
 */
export const raidTrial = {
  letters: {
    /** The trial is set: a raid is coming. */
    announced:
      '{trial}: a bandit gang will come at dusk on day 5 of {when}. Turn them away and the Charter is sealed. A door holds with two of the Watch posted at it, so six keep three; lanterns and a turn-out help. The County will be watching from behind a hedge.',
    /** The trial is set on the Peaceful dial: a muster. */
    announcedMuster:
      "{trial}: the County's inspector will take the Watch's muster outside the Town Hall at dusk on day 5 of {when}. Have them stand up straight and the Charter is sealed.",
    /** A failed trial comes round again. */
    returns:
      'The County Clerk writes: the gang is expected back at dusk on day 5 of {when}. A door holds with two of the Watch posted at it, so six keep three; lanterns and a turn-out help. The same hedge has been booked.',
    /** A failed trial comes round again on the Peaceful dial. */
    returnsMuster:
      "The County Clerk writes: the inspector will take the Watch's muster outside the Town Hall at dusk on day 5 of {when}. He asks that nobody wave.",
    /** The season went by with no raid and no muster: nothing to judge. */
    postponed:
      'The County Clerk writes: no gang came and no muster was called, so there was nothing to judge. {trial} will be held on day 5 of {when} instead.',
    /** The morning of the muster. */
    musterToday:
      "The County's inspector arrives this evening. The Watch musters outside the Town Hall at dusk, and somebody should find him a chair.",
    /** Weathered, when the seal opens no era (the era's own letter is the County's otherwise). */
    sealed: 'The County Clerk writes: {trial} is weathered, and the {charter} Charter is sealed.',
    failed:
      'The County Clerk writes: the gang had the better of it this time. The Charter keeps and nothing else is owed. They will be back next season, and so will I.',
  },
  /** The raid was repelled. */
  passed: [
    'The gang came for {town} at dusk and left with less than it brought. {trial} is weathered, the County has sealed the {charter} Charter, and the Watch has not paid for a drink since.',
    '{trial}: weathered. The bandits found every door looked after and went home to think about it. The {charter} Charter has its seal.',
    'The County watched from behind a hedge while {town} saw off a bandit gang. The {charter} Charter is sealed, and the hedge has been thanked.',
  ],
  /** The muster was taken. */
  mustered: [
    "The Watch stood in a row outside the Town Hall at dusk while the County's inspector counted them twice. {trial} is weathered and the {charter} Charter is sealed. Nobody dropped a lantern.",
    'A muster at dusk: boots polished, lanterns trimmed, one inspector with a pencil. He found nothing to write down, so {trial} is weathered and the {charter} Charter has its seal.',
  ],
  /** The gang got away with it. */
  failed: [
    "{trial} went the gang's way this time. They left with more of {town} than they should have, and they will be back next season to try it again. So will the Watch.",
    'Not this time. The gang had the better of the evening and {trial} is not weathered. Nothing else is lost: the Charter keeps, and they come back next season.',
    'The bandits won the evening, which they will enjoy until next season. {town} keeps its rank and its Charter, and has begun counting lanterns.',
  ],
} as const;
