// The Age of Steam (?scene=steam). Three bands, front to back:
// - eras: each row home (cottage, house, townhouse, shop, the Merchants' house) three times on
//   one seed: as the Old Age builds it (`&style=`, default brick), as a Brick Terrace and as a
//   Stucco Crescent, so each era's parts stand side by side;
// - buildings: the era's buildings, each in the Age of Steam;
// - terrace: twenty joined homes, half a Brick Terrace and half a Stucco Crescent, at the near
//   level, and the same twenty at the far level behind them.
// `&view=eras|buildings|terrace` shows one band; `&seed=` moves every seed.
import { artKitId, isRowKit, kitById, rowEaves, type KitBuildOptions } from '@qoti/art';
import { content } from '@qoti/content';
import { Group, Mesh, type Material } from 'three';

/** The row homes, in the order a street grows them. */
const HOMES = ['cottage', 'house', 'townhouse', 'shop', 'merchant-house'];

/** The Age of Steam's buildings, works first. */
export const STEAM_BUILDINGS = [
  'steam-mill',
  'glassworks',
  'printing-press',
  'clinic',
  'library',
  'post-office',
  'inn',
  'theater',
  'lighthouse',
  'merchant-house',
];

/** The terrace of twenty: kits and storeys, stepping by a floor at most. */
const TERRACE: readonly (readonly [kit: string, storeys: number])[] = [
  ['cottage', 2],
  ['townhouse', 3],
  ['townhouse', 3],
  ['shop', 3],
  ['townhouse', 3],
  ['merchant-house', 3],
  ['townhouse', 4],
  ['townhouse', 3],
  ['shop', 3],
  ['townhouse', 2],
];

export interface SteamScene {
  group: Group;
  /** Width and depth of everything laid out, in tiles. */
  size: [number, number];
  info: string;
}

function footprint(id: string): { size: [number, number]; entrance: [number, number] } {
  const def =
    content.buildings.find((b) => b.id === id && artKitId(b.art) === id) ??
    content.buildings.find((b) => artKitId(b.art) === id);
  const fp = kitById.get(id)?.footprint;
  return {
    size: def?.size ?? fp?.size ?? [2, 2],
    entrance: def?.entrance ?? fp?.entrance ?? [1, 1],
  };
}

const tris = (m: Mesh): number => m.geometry.getAttribute('position').count / 3;

export function buildSteam(q: URLSearchParams, material: Material, seed: number): SteamScene {
  const group = new Group();
  const view = q.get('view') ?? '';
  const old = q.get('style') ?? 'brick';
  const notes: string[] = [];
  let width = 0;
  let z = 0;

  /** Stands one kit with its lot's back at `z`, its left edge at `x`; returns the mesh. */
  const stand = (id: string, x: number, opts: KitBuildOptions, band: Group): Mesh | null => {
    const kit = kitById.get(id);
    if (!kit) return null;
    const mesh = new Mesh(kit.build(opts), material);
    mesh.position.set(x, 0, z);
    band.add(mesh);
    return mesh;
  };

  /** Centers a band on x and moves the cursor back past it. */
  const close = (band: Group, w: number, depth: number): void => {
    band.position.x = -w / 2;
    group.add(band);
    width = Math.max(width, w);
    z -= depth + 1.6;
  };

  if (!view || view === 'terrace') {
    // Both levels of the same terrace: near in front, far behind.
    const n = TERRACE.length * 2;
    const at = (i: number): readonly [string, number] => TERRACE[i % TERRACE.length]!;
    const styleAt = (i: number): string => (i < TERRACE.length ? 'terrace' : 'crescent');
    for (const lod of ['high', 'low'] as const) {
      const band = new Group();
      let total = 0;
      for (let i = 0; i < n; i++) {
        const [id, storeys] = at(i);
        const params: Record<string, string | number | boolean> = {
          style: styleAt(i),
          era: 'steam',
          storeys,
        };
        if (i > 0) {
          params.joinL = at(i - 1)[0];
          params.partyL = rowEaves(at(i - 1)[0], at(i - 1)[1], 'steam')!;
        }
        if (i < n - 1) {
          params.joinR = at(i + 1)[0];
          params.partyR = rowEaves(at(i + 1)[0], at(i + 1)[1], 'steam')!;
        }
        const mesh = stand(id, i * 2, { seed: seed + i, size: [2, 2], entrance: [1, 1], params, lod }, band);
        if (mesh) total += tris(mesh);
      }
      notes.push(`terrace of ${n} ${lod === 'high' ? 'near' : 'far'}: ${total} triangles`);
      close(band, n * 2, 2);
    }
  }

  if (!view || view === 'buildings') {
    const band = new Group();
    let x = 0;
    let depth = 0;
    STEAM_BUILDINGS.forEach((id, i) => {
      const fp = footprint(id);
      const row = isRowKit(id);
      const mesh = stand(
        id,
        x,
        { seed: seed + i, ...fp, params: { era: 'steam', ...(row ? { style: 'terrace' } : {}) } },
        band,
      );
      if (mesh) mesh.position.z = z - fp.size[1] + 2;
      x += fp.size[0] + 0.7;
      depth = Math.max(depth, fp.size[1]);
    });
    close(band, x - 0.7, depth);
  }

  if (!view || view === 'eras') {
    const band = new Group();
    let x = 0;
    let depth = 0;
    HOMES.forEach((id, i) => {
      const fp = footprint(id);
      for (const style of [old, 'terrace', 'crescent']) {
        const steam = style !== old;
        const mesh = stand(
          id,
          x,
          { seed: seed + i, ...fp, params: { style, ...(steam ? { era: 'steam' } : {}) } },
          band,
        );
        if (mesh) mesh.position.z = z - fp.size[1] + 2;
        x += fp.size[0] + 0.35;
      }
      x += 0.9;
      depth = Math.max(depth, fp.size[1]);
    });
    notes.push(`eras: each home as ${old} (the Old Age), Brick Terrace and Stucco Crescent`);
    close(band, x - 1.25, depth);
  }

  const depth = -z - 1.6;
  group.position.z = depth / 2;
  return { group, size: [width, depth], info: `the Age of Steam. ${notes.join('; ')}` };
}
