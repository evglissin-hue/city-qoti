// The plant sheet as a texture. It is painted once a session (`HerbPainter` in packages/art), a few plants a
// frame, and shared: the valley's flora stands its cards from it, and so does a portrait in the picker.
import { HerbPainter } from '@qoti/art';
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';

let painter: HerbPainter | null = null;
let done = false;

/** Paints some more of the sheet; true once it is whole. */
export function paintHerbs(plants?: number): boolean {
  painter ??= new HerbPainter();
  if (!done) done = painter.step(plants);
  return done;
}

/** The sheet for one renderer, what is left of it painted now. */
export function herbTexture(): DataTexture {
  paintHerbs();
  const [top] = painter!.sheets;
  const t = new DataTexture(
    top!.data as Uint8Array<ArrayBuffer>,
    top!.width,
    top!.height,
    RGBAFormat,
    UnsignedByteType,
  );
  t.mipmaps = painter!.sheets.map((s) => ({ data: s.data, width: s.width, height: s.height }));
  t.colorSpace = SRGBColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
