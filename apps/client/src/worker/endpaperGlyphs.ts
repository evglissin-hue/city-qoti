// V3D: the endpaper map's pre-rendered marks: little trees (stamped thousands of times with
// drawImage) and the paper grain tile. Made once per worker and cached; all of it deterministic.
import { endpaperInk as K } from '../../../../packages/art/src/palette';
import * as treeRows from '../../../../packages/content/src/trees';
import type { TreeDef, TreeGlyphShape } from '../../../../packages/content/src/types';
import { hash2 } from './endpaperGeo';

/** The part of a 2D context the glyphs and the drawing use (an OffscreenCanvas's, or a test's fake). */
export type Ctx = OffscreenCanvasRenderingContext2D;
/** A canvas the glyphs draw into: real OffscreenCanvas, or a fake in tests. */
export interface GlyphCanvas {
  width: number;
  height: number;
  getContext(kind: '2d'): Ctx | null;
}
export type MakeCanvas = (w: number, h: number) => GlyphCanvas;

export const defaultMakeCanvas: MakeCanvas = (w, h) => new OffscreenCanvas(w, h) as unknown as GlyphCanvas;

const cssCache = new Map<number, string>();
/** A palette number as a CSS color. */
export function css(n: number): string {
  let s = cssCache.get(n);
  if (!s) cssCache.set(n, (s = `#${n.toString(16).padStart(6, '0')}`));
  return s;
}

/** One tree mark: a cell of the glyph atlas, and where the tree's foot sits in it. */
export interface Glyph {
  canvas: GlyphCanvas;
  sx: number;
  sy: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

export const STAGE_SCALE = [0.5, 0.78, 1, 1.18] as const;
export const VARIANTS = 3;

/** Smooth closed lump through `n` points round (cx, cy) with radius rx, ry and a hashed wobble. */
function lump(g: Ctx, cx: number, cy: number, rx: number, ry: number, seed: number, n: number): void {
  const pts: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const r = 0.82 + 0.3 * hash2(seed, k, 5);
    pts.push(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r);
  }
  g.beginPath();
  g.moveTo((pts[2 * n - 2]! + pts[0]!) / 2, (pts[2 * n - 1]! + pts[1]!) / 2);
  for (let k = 0; k < n; k++) {
    const nk = (k + 1) % n;
    g.quadraticCurveTo(
      pts[2 * k]!,
      pts[2 * k + 1]!,
      (pts[2 * k]! + pts[2 * nk]!) / 2,
      (pts[2 * k + 1]! + pts[2 * nk + 1]!) / 2,
    );
  }
  g.closePath();
}

/** P9G: a tree's mark, as the tree table describes it: its shape and its ink pair. */
export interface TreeMark {
  shape: TreeGlyphShape;
  fill: number;
  dark: number;
}

const INKS = K as Readonly<Record<string, number>>;
/** The tree table, read straight from its file (the worker keeps the rest of content out of its bundle). */
const TREE_TABLE: readonly TreeDef[] = Object.values(treeRows);

/** P9G: the mark for each tree layer species, read from the tree table (row 0 reads as the oak). */
export function treeMarks(): TreeMark[] {
  const out: TreeMark[] = [];
  for (const t of TREE_TABLE) {
    out[t.species] = {
      shape: t.glyph.shape,
      fill: INKS[t.glyph.ink] ?? K.oak,
      dark: INKS[`${t.glyph.ink}Dark`] ?? K.oakDark,
    };
  }
  out[0] = out[1]!;
  return out;
}

/** The atlas's rows: one per tree layer species, from 0 (read as the oak) to the table's highest. */
export const TREE_ROWS = Math.max(...TREE_TABLE.map((t) => t.species)) + 1;

