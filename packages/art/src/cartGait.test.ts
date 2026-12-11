import { describe, expect, it } from 'vitest';
import { CART_CANTER, CART_TROT_HZ, cartGait, cartStrides } from './cartGait';
import { animalArt } from './kits/animals';
import { newQuadPose, quadGait, quadStride } from './quadGait';

describe('the cart pony gaits', () => {
  it('walk, trot, then canter by speed; the trot never past three beats a second; feet in reach', () => {
    const art = animalArt('pony', 0, 'far');
    const legs = art.quad!.legs;
    const walk = Math.min(art.stride, quadStride(legs, 'walk', 1e3));
    const seen: string[] = [];
    const hz: Record<number, number> = {};
    for (const speed of [0.3, 0.6, 0.9, 1.2, 1.6, 2.5, 3.3]) {
      const g = cartGait(legs, walk, speed);
      const s = cartStrides(legs, walk, speed)[g];
      if (!seen.includes(g)) seen.push(g);
      if (g === 'trot') expect(speed / s, `trot at ${speed}`).toBeLessThanOrEqual(CART_TROT_HZ + 1e-9);
      hz[speed] = speed / s;
      const pose = newQuadPose();
      for (let k = 0; k < 64; k++) {
        quadGait(legs, g === 'canter' ? CART_CANTER : g, k / 64, s, pose);
        expect(pose.miss, `${g} at ${speed}`).toBeLessThan(1e-9);
      }
    }
    expect(seen).toEqual(['walk', 'trot', 'canter']);
    // At the road's speeds the canter beats about 4 to 5 a second (the trot there would be 6 to 8).
    expect(hz[2.5]).toBeLessThan(4.2);
    expect(hz[3.3]).toBeLessThan(5.5);
  });
});
