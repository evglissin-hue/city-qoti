// P9I: the Hearth's Gather tool (docs/build/cycle-p9-people-and-plenty.md, P9I). Two modes, Picnic and
// Tea party: a three by three ghost round the cursor, the reason at the cursor when it will not go
// there, and the hint saying when and what it costs. A click sends gathering.host; the sim takes the
// goods from the stores and the neighbors come at its hour. The check is in state/gatherCheck.ts.
import { signal } from '@preact/signals';
import { gatheringById, gatherings } from '@qoti/content';
import { gatherBlocked, siteTiles, type GatherKind } from '../../state/gatherCheck';
import type { Mirror } from '../../state/mirror';
import { rejectText } from '../../ui/messages';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import type { Tool } from '../tool';

export { gatherBlocked, siteTiles, spareOf } from '../../state/gatherCheck';

type Kind = GatherKind;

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
