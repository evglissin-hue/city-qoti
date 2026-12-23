// The tackle a frame is raised with (docs/spec/23-two-at-the-table.md, 8): the frame on its hinge, the sheer
// legs, two ropes and the coils they came off, and the dust. Where everything is comes of the scene
// (scene.ts); the haulers' fists are worked out here as the residents' rig draws them, so hands and rope meet.
import {
  armPoint,
  bentBed,
  bentGeometry,
  boughGeometry,
  BOW_HIPS,
  mergeFlat,
  RIG_PIVOTS,
  RIG,
  ropeCoil,
  shears,
  shearsGeometry,
  SPINE_PIVOT,
  spineTurn,
  TASK,
  TASKS,
  type ArmPose,
  type V3,
} from '@qoti/art';
import type { Duet } from '@qoti/sim';
import { Group, Mesh, type BufferGeometry } from 'three';
import { FIGURE_SCALE } from '../../layers/agents';
import type { LayerContext } from '../../layers/types';
import { Dust } from '../dust';
import { RopeMesh } from '../ropeMesh';
import type { Rig, StageNews } from '../scene';
import { frameSeed, type FrameLayout, type FrameScene } from './scene';

/** The middle of the two fists on a rope, in the figure's own frame, `u` of the way through a haul. */
export function fists(u: number): V3 {
  const def = TASKS[TASK.haul];
  const mix = (a: number, b: number): number => a + (b - a) * u;
  const blend = ([a, b]: readonly [ArmPose, ArmPose]): ArmPose => ({
    ax: mix(a.ax, b.ax),
    ay: mix(a.ay, b.ay),
    az: mix(a.az, b.az),
    elbow: mix(a.elbow, b.elbow),
  });
  const lean = mix(def.lean[0], def.lean[1]);
  const hips = lean * BOW_HIPS;
  const hip = RIG_PIVOTS[RIG.legL][1];
  const out: V3 = [0, 0, 0];
  for (const [side, pose] of [
    [1, blend(def.left)],
    [-1, blend(def.right)],
  ] as const) {
    const hand = armPoint(side, pose, [side * 0.0365, 0.1225, 0.0015]);
    // As the rig draws it: the spine's share of the bow, then the hips' (tasks.test.ts, `drawn`).
    const p = spineTurn(hand, [lean * (1 - BOW_HIPS), 0, 0], SPINE_PIVOT);
    const y = p[1] + (Math.cos(hips) - 1) * hip;
    const z = p[2] - Math.sin(hips) * hip;
    out[0] += p[0] / 2;
    out[1] += (y * Math.cos(hips) - z * Math.sin(hips)) / 2;
    out[2] += (y * Math.sin(hips) + z * Math.cos(hips)) / 2;
  }
  return out;
}

const ROPE_R = 0.0135;
/** Tiles of rope from a hauler's fists down to the coil it comes off. */
const TAIL = 0.62;

/** The frame and everything it is raised with. */
export class FrameRig implements Rig {
  readonly root = new Group();
  private readonly hinge = new Group();
  private readonly bough: Mesh;
  private readonly ropes: { up: RopeMesh; down: RopeMesh; tail: RopeMesh }[];
  private readonly dust: Dust;

  private readonly layout: FrameLayout;

  constructor(
    private readonly ctx: LayerContext,
    private readonly scene: FrameScene,
  ) {
    const layout = (this.layout = scene.ground);
    const { kind, bent } = layout;
    const seed = frameSeed(layout);
    const mesh = (g: BufferGeometry, parent: Group = this.root): Mesh => {
      const out = new Mesh(g, ctx.material);
      out.receiveShadow = true;
      parent.add(out);
      return out;
    };
    const still = [bentBed(kind, seed), shearsGeometry(kind, seed)];
    layout.haul.forEach(([x, z], i) => {
      const coil = ropeCoil(4, seed + i);
      coil.translate(x + (i === 0 ? -0.24 : 0.24), 0, z + 0.2);
      still.push(coil);
    });
    mesh(mergeFlat(still));
    for (const g of still) g.dispose();
    this.root.add(this.hinge);
    mesh(bentGeometry(kind, seed), this.hinge);
    this.bough = mesh(boughGeometry(seed), this.hinge);
    this.bough.position.set(...bent.peak);
    const { blocks } = shears(kind);
    this.ropes = [0, 1].map((i) => {
      const make = (length: number): RopeMesh => {
        const r = new RopeMesh(ctx.material, length, ROPE_R);
        this.root.add(r.mesh);
        return r;
      };
      const [bx, by, bz] = blocks[i]!;
      const [tx, ty] = bent.ties[i]!;
      const [hx, hz] = layout.haul[i]!;
      // As long as it is with the frame on its back, and it only gets shorter.
      return {
        up: make(Math.hypot(tx - bx, by, ty + bz)),
        down: make(Math.hypot(hx - bx, by, hz - bz)),
        tail: make(TAIL),
      };
    });
    this.dust = new Dust(this.root);
    this.root.position.set(layout.x, layout.y, layout.z);
    this.root.rotation.y = layout.heading;
    ctx.scene.add(this.root);
  }

