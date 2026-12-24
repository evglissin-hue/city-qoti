// A bridge being opened, the moving part of it (docs/spec/23-two-at-the-table.md, 8): the two halves of the
// ribbon paying out along the deck from their posts, and the bow they come to. Where everybody is comes of the
// scene (scene.ts).
import { BOW_LIES, bowGeometry, bowLoop, POST_TALL, ribbonPost, type V3 } from '@qoti/art';
import type { Duet } from '@qoti/sim';
import { Group, Mesh, type BufferGeometry } from 'three';
import type { LayerContext } from '../../layers/types';
import type { Rig, StageNews } from '../scene';
import { alongOf, endOf, IN_HAND, POST, type BridgeScene } from './scene';
import { RibbonMesh } from './ribbonMesh';

/** Half a ribbon's width, and how high over the deck the knot is tied. */
const WIDE = 0.016;
const KNOT = 0.3;

export class BridgeRig implements Rig {
  private readonly root = new Group();
  private readonly halves: [RibbonMesh, RibbonMesh];
  private readonly loops: [RibbonMesh, RibbonMesh];
  private readonly tails: [RibbonMesh, RibbonMesh];
  private readonly knot: Mesh;
  private bow: Mesh | null = null;
  private clock = 0;

  constructor(
    private readonly ctx: LayerContext,
    private readonly scene: BridgeScene,
  ) {
    const g = scene.ground;
    const ribbon = (n: number, w = WIDE): RibbonMesh => {
      const r = new RibbonMesh(ctx.material, n, w);
      this.root.add(r.mesh);
      return r;
    };
    const add = (geometry: BufferGeometry): Mesh => {
      const mesh = new Mesh(geometry, ctx.material);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      return mesh;
    };
    this.halves = [ribbon(46), ribbon(46)];
    this.loops = [ribbon(22), ribbon(22)];
    this.tails = [ribbon(8), ribbon(8)];
    for (const hand of [0, 1] as const) {
      const [x, z] = this.postAt(hand);
      const post = add(ribbonPost(false, hand + 1));
      post.position.set(x, scene.deck(x, z) - g.y, z);
    }
    this.knot = add(bowGeometry(0.004, 0.004, 0.006));
    this.knot.visible = false;
    this.root.position.set(g.x, g.y, g.z);
    this.root.rotation.y = g.heading;
    ctx.scene.add(this.root);
  }

  /** Where a hand's post stands: off the end of the deck, to the side its own screen looks from. */
  private postAt(hand: 0 | 1): [x: number, z: number] {
    const g = this.scene.ground;
    const s = endOf(hand);
    return [s * (g.half + POST.back), -s * POST.aside];
  }

  step(_d: Duet, _news: readonly StageNews[], dt: number): void {
    const { scene: s } = this;
    const g = s.ground;
    this.clock += dt;
    const flat = (x: number, z = 0): number => s.deck(x, z) - g.y;
    const crown = flat(0);
    const tied = s.tied > 0.2;
    const done = s.up > 0.5;
    for (const hand of [0, 1] as const) {
      const e = endOf(hand);
      const [px, pz] = this.postAt(hand);
      const at = alongOf(g, hand, s.walkers[hand].steps);
      // From the reel down to the deck, along it, and up to the hand of whoever has it.
      const top: V3 = [px, flat(px, pz) + POST_TALL, pz];
      const hold: V3 = tied ? [e * 0.02, crown + KNOT, 0] : [at - e * 0.09, flat(at) + IN_HAND, -e * 0.05];
      const line: V3[] = [];
      const n = 24;
      const long = Math.abs(hold[0] - top[0]);
      // It is only so long: slack to begin with, and nearly taut by the time it is all out.
      const sag = Math.min(0.3, 0.12 + 0.5 / (1 + long * 1.4));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = top[0] + (hold[0] - top[0]) * u;
        const z = top[2] + (hold[2] - top[2]) * (u * (2 - u));
        const y = top[1] + (hold[1] - top[1]) * u - sag * 4 * u * (1 - u);
        const flutter = Math.sin(this.clock * 3.1 + u * 9 + hand * 2) * 0.012 * Math.sin(Math.PI * u);
        line.push([x, Math.max(flat(x, z) + 0.022, y) + flutter, z + flutter * 1.4]);
      }
      this.halves[hand].lay(line, (u) => {
        const a = 1.1 + Math.sin(u * 7 + this.clock * 1.7 + hand) * 0.5;
        return [0, Math.sin(a), Math.cos(a)];
      });
      // A loop each, out to the hand that has it; when one comes undone it drops.
      const drop = Math.min(1, s.fell / 0.5);
      const size = tied ? Math.max(0.012, s.size(hand) * (s.fell < 9 ? 0.35 + 0.65 * drop : 1)) : 0;
      this.loops[hand].mesh.visible = tied && !done;
      this.tails[hand].mesh.visible = tied && !done;
      if (tied && !done) {
        const wave = Math.sin(this.clock * 2.2 + hand * 2) * 0.004;
        this.loops[hand].lay(
          bowLoop(size, e, 22).map(([x, y, z]): V3 => [x, crown + KNOT + y + wave * (x / 0.1), z]),
          () => BOW_LIES.loop,
        );
        this.tails[hand].lay(
          [
            [0, crown + KNOT, 0.004],
            [e * 0.02, crown + KNOT - 0.035, 0.012],
            [e * 0.034 + wave, crown + KNOT - 0.08, 0.006],
            [e * 0.052 + wave * 2, crown + KNOT - 0.128, 0.014],
          ],
          () => BOW_LIES.end,
        );
      }
    }
    this.knot.visible = tied && !done;
    this.knot.position.set(0, crown + KNOT, 0);
    // Tied: it is a bow now, and stays as they left it, over the parapet on the side that is looked from.
    if (done && !this.bow) {
      const mesh = new Mesh(bowGeometry(s.size(0), s.size(1), WIDE), this.ctx.material);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.bow = mesh;
    }
    if (this.bow) this.bow.position.set(0, crown + KNOT, 0);
  }

  dispose(): void {
    this.root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    this.ctx.scene.remove(this.root);
  }
}
