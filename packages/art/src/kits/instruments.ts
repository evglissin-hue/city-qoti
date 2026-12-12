// P7C: what the town's musicians and the winter carolers hold (docs/build/cycle-p7c-musicians.md),
// built in the figure's frame as the residents' props are (feet at y 0, facing +z, the right hand on
// -x) and drawn by the agents layer with the resident material. Each is held still in front of the
// figure, and the rig's play motion (materials.ts, kinds 3 to 5) puts the hands on it: a lute across
// the chest, a recorder and a shepherd's pipe at the mouth. The carolers' lantern rides a short pole
// in the right hand (the arm in HOLD_UP, as under an umbrella). P9E: fitted to the human figure: the
// mouth is at `MOUTH`, the raised hand at HAND_UP.
import { PALM_L, PALM_R, type Channel, type RigBuilder } from '../rig';
import { SURFACE } from '../surface';
import { ARM_UP, armPoint, type ArmPose } from '../walk';

type V3 = [number, number, number];
const fixed = (hex: number): Channel => ({ hex });
const wood = (hex: number): Channel => ({ hex, surface: SURFACE.woodGrain });
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** P11B: the rig's lute pose at the middle of a strum (materials.ts, play kind 3): the left hand up the neck, the right on the strings. */
const LUTE_LEFT: ArmPose = { ax: -0.22, ay: -0.02, az: 0.25, elbow: 1.8 };
const LUTE_RIGHT: ArmPose = { ax: -0.5, ay: 0.68, az: 0, elbow: 0.7 };

/**
 * P5E: where the raised right hand holds an umbrella's handle or a lantern's pole (the arm in
 * HOLD_UP), in the figure's frame. P9D: in front of the shoulder with the elbow bent (the rig's
 * `ARM_UP` in walk.ts puts the fist here; walk.test.ts holds the two together). P11A: the rig's own
 * answer for that pose, so it follows the arm.
 */
export const HAND_UP: V3 = armPoint(-1, ARM_UP, PALM_R);

/** Where the lantern's light sits in the figure's frame (the client's glow follows it). */
export const LANTERN_LIGHT: V3 = [HAND_UP[0], HAND_UP[1] + 0.16, HAND_UP[2] + 0.003];

/**
 * P11A: where a pipe meets the lips, in the figure's frame: the mouth's height on the head
 * (kits/residents.ts, `MOUTH_Y`) and just in front of it.
 */
export const MOUTH: V3 = [0, 0.2336, 0.0198];

/** A lute: a pear of pale wood across the belly, the neck up to the left hand, the head bent back. */
export function lute(b: RigBuilder): void {
  // P11B: the bowl under the strumming right hand of the rig's lute pose (materials.ts, play kind 3),
  // its back clear of the belly; the nut in the left hand up the neck.
  const strum = armPoint(-1, LUTE_RIGHT, PALM_R);
  const nut = add(armPoint(1, LUTE_LEFT, PALM_L), [0, 0.0004, 0.0012]);
  const body: V3 = [strum[0] - 0.0035, strum[1] - 0.003, strum[2] - 0.0122];
  // The bowl, deep toward the player, with a flat pale face and a dark rose.
  b.ellipsoid(body, [0.0228, 0.0182, 0.0114], 8, 4, (_x, _y, z) =>
    z > 0.4 ? wood(0xe2c48e) : wood(0x9a6a3c),
  );
  b.nub([body[0], body[1], body[2] + 0.0115], [0.0049, 0.0049, 0.001], fixed(0x4a3524));
  // The neck, rising to the left, and the pegbox bent back from it.
  b.tube([add(body, [0.0178, 0.008, 0.0034]), nut], [0.0036, 0.0029], 4, wood(0x5a4030));
  b.tube([nut, add(nut, [0.0085, 0.0034, -0.0106])], [0.0032, 0.0026], 4, wood(0x7a5636));
  // The bridge.
  b.box(
    body[0] - 0.0136,
    body[1] - 0.003,
    body[2] + 0.0106,
    body[0] - 0.0098,
    body[1] + 0.003,
    body[2] + 0.0129,
    fixed(0x4a3524),
  );
}

/** A pipe of one bore from the mouth down and forward: `len` long, `bell` wide at its foot. */
function bore(b: RigBuilder, len: number, bell: number, ch: Channel, band: Channel): void {
  const top: V3 = [MOUTH[0], MOUTH[1], MOUTH[2]];
  const dy = -0.8;
  const dz = 0.6;
  const at = (t: number): V3 => [0, top[1] + dy * len * t, top[2] + dz * len * t];
  b.tube([at(0), at(0.85), at(1)], [0.0026, 0.0032, bell], 5, ch);
  b.tube([at(0.08), at(0.14)], [0.0037, 0.0037], 5, band);
}

/** A recorder: pale boxwood with a dark ring. */
export function recorder(b: RigBuilder): void {
  bore(b, 0.066, 0.0046, wood(0xd9b97c), fixed(0x5a4030));
}

/** A shepherd's pipe: shorter, of dark reed, with a horn bell. */
export function reedPipe(b: RigBuilder): void {
  bore(b, 0.052, 0.0068, wood(0x8a5e34), fixed(0xe6d8b4));
}

/** A caroler's lantern on a short pole: four dark posts round a warm pane, a little cap on top. */
export function lantern(b: RigBuilder): void {
  const [x, y, z] = LANTERN_LIGHT;
  // The pole from under the hand to the lantern's foot.
  b.tube(
    [
      [x, HAND_UP[1] - 0.014, z],
      [x, y - 0.022, z],
    ],
    [0.0026, 0.0024],
    4,
    wood(0x4a382a),
  );
  const r = 0.012;
  const y0 = y - 0.018;
  const y1 = y + 0.016;
  // The panes (the client's glow lights them by night), then the frame.
  b.box(x - r * 0.8, y0, z - r * 0.8, x + r * 0.8, y1, z + r * 0.8, fixed(0xf2c46a));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.box(
        x + sx * r - 0.002,
        y0,
        z + sz * r - 0.002,
        x + sx * r + 0.002,
        y1,
        z + sz * r + 0.002,
        fixed(0x2e2620),
      );
  b.box(x - r - 0.002, y0 - 0.0035, z - r - 0.002, x + r + 0.002, y0, z + r + 0.002, fixed(0x2e2620));
  b.tube(
    [
      [x, y1, z],
      [x, y1 + 0.01, z],
      [x, y1 + 0.014, z],
    ],
    [r + 0.004, 0.005, 0.0015],
    4,
    fixed(0x2e2620),
  );
}
