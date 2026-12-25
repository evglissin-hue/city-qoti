// What bends the town's rules (docs/spec/23-two-at-the-table.md, Shared machinery): a custom settled at
// the meeting, a season's undertaking, the valley's turn. Each of those lists effects by key; the sim adds
// up what is in force (`townEffect`, `placeEffect`) and each rule reads its own key in one place, so no
// system ever knows a petition or a card by name. A new key is one row here and one reader there.

/**
 * What an effect moves. Percent keys add to a whole of 100 (10 is a tenth more, -20 a fifth less) and are
 * held to `EFFECTS.percentMost` either way; point keys add points of the thing they name and are held to
 * `EFFECTS.pointsMost`.
 */
export type TownEffectKey =
  // Percent
  /** Newcomers: how many families come up the valley road. */
  | 'arrivals'
  /** The pace of every builder, on a site or on a worn roof (it goes by twentieths: 5, 10, 15). */
  | 'building'
  /** Candles a night burns for every lantern. */
  | 'candles'
  /** The pace of carts, and of porters with their barrows. */
  | 'carting'
  /** How fast every crop comes on. */
  | 'crops'
  /** Firewood burned in homes, and what the woodpile's marks and the carrier reckon they will burn. */
  | 'firewood'
  /** Points toward a friendship, whenever two meet. */
  | 'friendship'
  /** Guests at the inns. */
  | 'guests'
  /** What a workday makes in every workshop. */
  | 'making'
  /** How far prices stray from what a thing usually costs, as it runs short or piles up. */
  | 'prices'
  /** How much lying snow slows everybody, on foot and on wheels. */
  | 'snow'
  /** How fast threat gathers over the hills. */
  | 'threat'
  /** Treats a household wants of an evening. */
  | 'treats'
  /** How fast saplings grow. */
  | 'trees'
  /** Coins a day the town's buildings cost to keep. */
  | 'upkeep'
  /** The chance of a first sighting. */
  | 'wildlife'
  // Points
  /** The draw of a place, everywhere or where the effect says. */
  | 'draw'
  /** Points on a festival's score. */
  | 'festival'
  /** Everyone's mood. */
  | 'mood'
  /** Noise by a workshop's door and along a cart's road (fewer is quieter). */
  | 'noise';

/** Where an effect on `draw` holds: only at these. Absent holds everywhere. */
export interface EffectWhere {
  /** A host's def id: 'well', 'tavern', 'market-square' (a place that took one in counts too). */
  host?: string;
  /** A kind of place: 'sit', 'eat', 'view', 'play', 'meet', 'walk'. */
  kind?: string;
  /** Beside water, or under a grown tree. */
  by?: 'water' | 'tree';
  /** One place, by its spot (the rule that puts the effect in force fills it in). */
  tile?: number;
}

export interface TownEffect {
  key: TownEffectKey;
  /** Percent or points, by the key; negative takes away. Whole numbers. */
  n: number;
  where?: EffectWhere;
}

/** Whether a key is in percent (the rest are points). */
export const PERCENT_EFFECTS: readonly TownEffectKey[] = [
  'arrivals',
  'building',
  'candles',
  'carting',
  'crops',
  'firewood',
  'friendship',
  'guests',
  'making',
  'prices',
  'snow',
  'threat',
  'treats',
  'trees',
  'upkeep',
  'wildlife',
];

/** The keys in points: the rest. */
export const POINT_EFFECTS: readonly TownEffectKey[] = ['draw', 'festival', 'mood', 'noise'];

/** How far a stack of effects may go, whatever is in force. */
export const EFFECTS = { percentMost: 50, pointsMost: 15 } as const;