/** P9G: a lumpy crown on a trunk: the oak's broad head, the birch's slim one, the maple's ball, the rowan's small one. */
function crownMark(
  g: Ctx,
  m: TreeMark,
  ax: number,
  ay: number,
  sc: number,
  k: number,
  variant: number,
  seed: number,
  lw: number,
): void {
  const shape = m.shape;
  const slim = shape === 'slim';
  const small = shape === 'small';
  const round = shape === 'round';
  const rx = sc * (slim ? 0.3 : small ? 0.3 : round ? 0.42 : 0.5) * k * (0.92 + 0.08 * variant);
  const ry = sc * (slim ? 0.46 : small ? 0.3 : 0.44) * k;
  const trunkH = sc * (slim ? 0.42 : small ? 0.34 : round ? 0.22 : 0.26) * k;
  const points = slim || small ? 6 : round ? 9 : 7;
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(ax, ay - trunkH - ry * 0.4);
  g.lineWidth = Math.max(1.2, sc * (slim || small ? 0.1 : 0.15));
  g.strokeStyle = css(slim ? K.paperLight : K.trunk);
  g.stroke();
  if (slim) {
    g.lineWidth = Math.max(1, sc * 0.045);
    g.strokeStyle = css(K.ink);
    g.beginPath();
    g.moveTo(ax - sc * 0.03, ay - trunkH * 0.5);
    g.lineTo(ax + sc * 0.03, ay - trunkH * 0.5);
    g.stroke();
  }
  const cy = ay - trunkH - ry * 0.7;
  g.lineWidth = lw;
  g.strokeStyle = css(K.ink);
  // Shadow side first (the whole crown dark), then the lit part clipped inside it.
  lump(g, ax, cy, rx, ry, seed, points);
  g.fillStyle = css(m.dark);
  g.fill();
  g.save();
  g.clip();
  lump(g, ax - rx * 0.2, cy - ry * 0.18, rx * 0.88, ry * 0.88, seed, points);
  g.fillStyle = css(m.fill);
  g.fill();
  g.restore();
  lump(g, ax, cy, rx, ry, seed, points);
  g.stroke();
  if (small) {
    // The rowan's berries: three red dots on the crown.
    g.fillStyle = css(K.berry);
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(
        ax - rx * 0.35 + i * rx * 0.3,
        cy + ry * (i === 1 ? -0.2 : 0.15),
        Math.max(0.8, sc * 0.05),
        0,
        Math.PI * 2,
      );
      g.fill();
    }
  }
}

/** P9G: the willow: a low, wide head over a curtain of fronds hanging nearly to the ground. */
function weepingMark(
  g: Ctx,
  m: TreeMark,
  ax: number,
  ay: number,
  sc: number,
  k: number,
  variant: number,
  seed: number,
  lw: number,
): void {
  const rx = sc * 0.56 * k * (0.92 + 0.08 * variant);
  const ry = sc * 0.26 * k;
  const trunkH = sc * 0.34 * k;
  const cy = ay - trunkH - ry * 0.5;
  const hem = ay - sc * 0.1 * k;
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(ax, cy);
  g.lineWidth = Math.max(1.2, sc * 0.15);
  g.strokeStyle = css(K.trunk);
  g.stroke();
  // The curtain: from the head's sides down to a scalloped hem, open in the middle on the trunk.
  g.lineWidth = lw;
  g.strokeStyle = css(K.ink);
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(ax + side * rx * 0.25, cy);
    g.lineTo(ax + side * rx * 0.98, cy + ry * 0.2);
    g.quadraticCurveTo(ax + side * rx * 1.02, hem - sc * 0.1 * k, ax + side * rx * 0.82, hem);
    g.quadraticCurveTo(ax + side * rx * 0.68, hem - sc * 0.08 * k, ax + side * rx * 0.55, hem + sc * 0.02);
    g.quadraticCurveTo(ax + side * rx * 0.42, hem - sc * 0.1 * k, ax + side * rx * 0.3, hem - sc * 0.04);
    g.closePath();
    g.fillStyle = css(side > 0 ? m.dark : m.fill);
    g.fill();
    g.stroke();
  }
  lump(g, ax, cy, rx, ry, seed, 8);
  g.fillStyle = css(m.dark);
  g.fill();
  g.save();
  g.clip();
  lump(g, ax - rx * 0.18, cy - ry * 0.2, rx * 0.86, ry * 0.86, seed, 8);
  g.fillStyle = css(m.fill);
  g.fill();
  g.restore();
  lump(g, ax, cy, rx, ry, seed, 8);
  g.stroke();
}

