import {
  customPiece,
  kitById,
  mergeFlat,
  ShapeBuilder,
  stallSheet,
  STREET_LINE_TOP,
  streetLine,
  type CustomPiece,
  type V3,
} from '@qoti/art';
import { Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry } from 'three';
import {
  boardAt,
  type Board,
  type CustomReads,
  type CustomsPlan,
  isOut,
  type Placed,
  planCustoms,
  type SkyReads,
  type StallCloth,
  type StreetLine,
  type Strip,
  type When,
} from '../customs';
import { groundY, type SurfaceReader } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * What the town's customs leave in the street (render/customs.ts plans it from the shared Mirror), and the
 * board outside the hall with the season's petition on it. Static: everything that is out together is one
 * mesh, so a town that has settled a dozen petitions pays a handful of draws for them. It is planned again
 * when the town or its customs change, at most twice a second, and what is out only by night, on the sixth
 * day or while snow lies comes and goes with the clock.
 */
const LIGHTS = 'customs';
/** Seconds between two looks at the clock, and at whatever changed since the last plan. */
const LOOK = 0.5;
const UP = new Vector3(0, 1, 0);

const RUT = 0xa98a62;
const SWEPT = 0xc7ab84;
const SNOW = 0xf1f4f8;

export interface CustomsLayer extends RenderLayer {
  /** The board as it stands, or null: a click on it opens the meeting. */
  board(): Board | null;
}

const matrix = new Matrix4();
const turn = new Quaternion();
const at = new Vector3();
const size = new Vector3();

/** A piece set down in the world: its own copy, moved. */
function setDown(g: BufferGeometry, x: number, y: number, z: number, heading: number, k = 1): BufferGeometry {
  turn.setFromAxisAngle(UP, heading);
  matrix.compose(at.set(x, y, z), turn, size.set(k, k, k));
  return g.clone().applyMatrix4(matrix);
}

/** A run along the ground, in short lengths that follow it: flat, or heaped for a bank of snow. */
export function layStrip(s: ShapeBuilder, ground: (x: number, z: number) => number, t: Strip): void {
  const dx = t.b[0] - t.a[0];
  const dz = t.b[1] - t.a[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return;
  const n = Math.max(1, Math.ceil(len / 0.25));
  const px = (-dz / len) * t.half;
  const pz = (dx / len) * t.half;
  const lift = t.look === 'swept' ? 0.012 : t.look === 'rut' ? 0.016 : 0.004;
  const hex = t.look === 'rut' ? RUT : t.look === 'swept' ? SWEPT : SNOW;
  const p = (i: number, side: number, up = 0): V3 => {
    const x = t.a[0] + (dx * i) / n + px * side;
    const z = t.a[1] + (dz * i) / n + pz * side;
    return [x, ground(x, z) + lift + up, z];
  };
  for (let i = 0; i < n; i++) {
    if (t.look !== 'bank') {
      s.quad(p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1), hex, [0, 1, 0]);
      continue;
    }
    // A ridge with a bit of a wander in it, as a shovel leaves one.
    const h = (k: number) => 0.075 + 0.03 * Math.abs(Math.sin(k * 1.7 + t.a[0] * 3 + t.a[1] * 5));
    s.quad(p(i, -1), p(i, -0.15, h(i)), p(i + 1, -0.15, h(i + 1)), p(i + 1, -1), hex, [px, 1, pz]);
    s.quad(p(i, -0.15, h(i)), p(i, 1), p(i + 1, 1), p(i + 1, -0.15, h(i + 1)), hex, [-px, 1, -pz]);
  }
}

