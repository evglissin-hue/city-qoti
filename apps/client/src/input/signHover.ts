// P8D: a sign over a building explains itself. With any tool in hand that is not mid-gesture (no
// button held), a pointer that rests on a sign for SIGN_DWELL raises the sign's card (a peek). The
// tool manager feeds this every pointer move over the canvas; it clears its own card when the
// pointer moves off, a button goes down or the pointer leaves the valley.
import type { RenderApi } from '../render/api';
import { clearPeek, peek, SIGN_DWELL } from '../ui/peekState';
import type { PointerInfo } from './tool';

/** A pointer that moves less than this (px) while the card shows leaves it be (a steady hand wobbles). */
const WOBBLE = 5;

export interface SignHover {
  move(p: PointerInfo): void;
  stop(): void;
}

export function signHover(render: Pick<RenderApi, 'pickSign'>): SignHover {
  let timer: ReturnType<typeof setTimeout> | 0 = 0;

  function cancel(): void {
    if (timer) clearTimeout(timer);
    timer = 0;
  }

  function stop(): void {
    cancel();
    if (peek.value?.kind === 'sign') clearPeek();
  }

  return {
    move(p) {
      if (!render.pickSign) return;
      if (p.buttons) {
        stop();
        return;
      }
      const shown = peek.value;
      if (shown?.kind === 'sign' && Math.abs(p.clientX - shown.x) + Math.abs(p.clientY - shown.y) < WOBBLE)
        return;
      stop();
      const { clientX: x, clientY: y } = p;
      timer = setTimeout(() => {
        timer = 0;
        const hit = render.pickSign?.(x, y);
        if (hit) peek.value = { kind: 'sign', id: hit.building, group: hit.group, x, y };
      }, SIGN_DWELL);
    },
    stop,
  };
}
