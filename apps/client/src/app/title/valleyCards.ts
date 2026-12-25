// The main thread's side of the surveyor (valleyCard.worker.ts). The worker is made on the first
// valley asked for; each is surveyed once per seed, lean and size and kept for the session, so dealing
// back through the same valleys is instant. Where there are no workers (tests) every map stays plain
// grass, and nothing is said of what there is.
import type { LeanId } from '@qoti/sim';
import type { CardReply, CardRequest } from './valleyCard.worker';
import type { ValleySurvey } from './valleySurvey';

/** The cards' map size in pixels (drawn square; shown smaller on low-density screens). */
export const CARD_MAP_PX = 288;

let worker: Worker | null = null;
let nextId = 1;
/** What comes back for a valley: its painted map, and what there is of it. */
export interface Surveyed {
  map: ImageBitmap | null;
  survey: ValleySurvey | null;
}

const waiting = new Map<number, (s: Surveyed) => void>();
const drawn = new Map<string, Promise<Surveyed>>();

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
    done?.({ map: e.data.bitmap, survey: e.data.survey });
  };
  return worker;
}

/** A valley's painted map and its survey, each null where it cannot be had. */
export function surveyValley(seed: string, lean: LeanId, size = CARD_MAP_PX): Promise<Surveyed> {
  const key = `${seed}|${lean}|${size}`;
  const hit = drawn.get(key);
  if (hit) return hit;
  const w = cardWorker();
  const p: Promise<Surveyed> = w
    ? new Promise((resolve) => {
        const id = nextId++;
        waiting.set(id, resolve);
        const req: CardRequest = { id, seed, lean, size };
        w.postMessage(req);
      })
    : Promise.resolve({ map: null, survey: null });
  drawn.set(key, p);
  return p;
}
