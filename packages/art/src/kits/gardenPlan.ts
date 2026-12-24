// The ground of a back garden as it is laid out: what is free of it, and a place found for the next thing.
import type { ShapeBuilder } from '../geometry';

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export function overlap(a: Rect, b: Rect, gap = 0.04): boolean {
  return a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.z0 < b.z1 + gap && b.z0 < a.z1 + gap;
}

export const around = (cx: number, cz: number, hx: number, hz: number): Rect => ({
  x0: cx - hx,
  z0: cz - hz,
  x1: cx + hx,
  z1: cz + hz,
});

export interface Plan {
  s: ShapeBuilder;
  rnd: () => number;
  /** The free region: inside the walls' reach. */
  region: Rect;
  placed: Rect[];
  w: number;
  d: number;
  sides: string;
  walls: string;
}

export function fits(plan: Plan, r: Rect): boolean {
  const g = plan.region;
  if (r.x0 < g.x0 - 1e-6 || r.z0 < g.z0 - 1e-6 || r.x1 > g.x1 + 1e-6 || r.z1 > g.z1 + 1e-6) return false;
  return !plan.placed.some((p) => overlap(r, p));
}

/** Tries random spots for a rect of the given size until one is free; null when none is. */
export function spot(plan: Plan, hx: number, hz: number, tries = 24): Rect | null {
  const g = plan.region;
  const spanX = g.x1 - g.x0 - hx * 2;
  const spanZ = g.z1 - g.z0 - hz * 2;
  if (spanX < -1e-6 || spanZ < -1e-6) return null;
  for (let i = 0; i < tries; i++) {
    const r = around(
      g.x0 + hx + Math.max(0, spanX) * plan.rnd(),
      g.z0 + hz + Math.max(0, spanZ) * plan.rnd(),
      hx,
      hz,
    );
    if (fits(plan, r)) return r;
  }
  return null;
}
