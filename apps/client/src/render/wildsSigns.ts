// What the river, the wood and the hill leave on the ground in autumn, on the very tiles they mean to have:
// worked out from the move and the map alone, so both laptops find the same stake in the same grass. The river
// marks with stakes of light, the wood with tracks and things coming up, the hill with seams in the turf; and
// round each runs a faint line in its own light, so a marked place can be found from the far end of the town.
// Pure; `layers/wilds.ts` draws it.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE, type WildMove } from '@qoti/sim';
import { along, contour, type Loop } from './contour';
import { hash2 } from './coords';

const S = MAP_SIZE;
const TAU = Math.PI * 2;

export interface SignReader {
  water(x: number, z: number): number;
  tree(x: number, z: number): number;
  road(x: number, z: number): number;
  height(x: number, z: number): number;
}

/** Something stood on the ground: a stake of light, or something growing or pushed up out of it. */
export interface Sign {
  kind: 'stake' | 'seedling' | 'shoot' | 'fern' | 'fungus' | 'rush' | 'chips';
  x: number;
  z: number;
  /** Which of its shapes, how big, and which way it looks. */
  seed: number;
  scale: number;
  turn: number;
}

/** Whose light a line is: thin ice, a glow-worm's, old gold, or rime. */
export type Tone = 'ice' | 'leaf' | 'gold' | 'rime';

export interface Signs {
  marks: Sign[];
  /** Lines of light lying on the ground. */
  lines: { path: Loop; tone: Tone }[];
  /** Small round lights: a glow-worm, the place of a stone, a grain of rime. */
  glows: { x: number; z: number; r: number; tone: Tone }[];
  /** Cloven prints, each with the way it goes. */
  slots: { x: number; z: number; dx: number; dz: number }[];
  /** Torn turf: a dark seam with a pale lip. */
  seams: Loop[];
  /** A band of darker grass (closed). */
  bands: Loop[];
  /** Lines the water has combed in new earth. */
  combs: Loop[];
  /** The ground itself: a breath of light over it, wet, or white. */
  ground: { tiles: number[]; tone: Tone | 'damp' | 'silt' }[];
  /** All of it stands in the river, or lies on it. */
  afloat?: true;
}

type Moved = Pick<WildMove, 'power' | 'turn' | 'tiles' | 'parts' | 'tile' | 'standing'>;
type Marked = Pick<WildMove, 'tiles' | 'parts' | 'tile'>;

const none = (): Signs => ({
  marks: [],
  lines: [],
  glows: [],
  slots: [],
  seams: [],
  bands: [],
  combs: [],
  ground: [],
});

/** The tiles of a move that become one of these. */
export function tilesOf(move: Pick<WildMove, 'tiles' | 'parts'>, ...parts: number[]): number[] {
  return move.tiles.filter((_, k) => parts.includes(move.parts[k]!));
}

const X = (t: number): number => t % S;
const Z = (t: number): number => Math.floor(t / S);
/** A number from 0 to 1 that is always the same for a spot. */
const chance = (x: number, z: number, salt: number): number =>
  hash2(Math.round(x * 16), Math.round(z * 16), salt);

