import type { SpeciesDef } from './types';

// The seven kinds of folk (docs/spec/11-residents.md, Folk), each named for what they like near
// home. P9 (owner, 2026-12-09): the villagers are people. The ids (badger, fox, ...) and the
// `species` field are historical keys kept for saved valleys and the additive contracts; nothing a
// player reads uses them. Folk shape tastes, never ability.
// Tastes feed home desirability, leisure spots and the beauty of home; each one is measured by the
// sim (packages/sim/src/systems/residents/desirability.ts) as a presence from 0 to 1 times its
// weight. An `absent` taste counts when the thing is missing. Given names: 200 across the folk;
// keep each list's length and order (saved valleys and the name picker index them), and the bios'
// count and order too (the inspector picks by index).

export const badger: SpeciesDef = {
  id: 'badger',
  name: 'Hillfolk',
  plural: 'Hillfolk',
  likes: [
    { kind: 'tag', what: 'workshop', within: 8, weight: 6 },
    { kind: 'tag', what: 'wall', within: 3, weight: 4 },
    { kind: 'charm', what: 'comfort', within: 3, weight: 4 },
  ],
  dislikes: [{ kind: 'crowd', within: 4, weight: -6 }],
  // prettier-ignore
  givenNames: [
    'Agatha', 'Barnaby', 'Bertram', 'Brock', 'Cuthbert', 'Dorcas', 'Edmund', 'Elspeth', 'Gideon',
    'Godfrey', 'Hilda', 'Humphrey', 'Ida', 'Jasper', 'Mabel', 'Magnus', 'Mildred', 'Morwen',
    'Percival', 'Prudence', 'Reginald', 'Rosamund', 'Silas', 'Thaddeus', 'Tobias', 'Ursula',
    'Walter', 'Winifred',
    'Aldous', 'Ambrose', 'Archibald', 'Augustus', 'Beatrix', 'Benedict', 'Clement', 'Constance',
    'Cordelia', 'Cyril', 'Dunstan', 'Eustace', 'Florence', 'Gertrude', 'Harold', 'Horace',
    'Imogen', 'Leopold', 'Lionel', 'Margery', 'Matilda', 'Neville', 'Oswald', 'Rupert',
    'Septimus', 'Theodora', 'Wilfred', 'Algernon', 'Hortense',
  ],
  bios: [
    '{name} believes most problems can be solved with a sturdy wall and a cup of tea.',
    "{name} once built a shed so solid it has outlived two of the neighbors' houses.",
    '{name} likes a home with thick walls and a workshop within earshot.',
    '{name} says crowds are fine in principle and exhausting in practice.',
    '{name} keeps the tidiest woodpile in the valley and will tell you about it.',
    '{name} has a favorite chair, a favorite mug and a favorite grievance.',
    '{name} digs a garden like they are looking for something specific.',
  ],
  art: { kit: 'resident', params: { species: 'badger' } },
};

