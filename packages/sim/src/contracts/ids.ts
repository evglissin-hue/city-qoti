// I0 contract (docs/spec/20-architecture.md). Additive changes only during parallel waves.

export type SeatId = 0 | 1 | 2 | 3;
/** Positive, never reused. */
export type EntityId = number;
export type Rot4 = 0 | 1 | 2 | 3;
export type Speed = 0 | 1 | 2 | 3;
export type Lens = 'hearth' | 'ledger';
/** 'street' arrives in I2 (the kind exists; C4B gates painting behind Cobbles). */
export type RoadKind = 'path' | 'lane' | 'street';
/** P9G added willow, maple, poplar and rowan (content's `TreeId` is the same union). */
export type TreeSpecies = 'oak' | 'birch' | 'pine' | 'willow' | 'maple' | 'poplar' | 'rowan';
/** Inclusive tile rectangle. */
export type Rect = [x0: number, z0: number, x1: number, z1: number];
export type LayerName =
  | 'height'
  | 'terrain'
  | 'water'
  | 'fertility'
  | 'deposit'
  | 'road'
  | 'tree'
  | 'occupant'
  | 'zone'
  | 'parcel'
  | 'flags'
  | 'charm'
  | 'charmNature'
  | 'charmComfort'
  | 'charmLight'
  | 'charmView'
  | 'charmNoise'
  | 'fieldOwner'
  | 'crop'
  | 'lot'
  | 'traffic'
  | 'wear'
  // I4: the district each tile is in (0 none, else a DistrictRow's id).
  | 'district';
/**
 * The footfall layers (19-evenings.md, Footfall), 16 bits a tile. Saved and hashed with the
 * map but kept out of LayerName: they never travel as layer patches or in ViewSnapshot.layers (every
 * step would dirty a chunk); the client reads them through FootfallView.
 */
export type Uint16LayerName = 'footfallDay' | 'footfallEve';