function boxOf(tiles: readonly number[]): [number, number, number, number] {
  const xs = tiles.map(X);
  const zs = tiles.map(Z);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

const holding = (tiles: readonly number[]): ((x: number, z: number) => boolean) => {
  const mine = new Set(tiles);
  return (x, z) => mine.has(z * S + x);
};

/** The line round some tiles in even steps, each step with the tile just outside it. */
function edge(
  tiles: readonly number[],
  step: number,
): { x: number; z: number; dx: number; dz: number; ox: number; oz: number; first: boolean }[] {
  const has = holding(tiles);
  const out: ReturnType<typeof edge> = [];
  for (const loop of contour(has, boxOf(tiles), 3, 0.42)) {
    let first = true;
    for (const p of along(loop, step)) {
      // (Outward is whichever side of the line is not marked.)
      const side = has(Math.floor(p.x + p.dz * 0.3), Math.floor(p.z - p.dx * 0.3)) ? -1 : 1;
      out.push({
        ...p,
        ox: Math.floor(p.x + p.dz * 0.55 * side),
        oz: Math.floor(p.z - p.dx * 0.55 * side),
        first,
      });
      first = false;
    }
  }
  return out;
}

// --- The river ------------------------------------------------------------------------------------

/** Steps between two stakes along a line. */
const STAKES = 0.46;

/**
 * Stakes of ice-pale light along the line its water will come to, and a breath of it inside. On the river's own
 * side there is nothing to mark, unless it is in the river that it means to do it (`afloat`).
 */
function stakes(m: SignReader, tiles: readonly number[], step = STAKES, afloat?: true): Signs {
  const out: Signs = { ...none(), ...(afloat && { afloat }) };
  if (tiles.length === 0) return out;
  out.ground.push({ tiles: [...tiles], tone: 'ice' });
  let run: Loop = [];
  const close = (): void => {
    if (run.length > 1) out.lines.push({ path: run, tone: 'ice' });
    run = [];
  };
  edge(tiles, step).forEach((p) => {
    if (p.first) close();
    if (!afloat && m.water(p.ox, p.oz)) return close();
    run.push([p.x, p.z]);
    const h = chance(p.x, p.z, 501);
    out.marks.push({
      kind: 'stake',
      x: p.x + (h - 0.5) * 0.12,
      z: p.z + (chance(p.x, p.z, 502) - 0.5) * 0.12,
      seed: out.marks.length % 5,
      scale: 0.7 + h * 0.75,
      turn: h * TAU,
    });
  });
  close();
  return out;
}

/** Where each stone of a crossing will come up: a ring of light on the water, and a stake at either end. */
function crossing(move: Marked): Signs {
  const out: Signs = { ...none(), afloat: true };
  for (const t of tilesOf(move, WILD_PARTS.stone)) {
    const [x, z] = [X(t) + 0.5, Z(t) + 0.5];
    const ring: Loop = [];
    for (let k = 0; k <= 12; k++)
      ring.push([x + Math.cos((k / 12) * TAU) * 0.3, z + Math.sin((k / 12) * TAU) * 0.3]);
    out.lines.push({ path: ring, tone: 'ice' });
    out.glows.push({ x, z, r: 0.16, tone: 'ice' });
  }
  for (const t of tilesOf(move, WILD_PARTS.landing))
    for (const side of [0.24, 0.76]) {
      const h = chance(X(t) + side, Z(t), 503);
      out.marks.push({
        kind: 'stake',
        x: X(t) + side,
        z: Z(t) + 0.5 + (h - 0.5) * 0.3,
        seed: Math.floor(h * 5),
        scale: 1 + h * 0.4,
        turn: h * TAU,
      });
    }
  return out;
}

// --- The wood -------------------------------------------------------------------------------------

/** Glow-worms round the ground: a dotted line that is never quite straight. */
function worms(out: Signs, tiles: readonly number[]): Signs {
  for (const p of edge(tiles, 0.3)) {
    const h = chance(p.x, p.z, 511);
    if (h < 0.12) continue;
    out.glows.push({
      x: p.x + (h - 0.5) * 0.16,
      z: p.z + (chance(p.x, p.z, 512) - 0.5) * 0.16,
      r: 0.045 + h * 0.045,
      tone: 'leaf',
    });
  }
  out.ground.push({ tiles: [...tiles], tone: 'leaf' });
  return out;
}

/** Slots along a line of points: a pair of toes every step, left and right of where the beast's middle went. */
function trail(out: Signs, points: Loop, step = 0.27): void {
  const line: Loop = [];
  for (let k = 0; k + 1 < points.length; k++) {
    const [a, b] = [points[k]!, points[k + 1]!];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = 0; i < n; i++) line.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  }
  for (let k = 0; k + 1 < line.length; k++) {
    const [x, z] = line[k]!;
    const len = Math.hypot(line[k + 1]![0] - x, line[k + 1]![1] - z) || 1;
    const [dx, dz] = [(line[k + 1]![0] - x) / len, (line[k + 1]![1] - z) / len];
    const side = (k % 2 ? 1 : -1) * (0.055 + chance(x, z, 521) * 0.02);
    out.slots.push({ x: x - dz * side, z: z + dx * side, dx, dz });
  }
}

