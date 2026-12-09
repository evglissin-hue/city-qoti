// P8G: an integer hash of a place (fixed point), well mixed in its low bits. The same place gives
// the same number on every screen, so looks and small wanders chosen from it agree between the two
// players and never touch the sim.

export function placeHash(fx: number, fz: number, salt = 0): number {
  let h = Math.imul(fx | 0, 374761393) ^ Math.imul(fz | 0, 668265263) ^ Math.imul(salt | 0, 2654435761);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 15)) >>> 0;
}
