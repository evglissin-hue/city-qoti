// What the river, the wood and the hill put on the ground: the marks each leaves in autumn where it means to
// do something at midwinter, and what stands there afterward for good. The marks are light, tracks and torn
// turf; they are laid by the client's own layer (render/layers/wilds.ts), each a small geometry about the
// origin. What stands is a decor kit like any other.
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { seeded } from '../geometry';

/** Light, as the river keeps it: nearly white at the heart, the blue of thin ice at the rim. */
const ICE_CORE = [0.93, 0.99, 1] as const;
const ICE_RIM = [0.56, 0.84, 0.97] as const;

/**
 * A stake of ice-pale light standing in the ground: a thin spindle of it, bright at the heart and gone at the
 * tip, in a sheath of its own glow. About `tall` high, its foot at the origin. Colors carry their own alpha
 * (four to a vertex); it is drawn unlit.
 */
export function lightStake(seed: number, tall = 0.6): BufferGeometry {
  const rnd = seeded(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const lean = (rnd() - 0.5) * 0.14;
  const leanZ = (rnd() - 0.5) * 0.14;
  /** Rings of the spindle: height, half width, and how solid the light is there. */
  const shell = (
    rings: readonly (readonly [h: number, r: number, a: number])[],
    rgb: readonly [number, number, number],
    sides: number,
  ): void => {
    const at = (ring: number, k: number): [number, number, number] => {
      const [h, r] = rings[ring]!;
      const t = (k / sides) * Math.PI * 2;
      return [Math.cos(t) * r + lean * h, h * tall, Math.sin(t) * r + leanZ * h];
    };
    const put = (ring: number, k: number): void => {
      pos.push(...at(ring, k));
      col.push(...rgb, rings[ring]![2]);
    };
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        put(i, k);
        put(i + 1, k);
        put(i + 1, k + 1);
        put(i, k);
        put(i + 1, k + 1);
        put(i, k + 1);
      }
  };
  shell(
    [
      [0, 0.05, 0],
      [0.08, 0.062, 0.34],
      [0.5, 0.045, 0.2],
      [1.05, 0.012, 0],
    ],
    ICE_RIM,
    6,
  );
  shell(
    [
      [0, 0.012, 0.5],
      [0.1, 0.021, 0.98],
      [0.55, 0.014, 0.86],
      [1, 0.002, 0.1],
    ],
    ICE_CORE,
    4,
  );
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.computeBoundingSphere();
  return g;
}
