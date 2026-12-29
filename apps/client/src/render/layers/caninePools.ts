// The pools a dog or a wolf is drawn from (pets.ts, wolves.ts), in one coat at three makes: near, every part of it on
// its joints; far, the same with less in each; and far off, where it is a few pixels tall, in two pieces: its trunk with
// the head and the tail on it, and four whole legs. It always has its legs, and every part bends (packages/art/src/flex.ts).
import type { DogArt, DogMatrices, Making } from '@qoti/art';
import type { BufferGeometry, Material, Scene } from 'three';
import type { Coming } from '../ahead';
import { FramePool } from '../pool';

export type CanineMake = 'near' | 'far' | 'distant';

interface Jointed {
  body: FramePool;
  head: FramePool;
  /** Its own part near only; at the far make the head has them. */
  ears: FramePool | null;
  tail: FramePool;
  upperFore: FramePool;
  upperHind: FramePool;
  lower: FramePool;
  /** The hind legs' own below the hock near; far, one part does for all four. */
  lowerHind: FramePool | null;
}

export class CaninePools {
  private readonly jointed: { near?: Jointed; far?: Jointed } = {};
  private distant: { trunk: FramePool; whole: FramePool } | null = null;
  private readonly all: FramePool[] = [];

  constructor(
    private readonly scene: Scene,
    private readonly material: Material,
    private readonly making: (level: 'near' | 'far') => Making<DogArt>,
    private readonly trunk: () => BufferGeometry,
    /** Whether a make can be drawn, for whom they are made ahead (render/ahead.ts). */
    private readonly has: (m: Making) => boolean = () => true,
  ) {}

  /** The make it can be drawn at, asked for one: the far one while the near one is being made; null while there is neither. */
  at(make: CanineMake): CanineMake | null {
    const level = make === 'near' ? 'near' : 'far';
    if (this.has(this.making(level))) return make;
    return make === 'near' ? this.at('far') : null;
  }

  /** What it will want near, and its pools made with it. */
  coming(): Coming {
    return { making: this.making('near'), ready: () => void this.parts('near') };
  }

  private pool(g: BufferGeometry, capacity = 4): FramePool {
    // (The art is kept by its kit and shared; a pool disposes of what it was given.)
    const p = new FramePool(this.scene, g.clone(), this.material, capacity);
    this.all.push(p);
    return p;
  }

  private parts(level: 'near' | 'far'): Jointed {
    let made = this.jointed[level];
    if (!made) {
      const a = this.making(level).get();
      const { limbs } = a.quad;
      made = {
        body: this.pool(a.body),
        head: this.pool(a.head),
        ears: a.ears && this.pool(a.ears),
        tail: this.pool(a.tail),
        upperFore: this.pool(limbs.upperFore, 8),
        upperHind: this.pool(limbs.upperHind, 8),
        lower: this.pool(limbs.lower, 16),
        lowerHind: limbs.lowerHind && this.pool(limbs.lowerHind, 8),
      };
      this.jointed[level] = made;
    }
    return made;
  }

  /** One of them this frame, as `poseDog` put it; `legs` false where they are folded away under it. */
  push(make: CanineMake, m: DogMatrices, legs = true): void {
    const { bend } = m;
    if (make === 'distant') {
      this.distant ??= {
        trunk: this.pool(this.trunk()),
        whole: this.pool(this.making('far').get().quad.limbs.whole, 16),
      };
      // (Its back is stiff at this size, but its head keeps its level.)
      this.distant.trunk.push(m.body, bend.head);
      if (legs) for (const w of m.whole) this.distant.whole.push(w);
      return;
    }
    const p = this.parts(make);
    p.body.push(m.body, bend.body);
    p.head.push(m.head, bend.head);
    p.ears?.push(m.ears, bend.ears);
    p.tail.push(m.tail, bend.tail);
    for (let i = 0; i < 4; i++) {
      (i < 2 ? p.upperFore : p.upperHind).push(m.upper[i]!, bend.upper[i]);
      (i < 2 ? p.lower : (p.lowerHind ?? p.lower)).push(m.lower[i]!, bend.lower[i]);
    }
  }

  begin(): void {
    for (const p of this.all) p.begin();
  }

  finish(): void {
    for (const p of this.all) p.finish();
  }

  dispose(): void {
    for (const p of this.all) p.dispose();
    this.all.length = 0;
    this.jointed.near = this.jointed.far = undefined;
    this.distant = null;
  }
}
