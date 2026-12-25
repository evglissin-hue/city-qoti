// A New Valley card's picture: the valley itself as a small poster map, in the interface's paints
// (theme.css) and the pen's ink. Hills step up in lighter greens, the river runs through in blue, the
// woods stand as round trees with a few in blossom, and the lean's landmark is a cottage. A pure
// function of its input, so the same valley is always the same picture.
import type { EndpaperInput } from '../../render/endpaper';
import { blur, contours, hash2 } from '../../worker/endpaperGeo';

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

const INK = '#35293f';
const GRASS = '#8cbb5e';
const HILLS = ['#a0c76c', '#b5d27c', '#cbde93'];
const HILL_LINE = '#5d8f4b';
const RIVER = '#62a9d0';
const RIPPLE = '#a8d6ea';
const ROAD = '#f7dd8d';
const TREES = ['#4d8248', '#5d9450', '#447a45'];
const BLOSSOM = '#f3a9b1';
const LIGHT = '#fffdf5';
const WALL = '#fff6e2';
const ROOF = '#dd5a42';

/** Rows of cells the woods are drawn in: a tree a cell. */
const TREE_ROWS = 21;
/** Tiles of ground carried past each edge, so every outline closes out of sight. */
const PAD = 4;

/** The layer with its edge tiles carried outward and a sunken rim, ready for closed outlines. */
function rimmed(src: ArrayLike<number>, tiles: number, value: (v: number) => number): Float32Array {
  const W = tiles + 2 * PAD;
  const out = new Float32Array(W * W);
  const clamp = (v: number) => Math.min(tiles - 1, Math.max(0, v - PAD));
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) out[j * W + i] = value(src[clamp(j) * tiles + clamp(i)]!);
  return out;
}

function sinkRim(f: Float32Array, W: number): Float32Array {
  for (let i = 0; i < W; i++) {
    f[i] = f[(W - 1) * W + i] = f[i * W] = f[i * W + W - 1] = -9;
  }
  return f;
}

export function drawPosterMap(g: Ctx, inp: EndpaperInput, size: number): void {
  const { tiles } = inp;
  const W = tiles + 2 * PAD;
  const sc = size / tiles;
  const pen = size / 288;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  /** Traces every outline of `f` at `level` as smooth closed curves. */
  const trace = (f: Float32Array, level: number) => {
    g.beginPath();
    for (const { pts } of contours(f, W, W, level)) {
      const n = pts.length / 2;
      if (n < 8) continue;
      const at = (k: number): [number, number] => [
        (pts[2 * (k % n)]! - PAD + 0.5) * sc,
        (pts[2 * (k % n) + 1]! - PAD + 0.5) * sc,
      ];
      const mid = (a: [number, number], b: [number, number]): [number, number] => [
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
      ];
      g.moveTo(...mid(at(n - 1), at(0)));
      for (let k = 0; k < n; k++) g.quadraticCurveTo(...at(k), ...mid(at(k), at(k + 1)));
      g.closePath();
    }
  };
  const paint = (fill: string, line: string, width: number) => {
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = width * pen;
    g.stroke();
  };

  g.fillStyle = GRASS;
  g.fillRect(0, 0, size, size);

  // The hills: a step up for each third of the valley's rise.
  let low = 255;
  let high = 0;
  for (const h of inp.heights) {
    low = Math.min(low, h);
    high = Math.max(high, h);
  }
  if (high > low) {
    const land = sinkRim(
      blur(
        rimmed(inp.heights, tiles, (h) => h),
        W,
        W,
        6,
      ),
      W,
    );
    HILLS.forEach((color, k) => {
      trace(land, low + ((high - low) * (k + 1)) / (HILLS.length + 1));
      paint(color, HILL_LINE, 1.4);
    });
  }

  // The road, then the river over it.
  const lane = sinkRim(
    blur(
      rimmed(inp.roads, tiles, (v) => (v ? 1 : 0)),
      W,
      W,
      1,
    ),
    W,
  );
  trace(lane, 0.16);
  paint(ROAD, INK, 1.4);
  const water = sinkRim(
    blur(
      rimmed(inp.water, tiles, (v) => (v ? 1 : 0)),
      W,
      W,
      3,
    ),
    W,
  );
  // Drawn a little wider than it runs, so a brook still reads as water on a card.
  const bank = 0.16;
  trace(water, bank);
  paint(RIVER, INK, 2.4);
  g.save();
  trace(water, bank);
  g.clip();
  g.strokeStyle = RIPPLE;
  g.lineWidth = 2 * pen;
  const step = size / 15;
  for (let r = 0; r < 15; r++)
    for (let c = 0; c < 15; c++) {
      if (hash2(c, r, 7) < 0.5) continue;
      const x = (c + hash2(c, r, 8)) * step;
      const y = (r + hash2(c, r, 9)) * step;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 3 * pen, y - 3 * pen, x + 6 * pen, y);
      g.quadraticCurveTo(x + 9 * pen, y + 3 * pen, x + 12 * pen, y);
      g.stroke();
    }
  g.restore();

  // The woods, from the back.
  const cell = tiles / TREE_ROWS;
  const r = cell * sc * 0.62;
  for (let j = 0; j < TREE_ROWS; j++)
    for (let i = 0; i < TREE_ROWS; i++) {
      let wood = 0;
      let wet = 0;
      let seen = 0;
      for (let z = Math.floor(j * cell); z < (j + 1) * cell && z < tiles; z++)
        for (let x = Math.floor(i * cell); x < (i + 1) * cell && x < tiles; x++) {
          seen++;
          if (inp.woods[z * tiles + x]) wood++;
          if (inp.water[z * tiles + x]) wet++;
        }
      if (wood < seen * 0.4 || wet > seen * 0.12) continue;
      const x = (i + 0.5 + (hash2(i, j, 1) - 0.5) * 0.55) * cell * sc;
      const y = (j + 0.5 + (hash2(i, j, 2) - 0.5) * 0.45) * cell * sc;
      const s = r * (0.86 + hash2(i, j, 3) * 0.3);
      const kind = hash2(i, j, 4);
      g.beginPath();
      g.ellipse(x, y, s, s * 0.94, 0, 0, Math.PI * 2);
      paint(kind > 0.93 ? BLOSSOM : TREES[Math.floor(kind * 3) % 3]!, INK, 1.9);
      g.beginPath();
      g.arc(x, y, s * 0.55, Math.PI * 1.05, Math.PI * 1.45);
      g.strokeStyle = LIGHT;
      g.globalAlpha = 0.55;
      g.lineWidth = 1.8 * pen;
      g.stroke();
      g.globalAlpha = 1;
    }

  // What the valley's lean left standing there.
  for (const roof of inp.roofs) {
    const x = (roof.x + roof.w / 2) * sc;
    const y = (roof.z + roof.d / 2) * sc;
    const u = 11 * pen;
    g.beginPath();
    g.rect(x - u * 0.8, y - u * 0.2, u * 1.6, u * 1.2);
    paint(WALL, INK, 2);
    g.beginPath();
    g.moveTo(x - u * 1.25, y);
    g.lineTo(x, y - u * 1.15);
    g.lineTo(x + u * 1.25, y);
    g.closePath();
    paint(ROOF, INK, 2);
  }
}