export const fox: SpeciesDef = {
  id: 'fox',
  name: 'Marketfolk',
  plural: 'Marketfolk',
  likes: [
    { kind: 'tag', what: 'market', within: 10, weight: 8 },
    { kind: 'crowd', within: 4, weight: 4 },
    { kind: 'tag', what: 'storehouse', within: 10, weight: 3 },
  ],
  dislikes: [{ kind: 'crowd', within: 6, weight: -6, absent: true }],
  // prettier-ignore
  givenNames: [
    'Amber', 'Basil', 'Cassius', 'Celeste', 'Copper', 'Dashiell', 'Ember', 'Felix', 'Ginger',
    'Isadora', 'Juno', 'Lysander', 'Marigold', 'Monty', 'Odette', 'Ottilie', 'Rafferty', 'Roux',
    'Rufus', 'Russet', 'Saffron', 'Scarlett', 'Sienna', 'Sterling', 'Tawny', 'Vesper', 'Vivian',
    'Wilhelmina',
    'Auburn', 'Aurelia', 'Blaze', 'Cayenne', 'Corin', 'Cosimo', 'Fable', 'Flint',
    'Garnet', 'Henna', 'Ignatius', 'Jasmine', 'Leander', 'Lucian', 'Margot', 'Maxim',
    'Ochre', 'Paprika', 'Persimmon', 'Quentin', 'Raffles', 'Rosalind', 'Sable', 'Seraphina',
    'Sorcha', 'Valentine', 'Vermilion', 'Xavier', 'Zinnia',
  ],
  bios: [
    '{name} can price a basket of apples from across the square.',
    '{name} likes a busy street, a good haggle and the last word.',
    '{name} has never once paid full price, and says so often.',
    '{name} finds quiet lanes suspicious. Where is everybody?',
    '{name} has a story for every coin and a coin for every story.',
    '{name} walks the long way past the market, just to see what is new.',
    '{name} once sold a hat back to the person who sold it to them, at a small profit.',
  ],
  art: { kit: 'resident', params: { species: 'fox' } },
};

export const hedgehog: SpeciesDef = {
  id: 'hedgehog',
  name: 'Hedgefolk',
  plural: 'Hedgefolk',
  likes: [
    { kind: 'tag', what: 'hedge', within: 4, weight: 8 },
    { kind: 'tag', what: 'garden', within: 4, weight: 4 },
    { kind: 'tag', what: 'flower', within: 3, weight: 3 },
    { kind: 'quiet', within: 4, weight: 3 },
  ],
  dislikes: [
    { kind: 'charm', what: 'light', within: 2, weight: -4 },
    { kind: 'crowd', within: 3, weight: -3 },
  ],
  // prettier-ignore
  givenNames: [
    'Bracken', 'Bramble', 'Briony', 'Burdock', 'Burnet', 'Conker', 'Dewberry', 'Fennel', 'Gorse',
    'Hawthorn', 'Hettie', 'Hob', 'Holly', 'Mallow', 'Mugwort', 'Nettle', 'Pennywort', 'Priscilla',
    'Quince', 'Sage', 'Sloe', 'Sorrel', 'Spindle', 'Teasel', 'Thornbury', 'Tuppence', 'Twig',
    'Yarrow',
    'Agrimony', 'Betony', 'Bilberry', 'Bindweed', 'Comfrey', 'Cowslip', 'Dandelion', 'Elder',
    'Eyebright', 'Feverfew', 'Groundsel', 'Henbit', 'Knapweed', 'Lovage', 'Lungwort', 'Madder',
    'Pimpernel', 'Plantain', 'Sanicle', 'Selfheal', 'Silverweed', 'Snowberry', 'Speedwell', 'Thistle',
    'Tormentil', 'Vetch', 'Woundwort', 'Hogweed',
  ],
  bios: [
    '{name} does the evening rounds of every hedge in town, and has notes.',
    '{name} keeps late hours and a very small lantern.',
    '{name} prefers a garden gate to a front door.',
    '{name} is prickly on the outside and mostly prickly on the inside, but kind.',
    '{name} is up when the lanterns go out and asleep when the cockerels start.',
    '{name} knows which garden has the best blackberries and is not telling.',
    '{name} goes indoors at the first sign of trouble, and draws the curtains at the second, just to be sure.',
  ],
  art: { kit: 'resident', params: { species: 'hedgehog' } },
};

