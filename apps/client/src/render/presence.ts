// P11C round two: presence at the play camera. The P11 figure is slim and right close in, but 20 to
// 40 pixels tall it reads as a stick with a pin head. So with distance from the camera a figure takes
// a little breadth (its x and z scale) and a little more head (the head's scale about the neck, and
// with it what rides the head), eased in from the near level's edge to the play camera's distance.
// All on the CPU where the instance matrices are written (layers/agents.ts); the shader is untouched.

/** The numbers: where the ease starts and ends (tiles from the camera) and the caps it reaches. */
export const PRESENCE = {
  /** Within this (or the preset's near range, if further) a figure is as made. */
  from: 14,
  /** From here on, the full caps (about where a figure is 20 pixels tall at the default size). */
  full: 34,
  /** The body's x and z scale at the far end. */
  breadth: 1.14,
  /** The head's scale at the far end (the body's breadth included). */
  head: 1.2,
} as const;

/** 0 inside `from`, 1 from `full` on, a smooth ease between (monotone). Pure. */
export function presenceShare(distance: number, near = 0): number {
  const a = Math.max(PRESENCE.from, near);
  const b = Math.max(PRESENCE.full, a + 1);
  const x = Math.min(1, Math.max(0, (distance - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/** The body's x and z factor and the head's for a figure `distance` from the camera. Pure. */
export function presenceAt(
  distance: number,
  near = 0,
  out: { breadth: number; head: number } = { breadth: 1, head: 1 },
): { breadth: number; head: number } {
  const k = presenceShare(distance, near);
  out.breadth = 1 + (PRESENCE.breadth - 1) * k;
  out.head = 1 + (PRESENCE.head - 1) * k;
  return out;
}
