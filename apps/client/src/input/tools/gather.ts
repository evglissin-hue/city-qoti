// P9I: the Hearth's Gather tool (docs/build/cycle-p9-people-and-plenty.md, P9I). Two modes, Picnic and
// Tea party: a three by three ghost round the cursor, the reason at the cursor when it will not go
// there, and the hint saying when and what it costs. A click sends gathering.host; the sim takes the
// goods from the stores and the neighbors come at its hour. The check here follows the sim's
// (commands/gathering.ts, gatheringBlocked) as far as the Mirror can see; the sim has the last word.
import { signal } from '@preact/signals';
import { content, gatheringById, gatherings, type GatheringDef } from '@qoti/content';
import { MAP_SIZE, type RejectReason } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';
import { rejectText } from '../../ui/messages';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import type { Tool } from '../tool';

type Kind = 'picnic' | 'tea';

/** The nine tiles round (x, z). */
export function siteTiles(x: number, z: number): [number, number][] {
  const out: [number, number][] = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) out.push([x + dx, z + dz]);
  return out;
}

/** What the stores can spare of a family, as the Mirror's stock lines read (food less a day's eating). */
export function spareOf(m: Mirror, def: GatheringDef): number {
  let n = 0;
  for (const line of m.stocks.value?.lines ?? [])
    if (content.goodById.get(line.good)?.family === def.family) n += line.stock;
  return def.family === 'food' ? n - m.residents.size : n;
}

/**
 * Why a gathering of `kind` cannot be set round (x, z), as far as the Mirror can tell, or null. The
 * sim's order: the ground, one already set, another gathering's ground, winter, the stores.
 */
export function gatherBlocked(m: Mirror, kind: Kind, x: number, z: number): RejectReason | null {
  const def = gatheringById.get(kind);
  if (!def) return 'INVALID';
  if (m.settings.value.mode !== 'standard') return 'NOT_ALLOWED';
  if (x < 1 || z < 1 || x > MAP_SIZE - 2 || z > MAP_SIZE - 2) return 'OUT_OF_BOUNDS';
  for (const [tx, tz] of siteTiles(x, z)) if (!m.parcelUnlocked(tx, tz)) return 'LOCKED_PARCEL';
  for (const [tx, tz] of siteTiles(x, z)) {
    if (m.water(tx, tz)) return 'WATER';
    if (m.occupant(tx, tz) || m.tree(tx, tz)) return 'OCCUPIED';
  }
  const list = m.gatherings.value;
  if (list.some((g) => g.kind === kind && g.state !== 'over')) return 'ALREADY_SET';
  if (list.some((g) => Math.abs(g.x - x) <= 2 && Math.abs(g.z - z) <= 2)) return 'OCCUPIED';
  const c = m.clock.value;
  // Before its hour it is for today; after it, tomorrow (the last autumn day's tomorrow is winter).
  const tomorrow = c.hour >= def.from;
  const winter = c.season === 3 || (tomorrow && c.season === 2 && c.day === 6);
  if (winter) return 'TOO_COLD';
  return spareOf(m, def) >= def.portions ? null : 'LARDER_SHORT';
}

/** The hint at the cursor where it will go: the kind's own words, and whether it is today or tomorrow. */
export function gatherHint(m: Mirror, kind: Kind): string {
  const def = gatheringById.get(kind)!;
  const when = m.clock.value.hour >= def.from ? 'Tomorrow. ' : '';
  return `${when}${def.hint}`;
}

export function gatherTool(ctx: ToolContext): Tool {
  const variant = signal<string>('picnic');
  const kind = (): Kind => (variant.value === 'tea' ? 'tea' : 'picnic');
  const clear = () => {
    ctx.render.setGhost(null);
    cursorHint(null);
  };
  return {
    id: 'gather',
    lane: 'hearth',
    icon: 'people',
    label: 'Gather',
    hint: 'Set out a picnic or a tea party, and the neighbors come',
    order: 46,
    modes: ['standard'],
    variants: gatherings.map((g) => ({ id: g.id, label: g.label })),
    variant,
    pointerMove(p) {
      if (!p.tile) return;
      const { x, z } = p.tile;
      const why = gatherBlocked(ctx.mirror, kind(), x, z);
      ctx.render.setGhost({ kind: 'tiles', tiles: siteTiles(x, z), valid: !why });
      cursorHint(why ? rejectText(why) : gatherHint(ctx.mirror, kind()), p.clientX, p.clientY);
    },
    pointerUp(p) {
      if (!p.tile || p.button !== 0) return;
      const { x, z } = p.tile;
      const why = gatherBlocked(ctx.mirror, kind(), x, z);
      if (why) {
        cursorHint(rejectText(why), p.clientX, p.clientY);
        return;
      }
      ctx.submit({ t: 'gathering.host', kind: kind(), x, z });
      cursorHint(null);
    },
    pointerLeave: clear,
    exit: clear,
  };
}
