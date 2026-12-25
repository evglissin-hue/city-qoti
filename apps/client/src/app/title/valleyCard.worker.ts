// The New Valley surveyor. Generates a valley from its seed and lean (as createWorld will at founding),
// draws it as a small poster map (posterMap.ts) and counts what there is of it (valleySurvey.ts), off the
// main thread, so dealing three valleys never freezes the title screen. One request at a time, in the
// order asked.
import { defaultSettings, generateValley, type LeanId } from '@qoti/sim';
import { drawPosterMap } from './posterMap';
import { cardInput } from './valleyCardInput';
import { surveyOf, type ValleySurvey } from './valleySurvey';

export interface CardRequest {
  id: number;
  seed: string;
  lean: LeanId;
  size: number;
}

export interface CardReply {
  id: number;
  bitmap: ImageBitmap | null;
  survey: ValleySurvey | null;
}

interface WorkerScope {
  onmessage: ((e: MessageEvent<CardRequest>) => void) | null;
  postMessage(msg: CardReply, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { id, seed, lean, size } = e.data;
  let bitmap: ImageBitmap | null = null;
  let survey: ValleySurvey | null = null;
  try {
    const valley = generateValley(seed, { ...defaultSettings(), lean });
    survey = surveyOf(valley);
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(size, size);
      const g = canvas.getContext('2d');
      if (g) {
        drawPosterMap(g, cardInput(valley), size);
        bitmap = canvas.transferToImageBitmap();
      }
    }
  } catch {
    // A card with no map stays plain grass; the valley can still be founded.
  }
  scope.postMessage({ id, bitmap, survey }, bitmap ? [bitmap] : []);
};
