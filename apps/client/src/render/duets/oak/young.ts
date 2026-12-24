// The green's oak while it is young, on the screen: grown and drawn as every tree of the valley is, leaf by leaf
// for the crown material (treeMaterial.ts), so it has their light, their wind and their year. One of it stands
// by the hole before, in somebody's hands during, and in its rail for three seasons after. It shares the woods'
// program (an instance with a tint, as theirs are) and costs one draw.
import { oakSapling, type SaplingAge } from '@qoti/art';
import { Color, InstancedMesh, type Matrix4, PerspectiveCamera } from 'three';
import { createWorldEnv } from '../../env';
import type { LayerContext } from '../../layers/types';
import { createCrownDepthMaterial, createCrownMaterial, markKind } from '../../treeMaterial';

/** The oak's kind to the crown material (the tree table's `shade`). */
const OAK_KIND = 0;
/** How far a lobe of leaf stands out of its own middle, at most (tiles). */
const LEAF_REACH = 0.35;

export class YoungOak {
  readonly mesh: InstancedMesh;

  /** `age` 0 as it is planted, then a season each. `casts`: it stands still, and has a shadow to throw. */
  constructor(ctx: LayerContext, age: SaplingAge, casts: boolean) {
    const env = ctx.env ?? createWorldEnv(new PerspectiveCamera());
    const g = oakSapling(age);
    markKind(g, OAK_KIND);
    // Every leaf's corners lie at its middle until it is drawn: leave room for them.
    g.computeBoundingSphere();
    g.boundingSphere!.radius += LEAF_REACH;
    this.mesh = new InstancedMesh(g, createCrownMaterial(env), 1);
    this.mesh.setColorAt(0, new Color(1, 1, 1));
    this.mesh.customDepthMaterial = createCrownDepthMaterial(env, { leafFall: true });
    this.mesh.castShadow = casts;
    this.mesh.receiveShadow = true;
    ctx.scene.add(this.mesh);
  }

  /** Stands it somewhere: its foot, its turn and its lean, in the valley's own space. */
  stand(at: Matrix4): this {
    this.mesh.setMatrixAt(0, at);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    return this;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    for (const m of [this.mesh.material, this.mesh.customDepthMaterial]) (m as { dispose(): void }).dispose();
    this.mesh.dispose();
  }
}