export function customsLayer(): CustomsLayer {
  let ctx: LayerContext | null = null;
  let plan: CustomsPlan | null = null;
  let board: Board | null = null;
  let boardMesh: Mesh | null = null;
  let boardKey = '';
  const groups = new Map<When, Mesh[]>();
  let lines: Mesh[] = [];
  let seen: unknown;
  let dirty = true;
  let wait = 0;

  const reads = (): CustomReads => ctx!.mirror as unknown as CustomReads;
  const ground = (x: number, z: number): number => groundY(ctx!.mirror as unknown as SurfaceReader, x, z);

  function add(g: BufferGeometry, casts = true): Mesh {
    const mesh = new Mesh(g, ctx!.material);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    ctx!.scene.add(mesh);
    return mesh;
  }

  function drop(mesh: Mesh): void {
    ctx?.scene.remove(mesh);
    mesh.geometry.dispose();
  }

  function clear(): void {
    for (const list of groups.values()) for (const m of list) drop(m);
    groups.clear();
    for (const m of lines) drop(m);
    lines = [];
  }

  /** Every piece that is out together in one mesh, and what lies on the ground in another. */
  function build(p: CustomsPlan): void {
    const kinds = new Map<string, BufferGeometry>();
    const make = (q: Placed): BufferGeometry => {
      const key = `${q.piece}:${q.seed}`;
      let g = kinds.get(key);
      if (!g) {
        g = q.piece.startsWith('kit:')
          ? kitById.get(q.piece.slice(4))!.build({ seed: q.seed })
          : customPiece(q.piece as CustomPiece, q.seed);
        kinds.set(key, g);
      }
      return g;
    };
    const parts = new Map<When, BufferGeometry[]>();
    const put = (when: When, g: BufferGeometry): void => {
      const list = parts.get(when);
      if (list) list.push(g);
      else parts.set(when, [g]);
    };
    for (const q of p.placed)
      put(q.when, setDown(make(q), q.x, q.y ?? ground(q.x, q.z), q.z, q.heading, q.size));
    for (const c of p.cloths) put('sixth', cloth(c));
    for (const [when, list] of parts) {
      groups.set(when, [add(mergeFlat(list))]);
      for (const g of list) g.dispose();
    }
    for (const g of kinds.values()) g.dispose();
    const flat = new Map<When, ShapeBuilder>();
    for (const t of p.strips) {
      let s = flat.get(t.when);
      if (!s) flat.set(t.when, (s = new ShapeBuilder()));
      layStrip(s, ground, t);
    }
    for (const [when, s] of flat) groups.set(when, [...(groups.get(when) ?? []), add(s.build(), false)]);
    lines = p.lines.map(line);
  }

  function cloth(c: StallCloth): BufferGeometry {
    const g = stallSheet(c.w, c.h, c.seed);
    const out = setDown(g, c.x, c.y, c.z, c.heading);
    g.dispose();
    return out;
  }

  /** A line of washing keeps its own mesh: the wind and the wash day read its height from its foot. */
  function line(l: StreetLine): Mesh {
    const dx = l.b[0] - l.a[0];
    const dz = l.b[1] - l.a[1];
    const mesh = add(streetLine(Math.hypot(dx, dz), l.seed));
    mesh.position.set(l.a[0], l.y - STREET_LINE_TOP, l.a[1]);
    mesh.rotation.y = Math.atan2(-dz, dx);
    return mesh;
  }

  function sky(): SkyReads {
    const env = ctx!.env;
    return {
      hour: env?.shown.hour ?? 12,
      season: env?.shown.season ?? 0,
      day: env?.shown.day ?? 1,
      snow: env?.snow.value ?? 0,
      wet: env?.wet.value ?? 0,
    };
  }

  /** Shows what is out now; true when that changed the picture. */
  function show(): boolean {
    const s = sky();
    let changed = false;
    for (const [when, list] of groups) {
      const on = isOut(when, s);
      for (const mesh of list)
        if (mesh.visible !== on) {
          mesh.visible = on;
          changed = true;
        }
    }
    return changed;
  }

  function standBoard(): boolean {
    const m = ctx!.mirror;
    board = boardAt(reads(), m.tick.value);
    const key = board ? `${board.papers}:${board.x},${board.z},${board.heading.toFixed(2)}` : '';
    if (key === boardKey) return false;
    boardKey = key;
    if (boardMesh) drop(boardMesh);
    boardMesh = null;
    if (board) {
      const piece = (
        { none: 'boardNone', up: 'boardUp', 'sealed-0': 'boardSealed0', 'sealed-1': 'boardSealed1' } as const
      )[board.papers];
      const g = customPiece(piece);
      boardMesh = add(setDown(g, board.x, ground(board.x, board.z), board.z, board.heading, 1.12));
      g.dispose();
    }
    return true;
  }

  function look(): boolean {
    if (!ctx) return false;
    const { meeting } = ctx.mirror;
    let drew = false;
    if (dirty || meeting.value !== seen) {
      seen = meeting.value;
      dirty = false;
      const had = plan !== null;
      plan = meeting.value?.settled.length ? planCustoms(reads()) : null;
      if (had || plan) {
        clear();
        if (plan) build(plan);
        if (plan?.glows.length) ctx.env?.lightWriter.set(LIGHTS, plan.glows);
        else ctx.env?.lightWriter.clear(LIGHTS);
        drew = true;
      }
    }
    if (standBoard()) drew = true;
    if (show()) drew = true;
    return drew;
  }

  return {
    id: 'customs',
    board: () => board,
    init(c) {
      ctx = c;
      look();
    },
    update(change) {
      if (
        change.full ||
        change.buildings ||
        change.decor ||
        change.households ||
        change.rects.has('height') ||
        change.rects.has('road') ||
        change.rects.has('tree')
      )
        dirty = true;
    },
    frame(dt) {
      wait -= dt;
      if (!ctx || wait > 0) return false;
      wait = LOOK;
      return look();
    },
    dispose() {
      clear();
      if (boardMesh) drop(boardMesh);
      boardMesh = null;
      ctx?.env?.lightWriter.clear(LIGHTS);
      ctx = null;
    },
  };
}