/** Deer: down out of the nearest cover, about the lawn, and off again another way. */
function tracks(m: SignReader, move: Marked): Signs {
  const out = none();
  const [cx, cz] = [X(move.tile) + 0.5, Z(move.tile) + 0.5];
  const cover: [d: number, x: number, z: number][] = [];
  for (let dz = -7; dz <= 7; dz++)
    for (let dx = -7; dx <= 7; dx++) {
      const [x, z] = [X(move.tile) + dx, Z(move.tile) + dz];
      if (x < 0 || z < 0 || x >= S || z >= S || !m.tree(x, z)) continue;
      cover.push([dx * dx + dz * dz, x + 0.5, z + 0.5]);
    }
  cover.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const near = cover[0] ?? [0, cx - 4, cz];
  // The second way out is the nearest cover on another side.
  const off = cover.find(([, x, z]) => (x - cx) * (near[1] - cx) + (z - cz) * (near[2] - cz) < 0) ?? [
    0,
    cx * 2 - near[1],
    cz * 2 - near[2],
  ];
  const ring = (k: number, r: number): [number, number] => {
    const a = Math.atan2(near[2] - cz, near[1] - cx) + k;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  };
  trail(out, [
    [near[1], near[2]],
    ring(0, 1.7),
    ring(0.7, 0.9),
    ring(2.2, 1.1),
    ring(3.6, 1.5),
    [off[1], off[2]],
  ]);
  trail(
    out,
    [[near[1] + 0.5, near[2] + 0.3], ring(-0.3, 1.5), ring(-1.2, 1.2), ring(-2.4, 0.7), ring(-3.3, 1.4)],
    0.23,
  );
  return worms(out, move.tiles);
}

/** Something small coming up on every tile there will be a tree on. */
function seedlings(move: Marked): Signs {
  const out = none();
  for (const t of move.tiles)
    for (let k = 0; k < 2; k++) {
      const u = chance(X(t), Z(t), 531 + k * 3);
      const v = chance(X(t), Z(t), 532 + k * 3);
      const [x, z] = [X(t) + 0.2 + u * 0.6, Z(t) + 0.2 + v * 0.6];
      out.marks.push({
        kind: 'seedling',
        x,
        z,
        seed: Math.floor(u * 4),
        scale: 1.2 + v * 0.7,
        turn: u * TAU,
      });
      out.glows.push({ x, z, r: 0.07, tone: 'leaf' });
    }
  return worms(out, move.tiles);
}

/** An old tree about to go: honey fungus along where it will lie, and the turf coming up behind its roots. */
function leaning(move: Marked): Signs {
  const out = none();
  const roots = tilesOf(move, WILD_PARTS.roots)[0] ?? move.tile;
  const trunk = tilesOf(move, WILD_PARTS.trunk)[0] ?? move.tile;
  const [x, z] = [X(roots) + 0.5, Z(roots) + 0.5];
  const [dx, dz] = [Math.sign(X(trunk) - X(roots)), Math.sign(Z(trunk) - Z(roots))];
  // Half round the foot of it, on the side it is not going.
  const back = Math.atan2(-dz, -dx);
  for (const r of [0.52, 0.72])
    out.seams.push(
      jagged(
        Array.from({ length: 7 }, (_, k): [number, number] => {
          const a = back + ((k - 3) / 3) * (r < 0.6 ? 1.35 : 0.95);
          return [x + Math.cos(a) * r, z + Math.sin(a) * r];
        }),
        0.05,
      ),
    );
  for (let k = 0; k < 7; k++) {
    const t = 0.35 + k * 0.32;
    const side = (k % 2 ? 1 : -1) * (0.16 + chance(x, z, 541 + k) * 0.2);
    out.marks.push({
      kind: 'fungus',
      x: x + dx * t - dz * side,
      z: z + dz * t + dx * side,
      seed: k % 4,
      scale: 1.1 + chance(x, z, 551 + k) * 0.7,
      turn: k,
    });
  }
  return worms(out, move.tiles);
}

