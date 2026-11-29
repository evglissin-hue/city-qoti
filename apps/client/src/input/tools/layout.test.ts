// P4D: Lay it out builds the layout's pieces in one click, with no plan to approve.
import { content } from '@qoti/content';
import type { Command } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { mockSession } from '../../ui/mocks/session';
import { layoutPieces } from '../compose/layout';
import type { ToolContext } from '../context';
import { chosenPattern } from '../layoutPick';
import type { PointerInfo } from '../tool';
import { layoutTool } from './layout';

afterEach(() => {
  chosenPattern.value = null;
});

describe('Lay it out builds in one click', () => {
  const at = (x: number, z: number): PointerInfo => ({
    clientX: 0,
    clientY: 0,
    button: 0,
    buttons: 1,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    tile: { x, z, fx: x * 256 + 128, fz: z * 256 + 128, h: 2 },
  });

  it('submits each piece that fits as its own command, skips the blocked, and sketches no plan', () => {
    const { session } = mockSession();
    const def = content.patterns.find((p) => (p.layout?.length ?? 0) > 1);
    expect(def, 'a pattern with a layout').toBeDefined();
    const sent: Command[] = [];
    const toasts: string[] = [];
    const ctx = {
      mirror: session.mirror,
      render: { setGhost: () => {} },
      submit: (cmd: Command) => sent.push(cmd),
      ui: { toast: (t: string) => toasts.push(t) },
    } as unknown as ToolContext;
    chosenPattern.value = def!.id;
    const tool = layoutTool(ctx);
    tool.enter!();
    tool.pointerMove!(at(40, 40));
    tool.pointerDown!(at(40, 40));
    const fits = layoutPieces(def!, [40, 40], 0, session.mirror).filter((p) => !p.blocked);
    expect(sent.some((c) => c.t.startsWith('plan.'))).toBe(false);
    if (fits.length) {
      expect(sent.length).toBeGreaterThan(0);
      expect(sent.length).toBeLessThanOrEqual(fits.length);
      expect(toasts.at(-1)).toMatch(/go(es)? down/);
    } else {
      expect(sent).toEqual([]);
    }
  });
});
