import type { ChronicleTemplate, GuideDef } from './types';

// The first days guide (C5H; docs/build/cycle-05h-first-days.md), reworked in P8
// (docs/build/cycle-p8-first-hour.md). A County surveyor writes one welcome letter, then leaves each
// player a short list: five small things for the Ledger (the working town) and five for the Hearth
// (the part folk write home about), plus one to do together. Tasks tick in any order, the hour their
// goal holds. A task has a `title` (a few words, something to do), a `letter` (the surveyor's note,
// read from its row: a salutation, one or two lines, a signature, split by \n) and a `hint` (what
// counts, never which button to press: Show me points at that). Goals are Conditions, checked hourly
// by the guide system; nothing here pays.

export const firstDays: GuideDef = {
  id: 'first-days',
  from: {
    given: 'Tobias',
    family: 'Merriweather',
    species: 'otter',
    traits: ['practical', 'cheerful', 'early-bird'],
    stage: 'adult',
    bio: 'The County surveyor, who has measured every valley in the shire and liked about half of them.',
  },
  welcome: [
    'Dear both,',
    'The County has signed {town} over to you: a hall, a storehouse, two families, and a lane that runs from the gate to your door and stops, as lanes do when nobody tells them otherwise.',
    "I have left each of you a short list. The Ledger's is the working town: lanes, land and larder. The Hearth's is the part folk write home about: paths, flowers and somewhere to sit. Take them in any order; I will tick them off as I walk round.",
    'I will be about for a few days with my chain and my opinions.',
    'Tobias Merriweather, County Surveyor',
  ].join('\n'),
  // A solo valley has one founder, who keeps both lists; the surveyor writes to them by name.
  salutationSolo: 'Dear {seat},',
  welcomeSolo: [
    'Dear {seat},',
    'The County has signed {town} over to you: a hall, a storehouse, two families, and a lane that runs from the gate to your door and stops, as lanes do when nobody tells them otherwise.',
    "I have left you two short lists, since a town wants both halves however many founders it has. The Ledger's is the working town: lanes, land and larder. The Hearth's is the part folk write home about: paths, flowers and somewhere to sit. Take them in any order; I will tick them off as I walk round.",
    'I will be about for a few days with my chain and my opinions.',
    'Tobias Merriweather, County Surveyor',
  ].join('\n'),
  steps: [
    // The Ledger's list.
    {
      id: 'lane-to-gate',
      lens: 'ledger',
      title: 'Take the lane to work',
      letter: [
        'Dear both,',
        'Carts, porters and newcomers all come in at the valley gate, and none of them will cross a meadow if they can help it.',
        'Pick the first work (a quarry, a fishery, a lodge), set it down, and take the lane to its door.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideLane' },
      hint: 'One workplace with its door on a lane that runs back to the valley gate. A fishery, a quarry or a lodge will do.',
      point: { tool: 'lane', tile: 'gate' },
    },
    {
      id: 'first-homes',
      lens: 'ledger',
      title: 'Zone homes for two families',
      letter: [
        'Dear both,',
        'Two families came with the deeds, and two more are asking about the valley at the coaching inn. Nobody moves anywhere to admire a lane.',
        'Zone a stretch beside the lane for Homes. You need not draw a single cottage: families choose their own lots and the builders raise the roofs.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideHomes', params: [['built', 2]] },
      hint: 'Homes zoned beside a road, and two homes built on their lots.',
      point: { tool: 'zone', tile: 'start' },
    },
    {
      id: 'timber',
      lens: 'ledger',
      title: "Build a Forester's Lodge",
      letter: [
        'Dear both,',
        'Every building in this valley is made of timber, and the timber the County lent you will not last the week. Fortunately, trees are the part the valley already has.',
        "A Forester's Lodge, then, at the edge of a good stand of woods. Foresters fell what they need and leave the rest standing, which is more than can be said for most of us.",
        'Tobias Merriweather',
      ].join('\n'),
      goal: { count: { what: 'buildings', ref: 'foresters-lodge', atLeast: 1 } },
      hint: "A Forester's Lodge built beside the woods, where a dozen grown trees stand close by.",
      point: { tool: 'building' },
    },
    {
      id: 'farmland',
      lens: 'ledger',
      title: 'Zone farmland on good soil',
      letter: [
        'Dear both,',
        'Soil is not all alike, whatever the County maps pretend. Some of yours is dark and crumbly and would grow a walking stick if you planted one; some of it is mostly opinion.',
        'Zone a patch of the good stuff for Farmland, and farmsteads will take it up as the town gets hungry. The soil map shows which is which, if you squint less than I do.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideFarmland', params: [['tiles', 9]] },
      hint: 'Farmland zoned on rich soil, enough for a farmstead (nine tiles or so).',
      point: { tool: 'zone', overlay: 'resources' },
    },
    {
      id: 'food-in-store',
      lens: 'ledger',
      title: 'Put by three days of food',
      letter: [
        'Dear both,',
        'The County sent grain and vegetables with the deeds, and the County, I am sorry to say, will not be sending more. The carrier will sell you food at carrier prices, which come with a face.',
        'A fishery at the river or a farmstead on your Farmland, with someone at work in it, and three days of Food put by for everyone. Then nobody counts the porridge at supper.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: {
        all: [{ code: 'guideFoodWorked' }, { count: { what: 'foodDays', atLeast: 3 } }],
      },
      hint: 'A fishery or a farmstead with a worker, and three days of Food in town for everyone.',
      point: { tool: 'building', tile: 'storehouse' },
    },
    // The Hearth's list.
    {
      id: 'first-path',
      lens: 'hearth',
      title: 'Lay a footpath',
      letter: [
        'Dear both,',
        'Folk will walk to the well whatever you do, and by the short way. A footpath only decides whether they arrive with clean boots.',
        'Lay one from a door to wherever that door wants to go: the well, the water, the neighbors. Six paces of it will do to start.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guidePath', params: [['tiles', 6]] },
      hint: 'Six tiles of footpath, anywhere in the valley.',
      point: { tool: 'path', tile: 'start' },
    },
    {
      id: 'first-flowers',
      lens: 'hearth',
      title: 'Plant some flowers',
      letter: [
        'Dear both,',
        'I measure valleys, but the ones I remember are the ones that were pleasant to stand in.',
        'Flowers, then. By a door, along a path, round the well: three plantings, and the place stops looking like a survey and starts looking like somebody lives here.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { count: { what: 'decor', ref: 'flower', atLeast: 3 } },
      hint: 'Three plantings of flowers (wildflowers, beds or pots), anywhere you like.',
      point: { tool: 'flowers' },
    },
    {
      id: 'first-seat',
      lens: 'hearth',
      title: 'Set out a bench',
      letter: [
        'Dear both,',
        'A town without a bench is a town where nobody has ever stopped to look at it, which is a poor advertisement.',
        'One bench, somewhere with a view of anything at all. You will find it occupied by evening.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { count: { what: 'decor', ref: 'seat', atLeast: 1 } },
      hint: 'One bench, or any other seat, set anywhere.',
      point: { tool: 'decor' },
    },
    {
      id: 'first-pond',
      lens: 'hearth',
      title: 'Dig a pond',
      letter: [
        'Dear both,',
        'The river is very fine, but it is over there. A pond is water you can put where you want it, and the ducks have never once complained about the commute.',
        'Low, green ground takes one best. Four tiles is a pond; fewer is a puddle with ambitions.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guidePond', params: [['tiles', 4]] },
      hint: 'A pond of four tiles or more. It wants low ground with good soil, and costs a few coins a tile.',
      point: { tool: 'pond' },
    },
    {
      id: 'first-wish',
      lens: 'hearth',
      title: 'Grant a wish',
      letter: [
        'Dear both,',
        'Residents want things. Not grand things, as a rule: a bench, a tree they can see from the window, a little peace from the sawing. They will tell you, if you ask.',
        'Grant one wish and watch what it does to a face. I have surveyed for forty years and it still does something to mine.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { count: { what: 'wishesGranted', atLeast: 1 } },
      hint: 'One wish granted. A wish is granted the hour its target is true, and the thank-you comes by post.',
      point: { panel: 'wishes' },
    },
    // On both lists.
    {
      id: 'together',
      lens: 'both',
      title: 'Answer each other',
      letter: [
        'Dear both,',
        'My last request, and the one I care about most. A valley is never built by one pair of hands, and the good ones are built by two people who answer each other.',
        'One of you sketch a plan for the other to approve, and watch it go up between you. Then I can write to the County that {town} has a partnership.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: {
        any: [
          { count: { what: 'plansApproved', atLeast: 1 } },
          { count: { what: 'requestsFulfilled', atLeast: 1 } },
        ],
      },
      hint: 'A plan approved by the partner who did not draw it.',
      point: { tool: 'plan' },
    },
  ],
  farewell: [
    'Dear both,',
    'That is everything the County asked me to look at, and rather more than it expected. I have filed {town} under the half I liked.',
    'A young inventor called Pippa Quill has been writing to the County about your river. Once the town has a few more folk and a couple of workshops, I expect she will turn up with a pencil behind each ear.',
    'Tobias Merriweather, County Surveyor',
  ].join('\n'),
  farewellAfterPippa: [
    'Dear both,',
    'That is everything the County asked me to look at, and rather more than it expected. I have filed {town} under the half I liked.',
    'I see Pippa Quill found you before I finished. Her letters will take it from here; read them, and keep her away from the river on wash days.',
    'Tobias Merriweather, County Surveyor',
  ].join('\n'),
};

// Chronicle kind for the guide's end (one line in the registry):
//   guide-done   {surveyor}
export const guideDone: ChronicleTemplate = {
  kind: 'guide-done',
  text: [
    '{surveyor}, the County surveyor, rolled up the maps and left {town} in the hands of its founders, with a note to the County that it would do.',
    'The County surveyor, {surveyor}, signed off on {town} this hour and took the coach home. The chain and the opinions went too.',
    '{surveyor} wrote the last line in the County survey of {town}: "Lane, homes, timber, soil and a larder; a path, flowers, a bench, a pond and a wish; and a partnership. Will do nicely."',
  ],
};

// Chronicle kind for the guide's end in a valley of one seat (one line in the registry):
//   guide-done-solo   {surveyor}
export const guideDoneSolo: ChronicleTemplate = {
  kind: 'guide-done-solo',
  text: [
    '{surveyor}, the County surveyor, rolled up the maps and left {town} in the hands of its founder, with a note to the County that it would do.',
    'The County surveyor, {surveyor}, signed off on {town} this hour and took the coach home. The chain and the opinions went too.',
    '{surveyor} wrote the last line in the County survey of {town}: "Lane, homes, timber, soil and a larder; a path, flowers, a bench, a pond and a wish; and one founder doing the work of two. Will do nicely."',
  ],
};