  /** Dust for what just happened. */
  private hear(news: readonly StageNews[], beat: number): void {
    const { w, h } = this.layout.bent;
    for (const { what } of news) {
      if (what === 'rise' || what === 'true')
        for (const x of [-w / 2, w / 2])
          this.dust.burst(x, 0, 0.05, what === 'true' ? 6 : 4, 0.55 + beat * 0.03, 0.09);
      else if (what === 'slip') {
        const z = -h * 0.8;
        for (const x of [-w * 0.35, 0, w * 0.35]) this.dust.burst(x, 0, z, 6, 0.9, 0.16);
      } else if (what === 'up') for (const x of [-w / 2, w / 2]) this.dust.burst(x, 0, 0, 9, 1.3, 0.16);
    }
  }

  step(_d: Duet, news: readonly StageNews[], dt: number): void {
    const { layout } = this;
    const m = this.scene.motion;
    this.hear(news, m.beat);
    this.hinge.rotation.x = m.lean;
    this.bough.visible = m.up > 1.1;
    if (this.bough.visible) this.bough.scale.setScalar(Math.min(1, (m.up - 1.1) * 3));
    const { blocks } = shears(layout.kind);
    const c = Math.cos(m.lean);
    const s = Math.sin(m.lean);
    this.ropes.forEach((r, i) => {
      const k = i as 0 | 1;
      const [tx, ty, tz] = layout.bent.ties[k];
      // Where the tie is with the frame leaning as it does (about x, at its feet).
      const tie: V3 = [tx, ty * c - tz * s, ty * s + tz * c];
      const block = blocks[k];
      const pull = m.pull[k];
      const [hx, hz] = layout.haul[k];
      const face = Math.atan2(block[0] - hx, block[2] - hz);
      const f = fists(pull);
      const hand: V3 = [
        hx + (f[0] * Math.cos(face) + f[2] * Math.sin(face)) * FIGURE_SCALE,
        f[1] * FIGURE_SCALE,
        hz + (-f[0] * Math.sin(face) + f[2] * Math.cos(face)) * FIGURE_SCALE,
      ];
      const slack = Math.max(0, 1 - pull * 1.6);
      // A rope just come tight hums a little.
      const hum = m.since[k] < 0.5 ? Math.sin(m.since[k] * 95) * 0.012 * Math.exp(-m.since[k] * 7) : 0;
      r.up.hang(tie, block, 0.02 + slack * 0.1 + hum);
      r.down.hang(block, hand, 0.012 + slack * 0.07 + hum);
      // From the fists to the coil it comes off, a loop of it on the grass.
      const side = i === 0 ? -1 : 1;
      const coil: V3 = [hx + side * 0.24 - side * 0.12, 0.018, hz + 0.24];
      const line: V3[] = [];
      for (let j = 0; j < 9; j++) {
        const t = j / 8;
        const low = (1 - t) * (1 - t);
        line.push([
          hand[0] + (coil[0] - hand[0]) * t,
          coil[1] + (hand[1] - coil[1]) * low * (1 - 0.35 * Math.sin(Math.PI * t)),
          hand[2] + (coil[2] - hand[2]) * t + Math.sin(Math.PI * t) * 0.06,
        ]);
      }
      r.tail.lay(line);
      const taut = m.up < 0.9;
      r.up.mesh.visible = r.down.mesh.visible = r.tail.mesh.visible = taut || m.up < 0;
    });
    this.dust.step(dt);
  }

  dispose(): void {
    for (const r of this.ropes) for (const x of [r.up, r.down, r.tail]) x.dispose();
    this.dust.dispose();
    this.root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    this.ctx.scene.remove(this.root);
  }
}
