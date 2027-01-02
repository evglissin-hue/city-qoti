// What a valley is first seen by: the town and whatever the valley is known for (its river, the lake house, the shrine
// on the hill) in one look, clear of the postcard or the card on the table and of the bars. A view that has both tells
// more than a page of either. Pure sums; the camera is moved by ./camera.ts.
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP, Water } from '@qoti/sim';
import { FOV, type CameraView } from '../../input/camera';
import { levelY } from '../../render/coords';
import type { Mirror } from '../../state/mirror';
import type { Rect } from '../guide';
import { townMiddle } from './chalk';

const S = MAP_SIZE;
const DEG = Math.PI / 180;
const HALF = Math.tan((FOV / 2) * DEG);

/** A place on the ground, in tiles, with how far out from it still belongs to it. */
export interface Spot {
  x: number;
  z: number;
  /** World height of the ground there. */
  y: number;
  out: number;
  /** Too small to be made out from the town: a shrine, in a wood. */
  small?: true;
}

/** The middle of the town itself: the hall, the well and the first roofs. */
const TOWN_OUT = 7;
/** What the valley is known for, and a little of what it stands in. */
const MARK_OUT = 3;
/** How near one stands to a small thing that is worth seeing by itself. */
const NEAR = 18;
/** This much of the river is looked at, from the near bank. */
const ACROSS = 2;

/** Both of them, as the mirror has the valley. The river is every valley's; a lake house or a shrine comes first. */
export function sightsOf(m: Mirror): { town: Spot; mark: Spot | null } {
  const at = (x: number, z: number, out: number): Spot => ({
    x,
    z,
    y: levelY(
      m.height(Math.max(0, Math.min(S - 1, Math.floor(x))), Math.max(0, Math.min(S - 1, Math.floor(z)))),
    ),
    out,
  });
  const [tx, tz] = townMiddle(m);
  const town = at(tx + 0.5, tz + 0.5, TOWN_OUT);
  for (const d of m.decor.values()) {
    const tags = content.decorById.get(d.def)?.tags;
    if (!tags?.includes('lean-landmark')) continue;
    const mark = at(d.fx / TILE_FP, d.fz / TILE_FP, MARK_OUT);
    return { town, mark: tags.includes('shrine') ? { ...mark, small: true } : mark };
  }
  let best: [number, number] | null = null;
  let near = Infinity;
  for (let i = 0; i < S * S; i++) {
    if (m.layers.water[i] !== Water.river) continue;
    const x = i % S;
    const z = Math.floor(i / S);
    const d = Math.hypot(x - tx, z - tz);
    if (d < near) [best, near] = [[x, z], d];
  }
  if (!best || near === 0) return { town, mark: null };
  const past = ACROSS / near;
  return { town, mark: at(best[0] + (best[0] - tx) * past, best[1] + (best[1] - tz) * past, MARK_OUT) };
}

/** Where a place is on the screen from a view, in px, with the ground at `y` under what the view looks at. */
export function seenAt(
  v: CameraView,
  y: number,
  p: { x: number; z: number; y: number },
  w: number,
  h: number,
): { x: number; y: number } {
  const dx = p.x - v.x;
  const dz = p.z - v.z;
  const ahead = -dx * Math.sin(v.yaw) - dz * Math.cos(v.yaw);
  const right = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
  const up = p.y - y;
  const [c, s] = [Math.cos(v.pitch), Math.sin(v.pitch)];
  const scale = h / 2 / HALF / Math.max(1, v.distance + ahead * c - up * s);
  return { x: w / 2 + right * scale, y: h / 2 - (ahead * s + up * c) * scale };
}

/** What a place takes up on the screen. */
function boxOf(v: CameraView, y: number, p: Spot, w: number, h: number): Rect {
  const around = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ].map(([x, z]) => seenAt(v, y, { x: p.x + x! * p.out, z: p.z + z! * p.out, y: p.y }, w, h));
  const xs = around.map((a) => a.x);
  const ys = around.map((a) => a.y);
  const x = Math.min(...xs);
  const top = Math.min(...ys);
  return { x, y: top, w: Math.max(...xs) - x, h: Math.max(...ys) - top };
}

const inside = (a: Rect, b: Rect): boolean =>
  a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const meet = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** How the camera may stand, the usual first: turned as little as will do, no lower and no farther out than it must be. */
const TURNS = Array.from({ length: 24 }, (_, i) => (i % 2 ? (i + 1) / 2 : -i / 2));
const PITCHES = [45, 41, 37, 33];
const DISTANCES = [56, 60, 66, 72, 79, 87, 96];
/** Where in the clear part the town sits best, across and down: a little below the middle, with a valley behind it. */
const SEAT = [0.5, 0.58] as const;

