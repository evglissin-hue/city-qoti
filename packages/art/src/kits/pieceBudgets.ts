// What a piece set out of doors may take, in triangles: near, where a lane goes past it at two tiles, and
// far. The rest of the decor keeps to 400. Triangles are cheap and draws are not (every piece of a town's
// decor is one draw), so these buy an edge that is worn, a joint, a back one can see through. The tests
// hold every look of every kit to them (`madePieces.test.ts`, `kits.test.ts`).

/** Its looks' dearest, near and far. */
export type PieceBudget = readonly [near: number, far: number];

export const PIECE_BUDGETS: Readonly<Record<string, PieceBudget>> = {
  awning: [760, 90],
  barrels: [860, 90],
  bench: [620, 70],
  'bird-table': [620, 80],
  birdbath: [760, 90],
  bollard: [260, 40],
  bonfire: [900, 120],
  brazier: [1600, 110],
  'cafe-table': [1600, 60],
  'candle-stand': [660, 90],
  'carved-hedgehog': [620, 70],
  crates: [720, 80],
  'curved-bench': [900, 120],
  'deck-chairs': [1240, 70],
  dovecote: [1300, 110],
  // One to a festival, and what everybody is looking at.
  'festival-stage': [3400, 150],
  'festival-stall': [2300, 100],
  'festival-table': [2300, 80],
  'flower-cart': [2560, 200],
  // A run's dearest tile, its corner posts and both its ends on it (`runKits.test.ts` has the middle ones).
  fence: [820, 130],
  'founders-statue': [1200, 170],
  'garden-bridge': [1900, 110],
  'garden-gate': [1100, 180],
  hammock: [1080, 90],
  'goods-churns': [560, 30],
  'goods-display': [1500, 40],
  'goods-fleece': [1200, 30],
  'goods-sacks': [420, 30],
  // With what is in it: a sack and a crate of cabbages.
  handcart: [1260, 40],
  'honey-stand': [2000, 110],
  'iron-bench': [640, 90],
  'iron-railing': [880, 130],
  'log-seat': [700, 80],
  'lookout-bench': [700, 90],
  'low-wall': [1380, 150],
  'millstone-bench': [900, 110],
  'moon-bench': [500, 110],
  'mooring-post': [520, 60],
  'notice-board': [900, 110],
  'owl-box': [520, 60],
  'picnic-blanket': [1640, 40],
  'rain-barrel': [1100, 100],
  'reading-nook': [2200, 130],
  'ring-bench': [1500, 180],
  'rowing-boat': [1100, 130],
  'see-saw': [700, 60],
  settle: [520, 80],
  'shop-sign': [700, 120],
  signpost: [520, 60],
  'street-clock': [1300, 160],
  sundial: [620, 110],
  swing: [760, 60],
  'swing-seat': [1700, 110],
  'tool-rack': [1000, 110],
  'wayside-shrine': [860, 110],
  weathervane: [760, 110],
  'yard-chopping-block': [480, 30],
  'yard-cloth-frame': [620, 40],
  // Two real wheels under the one, one under the other.
  'yard-handcart': [1300, 40],
  'yard-nets': [900, 30],
  'yard-pram': [760, 30],
  'yard-washing-line': [900, 40],
  'yard-wheelbarrow': [720, 30],
};

/**
 * The lamps, as the client draws them waiting for their flame. The lit glass and the flame of one that
 * nobody has to round are `LIT_GLASS` more.
 */
export const LAMP_BUDGETS: Readonly<Record<string, PieceBudget>> = {
  'gas-lamp': [620, 100],
  'hanging-lantern': [440, 100],
  lantern: [520, 100],
  // Two lanterns on it.
  'lamp-post': [840, 200],
  'old-town-lantern': [600, 100],
  'street-lamp': [460, 110],
};
export const LIT_GLASS = 200;
