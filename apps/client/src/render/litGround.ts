// A place lit on the ground: what the pointer rests on by name in the interface (a line of the card on
// the table) shown where it is. The quieter highlights of the overlays layer mark ground one is already
// looking at; this one has to be found from across the valley, on grass at noon and on the blue of the
// night, with houses standing in front of it. So it is a pool of the lane's own light with a chalk line
// round it, and the line shows faintly through the walls (overlays.ts draws it a second time for that).
import { MAP_SIZE } from '@qoti/sim';
import { Color, type BufferGeometry } from 'three';
import type { Mirror } from '../state/mirror';
import { drapeGrid, drapeRing, mergeDrapes, type Rgba } from './drape';
import { drapeSegments } from './overlayTownDraw';

export type LitTone = 'hearth' | 'ledger' | 'both';

export type LitArea =
  | { x: number; z: number; radius: number; tone?: LitTone }
  | { tiles: readonly (readonly [number, number])[]; tone?: LitTone };

/** The light in each lane: its ink, lifted until it shines. */
const LIGHT: Record<LitTone, Color> = {
  hearth: new Color(0xff9c70),
  ledger: new Color(0x7fd0f7),
  both: new Color(0xe0a6ea),
};

/** The line in each lane, drawn on a chalk one so it reads on any ground. */
const LINE: Record<LitTone, Color> = {
  hearth: new Color(0xc2432b),
  ledger: new Color(0x29678f),
  both: new Color(0x74406b),
};

const CHALK = new Color(0xfff3d6);

/** How strong the pool is, and how far from its edge it starts to fall away (a share of the radius). */
const POOL = 0.36;
const SOFT = 0.3;

const rgba = (c: Color, a: number): Rgba => [c.r, c.g, c.b, a];

/** The pool of light and the line round it, both lying on the drawn ground. Null for no ground at all. */
export function litGround(
  reader: Mirror,
  area: LitArea,
): { pool: BufferGeometry; line: BufferGeometry } | null {
  const tone = area.tone ?? 'hearth';
  const light = LIGHT[tone];
  const ink = LINE[tone];
  if (!('tiles' in area)) {
    const cx = area.x + 0.5;
    const cz = area.z + 0.5;
    const r = area.radius;
    const pool = drapeGrid(
      reader,
      Math.floor(cx - r - 1),
      Math.floor(cz - r - 1),
      Math.ceil(cx + r + 1),
      Math.ceil(cz + r + 1),
      (x, z) => {
        const d = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2) / r;
        return rgba(light, POOL * Math.max(0, Math.min(1, (1 - d) / SOFT + 0.35)) * (d > 1 ? 0 : 1));
      },
      0.06,
      0.5,
    );
    const line = mergeDrapes([
      drapeRing(reader, cx, cz, r, 0.34, rgba(CHALK, 0.9), 0.08),
      drapeRing(reader, cx, cz, r, 0.16, rgba(ink, 1), 0.09),
    ]);
    return { pool, line };
  }
  if (area.tiles.length === 0) return null;
  const has = new Set(area.tiles.map(([x, z]) => z * MAP_SIZE + x));
  const at = (x: number, z: number) =>
    x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE && has.has(z * MAP_SIZE + x);
  let x0 = MAP_SIZE;
  let z0 = MAP_SIZE;
  let x1 = 0;
  let z1 = 0;
  for (const [x, z] of area.tiles) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x + 1);
    z1 = Math.max(z1, z + 1);
  }
  const pool = drapeGrid(
    reader,
    x0,
    z0,
    x1,
    z1,
    (x, z) => {
      // A corner shines by how many of the four tiles that meet there are lit.
      let n = 0;
      for (const [dx, dz] of [
        [-1, -1],
        [0, -1],
        [-1, 0],
        [0, 0],
      ] as const)
        if (at(x + dx, z + dz)) n++;
      return rgba(light, n === 0 ? 0 : POOL * (0.55 + n * 0.14));
    },
    0.06,
  );
  const edge = (c: Rgba, w: number): [number, number, number, number, Rgba, number][] => {
    const out: [number, number, number, number, Rgba, number][] = [];
    for (const [x, z] of area.tiles) {
      if (!at(x, z - 1)) out.push([x, z, x + 1, z, c, w]);
      if (!at(x, z + 1)) out.push([x, z + 1, x + 1, z + 1, c, w]);
      if (!at(x - 1, z)) out.push([x, z, x, z + 1, c, w]);
      if (!at(x + 1, z)) out.push([x + 1, z, x + 1, z + 1, c, w]);
    }
    return out;
  };
  const chalk = drapeSegments(reader, edge(rgba(CHALK, 0.9), 0.26), 0.08);
  const inked = drapeSegments(reader, edge(rgba(ink, 1), 0.12), 0.09);
  return chalk && inked ? { pool, line: mergeDrapes([chalk, inked]) } : null;
}