/** P9G: the poplar: a tall, narrow flame on a short trunk. */
function columnMark(
  g: Ctx,
  m: TreeMark,
  ax: number,
  ay: number,
  sc: number,
  k: number,
  variant: number,
  lw: number,
): void {
  const rx = sc * 0.17 * k * (0.92 + 0.08 * variant);
  const h = sc * 1.35 * k * (0.94 + 0.04 * variant);
  const foot = ay - sc * 0.16 * k;
  g.fillStyle = css(K.trunk);
  g.fillRect(ax - sc * 0.04, foot, sc * 0.08, ay - foot);
  const flame = (w: number): void => {
    g.beginPath();
    g.moveTo(ax, foot - h);
    g.quadraticCurveTo(ax + w * 1.2, foot - h * 0.55, ax + w, foot - h * 0.12);
    g.quadraticCurveTo(ax, foot + sc * 0.04, ax - w, foot - h * 0.12);
    g.quadraticCurveTo(ax - w * 1.2, foot - h * 0.55, ax, foot - h);
    g.closePath();
  };
  flame(rx);
  g.fillStyle = css(m.dark);
  g.fill();
  g.save();
  g.clip();
  g.beginPath();
  g.rect(ax - rx * 1.4, foot - h, rx * 1.3, h + sc * 0.1);
  g.fillStyle = css(m.fill);
  g.fill();
  g.restore();
  flame(rx);
  g.lineWidth = lw;
  g.strokeStyle = css(K.ink);
  g.stroke();
}

/** Pine: a trunk stub and tiers of triangles, shadow on the right half. */
function coneMark(
  g: Ctx,
  m: TreeMark,
  ax: number,
  ay: number,
  sc: number,
  k: number,
  variant: number,
  stage: number,
): void {
  const tiers = stage === 1 ? 2 : 3;
  const th = sc * 0.3 * k * (1 + 0.1 * (variant - 1));
  const bw = sc * 0.46 * k;
  g.fillStyle = css(K.trunk);
  g.fillRect(ax - sc * 0.05, ay - sc * 0.2, sc * 0.1, sc * 0.2);
  for (let t = 0; t < tiers; t++) {
    const by = ay - sc * 0.12 - t * th * 0.8;
    const w = bw * (1 - t * 0.22);
    g.beginPath();
    g.moveTo(ax, by - th * 1.25);
    g.lineTo(ax + w, by);
    g.lineTo(ax - w, by);
    g.closePath();
    g.fillStyle = css(m.fill);
    g.fill();
    g.beginPath();
    g.moveTo(ax, by - th * 1.25);
    g.lineTo(ax + w, by);
    g.lineTo(ax, by);
    g.closePath();
    g.fillStyle = css(m.dark);
    g.fill();
    g.beginPath();
    g.moveTo(ax, by - th * 1.25);
    g.lineTo(ax + w, by);
    g.lineTo(ax - w, by);
    g.closePath();
    g.stroke();
  }
}

function drawTree(
  g: Ctx,
  m: TreeMark,
  species: number,
  stage: number,
  variant: number,
  ax: number,
  ay: number,
  sc: number,
): void {
  const k = STAGE_SCALE[stage]!;
  const lw = Math.max(0.75, sc * 0.1);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = lw;
  g.strokeStyle = css(K.ink);
  const seed = species * 17 + variant * 5 + stage;
  if (stage === 0) {
    // A sapling: a stick and a small tuft (a little cone for an evergreen, a sliver for a poplar).
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(ax, ay - sc * 0.32);
    g.strokeStyle = css(K.trunk);
    g.stroke();
    g.fillStyle = css(m.fill);
    g.strokeStyle = css(K.ink);
    g.globalAlpha = 0.9;
    if (m.shape === 'cone') {
      g.beginPath();
      g.moveTo(ax, ay - sc * 0.62);
      g.lineTo(ax + sc * 0.2, ay - sc * 0.22);
      g.lineTo(ax - sc * 0.2, ay - sc * 0.22);
      g.closePath();
    } else if (m.shape === 'column') lump(g, ax, ay - sc * 0.5, sc * 0.1, sc * 0.26, seed, 6);
    else lump(g, ax, ay - sc * 0.42, sc * 0.2, sc * 0.18, seed, 6);
    g.fill();
    g.stroke();
    g.globalAlpha = 1;
    return;
  }
  if (m.shape === 'cone') coneMark(g, m, ax, ay, sc, k, variant, stage);
  else if (m.shape === 'weeping') weepingMark(g, m, ax, ay, sc, k, variant, seed, lw);
  else if (m.shape === 'column') columnMark(g, m, ax, ay, sc, k, variant, lw);
  else crownMark(g, m, ax, ay, sc, k, variant, seed, lw);
}