export const mouse: SpeciesDef = {
  id: 'mouse',
  name: 'Lanefolk',
  plural: 'Lanefolk',
  likes: [
    { kind: 'tag', what: 'baker', within: 10, weight: 8 },
    { kind: 'crowd', within: 4, weight: 6 },
  ],
  dislikes: [{ kind: 'crowd', within: 3, weight: -6, absent: true }],
  // prettier-ignore
  givenNames: [
    'Bea', 'Biscuit', 'Button', 'Clementine', 'Crumb', 'Dot', 'Fig', 'Flora', 'Hattie', 'Kit',
    'Lettice', 'Lottie', 'Maisie', 'Millie', 'Muffin', 'Nell', 'Nibs', 'Peg', 'Pippa', 'Poppy',
    'Posy', 'Sixpence', 'Smidge', 'Sprout', 'Tansy', 'Teacake', 'Thimble', 'Tilly', 'Wren',
    'Bobbin', 'Bun', 'Crumpet', 'Custard', 'Dimple', 'Doily', 'Dumpling', 'Ginny',
    'Ottoline', 'Lark', 'Hester', 'Nutshell', 'Pansy', 'Peppercorn', 'Pickle', 'Pinafore',
    'Raisin', 'Rosehip', 'Saucer', 'Sesame', 'Snippet', 'Sugar', 'Tibby', 'Tinker',
    'Toffee', 'Trinket', 'Truffle', 'Wisp',
  ],
  bios: [
    '{name} can tell what the baker is making from three streets away.',
    '{name} likes neighbors close enough to borrow sugar from without a coat.',
    '{name} finds open fields frankly too much sky.',
    '{name} keeps a biscuit in every coat pocket for emergencies. Every day is an emergency.',
    '{name} has strong views on crumb structure.',
    "{name} likes a kitchen with a window onto someone else's kitchen.",
    "{name} keeps a list of everyone's birthdays and most of their shoe sizes.",
  ],
  art: { kit: 'resident', params: { species: 'mouse' } },
};

export const otter: SpeciesDef = {
  id: 'otter',
  name: 'Riverfolk',
  plural: 'Riverfolk',
  likes: [
    { kind: 'water', within: 4, weight: 10 },
    { kind: 'tag', what: 'mooring', within: 4, weight: 4 },
    { kind: 'charm', what: 'view', within: 3, weight: 4 },
  ],
  dislikes: [{ kind: 'water', within: 12, weight: -6, absent: true }],
  // prettier-ignore
  givenNames: [
    'Barnacle', 'Brook', 'Coral', 'Cove', 'Delphine', 'Eddy', 'Finn', 'Gully', 'Isla', 'Kelp',
    'Lochlan', 'Marina', 'Marlow', 'Moira', 'Nerys', 'Ondine', 'Osric', 'Pebble', 'Perch', 'Purl',
    'Rill', 'Ripple', 'Sedge', 'Skipper', 'Tamsin', 'Tarn', 'Wade', 'Wendell', 'Willa',
    'Arden', 'Bay', 'Brine', 'Caspian', 'Cerys', 'Dewi', 'Dylan', 'Ebb',
    'Ferris', 'Galen', 'Harbor', 'Kestrel', 'Locke', 'Maren', 'Meri', 'Morgan',
    'Nia', 'Oriel', 'Rhian', 'Selkie', 'Shoal', 'Swell', 'Tide', 'Wherry',
    'Weir', 'Merrow', 'Islay', 'Corrie', 'Rhys',
  ],
  bios: [
    '{name} measures distances in how far it is to the river.',
    '{name} swims before breakfast and talks about it after.',
    '{name} likes a window with a view of moving water, or failing that, a puddle.',
    '{name} has strong opinions about fish and stronger ones about where to catch them.',
    '{name} floats on their back to think, and thinks a great deal.',
    '{name} has a favorite stone and keeps it in a pocket, for luck or for skimming.',
    '{name} says a day without a splash is a day mostly wasted.',
  ],
  art: { kit: 'resident', params: { species: 'otter' } },
};