/**
 * What a view is worth less for: a turn of the camera, a tilt, standing far off, a town pushed out of its seat, and
 * what the valley is known for in a corner of the picture or at one's feet.
 */
const COST = { turn: 0.006, tilt: 0.05, far: 0.045, aside: 5, edge: 2, before: 2.4 } as const;

export interface Window {
  w: number;
  h: number;
  /** The part of it that nothing lies over. */
  clear: Rect;
  /** What lies in that part all the same: a card in its corner, the map. */
  over?: readonly Rect[];
}

/** One place by itself, from near by, in the middle of the clear part. */
export function viewOfOne(from: CameraView, mark: Spot, win: Window): CameraView {
  const v: CameraView = { ...from, pitch: 40 * DEG, distance: NEAR, x: mark.x, z: mark.z };
  const px = (2 * NEAR * HALF) / win.h;
  const across = (win.clear.x + win.clear.w / 2 - win.w / 2) * px;
  const back = ((win.h / 2 - (win.clear.y + win.clear.h / 2)) * px) / Math.sin(v.pitch);
  v.x += -Math.cos(v.yaw) * across + Math.sin(v.yaw) * back;
  v.z += Math.sin(v.yaw) * across + Math.cos(v.yaw) * back;
  return v;
}

/** How far a box must go to be inside another along one axis. */
const into = (at: number, size: number, from: number, room: number): number =>
  at < from ? from - at : at + size > from + room ? from + room - (at + size) : 0;

/**
 * A view with both of them in it, clear of whatever lies over the window, or null where no such thing can be had (a
 * very small window). One looks past the town to what the valley is known for, so the camera turns that way rather
 * than have it at one's feet. `yaw` is kept where it is given.
 */
export function viewOfBoth(
  from: CameraView,
  town: Spot,
  mark: Spot,
  win: Window,
  kept: { yaw?: number } = {},
): CameraView | null {
  let best: CameraView | null = null;
  let least = Infinity;
  const { w, h, clear } = win;
  const y = town.y;
  for (const yaw of kept.yaw !== undefined ? [kept.yaw] : TURNS.map((t) => from.yaw + t * 15 * DEG))
    for (const tilt of PITCHES)
      for (const distance of DISTANCES) {
        const stand =
          (Math.abs(yaw - from.yaw) / DEG) * COST.turn +
          (45 - tilt) * COST.tilt +
          Math.abs(distance - 60) * COST.far;
        if (stand >= least) continue;
        const pitch = tilt * DEG;
        const v: CameraView = { ...from, yaw, pitch, distance, x: town.x, z: town.z };
        const px = (2 * distance * HALF) / h;
        // The town goes to its seat, and gives way as far as it must for the other to be in the picture too. (The
        // ground is not flat to the eye, so more than once.)
        for (let i = 0; i < 6; i++) {
          const a = boxOf(v, y, town, w, h);
          const b = boxOf(v, y, mark, w, h);
          let dx = clear.x + clear.w * SEAT[0] - (a.x + a.w / 2);
          let dy = clear.y + clear.h * SEAT[1] - (a.y + a.h / 2);
          dx += into(b.x + dx, b.w, clear.x, clear.w);
          dy += into(b.y + dy, b.h, clear.y, clear.h);
          const back = (-dy * px) / Math.sin(pitch);
          v.x += -Math.cos(yaw) * dx * px + Math.sin(yaw) * back;
          v.z += Math.sin(yaw) * dx * px + Math.cos(yaw) * back;
        }
        const a = boxOf(v, y, town, w, h);
        const b = boxOf(v, y, mark, w, h);
        if (!inside(a, clear) || !inside(b, clear)) continue;
        if (win.over?.some((r) => meet(a, r) || meet(b, r))) continue;
        const aside = Math.hypot(
          (a.x + a.w / 2 - clear.x) / clear.w - SEAT[0],
          (a.y + a.h / 2 - clear.y) / clear.h - SEAT[1],
        );
        const before = Math.max(0, Math.min(1, (b.y + b.h / 2 - a.y) / clear.h / 0.5));
        const edge = Math.max(0, Math.abs((b.x + b.w / 2 - clear.x) / clear.w - 0.5) - 0.25);
        const cost = stand + aside * COST.aside + edge * COST.edge + before * COST.before;
        if (cost >= least) continue;
        least = cost;
        best = v;
      }
  return best;
}
