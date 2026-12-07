// P7C: what the town's musicians and the winter carolers hold (docs/build/cycle-p7c-musicians.md),
// built in the figure's frame as the residents' props are (feet at y 0, facing +z, the right hand on
// -x) and drawn by the agents layer with the resident material. Each is held still in front of the
// figure, and the rig's play motion (materials.ts, kinds 3 to 5) puts the hands on it: a lute across
// the chest, a recorder and a shepherd's pipe at the mouth. The carolers' lantern rides a short pole
// in the right hand (the arm in HOLD_UP, as under an umbrella).
import type { Channel, RigBuilder } from '../rig';
import { SURFACE } from '../surface';

type V3 = [number, number, number];
const fixed = (hex: number): Channel => ({ hex });
const wood = (hex: number): Channel => ({ hex, surface: SURFACE.woodGrain });

/** Where the lantern's light sits in the figure's frame (the client's glow follows it). */
export const LANTERN_LIGHT: V3 = [-0.04, 0.345, 0.085];

/** A lute: a pear of pale wood across the chest, the neck up to the left hand, the head bent back. */
export function lute(b: RigBuilder): void {
  const body: V3 = [-0.022, 0.118, 0.088];
  // The bowl, deep toward the player, with a flat pale face and a dark rose.
  b.ellipsoid(body, [0.05, 0.04, 0.026], 8, 4, (_x, _y, z) => (z > 0.4 ? wood(0xe2c48e) : wood(0x9a6a3c)));
  b.nub([body[0], body[1], body[2] + 0.0262], [0.011, 0.011, 0.002], fixed(0x4a3524));
  // The neck, rising to the left shoulder, and the pegbox bent back from it.
  const nut: V3 = [0.082, 0.168, 0.082];
  b.tube([[body[0] + 0.04, body[1] + 0.016, body[2] + 0.004], nut], [0.0085, 0.0065], 4, wood(0x5a4030));
  b.tube([nut, [0.1, 0.172, 0.058]], [0.0075, 0.006], 4, wood(0x7a5636));
  // The bridge, and a strap over the shoulder.
  b.box(
    body[0] - 0.03,
    body[1] - 0.006,
    body[2] + 0.024,
    body[0] - 0.022,
    body[1] + 0.006,
    body[2] + 0.029,
    fixed(0x4a3524),
  );
}

/** A pipe of one bore from the mouth down and forward: `len` long, `bell` wide at its foot. */
function bore(b: RigBuilder, len: number, bell: number, ch: Channel, band: Channel): void {
  const top: V3 = [0, 0.186, 0.082];
  const dy = -0.62;
  const dz = 0.78;
  const at = (t: number): V3 => [0, top[1] + dy * len * t, top[2] + dz * len * t];
  b.tube([at(0), at(0.85), at(1)], [0.0042, 0.0052, bell], 5, ch);
  b.tube([at(0.08), at(0.14)], [0.0058, 0.0058], 5, band);
}

/** A recorder: pale boxwood with a dark ring. */
export function recorder(b: RigBuilder): void {
  bore(b, 0.105, 0.0075, wood(0xd9b97c), fixed(0x5a4030));
}

/** A shepherd's pipe: shorter, of dark reed, with a horn bell. */
export function reedPipe(b: RigBuilder): void {
  bore(b, 0.082, 0.011, wood(0x8a5e34), fixed(0xe6d8b4));
}

/** A caroler's lantern on a short pole: four dark posts round a warm pane, a little cap on top. */
export function lantern(b: RigBuilder): void {
  const [x, y, z] = LANTERN_LIGHT;
  // The pole from under the hand to the lantern's foot.
  b.tube(
    [
      [x, 0.15, z],
      [x, y - 0.03, z],
    ],
    [0.0038, 0.0034],
    4,
    wood(0x4a382a),
  );
  const r = 0.017;
  const y0 = y - 0.026;
  const y1 = y + 0.022;
  // The panes (the client's glow lights them by night), then the frame.
  b.box(x - r * 0.8, y0, z - r * 0.8, x + r * 0.8, y1, z + r * 0.8, fixed(0xf2c46a));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.box(
        x + sx * r - 0.003,
        y0,
        z + sz * r - 0.003,
        x + sx * r + 0.003,
        y1,
        z + sz * r + 0.003,
        fixed(0x2e2620),
      );
  b.box(x - r - 0.003, y0 - 0.005, z - r - 0.003, x + r + 0.003, y0, z + r + 0.003, fixed(0x2e2620));
  b.tube(
    [
      [x, y1, z],
      [x, y1 + 0.014, z],
      [x, y1 + 0.02, z],
    ],
    [r + 0.006, 0.007, 0.002],
    4,
    fixed(0x2e2620),
  );
}