export const rabbit: SpeciesDef = {
  id: 'rabbit',
  name: 'Meadowfolk',
  plural: 'Meadowfolk',
  likes: [
    { kind: 'tag', what: 'garden', within: 4, weight: 6 },
    { kind: 'tag', what: 'flower', within: 3, weight: 6 },
    { kind: 'charm', what: 'nature', within: 3, weight: 4 },
    { kind: 'quiet', within: 4, weight: 4 },
  ],
  dislikes: [{ kind: 'charm', what: 'noise', within: 3, weight: -8 }],
  // prettier-ignore
  givenNames: [
    'Barley', 'Bluebell', 'Bramley', 'Bunting', 'Buttercup', 'Campion', 'Cicely', 'Clover', 'Daisy',
    'Dill', 'Fern', 'Fleur', 'Hazel', 'Heather', 'Honey', 'Ivy', 'Juniper', 'Lavender', 'Linnet',
    'Meadow', 'Mint', 'Parsley', 'Pip', 'Primrose', 'Rosie', 'Rue', 'Sweetpea', 'Thyme', 'Violet',
    'Wilbur',
    'Angelica', 'Aster', 'Borage', 'Calendula', 'Chamomile', 'Chervil', 'Cornflower', 'Dahlia',
    'Eglantine', 'Freesia', 'Hollyhock', 'Iris', 'Jonquil', 'Lilac', 'Lupin', 'Marjoram',
    'Nasturtium', 'Oregano', 'Peony', 'Rosemary', 'Snowdrop', 'Tarragon', 'Verbena', 'Wisteria',
    'Celandine', 'Heartsease', 'Primula', 'Valerian',
  ],
  bios: [
    '{name} has named every flower in the front garden, some twice.',
    '{name} likes a quiet lane and a loud vegetable patch.',
    '{name} can hear a sawmill from a mile off and would rather not.',
    '{name} keeps a bunch of something fresh on the windowsill, always.',
    '{name} rises early, worries mildly and gardens heroically.',
    '{name} prefers a quiet cup of tea to a loud anything.',
    '{name} has opinions about lettuce that would surprise you.',
  ],
  art: { kit: 'resident', params: { species: 'rabbit' } },
};

export const squirrel: SpeciesDef = {
  id: 'squirrel',
  name: 'Woodfolk',
  plural: 'Woodfolk',
  likes: [
    { kind: 'trees', within: 4, weight: 8 },
    { kind: 'tag', what: 'fruit', within: 6, weight: 4 },
    { kind: 'height', weight: 4 },
  ],
  dislikes: [{ kind: 'trees', within: 6, weight: -6, absent: true }],
  // prettier-ignore
  givenNames: [
    'Acorn', 'Alder', 'Almond', 'Aspen', 'Bartholomew', 'Beech', 'Cedar', 'Chestnut', 'Cinnamon',
    'Cobnut', 'Filbert', 'Hickory', 'Larch', 'Linden', 'Maple', 'Myrtle', 'Noisette', 'Nutmeg',
    'Oakley', 'Pippin', 'Rowan', 'Rusty', 'Sylvester', 'Spruce', 'Sycamore', 'Timothy', 'Whisk',
    'Willow',
    'Ash', 'Birch', 'Bough', 'Butternut', 'Catkin', 'Cypress', 'Elm', 'Hornbeam',
    'Kernel', 'Laurel', 'Pecan', 'Poplar', 'Redwood', 'Sequoia', 'Walnut', 'Whitebeam',
    'Yew', 'Flick', 'Dart', 'Spinney', 'Rafter', 'Tumble', 'Sapling', 'Teak',
    'Mahogany', 'Pinecone', 'Bramwell', 'Wilder', 'Pine',
  ],
  bios: [
    '{name} has hidden snacks all over the house and remembers about half of them.',
    '{name} likes a home with a tree outside and a better tree behind it.',
    '{name} thinks a street without trees is just a corridor.',
    '{name} prefers the high ground, for the view and for the feeling of being right.',
    '{name} counts the apples in the loft twice and trusts neither count.',
    '{name} is always halfway up something.',
    '{name} likes the creak of a big old tree in the wind, and says so.',
  ],
  art: { kit: 'resident', params: { species: 'squirrel' } },
};
