// What grows in the kits a scene shows. A kit says what is planted in it and draws only what is made
// (`plantingOf`), so a scene that sets down a kit's geometry shows an empty pot; this puts the plants in, with
// the game's own two materials, on the day of the year asked for (`&year=8.5`, days from spring's first).
import { plantingOf, type Sown } from '@qoti/art';
import { Mesh, type Camera, type Object3D, type PerspectiveCamera } from 'three';
import { createWorldEnv, type WorldEnv } from '../../client/src/render/env';
import { herbTexture } from '../../client/src/render/herbSheet';
import { createFloraMaterial, sownCards } from '../../client/src/render/layers/flora';
import { portraitPlants } from '../../client/src/render/planting';
import { createCrownMaterial } from '../../client/src/render/treeMaterial';

export class Growing {
  private readonly env: WorldEnv;
  private readonly woody;
  private readonly flowers;
  private readonly beds: { of: Mesh; sown: readonly Sown[]; cards: Mesh }[] = [];

  constructor(
    camera: Camera,
    private readonly day: number,
  ) {
    this.env = createWorldEnv(camera as PerspectiveCamera);
    this.env.year.value = day;
    this.woody = createCrownMaterial(this.env, { skirt: false, leafFall: true, garden: true });
    this.flowers = createFloraMaterial(this.env, herbTexture(), { value: 1e4 });
  }

  /** Grows what is planted in every kit under `root`: trees and hedges beside the kit's mesh, flowers in the scene. */
  plant(root: Object3D, scene: Object3D): void {
    for (const b of this.beds.splice(0)) {
      scene.remove(b.cards);
      b.cards.geometry.dispose();
    }
    const kits: Mesh[] = [];
    root.traverse((o) => {
      if (o instanceof Mesh && o.geometry.userData.planting) kits.push(o);
    });
    for (const mesh of kits) {
      const { woody, sown } = plantingOf(mesh.geometry);
      for (const p of portraitPlants({ woody, sown })) {
        const plant = new Mesh(p.geometry, this.woody);
        plant.applyMatrix4(p.matrix);
        mesh.add(plant);
      }
      if (!sown.length) continue;
      const cards = new Mesh(undefined, this.flowers);
      cards.frustumCulled = false;
      scene.add(cards);
      this.beds.push({ of: mesh, sown, cards });
    }
    this.follow();
  }

  /** Stands the flowers where their kits are now (a card is turned to the eye and lives in the scene's space). */
  follow(): void {
    for (const b of this.beds) {
      b.of.updateWorldMatrix(true, false);
      const g = sownCards(b.sown, b.of.matrixWorld, this.day);
      if (g) {
        b.cards.geometry.dispose();
        b.cards.geometry = g;
      }
      b.cards.visible = !!g && b.of.visible;
    }
  }
}
