// P12H: the New Valley cards' painter. Generates a valley from its seed and lean (as createWorld will
// at founding) and draws it with the endpaper map's drawing, off the main thread, so dealing three
// valleys never freezes the title screen. One request at a time, in the order asked.
import { defaultSettings, generateValley, type LeanId } from '@qoti/sim';
import { drawMap } from '../../worker/endpaperDraw';
import { cardInput } from './valleyCardInput';

export interface CardRequest {
  id: number;
  seed: string;
  lean: LeanId;
  size: number;
}

export interface CardReply {
  id: number;
  bitmap: ImageBitmap | null;
}

interface WorkerScope {
  onmessage: ((e: MessageEvent<CardRequest>) => void) | null;
  postMessage(msg: CardReply, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { id, seed, lean, size } = e.data;
  let bitmap: ImageBitmap | null = null;
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const valley = generateValley(seed, { ...defaultSettings(), lean });
      const canvas = new OffscreenCanvas(size, size);
      const g = canvas.getContext('2d');
      if (g) {
        drawMap(g, cardInput(valley), size);
        bitmap = canvas.transferToImageBitmap();
      }
    }
  } catch {
    // A card with no map stays parchment; the valley can still be founded.
  }
  scope.postMessage({ id, bitmap }, bitmap ? [bitmap] : []);
};
