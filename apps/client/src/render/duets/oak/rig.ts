// What an oak is planted with, moving (docs/spec/23-two-at-the-table.md, 8): the young tree leaning about its
// roots, the hole filling and the heap going down, the spade in whoever's hands it is, and the earth on its way
// from one to the other. Where everything is comes of the scene (scene.ts).
import {
  chalkRing,
  OAK_HEAP,
  oakClod,
  oakFill,
  oakHeap,
  oakHole,
  oakRoots,
  oakSpade,
  oakSpadeful,
  oakStake,
  TASK,
  type V3,
} from '@qoti/art';
import { OAK } from '@qoti/content';
import { OAK_AT, OAK_NOW, type Duet } from '@qoti/sim';
import { Group, Mesh, Object3D, Vector3, type BufferGeometry } from 'three';
import type { LayerContext } from '../../layers/types';
import { Dust } from '../dust';
import { fistAt, onFigure } from '../fists';
import type { Rig, StageNews } from '../scene';
import { LEANS, THROW, type OakScene } from './scene';
import { YoungOak } from './young';

const CLODS = 7;
const DOWN = new Vector3(0, -1, 0);
const dir = new Vector3();

interface Clod {
  mesh: Mesh;
  /** Where it goes in the hole, how high over it on the way, and how long after the throw it starts. */
  to: V3;
  over: number;
  late: number;
}

export class OakRig implements Rig {
  private readonly root = new Group();
  private readonly tree = new Group();
  /** Where the young oak's foot is, and which way it goes from there. */
  private readonly foot = new Object3D();
  private readonly oak: YoungOak;
  private readonly fill: Mesh;
  private readonly heap: Mesh;
  private readonly spade: Mesh;
  private readonly load: Mesh;
  private readonly clods: Clod[];
  private readonly dust: Dust;
  private readonly before: Mesh[] = [];
  private from: V3 = [0, 0.3, 0.2];
  private last = 9;

  constructor(
    private readonly ctx: LayerContext,
    private readonly scene: OakScene,
  ) {
    const g = scene.ground;
    const add = (geometry: BufferGeometry, parent: Group = this.root): Mesh => {
      const mesh = new Mesh(geometry, ctx.material);
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    add(chalkRing(OAK.ring));
    this.before.push(add(oakHole()));
    this.fill = add(oakFill());
    this.heap = add(oakHeap());
    this.heap.position.set(...OAK_HEAP);
    const stake = add(oakStake());
    stake.position.set(0, 0, -0.15);
    this.before.push(stake);
    this.root.add(this.tree);
    this.before.push(add(oakRoots(), this.tree));
    this.tree.add(this.foot);
    this.oak = new YoungOak(ctx, 0, false);
    this.spade = add(oakSpade());
    this.load = add(oakSpadeful(), this.root);
    this.clods = Array.from({ length: CLODS }, (_, i) => {
      const mesh = add(oakClod(i));
      mesh.visible = false;
      const a = i * 2.4;
      return {
        mesh,
        to: [Math.cos(a) * 0.09, 0.02, Math.sin(a) * 0.09] as V3,
        over: 0.1 + (i % 3) * 0.05,
        late: (i % 4) * 0.025,
      };
    });
    this.dust = new Dust(this.root, 0xa98763);
    this.root.position.set(g.x, g.y, g.z);
    this.root.rotation.y = g.heading;
    ctx.scene.add(this.root);
  }

  step(d: Duet, news: readonly StageNews[], dt: number): void {
    const { scene: s } = this;
    this.tree.rotation.z = -(s.lean / 100) * LEANS;
    // The crown swings a little further than the stem, and after it.
    this.foot.rotation.z = -s.sway * 0.12;
    this.foot.rotation.x = s.sway * 0.05;
    const full = Math.max(0, Math.min(1, s.level / OAK.spades));
    this.fill.scale.set(0.7 + 0.3 * full, 0.18 + 0.82 * full, 0.7 + 0.3 * full);
    this.fill.position.y = -0.012 + 0.016 * full;
    this.fill.visible = s.level > 0.05;
    const left = 1 - 0.86 * full;
    this.heap.scale.set(0.45 + 0.55 * left, left, 0.45 + 0.55 * left);

    // Once it is over, the tree and the rail round it are the valley's (layers/duetMarks.ts).
    const planted = s.plate !== null || s.up > 8;
    this.tree.visible = !planted;
    this.oak.mesh.visible = !planted;
    this.foot.updateWorldMatrix(true, false);
    this.oak.stand(this.foot.matrixWorld);
    for (const m of this.before) m.visible = !planted;

    const treading = d.data[OAK_AT.now] === OAK_NOW.tread || s.up >= 0;
    const walks = d.data[OAK_AT.now] === OAK_NOW.swap || treading;
    this.holdSpade(d, walks);
    for (const n of news) {
      if (n.what === 'tread') this.dust.burst(0.1 * (n.hand ? -1 : 1), 0, 0.03, 3, 0.5, 0.05);
    }
    // Off the end of the blade, wherever that is as it is thrown.
    if (s.thrown < this.last) this.from = this.spadeEnd();
    if (this.last < THROW.lands && s.thrown >= THROW.lands) this.dust.burst(0, 0.02, 0, 5, 0.7, 0.1);
    this.last = s.thrown;
    this.fly();
    this.dust.step(dt);
  }

  /** The spade: in the hands of whoever fills, or stuck in the heap while nobody has it. */
  private holdSpade(d: Duet, stuck: boolean): void {
    const { scene: s } = this;
    const filler = (d.data[OAK_AT.holds] === 0 ? 1 : 0) as 0 | 1;
    if (stuck) {
      this.spade.position.set(OAK_HEAP[0] + 0.05, 0.42, OAK_HEAP[2] + 0.06);
      this.spade.rotation.set(0.1, 0.5, 0.14);
      this.load.visible = false;
      return;
    }
    const at = s.spot(d, filler);
    const u = s.dig();
    const r = onFigure(at, 0, fistAt(TASK.spade, -1, u));
    const l = onFigure(at, 0, fistAt(TASK.spade, 1, u));
    // From the fist on the end of it, down through the other.
    dir.set(l[0] - r[0], l[1] - r[1], l[2] - r[2]).normalize();
    this.spade.position.set(r[0] - dir.x * 0.02, r[1] - dir.y * 0.02, r[2] - dir.z * 0.02);
    this.spade.quaternion.setFromUnitVectors(DOWN, dir);
    this.load.visible = s.loaded;
    this.load.position.copy(this.spade.position);
    this.load.quaternion.copy(this.spade.quaternion);
  }

  /** The end of the blade, in the hole's own ground. */
  private spadeEnd(): V3 {
    dir.set(0, -0.37, 0.02).applyQuaternion(this.spade.quaternion).add(this.spade.position);
    return [dir.x, dir.y, dir.z];
  }

  /** Earth between the spade and the hole. */
  private fly(): void {
    const { thrown } = this.scene;
    for (const c of this.clods) {
      const u = (thrown - 0.06 - c.late) / (THROW.lands - 0.06);
      c.mesh.visible = u > 0 && u < 1;
      if (!c.mesh.visible) continue;
      const [a, b] = [this.from, c.to];
      c.mesh.position.set(
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u + c.over * 4 * u * (1 - u),
        a[2] + (b[2] - a[2]) * u,
      );
      c.mesh.rotation.set(u * 5 + c.late * 40, u * 3, 0);
    }
  }

  dispose(): void {
    this.dust.dispose();
    this.oak.dispose();
    this.root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    this.ctx.scene.remove(this.root);
  }
}