/** Runners coming in over the edge of a field from the side the wood is on. */
function runners(m: SignReader, move: Marked): Signs {
  const out = none();
  const has = holding(move.tiles);
  for (const p of edge(move.tiles, 0.42)) {
    const h = chance(p.x, p.z, 561);
    // Into the ground it means to have.
    const side = has(Math.floor(p.x + p.dz * 0.3), Math.floor(p.z - p.dx * 0.3)) ? 1 : -1;
    const turn = Math.atan2(-(-p.dx * side), p.dz * side) + (h - 0.5) * 0.9;
    if (h < 0.3) continue;
    out.marks.push({ kind: 'shoot', x: p.x, z: p.z, seed: Math.floor(h * 6), scale: 1 + h * 0.6, turn });
  }
  for (const t of move.tiles)
    if (chance(X(t), Z(t), 563) < 0.5 && !m.water(X(t), Z(t)))
      out.marks.push({
        kind: 'seedling',
        x: X(t) + 0.3 + chance(X(t), Z(t), 564) * 0.4,
        z: Z(t) + 0.3 + chance(X(t), Z(t), 565) * 0.4,
        seed: t % 4,
        scale: 1.3,
        turn: t % 6,
      });
  return worms(out, move.tiles);
}

/** Fern down both sides of a path, and one or two that have stopped keeping to the sides. */
function ferns(m: SignReader, move: Marked): Signs {
  const out = none();
  for (const t of move.tiles) {
    const [x, z] = [X(t), Z(t)];
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      if (m.road(x + dx, z + dz)) continue;
      const h = chance(x + dx * 0.5, z + dz * 0.5, 571);
      out.marks.push({
        kind: 'fern',
        x: x + 0.5 + dx * 0.4 + dz * (h - 0.5) * 0.7,
        z: z + 0.5 + dz * 0.4 + dx * (h - 0.5) * 0.7,
        seed: Math.floor(h * 5),
        scale: 0.8 + h * 0.6,
        turn: h * TAU,
      });
    }
    const h = chance(x, z, 573);
    if (h < 0.5)
      out.marks.push({
        kind: 'seedling',
        x: x + 0.3 + h * 0.8,
        z: z + 0.6 - h * 0.4,
        seed: t % 4,
        scale: 1.3,
        turn: h * 9,
      });
  }
  return worms(out, move.tiles);
}

// --- The hill -------------------------------------------------------------------------------------

/** A line knocked out of true, as turf tears. */
function jagged(line: Loop, by: number): Loop {
  return line.map(([x, z], k) =>
    k === 0 || k === line.length - 1
      ? [x, z]
      : [x + (chance(x, z, 581) - 0.5) * by * 2, z + (chance(x, z, 582) - 0.5) * by * 2],
  );
}

/** Points along a straight line, for tearing. */
function straight(ax: number, az: number, bx: number, bz: number, step = 0.24): Loop {
  const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / step));
  return Array.from({ length: n + 1 }, (_, k): [number, number] => [
    ax + ((bx - ax) * k) / n,
    az + ((bz - az) * k) / n,
  ]);
}

/** Old gold round what the hill means to move: a glint here and there, as where a spade has turned up mica. */
function hem(out: Signs, tiles: readonly number[]): Signs {
  for (const p of edge(tiles, 0.36)) {
    const h = chance(p.x, p.z, 585);
    if (h < 0.25) continue;
    out.glows.push({
      x: p.x + (h - 0.5) * 0.2,
      z: p.z + (chance(p.x, p.z, 586) - 0.5) * 0.2,
      r: 0.026 + h * 0.026,
      tone: 'gold',
    });
  }
  out.ground.push({ tiles: [...tiles], tone: 'gold' });
  return out;
}

const chips = (out: Signs, x: number, z: number, scale = 1.2): void => {
  const h = chance(x, z, 591);
  out.marks.push({
    kind: 'chips',
    x,
    z,
    seed: Math.floor(h * 5),
    scale: scale * (0.8 + h * 0.5),
    turn: h * TAU,
  });
};

