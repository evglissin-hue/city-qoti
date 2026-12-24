// The way of a walk as the evening paper prints it (docs/spec/23-two-at-the-table.md, 3): a little map of
// the streets it went down, with the steps of whoever went in their own colors and a mark by each thing they
// noticed. Pure: from the ground, the buildings and the walk's own record, in the picture's units.
import { content } from '@qoti/content';
import {
  footprintSize,
  MAP_SIZE,
  type BuildingView,
  type Noticed,
  type Rot4,
  type SeatId,
  type WalkRecord,
} from '@qoti/sim';
import { HALF_APART, StrollPath } from '../../render/strollPath';

/** The picture's size, in its own units. */
export const MAP_WIDE = 530;
export const MAP_HIGH = 172;

export interface MapReads {
  readonly layers: { readonly road: ArrayLike<number>; readonly tree?: ArrayLike<number> };
  readonly buildings: ReadonlyMap<number, BuildingView>;
  water(x: number, z: number): number;
}

export interface WayMap {
  /** Paths of the ground, each for one stroke or fill. */
  roads: string;
  homes: string;
  ridges: string;
  water: string;
  trees: string;
  /** Units to a tile. */
  unit: number;
  /** The steps of each who went; -1 is whoever kept somebody company. */
  steps: { by: SeatId | -1; d: string }[];
  start: Point;
  end: Point;
  marks: (Point & { id: number; kind: string; by: SeatId | -1 })[];
}

interface Point {
  x: number;
  y: number;
}

/** Tiles of town round the way, and the fewest across, so that a short walk is not drawn as large as life. */
const PAD = 3;
const LEAST_ACROSS = 34;
const MOST_TREES = 160;

const n1 = (n: number): string => n.toFixed(1);

/** The map of a walk, or null when nobody got anywhere. */
export function wayMap(m: MapReads, w: WalkRecord, noticed: readonly Noticed[]): WayMap | null {
  const way = w.way.slice(0, w.got + 1);
  if (way.length < 2) return null;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const t of way) {
    const x = t % MAP_SIZE;
    const z = Math.floor(t / MAP_SIZE);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x + 1);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z + 1);
  }
  // As wide as it has to be for the way to fit both across and up.
  const shape = MAP_WIDE / MAP_HIGH;
  const across = Math.max(LEAST_ACROSS, x1 - x0 + PAD * 2, (z1 - z0 + PAD * 2) * shape);
  const unit = MAP_WIDE / across;
  const left = (x0 + x1) / 2 - across / 2;
  const top = (z0 + z1) / 2 - across / shape / 2;
  const px = (x: number): number => (x - left) * unit;
  const py = (z: number): number => (z - top) * unit;

  const road = m.layers.road;
  let roads = '';
  let water = '';
  let trees = '';
  let grown = 0;
  const tx0 = Math.max(0, Math.floor(left) - 1);
  const tz0 = Math.max(0, Math.floor(top) - 1);
  const tx1 = Math.min(MAP_SIZE - 1, Math.ceil(left + across) + 1);
  const tz1 = Math.min(MAP_SIZE - 1, Math.ceil(top + across / shape) + 1);
  for (let z = tz0; z <= tz1; z++)
    for (let x = tx0; x <= tx1; x++) {
      const t = z * MAP_SIZE + x;
      if (m.water(x, z))
        water += `M${n1(px(x) - 0.3)} ${n1(py(z) - 0.3)}h${n1(unit + 0.6)}v${n1(unit + 0.6)}h-${n1(unit + 0.6)}z`;
      if (road[t]) {
        const from = `M${n1(px(x + 0.5))} ${n1(py(z + 0.5))}`;
        const right = x < MAP_SIZE - 1 && road[t + 1];
        const down = z < MAP_SIZE - 1 && road[t + MAP_SIZE];
        if (right) roads += `${from}h${n1(unit)}`;
        if (down) roads += `${from}v${n1(unit)}`;
        if (!right && !down) roads += `${from}h0.1`;
      } else if (m.layers.tree?.[t] && grown < MOST_TREES && (x * 7 + z * 13) % 3 !== 0) {
        grown++;
        const r = unit * 0.32;
        trees += `M${n1(px(x + 0.5) - r)} ${n1(py(z + 0.5))}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0`;
      }
    }

  let homes = '';
  let ridges = '';
  for (const b of m.buildings.values()) {
    const def = content.buildingById.get(b.def);
    if (!def || b.x > tx1 || b.z > tz1) continue;
    const [wide, deep] = footprintSize(def, b.rot as Rot4);
    if (b.x + wide < tx0 || b.z + deep < tz0) continue;
    const [bx, by, bw, bd] = [px(b.x + 0.12), py(b.z + 0.12), (wide - 0.24) * unit, (deep - 0.24) * unit];
    homes += `M${n1(bx)} ${n1(by)}h${n1(bw)}v${n1(bd)}h${n1(-bw)}z`;
    // The ridge of its roof, along the longer way, with the hips to its corners.
    const hip = Math.min(bw, bd) / 2;
    const [ax, ay, cx, cy] =
      bw >= bd
        ? [bx + hip, by + bd / 2, bx + bw - hip, by + bd / 2]
        : [bx + bw / 2, by + hip, bx + bw / 2, by + bd - hip];
    const far = bw >= bd ? [bx, by + bd, bx + bw, by] : [bx + bw, by, bx, by + bd];
    ridges +=
      `M${n1(bx)} ${n1(by)}L${n1(ax)} ${n1(ay)}L${n1(cx)} ${n1(cy)}L${n1(bx + bw)} ${n1(by + bd)}` +
      `M${n1(far[0]!)} ${n1(far[1]!)}L${n1(ax)} ${n1(ay)}M${n1(far[2]!)} ${n1(far[3]!)}L${n1(cx)} ${n1(cy)}`;
  }

  const path = new StrollPath(way);
  const who: (SeatId | -1)[] = [...w.walkers, ...(w.companion !== undefined ? [-1 as const] : [])].slice(
    0,
    2,
  );
  // Far enough apart on paper to be two people, whatever the scale.
  const apart = Math.max(HALF_APART, 3 / unit);
  const steps = who.map((by, i) => {
    const side = who.length < 2 ? 0 : i === 0 ? -apart : apart;
    let d = '';
    for (let s = 0; s <= path.end; s += 0.5) {
      const p = path.beside(s, side);
      d += `${s === 0 ? 'M' : 'L'}${n1(px(p.x))} ${n1(py(p.z))}`;
    }
    return { by, d };
  });
  const point = (s: number): Point => {
    const p = path.at(s);
    return { x: px(p.x), y: py(p.z) };
  };
  return {
    roads,
    homes,
    ridges,
    water,
    trees,
    unit,
    steps,
    start: point(0),
    end: point(path.end),
    marks: noticed
      .filter((n) => n.day === w.day)
      .map((n) => ({
        id: n.id,
        kind: n.kind,
        by: n.by,
        x: px((n.tile % MAP_SIZE) + 0.5),
        y: py(Math.floor(n.tile / MAP_SIZE) + 0.5),
      })),
  };
}
