// The bells while nobody has the ropes: down on the grass in their frame, still, with the ropes hanging. One
// shape, for the layer of marks to stand where the moment has come (layers/duetMarks.ts).
import {
  BELL_PIVOT,
  BELL_ROPES,
  bellFrame,
  bellGeometry,
  BELLS3,
  clapperGeometry,
  hang,
  ropeRun,
  sallyGeometry,
  ShapeBuilder,
  type V3,
} from '@qoti/art';
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from 'three';
import { ropeAt } from './scene';

/** How thick a bell rope is from its middle, and how high its wool is while nobody has it. */
export const ROPE_R = 0.0105;
export const GRIP = 0.56;

/** The ropes from the bells' wheels along the top of the frame to the blocks they come down from. */
export function overhead(): BufferGeometry {
  const s = new ShapeBuilder();
  BELLS3.forEach((b, i) => {
    const wheel = 0.075 + b.r * 0.32;
    const wx = b.x + b.r * 0.72 - 0.018;
    for (const hand of [0, 1] as const) {
      const [x, z] = ropeAt(hand, i);
      const from: V3 = [wx, BELL_PIVOT + wheel * 0.7, hand === 0 ? -wheel * 0.7 : wheel * 0.7];
      ropeRun(s, hang(from, [x, BELL_ROPES.y + 0.012, z], 0.035, 7), 0.007);
    }
  });
  return s.build();
}

/** The whole of it, as it stands on the grass before. */
export function bellsAtRest(): BufferGeometry {
  const ropes = new ShapeBuilder();
  const parts: [BufferGeometry, V3][] = [
    [bellFrame(1), [0, 0, 0]],
    [overhead(), [0, 0, 0]],
  ];
  for (const i of [0, 1, 2] as const) {
    parts.push([bellGeometry(i), [BELLS3[i]!.x, BELL_PIVOT, 0]]);
    parts.push([clapperGeometry(i), [BELLS3[i]!.x, BELL_PIVOT, 0]]);
    for (const hand of [0, 1] as const) {
      const [x, z] = ropeAt(hand, i);
      ropeRun(
        ropes,
        [
          [x, BELL_ROPES.y - 0.03, z],
          [x + 0.004, 0.8, z],
          [x, GRIP, z + 0.003],
          [x - 0.004, 0.26, z],
          [x + 0.01, 0.12, z],
        ],
        ROPE_R,
      );
      parts.push([sallyGeometry(i), [x, GRIP, z]]);
    }
  }
  parts.push([ropes.build(), [0, 0, 0]]);
  return joined(parts);
}

/** Several shapes in one, each moved to its place. */
function joined(parts: readonly [BufferGeometry, V3][]): BufferGeometry {
  const n = parts.reduce((sum, [g]) => sum + g.attributes.position!.count, 0);
  const out = {
    position: new Float32Array(n * 3),
    normal: new Float32Array(n * 3),
    color: new Float32Array(n * 3),
    glow: new Float32Array(n),
    surface: new Uint8Array(n),
  };
  let at = 0;
  for (const [g, [x, y, z]] of parts) {
    g.translate(x, y, z);
    for (const k of ['position', 'normal', 'color'] as const) out[k].set(g.attributes[k]!.array, at * 3);
    for (const k of ['glow', 'surface'] as const) out[k].set(g.attributes[k]!.array, at);
    at += g.attributes.position!.count;
    g.dispose();
  }
  const g = new BufferGeometry();
  for (const k of ['position', 'normal', 'color'] as const)
    g.setAttribute(k, new Float32BufferAttribute(out[k], 3));
  g.setAttribute('glow', new Float32BufferAttribute(out.glow, 1));
  g.setAttribute('surface', new Uint8BufferAttribute(out.surface, 1));
  return g;
}