/** A shelf of stone under the turf: it has come up along two seams, with its edge showing. */
function shelf(move: Marked): Signs {
  const out = none();
  const [x0, z0, x1, z1] = boxOf(move.tiles);
  const [w, d] = [x1 + 1 - x0, z1 + 1 - z0];
  for (const [ax, az, bx, bz] of [
    [0.1, 0.3, 0.92, 0.42],
    [0.2, 0.78, 0.86, 0.66],
    [0.46, 0.36, 0.55, 0.72],
  ] as const) {
    const line = jagged(straight(x0 + ax * w, z0 + az * d, x0 + bx * w, z0 + bz * d), 0.09);
    out.seams.push(line);
    line.forEach(([x, z], k) => {
      if (k % 3 === 1) chips(out, x, z + 0.05);
    });
  }
  return hem(out, move.tiles);
}

/** A ring in the grass, with something in the middle of it that is on its way up. */
function ringed(move: Marked): Signs {
  const out = none();
  const [x, z] = [X(move.tile) + 0.5, Z(move.tile) + 0.5];
  const band: Loop = [];
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * TAU;
    const r = 1.12 + 0.05 * Math.sin(a * 3 + x) + 0.03 * Math.sin(a * 7 + z);
    band.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
  }
  out.bands.push(band);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + chance(x, z, 593) * TAU;
    out.seams.push(
      jagged(
        straight(
          x + Math.cos(a) * 0.1,
          z + Math.sin(a) * 0.1,
          x + Math.cos(a) * 0.42,
          z + Math.sin(a) * 0.42,
          0.1,
        ),
        0.04,
      ),
    );
  }
  chips(out, x, z, 1.7);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + 0.2;
    out.glows.push({ x: x + Math.cos(a) * 1.12, z: z + Math.sin(a) * 1.12, r: 0.045, tone: 'gold' });
  }
  return out;
}

/** The turf torn along the top of the slope, and the first of it down on the path already. */
function giving(m: SignReader, move: Marked): Signs {
  const out = none();
  const scar = tilesOf(move, WILD_PARTS.scar);
  const spill = holding(tilesOf(move, WILD_PARTS.spill));
  let run: Loop = [];
  const tear = (): void => {
    if (run.length > 2) out.seams.push(jagged(run, 0.05));
    run = [];
  };
  for (const p of edge(scar.length > 0 ? scar : move.tiles, 0.22)) {
    const at = m.height(Math.floor(p.x), Math.floor(p.z));
    // (Its foot is the path; the tear is at its head.)
    const foot = spill(p.ox, p.oz) || m.height(p.ox, p.oz) < at;
    if (p.first || foot) tear();
    if (!foot) run.push([p.x, p.z]);
  }
  tear();
  for (const t of tilesOf(move, WILD_PARTS.spill)) {
    chips(out, X(t) + 0.35, Z(t) + 0.4);
    chips(out, X(t) + 0.7, Z(t) + 0.68, 0.9);
  }
  return hem(out, move.tiles);
}

/** Ground that has not dried since the summer, and a thread of wet finding its way down from the top of it. */
function wet(move: Marked): Signs {
  const out = none();
  out.ground.push({ tiles: [...move.tiles], tone: 'damp' });
  const line = move.tiles.map((t): [number, number] => [
    X(t) + 0.5 + (chance(X(t), Z(t), 601) - 0.5) * 0.3,
    Z(t) + 0.5 + (chance(X(t), Z(t), 602) - 0.5) * 0.3,
  ]);
  if (line.length > 1) out.lines.push({ path: line, tone: 'ice' });
  move.tiles.forEach((t, k) => {
    for (let n = 0; n < (k === 0 ? 5 : 2); n++) {
      const h = chance(X(t) + n * 0.25, Z(t), 603);
      const v = chance(X(t), Z(t) + n * 0.25, 604);
      out.marks.push({
        kind: 'rush',
        x: X(t) + 0.12 + h * 0.76,
        z: Z(t) + 0.12 + v * 0.76,
        seed: n % 4,
        scale: 0.8 + v * 0.5,
        turn: h * TAU,
      });
    }
  });
  return out;
}

