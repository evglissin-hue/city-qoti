// The boards of the plates that stand where two people did a thing together (docs/spec/23-two-at-the-table.md,
// 8, Afterward): each act's is of another stuff, but they are all planed for the same few lines of lettering,
// which the client cuts into them (render/duets/plate.ts).
import type { ShapeBuilder, V3 } from '../geometry';
import { SURFACE, type SurfaceId } from '../surface';

/** Where a plate's words are cut: the middle of its face, its size, and how far it leans back (radians). */
export interface PlaqueFace {
  at: V3;
  w: number;
  h: number;
  lean: number;
}

export const PLAQUE_FACES: Readonly<Record<string, PlaqueFace>> = {
  'plaque-bells': { at: [0, 0.2, 0.062], w: 0.35, h: 0.19, lean: 0.3 },
  'plaque-bridge': { at: [0, 0.232, 0.052], w: 0.36, h: 0.21, lean: 0.16 },
  'plaque-frame': { at: [0, 0.262, 0.05], w: 0.4, h: 0.238, lean: 0.26 },
  'plaque-lamps': { at: [0, 0.262, 0.0205], w: 0.35, h: 0.2, lean: 0 },
  'plaque-oak': { at: [0, 0.2, 0.052], w: 0.36, h: 0.2, lean: 0.3 },
};

export interface BoardStuff {
  board: number;
  /** Its two ends, where they are cut across. */
  edge: number;
  /** The line run round its face. */
  line: number;
  /** How thick it is (tiles). */
  thick: number;
  surface?: SurfaceId;
}

/** A plate's board, leaning back as its face does, with a line round the edge of it. */
export function plateBoard(s: ShapeBuilder, face: PlaqueFace, stuff: BoardStuff): void {
  const c = Math.cos(face.lean);
  const n = Math.sin(face.lean);
  const hw = face.w / 2 + 0.032;
  const hh = face.h / 2 + 0.028;
  const p = (x: number, v: number, o: number): V3 => [
    x,
    face.at[1] + v * c + o * n,
    face.at[2] - 0.0035 - v * n + o * c,
  ];
  const slab = (
    x0: number,
    v0: number,
    x1: number,
    v1: number,
    o0: number,
    o1: number,
    hex: number,
    ends = hex,
  ): void => {
    s.quad(p(x0, v0, o1), p(x1, v0, o1), p(x1, v1, o1), p(x0, v1, o1), hex, [0, n, c]);
    s.quad(p(x0, v0, o0), p(x1, v0, o0), p(x1, v1, o0), p(x0, v1, o0), hex, [0, -n, -c]);
    s.quad(p(x0, v1, o0), p(x1, v1, o0), p(x1, v1, o1), p(x0, v1, o1), hex, [0, c, -n]);
    s.quad(p(x0, v0, o0), p(x1, v0, o0), p(x1, v0, o1), p(x0, v0, o1), hex, [0, -c, n]);
    s.quad(p(x0, v0, o0), p(x0, v1, o0), p(x0, v1, o1), p(x0, v0, o1), ends, [-1, 0, 0]);
    s.quad(p(x1, v0, o0), p(x1, v1, o0), p(x1, v1, o1), p(x1, v0, o1), ends, [1, 0, 0]);
  };
  s.surface(stuff.surface ?? SURFACE.plain);
  slab(-hw, -hh, hw, hh, -stuff.thick, 0, stuff.board, stuff.edge);
  s.surface(SURFACE.plain);
  const m = 0.013;
  const t = 0.0024;
  for (const v of [-hh + m, hh - m]) slab(-hw + m, v - t, hw - m, v + t, 0, 0.0012, stuff.line);
  for (const x of [-hw + m, hw - m]) slab(x - t, -hh + m, x + t, hh - m, 0, 0.0012, stuff.line);
}

/** A blade of the grass that has come up round a plate's foot: a slip with two sides to it. */
export function blade(s: ShapeBuilder, foot: V3, tip: V3, hex: number): void {
  const w = 0.0055;
  const [a, b]: [V3, V3] = [
    [foot[0] - w, foot[1], foot[2]],
    [foot[0] + w, foot[1], foot[2]],
  ];
  s.tri(a, b, tip, hex, [0, 0.4, 1]);
  s.tri(a, b, tip, hex, [0, 0.4, -1]);
}
