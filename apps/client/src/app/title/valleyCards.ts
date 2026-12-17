// P12H: the main thread's side of the card painter (valleyCard.worker.ts). The worker is made on the
// first card asked for; each map is drawn once per seed, lean and size and kept for the session, so
// dealing back through the same valleys is instant. Where there are no workers (tests) every card
// stays parchment.
import type { LeanId } from '@qoti/sim';
import type { CardReply, CardRequest } from './valleyCard.worker';

/** The cards' map size in pixels (drawn square; shown smaller on low-density screens). */
export const CARD_MAP_PX = 288;

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (bitmap: ImageBitmap | null) => void>();
const drawn = new Map<string, Promise<ImageBitmap | null>>();

function cardWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./valleyCard.worker.ts', import.meta.url), {
      type: 'module',
      name: 'cards',
    });
  } catch {
    return null;
  }
  worker.onmessage = (e: MessageEvent<CardReply>) => {
    const done = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    done?.(e.data.bitmap);
  };
  return worker;
}

/** The painted map for a valley: a promise of its bitmap, or null where it cannot be drawn. */
export function paintValley(seed: string, lean: LeanId, size = CARD_MAP_PX): Promise<ImageBitmap | null> {
  const key = `${seed}|${lean}|${size}`;
  const hit = drawn.get(key);
  if (hit) return hit;
  const w = cardWorker();
  const p: Promise<ImageBitmap | null> = w
    ? new Promise((resolve) => {
        const id = nextId++;
        waiting.set(id, resolve);
        const req: CardRequest = { id, seed, lean, size };
        w.postMessage(req);
      })
    : Promise.resolve(null);
  drawn.set(key, p);
  return p;
}
