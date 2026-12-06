// Debug only (P5H): decor pieces set at exact spots and turns, with folk standing or sitting by them,
// in this client's Mirror only (the sim never sees any of it), for art review: seats against the
// villagers' scale, and pieces composed in a real yard or on a green. Folk idle by a seat piece sit
// on it (the agents layer's seats), as in the C4P folk showcase.
import { AGENT_STRIDE, AgentAnim, TILE_FP, type SimEvent } from '@qoti/sim';
import { content } from '@qoti/content';
import type { Mirror } from '../state/mirror';

const FIRST_ID = 920000;

export interface ShowcasePiece {
  def: string;
  /** Tile units (world). */
  x: number;
  z: number;
  /** In the sim's decor rotations (64 a turn). */
  rot?: number;
}

export interface ShowcaseFolk {
  x: number;
  z: number;
  heading?: number;
}

export function decorShowcase(
  mirror: Mirror,
  pieces: readonly ShowcasePiece[],
  folk: readonly ShowcaseFolk[] = [],
): { pieces: number; folk: number; stop: () => void } {
  const events: SimEvent[] = [];
  let did = FIRST_ID;
  for (const p of pieces) {
    if (!content.decorById.get(p.def)) continue;
    events.push({
      e: 'decor.added',
      d: {
        id: did++,
        def: p.def,
        fx: Math.round(p.x * TILE_FP),
        fz: Math.round(p.z * TILE_FP),
        rot: p.rot ?? 0,
        builtBy: 0,
      },
    });
  }
  mirror.apply({ t: mirror.lastTurn.value, events, patches: [] });
  // Ids from the folk showcase's far end, so the look seeds give a mix of species.
  const ids = folk.map((_, i) => FIRST_ID + 1000 + i * 7);
  const rows = (): Float32Array => {
    const data = new Float32Array(folk.length * AGENT_STRIDE);
    folk.forEach((f, i) => {
      const o = i * AGENT_STRIDE;
      data[o] = ids[i]!;
      data[o + 1] = f.x;
      data[o + 2] = f.z;
      data[o + 3] = 0;
      data[o + 4] = f.heading ?? 0;
      data[o + 5] = AgentAnim.idle;
    });
    return data;
  };
  const apply = mirror.applyAgents.bind(mirror);
  if (folk.length)
    mirror.applyAgents = (turn, data, now) => {
      const extra = rows();
      const merged = new Float32Array(data.length + extra.length);
      merged.set(data);
      merged.set(extra, data.length);
      apply(turn, merged, now);
    };
  mirror.hamletRevision.value++;
  return {
    pieces: events.length,
    folk: folk.length,
    stop: () => {
      mirror.applyAgents = apply;
    },
  };
}
