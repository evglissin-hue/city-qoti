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
import type { BufferGeometry } from 'three';
import { joined } from '../joined';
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
