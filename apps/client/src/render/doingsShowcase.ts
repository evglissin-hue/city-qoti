// Debug only (P5E): children at play, for art review, in this client's Mirror only (the sim never
// sees any of it): real children of the valley stood idle in groups on open ground, so the doings
// provider (render/doingPoses.ts) gives each group a game, each game in turn when `games` is given.
import { AGENT_STRIDE, AgentAnim, AgentFlags, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { setGameForce, type GameKind } from './doingPoses';

/** The groups' sizes, and where each stands from the corner (tiles). */
const GROUPS: [number, number, number][] = [
  [3, 0, 0],
  [3, 3.2, 0],
  [2, 6.4, 0],
  [1, 0, 3.2],
  [1, 3.2, 3.2],
  [3, 6.4, 3.2],
];

export interface DoingsShowcaseResult {
  center: [number, number];
  children: number;
  stop: () => void;
}

export function doingsShowcase(
  mirror: Mirror,
  x0: number,
  z0: number,
  games?: (GameKind | 'none')[],
): DoingsShowcaseResult {
  const today = Math.floor((mirror.tick.value + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  const kids = [...mirror.residents.values()]
    .filter((r) => r.stage === 'child' && (r.bornDay === undefined || today - r.bornDay >= 24))
    .map((r) => r.id)
    .sort((a, b) => a - b);
  const rows: number[][] = [];
  let k = 0;
  for (const [n, dx, dz] of GROUPS) {
    for (let i = 0; i < n && k < kids.length; i++, k++) {
      const a = (i / n) * Math.PI * 2;
      rows.push([
        kids[k]!,
        x0 + dx + Math.sin(a) * 0.3,
        z0 + dz + Math.cos(a) * 0.3,
        0,
        a,
        AgentAnim.idle,
        0,
        AgentFlags.child,
      ]);
    }
  }
  setGameForce(games ?? null);
  const apply = mirror.applyAgents.bind(mirror);
  const ids = new Set(rows.map((r) => r[0]!));
  mirror.applyAgents = (turn, data, now) => {
    // The sim's own rows for these children are dropped: they are here now.
    const kept: number[] = [];
    for (let o = 0; o + AGENT_STRIDE <= data.length; o += AGENT_STRIDE) if (!ids.has(data[o]!)) kept.push(o);
    const merged = new Float32Array((kept.length + rows.length) * AGENT_STRIDE);
    kept.forEach((o, i) => merged.set(data.subarray(o, o + AGENT_STRIDE), i * AGENT_STRIDE));
    rows.forEach((r, i) => merged.set(r, (kept.length + i) * AGENT_STRIDE));
    apply(turn, merged, now);
  };
  return {
    center: [x0 + 3.2, z0 + 1.6],
    children: rows.length,
    stop: () => {
      mirror.applyAgents = apply;
      setGameForce(null);
    },
  };
}

/**
 * Debug only (P9J): sitters for a shot, in this client's Mirror only. Grown residents are written
 * into the sim's frames as seated (`AgentAnim.sit`) on the given seat pieces, two a piece, where
 * the sim's view would put them; the leisure provider then gives each a place on the piece.
 */
export function sittersShowcase(
  mirror: Mirror,
  pieces: readonly { fx: number; fz: number }[],
): { ids: number[]; stop: () => void } {
  const grown = [...mirror.residents.values()]
    .filter((r) => r.stage !== 'child')
    .map((r) => r.id)
    .sort((a, b) => a - b);
  const rows: number[][] = [];
  pieces.forEach((p, k) => {
    for (let i = 0; i < 2 && k * 2 + i < grown.length; i++)
      rows.push([grown[k * 2 + i]!, p.fx / 256, p.fz / 256, 0, 0, AgentAnim.sit, 0, 0]);
  });
  const apply = mirror.applyAgents.bind(mirror);
  const ids = new Set(rows.map((r) => r[0]!));
  mirror.applyAgents = (turn, data, now) => {
    const kept: number[] = [];
    for (let o = 0; o + AGENT_STRIDE <= data.length; o += AGENT_STRIDE) if (!ids.has(data[o]!)) kept.push(o);
    const merged = new Float32Array((kept.length + rows.length) * AGENT_STRIDE);
    kept.forEach((o, i) => merged.set(data.subarray(o, o + AGENT_STRIDE), i * AGENT_STRIDE));
    rows.forEach((r, i) => merged.set(r, (kept.length + i) * AGENT_STRIDE));
    apply(turn, merged, now);
  };
  return { ids: [...ids], stop: () => (mirror.applyAgents = apply) };
}
