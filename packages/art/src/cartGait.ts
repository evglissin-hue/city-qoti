// P11H: the cart pony's gaits for the cart's speed (pure, shared by the carts layer and the beasts page).
// A walk while slow; a trot once the walk would pass 2.2 strides a second, its stride growing with the
// speed up to the legs' reach; and once the trot would beat faster than `CART_TROT_HZ` at that reach, a
// canter, longer in the air (`CART_CANTER`) so a cycle covers more ground. The weights blend in the
// layer, so a change of gait eases rather than pops.
import { QUAD_GAITS, quadStride, type QuadGaitDef, type QuadLegs } from './quadGait';

/** The trot's fastest beat (cycles a second) before the pony goes up to the canter. */
export const CART_TROT_HZ = 3;

/** A road canter: the shared canter's beats, each foot down a shorter share, a longer flight. */
export const CART_CANTER: QuadGaitDef = { ...QUAD_GAITS.canter, duty: [0.26, 0.26] };

export type CartGaitName = 'walk' | 'trot' | 'canter';

export interface CartStrides {
  walk: number;
  trot: number;
  canter: number;
}

/** The longest canter stride the legs reach (the shared canter's reach, its stance shortened). */
export function cartCanterCap(legs: QuadLegs): number {
  return (quadStride(legs, 'canter', 1e3) * QUAD_GAITS.canter.duty[0]) / CART_CANTER.duty[0];
}

/** Each gait's stride at `speed` (tiles a second): the walk's own, the others growing with speed within reach. */
export function cartStrides(
  legs: QuadLegs,
  walkStride: number,
  speed: number,
  out?: CartStrides,
): CartStrides {
  const o = out ?? { walk: 0, trot: 0, canter: 0 };
  o.walk = walkStride;
  o.trot = quadStride(legs, 'trot', Math.max(speed, 0.01));
  o.canter = Math.min(cartCanterCap(legs), Math.max(o.trot, speed / CART_TROT_HZ));
  return o;
}

/** The gait for a speed: walk, then trot, then canter once the trot would pass `CART_TROT_HZ`. */
export function cartGait(legs: QuadLegs, walkStride: number, speed: number): CartGaitName {
  if (speed > quadStride(legs, 'trot', 1e3) * CART_TROT_HZ) return 'canter';
  if (speed > walkStride * 2.2) return 'trot';
  return 'walk';
}
