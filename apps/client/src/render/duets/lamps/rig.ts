// What a walk is lit with (docs/spec/23-two-at-the-table.md, 8): two tapers and their flames, the light each
// throws on the road and the walls as it goes by, the leap in each lamp as it takes, and the wind. Where
// everything is comes of the scene (scene.ts); the lamps' own glass and pools are the lights layer's, which
// asks `hold.ts` which of them have been lit.
import { taperGeometry } from '@qoti/art';
import type { Duet } from '@qoti/sim';
import { Group, Mesh, Quaternion, Vector3 } from 'three';
import type { LayerContext } from '../../layers/types';
import type { LightDisc } from '../../lightMap';
import { Dust } from '../dust';
import type { Rig, StageNews } from '../scene';
import { Flame, Glow } from './flames';
import { holdLamps } from './hold';
import { Leaves } from './leaves';
import type { LampsScene } from './scene';

/** The light of a taper on the ground, and of a lamp in the moment it takes, over what it settles to. */
const POOL = { radius: 1.55, color: 0xffb765, intensity: 0.85 } as const;
const LEAP = { radius: 2.3, color: 0xffd28a, intensity: 0.75 } as const;
/** What of it is seen by day, and how far a flame goes before its light on the road is drawn again (tiles). */
const DAY = 0.2;
const STEP = 0.02;
const SOURCE = 'duet-tapers';

const UP = new Vector3(0, 1, 0);
const along = new Vector3();
const turned = new Quaternion();

export class LampsRig implements Rig {
  private readonly root = new Group();
  private readonly tapers: { stick: Mesh; flame: Flame }[];
  private readonly glows: Glow[];
  private readonly smoke: Dust;
  private readonly leaves: Leaves;
  private readonly discs: LightDisc[] = [];
  private sent = 0;

  constructor(
    private readonly ctx: LayerContext,
    private readonly scene: LampsScene,
  ) {
    ctx.scene.add(this.root);
    this.tapers = [0, 1].map((i) => {
      const stick = new Mesh(taperGeometry(scene.ground.taper), ctx.material);
      stick.receiveShadow = true;
      stick.frustumCulled = false;
      this.root.add(stick);
      return { stick, flame: new Flame(this.root, i * 7.3) };
    });
    this.glows = scene.ground.lamps.map(() => new Glow(this.root, 0xffdfa8));
    this.smoke = new Dust(this.root, 0xc4beb6);
    this.leaves = new Leaves(this.root, ctx.mirror.clock.value.season);
  }

  step(_d: Duet, news: readonly StageNews[], dt: number): void {
    const { scene: s, ctx } = this;
    const { camera } = ctx;
    const night = ctx.env?.night.value ?? 1;
    const l = s.ground;
    for (const n of news) {
      if (n.what === 'out' && n.hand !== undefined) {
        const [x, y, z] = s.holders[n.hand].flame;
        this.smoke.burst(x, y, z, 5, 0.16, 0.012);
      }
      if (n.what === 'wind') this.sent = 0.001;
    }
    s.holders.forEach((h, i) => {
      const { stick, flame } = this.tapers[i]!;
      const away = s.plate !== null;
      stick.visible = !away;
      along.set(h.flame[0] - h.fist[0], h.flame[1] - h.fist[1], h.flame[2] - h.fist[2]);
      const long = along.length();
      stick.position.set(...h.fist);
      stick.quaternion.copy(turned.setFromUnitVectors(UP, along.normalize()));
      // It reaches as far as it is asked to, a little more or less than it is long.
      stick.scale.y = Math.max(0.5, long / l.taper);
      flame.show(camera, h.flame, h.lean, away ? 0 : h.size, h.flare, night, dt);
    });
    this.light(night);
    l.lamps.forEach((lamp, j) => {
      const [glow, flash] = [s.glow[j]!, s.flash[j]!];
      this.glows[j]!.show(
        camera,
        lamp.glass,
        (0.3 + 0.35 * night) * Math.sqrt(glow) * (1 + flash * 1.6),
        glow * (0.25 + 0.4 * night) + flash * 0.75,
      );
    });
    // The wind: a leaf or two to say so, and then what was behind them.
    if (this.sent > 0) {
      const at = s.holders[s.eyes]!;
      const [dx, dz] = l.axis === 0 ? [s.blows, 0] : [0, s.blows];
      const send = (n: number): void => this.leaves.send(at.x, at.y, at.z, dx, dz, n);
      if (this.sent < 0.01) {
        send(4);
        this.sent = 0.02;
      }
      this.sent += dt;
      if (s.wind > 0.35 && this.sent < 50) {
        send(24);
        this.sent = 99;
      }
    }
    this.leaves.step(dt, s.holders[s.eyes]!.y);
    this.smoke.step(dt);
  }

  /** The tapers' light on the road, and the leap of a lamp that has just taken. Drawn again only as they move. */
  private light(night: number): void {
    const { scene: s, ctx } = this;
    const k = DAY + (1 - DAY) * night;
    let i = 0;
    const put = (x: number, z: number, shape: { radius: number; color: number }, intensity: number): void => {
      const was = this.discs[i];
      const next = Math.round(intensity * 30) / 30;
      if (next > 0 && (!was || Math.hypot(was.x - x, was.z - z) > STEP || was.intensity !== next))
        this.discs[i] = { x, z, radius: shape.radius, color: shape.color, intensity: next };
      if (next > 0) i++;
    };
    for (const h of s.holders) put(h.flame[0], h.flame[2], POOL, s.plate ? 0 : POOL.intensity * k * h.size);
    s.ground.lamps.forEach((lamp, j) =>
      put(lamp.glass[0], lamp.glass[2], LEAP, LEAP.intensity * k * s.flash[j]!),
    );
    this.discs.length = i;
    ctx.env?.lightWriter.set(SOURCE, [...this.discs]);
  }

  dispose(): void {
    // Lit, they are the town's again, which has a candle in each of them by now.
    if (this.scene.up >= 0) holdLamps([]);
    for (const { stick, flame } of this.tapers) {
      stick.geometry.dispose();
      flame.dispose();
    }
    for (const g of this.glows) g.dispose();
    this.smoke.dispose();
    this.leaves.dispose();
    this.ctx.env?.lightWriter.clear(SOURCE);
    this.ctx.scene.remove(this.root);
  }
}
