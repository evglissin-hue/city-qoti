// What happened here, on the ground (?scene=keepsakes): every small thing a memory leaves, each hung on a
// bench of its own, then a bench with all five it can hold, seats of other makes, and what has no rail to
// hang a thing on and gets a stake. &back=1 walks round behind them.
import { HOOK, KEEPSAKE_SHAPES, keepsakeKitId, kitById, perchesOn, STAKE, STAKE_SUNK } from '@qoti/art';
import { content } from '@qoti/content';
import { Group, Matrix4, Mesh, type Material } from 'three';

const CELL = 0.62;
const PER_ROW = 7;

/** A piece with these shapes hung on it, as the client hangs them (render/layers/keepsakes.ts). */
function hung(def: string, shapes: readonly string[], material: Material): Group {
  const g = new Group();
  const art = content.decorById.get(def)?.art ?? content.buildingById.get(def)!.art;
  const piece = kitById.get(art.kit)!.build({ seed: 3, ...(art.params && { params: art.params }) });
  g.add(new Mesh(piece, material));
  const perches = perchesOn(piece);
  shapes.forEach((shape, i) => {
    const p = perches[i % perches.length]!;
    const at = new Matrix4().makeTranslation(p.x, p.y + (p.stake ? STAKE : 0) - HOOK, p.z);
    g.add(
      new Mesh(
        kitById
          .get(keepsakeKitId(shape as never))!
          .build({ seed: i })
          .applyMatrix4(at),
        material,
      ),
    );
    if (p.stake) {
      const down = new Matrix4().makeTranslation(p.x, p.y - STAKE_SUNK, p.z);
      g.add(new Mesh(kitById.get('keepsake-stake')!.build({ seed: i }).applyMatrix4(down), material));
    }
  });
  return g;
}

export function buildKeepsakes(material: Material): Group {
  const all = new Group();
  const put = (g: Group, x: number, z: number) => {
    g.position.set(x, 0, z);
    all.add(g);
  };
  KEEPSAKE_SHAPES.forEach((shape, i) => {
    const col = i % PER_ROW;
    put(
      hung('bench', [shape], material),
      (col - (PER_ROW - 1) / 2) * CELL,
      Math.floor(i / PER_ROW) * 0.7 - 1,
    );
  });
  const five = ['ribbon', 'horseshoe', 'initials', 'star', 'cork'];
  put(hung('bench', five, material), -1.9, 0.55);
  put(hung('curved-bench', five.slice(0, 3), material), -1.05, 0.55);
  put(hung('iron-bench', five.slice(1, 3), material), -0.3, 0.55);
  put(hung('low-wall', five.slice(0, 2), material), 0.6, 0.55);
  put(hung('brazier', ['flower', 'spoon'], material), 1.4, 0.55);
  put(hung('log-seat', ['feather'], material), 2.05, 0.55);
  return all;
}
