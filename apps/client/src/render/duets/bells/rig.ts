// The bells themselves (docs/spec/23-two-at-the-table.md, 8): the frame, each bell and its clapper on the pivot
// it turns about, a rope to each of them from either end, and the ring that goes out from one that has been
// struck, for whoever would rather see it. Where everything is comes of the scene (scene.ts).
import {
  BELL_PIVOT,
  BELL_ROPES,
  bellFrame,
  bellGeometry,
  BELLS3,
  clapperGeometry,
  sallyGeometry,
  TASK,
  type V3,
} from '@qoti/art';
import type { Duet } from '@qoti/sim';
import {
  AdditiveBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  type BufferGeometry,
} from 'three';
import type { LayerContext } from '../../layers/types';
import { fistsAt, onFigure } from '../fists';
import { RopeMesh } from '../ropeMesh';
import type { Rig, StageNews } from '../scene';
import { GRIP, overhead, ROPE_R } from './rest';
import { ringing, ropeAt, type BellsScene } from './scene';

/** How far a stroke takes a rope down. */
const DOWN = 0.13;

interface Ripple {
  mesh: Mesh<RingGeometry, MeshBasicMaterial>;
  age: number;
}

export class BellsRig implements Rig {
  private readonly root = new Group();
  private readonly bells: { swing: Group; clapper: Mesh; hit: number }[];
  private readonly ropes: { hand: 0 | 1; bell: number; rope: RopeMesh; sally: Mesh; jerk: number }[] = [];
  private readonly ripples: Ripple[] = [];
  private readonly face = new Quaternion();
  private clock = 0;

  constructor(
    private readonly ctx: LayerContext,
    private readonly scene: BellsScene,
  ) {
    const g = scene.ground;
    const add = (geometry: BufferGeometry, parent: Group = this.root): Mesh => {
      const mesh = new Mesh(geometry, ctx.material);
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    add(bellFrame(1));
    add(overhead());
    this.bells = ([0, 1, 2] as const).map((i) => {
      const swing = new Group();
      swing.position.set(BELLS3[i]!.x, BELL_PIVOT, 0);
      this.root.add(swing);
      add(bellGeometry(i), swing);
      const clapper = add(clapperGeometry(i));
      clapper.position.copy(swing.position);
      return { swing, clapper, hit: 9 };
    });
    for (const hand of [0, 1] as const)
      for (const bell of [0, 1, 2] as const) {
        const rope = new RopeMesh(ctx.material, 1.15, ROPE_R);
        this.root.add(rope.mesh);
        this.ropes.push({ hand, bell, rope, sally: add(sallyGeometry(bell)), jerk: 9 });
      }
    for (let i = 0; i < 8; i++) {
      const mesh = new Mesh(
        new RingGeometry(0.975, 1, 56),
        new MeshBasicMaterial({
          color: 0xffdf9e,
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      mesh.visible = false;
      mesh.renderOrder = 4;
      mesh.userData.noCast = true;
      this.root.add(mesh);
      this.ripples.push({ mesh, age: 9 });
    }
    this.root.position.set(g.x, g.y, g.z);
    this.root.rotation.y = g.heading;
    ctx.scene.add(this.root);
  }

  step(_d: Duet, _news: readonly StageNews[], dt: number): void {
    const { scene: s } = this;
    this.clock += dt;
    this.bells.forEach((b, i) => {
      const hung = s.bells[i]!;
      b.swing.rotation.x = hung.turn;
      b.clapper.rotation.x = hung.turn + hung.clapper;
      if (hung.hit < b.hit) {
        this.ripple(i);
        for (const r of this.ropes) if (r.bell === i) r.jerk = 0;
      }
      b.hit = hung.hit;
    });
    for (const r of this.ropes) {
      r.jerk += dt;
      const [x, z] = ropeAt(r.hand, r.bell);
      const top: V3 = [x, BELL_ROPES.y - 0.028, z];
      const who = s.ringers[r.hand];
      if (who.rope === r.bell && s.up < 1) {
        const stand = s.stand(r.hand);
        const f = onFigure(stand, 0, fistsAt(TASK.ring, ringing(who.pull)));
        const foot: V3 = [f[0] + (x - f[0]) * 0.4, 0.035, f[2] + (z - f[2]) * 0.4];
        r.rope.lay([
          top,
          [(top[0] + f[0]) / 2, (top[1] + f[1]) / 2, (top[2] + f[2]) / 2],
          f,
          [(f[0] + foot[0]) / 2 + 0.03 * (1 - who.pull), (f[1] + foot[1]) / 2, (f[2] + foot[2]) / 2 + 0.03],
          foot,
        ]);
        r.sally.position.set(f[0], f[1] + 0.062, f[2]);
        r.sally.rotation.z = Math.atan2(top[0] - f[0], top[1] - f[1]) * -1;
        continue;
      }
      // Nobody has it: it hangs, and goes up and down with the wheel when the bell is rung from the other end.
      const sway = Math.sin(this.clock * 1.7 + r.bell * 2 + r.hand) * 0.006;
      const jolt = r.jerk < 1.2 ? Math.sin(r.jerk * 11) * Math.exp(-r.jerk * 3.2) : 0;
      const y = GRIP - DOWN * 0.45 * jolt;
      r.rope.lay([
        top,
        [x + sway * 0.4, (top[1] + y) / 2, z],
        [x + sway, y, z + sway],
        [x + sway * 1.6, y * 0.45, z + sway],
        [x + sway * 1.2 + 0.012, Math.max(0.03, 0.13 - DOWN * 0.45 * jolt), z],
      ]);
      r.sally.position.set(x + sway, y, z + sway);
      r.sally.rotation.z = 0;
    }
    this.face.copy(this.ctx.camera.quaternion);
    this.face.premultiply(this.root.quaternion.clone().invert());
    for (const r of this.ripples) {
      r.age += dt;
      const u = r.age / 0.75;
      r.mesh.visible = u < 1;
      if (u >= 1) continue;
      r.mesh.quaternion.copy(this.face);
      r.mesh.scale.setScalar(0.2 + 0.34 * Math.sqrt(u));
      r.mesh.material.opacity = 0.34 * (1 - u) * (1 - u);
    }
  }

  /** A ring goes out from a bell that has just been struck. */
  private ripple(bell: number): void {
    let r = this.ripples[0]!;
    for (const x of this.ripples) if (x.age > r.age) r = x;
    r.age = 0;
    const b = BELLS3[bell]!;
    r.mesh.position.set(b.x, BELL_PIVOT - 0.055 - b.h * 0.8, 0);
  }

  dispose(): void {
    for (const r of this.ropes) r.rope.dispose();
    this.root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    for (const r of this.ripples) r.mesh.material.dispose();
    this.ctx.scene.remove(this.root);
  }
}
