// The line round a set of tiles, the way a pen goes round them and not the way a ruler does: the tiles are
// softened into a slope and the line drawn where it crosses the middle. The page's sketch map and the marks
// on the ground itself (layers/wilds.ts) both draw by it. Pure.

/** A closed line, its last point joining its first, the inside always on the same hand. */
export type Loop = [x: number, z: number][];

/**
 * How the line crosses a cell, by which of its corners are inside (1 top left, 2 top right, 4 bottom right, 8
 * bottom left): from one side to another (0 top, 1 right, 2 bottom, 3 left).
 */
const PIECES: Record<number, readonly (readonly [0 | 1 | 2 | 3, 0 | 1 | 2 | 3])[]> = {
  1: [[0, 3]],
  2: [[1, 0]],
  3: [[1, 3]],
  4: [[2, 1]],
  5: [
    [0, 3],
    [2, 1],
  ],
  6: [[2, 0]],
  7: [[2, 3]],
  8: [[3, 2]],
  9: [[0, 2]],
  10: [
    [1, 0],
    [3, 2],
  ],
  11: [[1, 2]],
  12: [[3, 1]],
  13: [[0, 1]],
  14: [[3, 0]],
};

/**
 * The lines round every tile of [x0, x1] x [z0, z1] (inclusive) that is `inside`. `fine` steps a tile; `level`
 * is how much of the slope is inside (under a half draws the line a little wide of the tiles).
 */
export function contour(
  inside: (x: number, z: number) => boolean,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  fine = 3,
  level = 0.5,
): Loop[] {
  // A tile of nothing all round, so every line closes.
  const fromX = x0 - 1;
  const fromZ = z0 - 1;
  const W = (x1 + 2 - fromX) * fine + 1;
  const H = (z1 + 2 - fromZ) * fine + 1;
  const at = (x: number, z: number): number =>
    x < x0 || z < z0 || x > x1 || z > z1 ? 0 : inside(x, z) ? 1 : 0;
  // Each corner of the fine grid: the tiles about it, weighed by how near their middles are.
  const v = new Float32Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const px = fromX + i / fine - 0.5;
      const pz = fromZ + j / fine - 0.5;
      const ix = Math.floor(px);
      const iz = Math.floor(pz);
      const u = px - ix;
      const w = pz - iz;
      v[j * W + i] =
        at(ix, iz) * (1 - u) * (1 - w) +
        at(ix + 1, iz) * u * (1 - w) +
        at(ix, iz + 1) * (1 - u) * w +
        at(ix + 1, iz + 1) * u * w;
    }
  // The line's pieces, cell by cell, each from the edge it comes in by to the one it leaves by. (An edge has
  // a number of its own, so that two pieces that meet on it meet exactly.)
  const next = new Map<number, number>();
  const where = new Map<number, [number, number]>();
  const cut = (i: number, j: number, down: 0 | 1): number => {
    const id = (j * W + i) * 2 + down;
    if (!where.has(id)) {
      const a = v[j * W + i]!;
      const b = v[(j + down) * W + i + 1 - down]!;
      const f = (level - a) / (b - a);
      where.set(id, [fromX + (i + (down ? 0 : f)) / fine, fromZ + (j + (down ? f : 0)) / fine]);
    }
    return id;
  };
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const c =
        (v[j * W + i]! > level ? 1 : 0) |
        (v[j * W + i + 1]! > level ? 2 : 0) |
        (v[(j + 1) * W + i + 1]! > level ? 4 : 0) |
        (v[(j + 1) * W + i]! > level ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const side = [
        () => cut(i, j, 0),
        () => cut(i + 1, j, 1),
        () => cut(i, j + 1, 0),
        () => cut(i, j, 1),
      ] as const;
      for (const [a, b] of PIECES[c]!) next.set(side[a](), side[b]());
    }
  const out: Loop[] = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const loop: Loop = [];
    for (let k = start; next.has(k);) {
      loop.push(where.get(k)!);
      const to = next.get(k)!;
      next.delete(k);
      k = to;
    }
    out.push(loop);
  }
  return out;
}

/** Points along a closed line at even steps of about `step`, each with the line's direction there. */
export function along(loop: Loop, step: number): { x: number; z: number; dx: number; dz: number }[] {
  let total = 0;
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = loop[i]!;
    const [bx, bz] = loop[(i + 1) % n]!;
    total += Math.hypot(bx - ax, bz - az);
  }
  const count = Math.max(3, Math.round(total / step));
  const each = total / count;
  const out: { x: number; z: number; dx: number; dz: number }[] = [];
  let due = 0;
  let gone = 0;
  for (let i = 0; i < n && out.length < count; i++) {
    const [ax, az] = loop[i]!;
    const [bx, bz] = loop[(i + 1) % n]!;
    const len = Math.hypot(bx - ax, bz - az);
    while (due <= gone + len && out.length < count) {
      const f = len > 0 ? (due - gone) / len : 0;
      out.push({
        x: ax + (bx - ax) * f,
        z: az + (bz - az) * f,
        dx: len > 0 ? (bx - ax) / len : 1,
        dz: len > 0 ? (bz - az) / len : 0,
      });
      due += each;
    }
    gone += len;
  }
  return out;
}
