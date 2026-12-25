import type { ChronicleTemplate, GuideDef } from './types';

// The first days guide (docs/build/cycle-05h-first-days.md), reworked in P8
// (docs/build/cycle-p8-first-hour.md). A County surveyor writes one welcome letter, then leaves each
// player a short list: small things for the Ledger (the working town) and for the Hearth (the part
// folk write home about), plus one to do together. Which ones, and in what order, goes by the kind of
// valley (`lists`). They tick in any order, as soon as their goal holds; the card puts one at a time, in
// the words of its `coach`: what to take up, what to do with it, and what is left to the town. A task has
// a `title` (a few words, something to do), a `letter` (the surveyor's note, for whoever asks why: a
// salutation, one or two lines, a signature, split by \n) and a `hint` (what counts). Goals are
// Conditions, checked every couple of seconds by the guide system; nothing here pays.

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
  // A valley opens on a sentence or two, by what kind of valley it is, and one thing to do.
  hello: {
    ordinary:
      '{town} has a hall, a storehouse and two families in it. What it wants is something for them to do.',
    river: 'That river is broad and slow, and the fish in it have never met anybody. I would start there.',
    plain:
      'This is the best soil in the County, and so far there is nothing growing in it but grass. I would start there.',
    works:
      'There is good stone under your boots and old timber on every side. I would start by making some noise.',
    garden:
      'Everything flowers here without being asked, and there is a lake nobody has a path to. I would start with a trowel.',
    shrine:
      'There is an old shrine up on the hill. People will walk a long way to it, as soon as there is a way.',
  },
  // What he says over his shoulder as he ticks one off, a different one each time.
  ticked: [
    'That will do nicely.',
    'Written down.',
    'The County will be pleased. The County is not easily pleased.',
    'I knew you would.',
    'Good. I have seen it done worse by professionals.',
    'Very well. On we go.',
    'I shall put that in the report.',
  ],
  // What each kind of valley is asked for, in the order it is taken up: one thing, then the next.
  lists: {
    ordinary: [
      'lane-to-gate',
      'first-path',
      'first-homes',
      'first-flowers',
      'timber',
      'first-seat',
      'farmland',
      'first-pond',
      'food-in-store',
      'first-wish',
      'together',
    ],
    river: [
      'river-fishery',
      'river-path',
      'first-homes',
      'river-seat',
      'timber',
      'first-flowers',
      'food-in-store',
      'first-wish',
      'together',
    ],
    plain: [
      'farmland',
      'first-path',
      'plain-farm',
      'plain-trees',
      'first-homes',
      'first-seat',
      'timber',
      'food-in-store',
      'first-wish',
      'together',
    ],
    works: [
      'works-quarry',
      'first-path',
      'first-homes',
      'works-trees',
      'timber',
      'first-seat',
      'works-shop',
      'food-in-store',
      'first-wish',
      'together',
    ],
    garden: [
      'garden-flowers',
      'lane-to-gate',
      'garden-path',
      'first-homes',
      'garden-seat',
      'timber',
      'garden-fruit',
      'food-in-store',
      'first-wish',
      'together',
    ],
    shrine: [
      'shrine-path',
      'lane-to-gate',
      'shrine-light',
      'first-homes',
      'shrine-seat',
      'timber',
      'shrine-flowers',
      'food-in-store',
      'first-wish',
      'together',
    ],
  },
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
      coach: {
        take: 'Open Build and choose the first work: a fishery by the river, a quarry on stone, or a lodge by the woods.',
        use: 'Set it down where its ghost turns green.',
        join: 'Now a Cart lane, drawn from its door to the lane that runs to the gate.',
        wait: 'The builders know what to do with it.',
      },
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
      point: { tool: 'zone', variant: 'homes-low', tile: 'start' },
      coach: {
        take: 'Open Build and take the Homes brush.',
        use: 'Drag it along the lane, three tiles deep. Families choose their own lots.',
        wait: 'Give them a morning. Two homes will do.',
      },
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
      point: { tool: 'building', variant: 'foresters-lodge' },
      coach: {
        take: "Open Build and find the Forester's Lodge among the Specialized.",
        use: 'Set it down where the woods are thick. The best trees are marked.',
        join: 'A Cart lane from its door to the road, or the timber stays where it fell.',
        wait: 'There will be hammering, and then there will be timber.',
      },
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
      point: { tool: 'zone', variant: 'farms', overlay: 'resources' },
      coach: {
        take: 'Open Build and take the Farmland brush.',
        use: 'Drag it over good soil beside a road. Nine tiles is a farm.',
        wait: 'Somebody will see it and think of cabbages.',
      },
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
      point: { tool: 'zone', variant: 'farms', tile: 'storehouse' },
      coach: {
        take: 'Somebody has to be at work on food. Zone some Farmland by a road, or set a fishery on the river.',
        use: 'Drag it over good soil beside a road. Nine tiles is a farm.',
        wait: 'They are at it. Three days of food put by, and nobody counts the porridge.',
      },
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
      coach: {
        take: 'Take the Footpath. It is on the bar.',
        use: 'Draw six paces of it, from a door to wherever that door wants to go.',
      },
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
      coach: {
        take: 'Open Nature and take the Flowers.',
        use: 'Three plantings, wherever you like to look.',
      },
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
      point: { tool: 'decor', variant: 'bench' },
      coach: {
        take: 'Open Decor and take a bench.',
        use: 'Put it where there is something to look at. The hall will do, to begin with.',
      },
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
      coach: {
        take: 'Open Nature and take the Pond.',
        use: 'Drag out four tiles on low, green ground.',
      },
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
      coach: {
        take: 'Open Books, then Wishes. Everybody here wants something.',
        use: 'Choose one you like the look of, and give it to them.',
        wait: 'Nobody has asked for anything yet. Give them a day to settle in, and they will.',
      },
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
      point: { panel: 'plans' },
      coach: {
        take: 'One of you draws something, and the other one says yes to it. The plans are under the button.',
        use: 'Sketch it, give it a name, and send it across the table.',
        wait: 'Now the other one looks at it, and says yes.',
      },
    },
    // --- The tasks of one kind of valley alone (`lists`). Added after the ones every valley knew, never between
    // them: a valley keeps its ticks by the place of a task in this list. ---
    // A river.
    {
      id: 'river-fishery',
      lens: 'ledger',
      title: 'Build a fishery',
      letter: [
        'Dear both,',
        'The river here is slow, broad and full of fish that have never once met anybody. It seems a shame to leave it that way.',
        'A fishery on the bank, and a lane from its door to the road, so that the fish can go up in the world.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideLane', ref: 'fishery' },
      hint: 'A fishery on the bank, its door on a lane that runs back to the valley gate.',
      point: { tool: 'building', variant: 'fishery', tile: 'bank' },
      coach: {
        take: 'Open Build and take the Fishery.',
        use: 'Set it on the bank, where its ghost turns green.',
        join: 'Now a Cart lane, drawn from its door to the road by the hall.',
        wait: 'By noon there will be fish, and by evening opinions about them.',
      },
    },
    {
      id: 'river-path',
      lens: 'hearth',
      title: 'Lay a path to the water',
      letter: [
        'Dear both,',
        'Folk go down to a river whatever else they have to do. They like to look at it going somewhere.',
        'Give them a footpath down to the bank, and they will wear it smooth inside a week.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guidePathTo', params: [['within', 2]], ref: 'bank' },
      hint: 'A footpath that runs from the town to within two tiles of the river.',
      point: { tool: 'path', tile: 'bank' },
      coach: {
        take: 'Take the Footpath. It is on the bar.',
        use: 'Draw it from the hall down to the water. It need not be straight. Nothing else about a river is.',
      },
    },
    {
      id: 'river-seat',
      lens: 'hearth',
      title: 'Set a bench by the river',
      letter: [
        'Dear both,',
        'I have sat by eleven rivers on County business, and on the ground by nine of them.',
        'One bench on the bank, within earshot of the water. It will not stay empty.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideDecorAt', params: [['within', 3]], ref: 'seat@bank' },
      hint: 'A bench, or any other seat, within three tiles of the river.',
      point: { tool: 'decor', variant: 'bench', tile: 'bank' },
      coach: {
        take: 'Open Decor and take a bench.',
        use: 'Put it on the bank, where one can hear the water.',
      },
    },
    // A plain.
    {
      id: 'plain-farm',
      lens: 'ledger',
      title: 'See a farm at work',
      letter: [
        'Dear both,',
        'I have dug up a spadeful of your valley and carried it to four people, and all four asked where it was from.',
        'The first farmstead comes by itself once there is Farmland beside a road. What it wants after that is hands, and those come up the lane.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideFarmWorked' },
      hint: 'A farmstead on your Farmland, built, with somebody at work in it.',
      point: { tool: 'zone', variant: 'farms' },
      coach: {
        take: 'A farmstead wants Farmland beside a road. Open Build and take the brush.',
        use: 'Drag it over good soil, right up to the road.',
        wait: 'A farmer will look at it, then at the sky, and then move in.',
      },
    },
    {
      id: 'plain-trees',
      lens: 'hearth',
      title: 'Plant three trees',
      letter: [
        'Dear both,',
        'There is nothing between the wheat and the sky here, which is very fine until about two in the afternoon.',
        'Three trees near the houses. Somebody will be glad of them in ten years, and somebody else tomorrow.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guidePlanted', params: [['trees', 3]] },
      hint: 'Three trees planted, anywhere you like.',
      point: { tool: 'tree', tile: 'start' },
      coach: {
        take: 'Open Nature and take the Trees.',
        use: 'Three of them, near the houses. They will want ten years. You will want the shade sooner.',
      },
    },
    // Works.
    {
      id: 'works-quarry',
      lens: 'ledger',
      title: 'Open a quarry',
      letter: [
        'Dear both,',
        'I bent a measuring pin on your valley, twice. That is good stone.',
        'A quarry where it comes to the surface, and a lane from it, since stone does not walk and has never offered to.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideLane', ref: 'quarry' },
      hint: 'A quarry on stone, its door on a lane that runs back to the valley gate.',
      point: { tool: 'building', variant: 'quarry' },
      coach: {
        take: 'Open Build and find the Quarry among the Specialized.',
        use: 'Set it on the stone. The ground that has it is marked.',
        join: 'Now a Cart lane, drawn from its door to the road by the hall.',
        wait: 'You will hear it before you see any of it.',
      },
    },
    {
      id: 'works-shop',
      lens: 'ledger',
      title: 'Zone for a workshop',
      letter: [
        'Dear both,',
        'A valley that has stone and timber and sells both by the cartload is a valley that buys back its own chairs.',
        'Zone a stretch for Workshops. Whatever trade the town is short of will come and hang up a sign.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideWorkshop' },
      hint: 'One workshop open on land you have zoned for Workshops.',
      point: { tool: 'zone', variant: 'crafts', tile: 'start' },
      coach: {
        take: 'Open Build and take the Workshops brush.',
        use: 'Drag it along a road, three tiles deep.',
        wait: 'Somebody with a trade and no roof will hear about it.',
      },
    },
    {
      id: 'works-trees',
      lens: 'hearth',
      title: 'Plant a screen of trees',
      letter: [
        'Dear both,',
        'Work is noisy, and the people who make the noise go home at six and want none of it.',
        'Four trees between the works and the houses. It is the cheapest wall there is, and the only one with birds in it.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guidePlanted', params: [['trees', 4]] },
      hint: 'Four trees planted. Between the works and the houses is where they do most good.',
      point: { tool: 'tree' },
      coach: {
        take: 'Open Nature and take the Trees.',
        use: 'Four in a row, between the noise and the beds.',
      },
    },
    // A garden.
    {
      id: 'garden-flowers',
      lens: 'hearth',
      title: 'Plant six beds of flowers',
      letter: [
        'Dear both,',
        'Everything flowers here without being asked. Ask it, and see.',
        'Six plantings, close together. The bees will find them, and where there are bees there will be honey, and where there is honey there will be me.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { count: { what: 'decor', ref: 'flower', atLeast: 6 } },
      hint: 'Six plantings of flowers (wildflowers, beds or pots). Bees like them close together.',
      point: { tool: 'flowers', tile: 'start' },
      coach: {
        take: 'Open Nature and take the Flowers.',
        use: 'Six plantings round the hall. It is difficult to do this badly.',
      },
    },
    {
      id: 'garden-path',
      lens: 'hearth',
      title: 'Lay a path to the lake',
      letter: [
        'Dear both,',
        'There is a lake up there with a summerhouse beside it, and nobody can tell me whose it was. It is yours now. That is how the County settles things.',
        'A footpath from the hall to the summerhouse, and people will come from other valleys to walk on it. They will want tea.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guidePathTo', params: [['within', 3]], ref: 'landmark' },
      hint: 'A footpath that runs from the town to the old summerhouse by the lake.',
      point: { tool: 'path', tile: 'landmark' },
      coach: {
        take: 'Take the Footpath. It is on the bar.',
        use: 'Draw it from the hall to the summerhouse by the lake, in as many goes as you like.',
      },
    },
    {
      id: 'garden-seat',
      lens: 'hearth',
      title: 'Set a bench by the lake',
      letter: [
        'Dear both,',
        'A lake is a thing one looks at. It is not good for much else, and it knows it.',
        'A bench on the shore. I intend to test it myself.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideDecorAt', params: [['within', 6]], ref: 'seat@landmark' },
      hint: 'A bench, or any other seat, within six tiles of the summerhouse.',
      point: { tool: 'decor', variant: 'bench', tile: 'landmark' },
      coach: {
        take: 'Open Decor and take a bench.',
        use: 'Put it by the summerhouse, facing the water.',
      },
    },
    {
      id: 'garden-fruit',
      lens: 'ledger',
      title: 'Zone farmland for fruit',
      letter: [
        'Dear both,',
        'Cider, jam and cordial all begin the same way, with somebody up a ladder.',
        'Zone your best soil for Farmland. An orchard will not take poor ground, and will tell you so by doing nothing for years.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideFarmland', params: [['tiles', 9]] },
      hint: 'Farmland zoned on rich soil, enough for an orchard (nine tiles or so).',
      point: { tool: 'zone', variant: 'farms', overlay: 'resources' },
      coach: {
        take: 'Open Build and take the Farmland brush.',
        use: 'Drag it over the best soil you have, beside a road. Nine tiles is an orchard.',
        wait: 'Trees are slow. Growers are worse.',
      },
    },
    // A shrine.
    {
      id: 'shrine-path',
      lens: 'hearth',
      title: 'Lay a path to the shrine',
      letter: [
        'Dear both,',
        'There is a shrine on the hill older than any map I own. People will walk a very long way to a thing like that, as long as the last part of it is not a bog.',
        'A footpath from the hall to the shrine. The pilgrims will do the rest, and buy candles.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guidePathTo', params: [['within', 3]], ref: 'landmark' },
      hint: 'A footpath that runs from the town to the old shrine.',
      point: { tool: 'path', tile: 'landmark' },
      coach: {
        take: 'Take the Footpath. It is on the bar.',
        use: 'Draw it from the hall to the old shrine, in as many goes as you like.',
      },
    },
    {
      id: 'shrine-light',
      lens: 'hearth',
      title: 'Leave a light at the shrine',
      letter: [
        'Dear both,',
        'I went up to the shrine after dark, for the survey, and came down it faster than I went up.',
        'One lantern beside it. Whoever is still on the path at dusk will think well of you.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideDecorAt', params: [['within', 5]], ref: 'lantern@landmark' },
      hint: 'A lantern within five tiles of the old shrine.',
      point: { tool: 'decor', variant: 'lantern', tile: 'landmark' },
      coach: {
        take: 'Open Decor and take a lantern.',
        use: 'Put it beside the shrine, where the path comes up.',
      },
    },
    {
      id: 'shrine-seat',
      lens: 'hearth',
      title: 'Set a bench at the shrine',
      letter: [
        'Dear both,',
        'Pilgrims arrive with a good deal on their minds and even more on their feet.',
        'A bench by the shrine. They will tell the next valley about the bench. I have seen it happen.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { code: 'guideDecorAt', params: [['within', 5]], ref: 'seat@landmark' },
      hint: 'A bench, or any other seat, within five tiles of the old shrine.',
      point: { tool: 'decor', variant: 'bench', tile: 'landmark' },
      coach: {
        take: 'Open Decor and take a bench.',
        use: 'Put it by the shrine, for whoever has walked there.',
      },
    },
    {
      id: 'shrine-flowers',
      lens: 'hearth',
      title: 'Plant flowers for the bees',
      letter: [
        'Dear both,',
        'Candles are made of beeswax, beeswax is made of flowers, and flowers are made of somebody going out with a trowel.',
        'Five plantings, close together. The bees will take it up with one another.',
        'Tobias Merriweather',
      ].join('\n'),
      goal: { count: { what: 'decor', ref: 'flower', atLeast: 5 } },
      hint: 'Five plantings of flowers (wildflowers, beds or pots). Bees like them close together.',
      point: { tool: 'flowers', tile: 'start' },
      coach: {
        take: 'Open Nature and take the Flowers.',
        use: 'Five plantings, close together, where the bees will talk about them.',
      },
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
    '{surveyor} wrote the last line in the County survey of {town}: "Roofs, roads and a larder; somewhere to walk, and somewhere to sit down after; and a partnership. Will do nicely."',
  ],
};

// Chronicle kind for the guide's end in a valley of one seat (one line in the registry):
//   guide-done-solo   {surveyor}
export const guideDoneSolo: ChronicleTemplate = {
  kind: 'guide-done-solo',
  text: [
    '{surveyor}, the County surveyor, rolled up the maps and left {town} in the hands of its founder, with a note to the County that it would do.',
    'The County surveyor, {surveyor}, signed off on {town} this hour and took the coach home. The chain and the opinions went too.',
    '{surveyor} wrote the last line in the County survey of {town}: "Roofs, roads and a larder; somewhere to walk, and somewhere to sit down after; and one founder doing the work of two. Will do nicely."',
  ],
};