const glyphCache = new WeakMap<MakeCanvas, Map<string, Glyph[]>>();

/**
 * The tree marks for a map scale: `[species 0..TREE_ROWS - 1][variant * 4 + stage]` (species 0
 * reads as oak). P9G: a row per species in the tree table, drawn as its `glyph` says.
 */
export function treeGlyphs(make: MakeCanvas, sc: number): Glyph[][] {
  let perMake = glyphCache.get(make);
  if (!perMake) glyphCache.set(make, (perMake = new Map()));
  const key = sc.toFixed(3);
  const hit = perMake.get(key);
  if (hit) return hit as unknown as Glyph[][];
  const marks = treeMarks();
  const out: Glyph[][] = [];
  const W = Math.ceil(sc * 1.5) + 4;
  const H = Math.ceil(sc * 2.1) + 4;
  const cols = VARIANTS * 4;
  const atlas = make(W * cols, H * TREE_ROWS);
  const g = atlas.getContext('2d');
  for (let species = 0; species < TREE_ROWS; species++) {
    const row: Glyph[] = [];
    for (let v = 0; v < VARIANTS; v++) {
      for (let stage = 0; stage < 4; stage++) {
        const sx = (v * 4 + stage) * W;
        const sy = species * H;
        const ax = W / 2;
        const ay = H - 2;
        if (g) {
          g.save();
          g.translate(sx, sy);
          drawTree(g, marks[species]!, species === 0 ? 1 : species, stage, v, ax, ay, sc);
          g.restore();
        }
        row.push({ canvas: atlas, sx, sy, w: W, h: H, ax, ay });
      }
    }
    out.push(row);
  }
  perMake.set(key, out as unknown as Glyph[]);
  return out;
}

const grainCache = new WeakMap<MakeCanvas, GlyphCanvas>();

/** A 256 px tile of paper grain: faint warm speckle and a few short fibers (repeats; deterministic). */
export function grainTile(make: MakeCanvas): GlyphCanvas {
  const hit = grainCache.get(make);
  if (hit) return hit;
  const N = 256;
  const canvas = make(N, N);
  const g = canvas.getContext('2d');
  if (g) {
    const img = g.createImageData(N, N);
    const d = img.data;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const h = hash2(x, y, 31);
        const o = (y * N + x) * 4;
        const dark = h > 0.55;
        d[o] = dark ? 110 : 255;
        d[o + 1] = dark ? 84 : 250;
        d[o + 2] = dark ? 50 : 235;
        d[o + 3] = dark ? Math.floor((h - 0.55) * 70) : Math.floor((0.55 - h) * 36);
      }
    }
    g.putImageData(img, 0, 0);
    g.lineCap = 'round';
    g.strokeStyle = css(K.inkFaint);
    g.lineWidth = 0.8;
    g.globalAlpha = 0.1;
    g.beginPath();
    for (let i = 0; i < 160; i++) {
      const x = hash2(i, 1, 7) * N;
      const y = hash2(i, 2, 7) * N;
      const a = hash2(i, 3, 7) * Math.PI;
      const l = 5 + hash2(i, 4, 7) * 14;
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    g.stroke();
    g.globalAlpha = 1;
  }
  grainCache.set(make, canvas);
  return canvas;
}