/** A cold corner: white in the morning, and still white at noon. */
function rimed(move: Marked): Signs {
  const out = none();
  out.ground.push({ tiles: [...move.tiles], tone: 'rime' });
  for (const t of move.tiles)
    for (let k = 0; k < 6; k++)
      out.glows.push({
        x: X(t) + chance(X(t) + k * 0.13, Z(t), 611),
        z: Z(t) + chance(X(t), Z(t) + k * 0.13, 612),
        r: 0.018 + chance(X(t), Z(t), 613 + k) * 0.03,
        tone: 'rime',
      });
  return out;
}

/** What each move shows of itself while it is still to come, by its id. */
const SIGNS: Readonly<Record<string, (m: SignReader, move: Marked) => Signs>> = {
  backwater: (m, move) => stakes(m, move.tiles),
  bank: (m, move) => stakes(m, tilesOf(move, WILD_PARTS.river)),
  corner: runners,
  deer: tracks,
  drift: (_, move) => rimed(move),
  giant: (_, move) => leaning(move),
  island: (m, move) => stakes(m, tilesOf(move, WILD_PARTS.isle, WILD_PARTS.willow), STAKES, true),
  ledge: (_, move) => shelf(move),
  menhir: (_, move) => ringed(move),
  overgrown: ferns,
  saplings: (_, move) => seedlings(move),
  silt: (m, move) => stakes(m, move.tiles, 0.8),
  slip: giving,
  spring: (_, move) => wet(move),
  stones: (_, move) => crossing(move),
};

/** New earth, black and wet, combed the way the water went over it. */
function laid(move: Marked): Signs {
  const out = none();
  out.ground.push({ tiles: [...move.tiles], tone: 'silt' });
  const has = holding(move.tiles);
  const [x0, z0, x1, z1] = boxOf(move.tiles);
  for (let k = 0; k < (z1 + 1 - z0) * 2; k++) {
    let run: Loop = [];
    const comb = (): void => {
      if (run.length > 3) out.combs.push(run);
      run = [];
    };
    for (let i = 0; i <= (x1 + 1 - x0) * 5; i++) {
      const x = x0 + i / 5;
      const z = z0 + 0.25 + k * 0.5 + Math.sin(x * 1.7 + k) * 0.09;
      // Well inside it: a comb stops short of the edge.
      const inside = [-0.3, 0.3].every(
        (d) => has(Math.floor(x + d), Math.floor(z)) && has(Math.floor(x), Math.floor(z + d)),
      );
      if (inside) run.push([x, z]);
      else comb();
    }
    comb();
  }
  return out;
}

/** What is left to see of a move from the night it is made till the thaw, where the map itself does not show it. */
const AFTER: Readonly<Record<string, (m: SignReader, move: Marked) => Signs>> = {
  // The deer are there, and so are their feet.
  deer: (m, move) => ({ ...none(), slots: tracks(m, move).slots }),
  silt: (_, move) => laid(move),
};

/** What stands on the ground for a move that is still to come, or has only just been. */
export function signsOf(m: SignReader, move: Moved): Signs {
  if (move.standing === 'stayed') return none();
  return (move.standing === 'made' ? AFTER : SIGNS)[move.turn]?.(m, move) ?? none();
}

/** The moves whose signs lie on the grass or hardly stand over it, and would be lost in a meadow. */
const LOW: ReadonlySet<string> = new Set(['deer', 'drift', 'giant', 'ledge', 'menhir', 'saplings', 'spring']);

/** Tiles where the grass has lain down round a sign, so that it can be seen (`layers/meadow.ts`). */
export function pressedTiles(moves: readonly Pick<WildMove, 'turn' | 'tiles' | 'standing'>[]): number[] {
  return moves.flatMap((m) => (m.standing === 'foretold' && LOW.has(m.turn) ? m.tiles : []));
}
